import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  MaterialProvider,
  MaterialType,
  MaterialVisibility,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertCanMutateWorkspace, requireWorkspaceContext } from "@/lib/auth/session";
import { canUploadMaterial } from "@/lib/auth/rbac";
import { logActivity } from "@/lib/activity";
import { isDemoOverrideEmail } from "@/lib/limits";
import { isPlatformFeatureEnabled } from "@/lib/platform/config-loader";
import {
  computeBackupExpiryDate,
  evaluateBackupBlobQuota,
  isAllowedBackupExtension,
} from "@/lib/storage/backup-limits";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const backupEnabled = await isPlatformFeatureEnabled("emergency_db_backup");
    if (!backupEnabled) {
      return NextResponse.json(
        { error: "Cadangan darurat DB sedang dinonaktifkan oleh pengelola platform." },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const workspaceId = String(formData.get("workspaceId") || "").trim();
    const courseId = String(formData.get("courseId") || "").trim();
    const topicIdRaw = String(formData.get("topicId") || "").trim();
    const topicId = topicIdRaw && topicIdRaw !== "none" ? topicIdRaw : null;
    const title = String(formData.get("title") || "").trim();
    const description = String(formData.get("description") || "").trim() || null;
    const materialTypeRaw = String(formData.get("materialType") || MaterialType.PDF);
    const visibilityRaw = String(
      formData.get("visibility") || MaterialVisibility.AUTHENTICATED
    );
    const file = formData.get("file");

    if (!workspaceId || !courseId || title.length < 3) {
      return NextResponse.json(
        { error: "Parameter ruang, mata kuliah, atau judul materi tidak valid." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Berkas materi wajib disertakan." }, { status: 400 });
    }

    if (!isAllowedBackupExtension(file.name)) {
      return NextResponse.json(
        { error: "Format berkas tidak diizinkan untuk cadangan darurat." },
        { status: 400 }
      );
    }

    const ctx = await requireWorkspaceContext(workspaceId);
    assertCanMutateWorkspace(ctx);

    const course = await prisma.course.findFirst({
      where: {
        id: courseId,
        workspaceId: ctx.workspace.id,
        deletedAt: null,
      },
    });
    if (!course || course.kind !== "REGULAR") {
      return NextResponse.json(
        { error: "Cadangan berkas hanya didukung untuk mata kuliah resmi (REGULAR)." },
        { status: 400 }
      );
    }

    if (!canUploadMaterial(ctx, course)) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki izin menambahkan materi di sini." },
        { status: 403 }
      );
    }

    if (topicId) {
      const topic = await prisma.topic.findFirst({
        where: { id: topicId, courseId: course.id },
        select: { id: true },
      });
      if (!topic) {
        return NextResponse.json(
          { error: "Sub-topik tidak ditemukan pada mata kuliah ini." },
          { status: 400 }
        );
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const byteSize = buffer.byteLength;

    const [wsAgg, globalAgg] = await Promise.all([
      prisma.fileBackupBlob.aggregate({
        where: { workspaceId: ctx.workspace.id },
        _sum: { byteSize: true },
      }),
      prisma.fileBackupBlob.aggregate({
        _sum: { byteSize: true },
      }),
    ]);

    const quotaCheck = evaluateBackupBlobQuota({
      byteSize,
      workspaceUsedBytes: wsAgg._sum.byteSize ?? 0,
      globalUsedBytes: globalAgg._sum.byteSize ?? 0,
      bypassLimits: isDemoOverrideEmail(ctx.profile.email),
    });

    if (!quotaCheck.ok) {
      return NextResponse.json({ error: quotaCheck.message }, { status: 400 });
    }

    const safeType = Object.values(MaterialType).includes(materialTypeRaw as MaterialType)
      ? (materialTypeRaw as MaterialType)
      : MaterialType.PDF;
    const safeVisibility =
      visibilityRaw === MaterialVisibility.PUBLIC
        ? MaterialVisibility.PUBLIC
        : MaterialVisibility.AUTHENTICATED;

    const materialId = crypto.randomUUID();
    const downloadPath = `/api/materials/${materialId}/backup`;
    const safeFileName = file.name.slice(0, 180);

    await prisma.$transaction(async (tx) => {
      await tx.material.create({
        data: {
          id: materialId,
          workspaceId: ctx.workspace.id,
          courseId: course.id,
          topicId,
          title: title.slice(0, 200),
          description,
          materialType: safeType,
          provider: MaterialProvider.DB_BACKUP,
          fileUrl: downloadPath,
          fileName: safeFileName,
          fileSize: byteSize,
          visibility: safeVisibility,
          uploadedById: ctx.user.id,
        },
      });

      await tx.fileBackupBlob.create({
        data: {
          workspaceId: ctx.workspace.id,
          materialId,
          uploadedById: ctx.user.id,
          fileName: safeFileName,
          mimeType: file.type || "application/octet-stream",
          byteSize,
          data: buffer,
          expiresAt: computeBackupExpiryDate(),
        },
      });
    });

    await logActivity({
      workspaceId: ctx.workspace.id,
      scope: ActivityScope.WORKSPACE,
      actorId: ctx.user.id,
      action: ActivityAction.MATERIAL_UPLOADED,
      entityType: "Material",
      entityId: materialId,
      metadata: {
        title: title.slice(0, 200),
        courseId: course.id,
        fileName: safeFileName,
        provider: MaterialProvider.DB_BACKUP,
        byteSize,
      },
    });

    revalidatePath(`/w/${ctx.workspace.slug}`, "layout");
    revalidatePath(`/w/${ctx.workspace.slug}/materials`);
    revalidatePath(`/w/${ctx.workspace.slug}/materials/${course.id}`);

    return NextResponse.json({
      success: true,
      materialId,
      downloadPath,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunggah cadangan darurat materi." },
      { status: 500 }
    );
  }
}
