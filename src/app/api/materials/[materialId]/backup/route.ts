import { NextRequest, NextResponse } from "next/server";
import { MaterialProvider, MaterialVisibility } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, requireWorkspaceContext } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ materialId: string }> }
) {
  const { materialId } = await context.params;
  const cleanId = materialId?.trim();
  if (!cleanId) {
    return NextResponse.json({ error: "ID materi tidak valid." }, { status: 400 });
  }

  const material = await prisma.material.findFirst({
    where: {
      id: cleanId,
      provider: MaterialProvider.DB_BACKUP,
      deletedAt: null,
    },
    include: {
      workspace: {
        select: { id: true, isPublic: true, archivedAt: true, deletedAt: true },
      },
      course: {
        select: { deletedAt: true, archivedAt: true },
      },
      backupBlob: true,
    },
  });

  if (
    !material ||
    !material.backupBlob ||
    material.workspace?.deletedAt ||
    material.course?.deletedAt
  ) {
    return NextResponse.json({ error: "Berkas materi tidak ditemukan." }, { status: 404 });
  }

  const isPubliclyAccessible = Boolean(
    material.workspace &&
      material.workspace.isPublic &&
      material.visibility === MaterialVisibility.PUBLIC &&
      !material.workspace.archivedAt &&
      !material.course?.archivedAt
  );

  if (!isPubliclyAccessible) {
    if (!material.workspaceId) {
      const session = await getCurrentSession();
      if (!session.user || session.user.id !== material.uploadedById) {
        return NextResponse.json(
          { error: "Akses ditolak: Berkas materi pribadi hanya dapat diunduh oleh pemiliknya." },
          { status: 403 }
        );
      }
    } else {
      try {
        await requireWorkspaceContext(material.workspaceId);
      } catch {
        return NextResponse.json(
          { error: "Akses ditolak: Anda harus menjadi anggota ruang untuk mengunduh berkas ini." },
          { status: 403 }
        );
      }
    }
  }

  const blob = material.backupBlob;
  const asciiFilename = blob.fileName.replace(/[^\w.\-() ]+/g, "_");

  return new NextResponse(new Uint8Array(blob.data), {
    status: 200,
    headers: {
      "Content-Type": blob.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${asciiFilename}"`,
      "Content-Length": String(blob.byteSize),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": isPubliclyAccessible ? "public, max-age=300" : "private, max-age=300",
    },
  });
}
