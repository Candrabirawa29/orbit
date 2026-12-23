import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCanMutate, getCurrentSession } from "@/lib/auth/session";
import { deleteAiChatThread, updateAiChatThread } from "@/lib/analytics/ai-coach";
import { resolveVerifiedSourceContext } from "@/lib/analytics/ai-sources";
import type { AiThreadSourceType } from "@/types/analytics";

export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

const PatchThreadSchema = z.object({
  title: z.string().min(1).max(80).optional(),
  sourceType: z.enum(["GENERAL", "MATERIAL", "COURSE", "DOCUMENT"]).optional(),
  materialId: z.string().uuid().nullish(),
  courseId: z.string().uuid().nullish(),
  documentId: z.string().uuid().nullish(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ threadId: string }> }
) {
  try {
    const session = await getCurrentSession();
    if (!session.user || !session.profile) {
      return NextResponse.json({ error: "Sesi tidak valid. Silakan login kembali." }, { status: 401 });
    }
    try {
      assertCanMutate(session);
    } catch (err: unknown) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Aksi ditolak." },
        { status: 403 }
      );
    }

    const { threadId } = await context.params;
    if (!UuidSchema.safeParse(threadId).success) {
      return NextResponse.json({ error: "ID obrolan tidak valid." }, { status: 400 });
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsed = PatchThreadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Perubahan obrolan tidak valid." }, { status: 400 });
    }

    const { title, sourceType, materialId, courseId, documentId } = parsed.data;
    if (sourceType && sourceType !== "GENERAL") {
      const activeWorkspaceIds = session.workspaces.map((w) => w.id);
      const verified = await resolveVerifiedSourceContext(session.user.id, activeWorkspaceIds, {
        sourceType: sourceType as AiThreadSourceType,
        materialId: materialId ?? null,
        courseId: courseId ?? null,
        documentId: documentId ?? null,
      });
      if (!verified) {
        return NextResponse.json(
          { error: "Sumber tidak ditemukan atau akses ditolak." },
          { status: 403 }
        );
      }
    }

    const updated = await updateAiChatThread(session.user.id, threadId, {
      title,
      sourceType: sourceType as AiThreadSourceType | undefined,
      materialId: materialId ?? null,
      courseId: courseId ?? null,
      documentId: documentId ?? null,
    });
    if (!updated) {
      return NextResponse.json({ error: "Obrolan tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ thread: updated });
  } catch (err: unknown) {
    console.error("[StudyCoach Threads PATCH]", err);
    return NextResponse.json({ error: "Gagal memperbarui obrolan." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ threadId: string }> }
) {
  try {
    const session = await getCurrentSession();
    if (!session.user || !session.profile) {
      return NextResponse.json({ error: "Sesi tidak valid. Silakan login kembali." }, { status: 401 });
    }
    try {
      assertCanMutate(session);
    } catch (err: unknown) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Aksi ditolak." },
        { status: 403 }
      );
    }

    const { threadId } = await context.params;
    if (!UuidSchema.safeParse(threadId).success) {
      return NextResponse.json({ error: "ID obrolan tidak valid." }, { status: 400 });
    }

    const deleted = await deleteAiChatThread(session.user.id, threadId);
    if (!deleted) {
      return NextResponse.json({ error: "Obrolan tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("[StudyCoach Threads DELETE]", err);
    return NextResponse.json({ error: "Gagal menghapus obrolan." }, { status: 500 });
  }
}
