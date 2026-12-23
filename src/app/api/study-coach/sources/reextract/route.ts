import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCanMutate, getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  MAX_AI_THREAD_SOURCES,
  reextractMaterialsForUser,
} from "@/lib/analytics/ai-sources";

export const runtime = "nodejs";

const ReextractBodySchema = z.object({
  materialIds: z.array(z.string().uuid()).min(1).max(MAX_AI_THREAD_SOURCES),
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
    const parsed = ReextractBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Daftar ID materi tidak valid (maksimal 6 materi)." },
        { status: 400 }
      );
    }

    const activeWorkspaceIds = session.workspaces.map((w) => w.id);
    const results = await reextractMaterialsForUser(
      session.user.id,
      activeWorkspaceIds,
      parsed.data.materialIds
    );

    if (results.length === 0) {
      return NextResponse.json(
        { error: "Materi tidak ditemukan atau akses ditolak." },
        { status: 403 }
      );
    }

    return NextResponse.json({ results });
  } catch (err: unknown) {
    console.error("[StudyCoach Reextract POST]", err);
    return NextResponse.json(
      { error: "Gagal membaca ulang isi materi." },
      { status: 500 }
    );
  }
}
