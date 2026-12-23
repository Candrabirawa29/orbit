import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCanMutate, getCurrentSession } from "@/lib/auth/session";
import { deleteAiChatThread, updateAiChatThread } from "@/lib/analytics/ai-coach";
import {
  MAX_AI_THREAD_SOURCES,
  normalizeThreadSources,
  resolveVerifiedSourcesContext,
} from "@/lib/analytics/ai-sources";
import type { AiThreadSourceRef, AiThreadSourceType } from "@/types/analytics";

export const runtime = "nodejs";

const UuidSchema = z.string().uuid();
const SourceRefSchema = z.object({
  type: z.enum(["MATERIAL", "COURSE", "DOCUMENT"]),
  id: UuidSchema,
});

const PatchThreadSchema = z.object({
  title: z.string().min(1).max(80).optional(),
  sourceType: z.enum(["GENERAL", "MATERIAL", "COURSE", "DOCUMENT", "MULTI"]).optional(),
  materialId: z.string().uuid().nullish(),
  courseId: z.string().uuid().nullish(),
  documentId: z.string().uuid().nullish(),
  sources: z.array(SourceRefSchema).max(MAX_AI_THREAD_SOURCES).optional(),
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

    const { title, sourceType, materialId, courseId, documentId, sources } = parsed.data;
    const activeWorkspaceIds = session.workspaces.map((w) => w.id);

    let normalizedSources: AiThreadSourceRef[] | undefined = undefined;
    if (sources !== undefined) {
      normalizedSources = normalizeThreadSources(sources);
      if (normalizedSources.length > 0) {
        const verified = await resolveVerifiedSourcesContext(
          session.user.id,
          activeWorkspaceIds,
          normalizedSources
        );
        if (!verified || verified.items.length < normalizedSources.length) {
          return NextResponse.json(
            { error: "Sebagian sumber tidak ditemukan atau akses ditolak." },
            { status: 403 }
          );
        }
      }
    } else if (sourceType && sourceType !== "GENERAL" && sourceType !== "MULTI") {
      const legacyRefs: AiThreadSourceRef[] =
        sourceType === "MATERIAL" && materialId
          ? [{ type: "MATERIAL", id: materialId }]
          : sourceType === "COURSE" && courseId
            ? [{ type: "COURSE", id: courseId }]
            : sourceType === "DOCUMENT" && documentId
              ? [{ type: "DOCUMENT", id: documentId }]
              : [];
      if (legacyRefs.length > 0) {
        const verified = await resolveVerifiedSourcesContext(
          session.user.id,
          activeWorkspaceIds,
          legacyRefs
        );
        if (!verified) {
          return NextResponse.json(
            { error: "Sumber tidak ditemukan atau akses ditolak." },
            { status: 403 }
          );
        }
        normalizedSources = legacyRefs;
      }
    } else if (sourceType === "GENERAL") {
      normalizedSources = [];
    }

    const updated = await updateAiChatThread(session.user.id, threadId, {
      title,
      sourceType: sourceType as AiThreadSourceType | undefined,
      materialId: materialId ?? null,
      courseId: courseId ?? null,
      documentId: documentId ?? null,
      sources: normalizedSources,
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
