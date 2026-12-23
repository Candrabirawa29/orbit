import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCanMutate, getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { createAiChatThread, deriveThreadTitle } from "@/lib/analytics/ai-coach";
import {
  MAX_AI_THREAD_SOURCES,
  normalizeThreadSources,
  resolveVerifiedSourcesContext,
} from "@/lib/analytics/ai-sources";
import type { AiThreadSourceRef } from "@/types/analytics";

export const runtime = "nodejs";

const SourceRefSchema = z.object({
  type: z.enum(["MATERIAL", "COURSE", "DOCUMENT"]),
  id: z.string().uuid(),
});

const CreateThreadSchema = z.object({
  title: z.string().max(80).optional(),
  sourceType: z.enum(["GENERAL", "MATERIAL", "COURSE", "DOCUMENT", "MULTI"]).default("GENERAL"),
  materialId: z.string().uuid().nullish(),
  courseId: z.string().uuid().nullish(),
  documentId: z.string().uuid().nullish(),
  sources: z.array(SourceRefSchema).max(MAX_AI_THREAD_SOURCES).optional(),
});

export async function POST(req: NextRequest) {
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

    const pref = await prisma.studyPreference.findUnique({
      where: { userId: session.user.id },
      select: { aiConsent: true },
    });
    if (!pref?.aiConsent) {
      return NextResponse.json(
        { error: "Persetujuan AI belum diaktifkan.", consentRequired: true },
        { status: 403 }
      );
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsed = CreateThreadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Data obrolan baru tidak valid." }, { status: 400 });
    }

    const { title, sourceType, materialId, courseId, documentId, sources } = parsed.data;
    const requestedSources: AiThreadSourceRef[] =
      sources && sources.length > 0
        ? normalizeThreadSources(sources)
        : sourceType === "MATERIAL" && materialId
          ? [{ type: "MATERIAL", id: materialId }]
          : sourceType === "COURSE" && courseId
            ? [{ type: "COURSE", id: courseId }]
            : sourceType === "DOCUMENT" && documentId
              ? [{ type: "DOCUMENT", id: documentId }]
              : [];

    const activeWorkspaceIds = session.workspaces.map((w) => w.id);
    let sourceLabels: string[] = [];

    if (requestedSources.length > 0) {
      const verified = await resolveVerifiedSourcesContext(
        session.user.id,
        activeWorkspaceIds,
        requestedSources
      );
      if (!verified || verified.items.length < requestedSources.length) {
        return NextResponse.json(
          { error: "Sebagian sumber materi/matkul/catatan tidak ditemukan atau akses ditolak." },
          { status: 403 }
        );
      }
      sourceLabels = verified.labels;
    }

    const thread = await createAiChatThread({
      userId: session.user.id,
      title: deriveThreadTitle({ customTitle: title, sourceLabels }),
      sourceType: requestedSources.length === 0 ? "GENERAL" : requestedSources.length > 1 ? "MULTI" : requestedSources[0].type,
      sources: requestedSources,
    });

    return NextResponse.json({ thread }, { status: 201 });
  } catch (err: unknown) {
    console.error("[StudyCoach Threads POST]", err);
    return NextResponse.json({ error: "Gagal membuat obrolan baru." }, { status: 500 });
  }
}
