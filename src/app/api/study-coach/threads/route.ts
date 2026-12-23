import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCanMutate, getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { createAiChatThread, deriveThreadTitle } from "@/lib/analytics/ai-coach";
import { resolveVerifiedSourceContext } from "@/lib/analytics/ai-sources";
import type { AiThreadSourceType } from "@/types/analytics";

export const runtime = "nodejs";

const CreateThreadSchema = z.object({
  title: z.string().max(80).optional(),
  sourceType: z.enum(["GENERAL", "MATERIAL", "COURSE", "DOCUMENT"]).default("GENERAL"),
  materialId: z.string().uuid().nullish(),
  courseId: z.string().uuid().nullish(),
  documentId: z.string().uuid().nullish(),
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

    const { title, sourceType, materialId, courseId, documentId } = parsed.data;
    const activeWorkspaceIds = session.workspaces.map((w) => w.id);

    let sourceLabel: string | null = null;
    if (sourceType !== "GENERAL") {
      const verified = await resolveVerifiedSourceContext(session.user.id, activeWorkspaceIds, {
        sourceType: sourceType as AiThreadSourceType,
        materialId: materialId ?? null,
        courseId: courseId ?? null,
        documentId: documentId ?? null,
      });
      if (!verified) {
        return NextResponse.json(
          { error: "Sumber materi/matkul/catatan tidak ditemukan atau akses ditolak." },
          { status: 403 }
        );
      }
      sourceLabel = verified.label;
    }

    const thread = await createAiChatThread({
      userId: session.user.id,
      title: deriveThreadTitle({ customTitle: title, sourceLabel }),
      sourceType: sourceType as AiThreadSourceType,
      materialId: materialId ?? null,
      courseId: courseId ?? null,
      documentId: documentId ?? null,
    });

    return NextResponse.json({ thread }, { status: 201 });
  } catch (err: unknown) {
    console.error("[StudyCoach Threads POST]", err);
    return NextResponse.json({ error: "Gagal membuat obrolan baru." }, { status: 500 });
  }
}
