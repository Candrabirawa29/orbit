import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession, assertCanMutate } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import {
  AiUserMemory,
  AiUserMemorySchema,
  buildMemoryExtractionPrompt,
  createEmptyAiMemory,
  normalizeAiMemory,
  parseMemoryJsonResponse,
} from "@/lib/analytics/ai-memory";
import { generateSimpleTextWithAiFallback } from "@/lib/analytics/ai-providers";
import { hasUnlimitedAiQuota } from "@/lib/analytics/ai-persona";
import {
  checkAiPerMinuteRateLimit,
  checkAndConsumeAiQuota,
} from "@/lib/analytics/ai-coach";
import {
  getEffectivePlatformQuotaLimits,
  isPlatformFeatureEnabled,
} from "@/lib/platform/config-loader";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session.user || !session.profile) {
      return NextResponse.json({ error: "Sesi tidak valid. Silakan login kembali." }, { status: 401 });
    }

    const pref = await prisma.studyPreference.findUnique({
      where: { userId: session.user.id },
      select: { aiMemoryEnabled: true, aiMemory: true },
    });

    return NextResponse.json({
      aiMemoryEnabled: pref?.aiMemoryEnabled ?? false,
      aiMemory: normalizeAiMemory(pref?.aiMemory),
    });
  } catch (err: unknown) {
    console.error("[StudyCoach Memory GET Error]", err);
    return NextResponse.json({ error: "Gagal memuat memori pengguna." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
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

    const body = await req.json().catch(() => ({}));
    const aiMemoryEnabled =
      typeof body.aiMemoryEnabled === "boolean" ? body.aiMemoryEnabled : undefined;

    let parsedMemory: AiUserMemory | undefined = undefined;
    if (body.aiMemory !== undefined) {
      const checked = AiUserMemorySchema.safeParse({
        ...normalizeAiMemory(body.aiMemory),
        updatedAt: new Date().toISOString(),
      });
      if (!checked.success) {
        return NextResponse.json({ error: "Format memori tidak valid." }, { status: 400 });
      }
      parsedMemory = checked.data;
    }

    const updated = await prisma.studyPreference.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        aiMemoryEnabled: aiMemoryEnabled ?? false,
        aiMemory: (parsedMemory ?? createEmptyAiMemory()) as unknown as Prisma.InputJsonValue,
      },
      update: {
        ...(aiMemoryEnabled !== undefined ? { aiMemoryEnabled } : {}),
        ...(parsedMemory !== undefined
          ? { aiMemory: parsedMemory as unknown as Prisma.InputJsonValue }
          : {}),
      },
      select: { aiMemoryEnabled: true, aiMemory: true },
    });

    return NextResponse.json({
      success: true,
      aiMemoryEnabled: updated.aiMemoryEnabled,
      aiMemory: normalizeAiMemory(updated.aiMemory),
    });
  } catch (err: unknown) {
    console.error("[StudyCoach Memory PUT Error]", err);
    return NextResponse.json({ error: "Gagal menyimpan memori pengguna." }, { status: 500 });
  }
}

/**
 * Merangkum riwayat percakapan terakhir user menjadi Memori AI baru.
 */
export async function POST() {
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

    const userId = session.user.id;
    const [pref, recentMessages] = await Promise.all([
      prisma.studyPreference.findUnique({
        where: { userId },
        select: { aiMemory: true, aiMemoryEnabled: true, aiConsent: true },
      }),
      prisma.aiChatMessage.findMany({
        where: { userId, role: "user" },
        orderBy: { createdAt: "desc" },
        take: 24,
        select: { role: true, content: true, mode: true },
      }),
    ]);

    if (!pref?.aiConsent) {
      return NextResponse.json(
        { error: "Aktifkan persetujuan AI (AI Consent) terlebih dahulu." },
        { status: 403 }
      );
    }

    if (recentMessages.length === 0) {
      return NextResponse.json(
        { error: "Belum ada riwayat chat untuk dirangkum menjadi memori." },
        { status: 400 }
      );
    }

    const [aiCoachEnabled, platformLimits] = await Promise.all([
      isPlatformFeatureEnabled("ai_coach"),
      getEffectivePlatformQuotaLimits(),
    ]);
    if (!aiCoachEnabled) {
      return NextResponse.json(
        { error: "AI Study Coach sedang dinonaktifkan oleh pengelola platform." },
        { status: 503 }
      );
    }

    const isUnlimited = hasUnlimitedAiQuota(session);
    const rateCheck = await checkAiPerMinuteRateLimit(userId, {
      isUnlimited,
      limitPerMinute: platformLimits.aiPerMinuteLimit,
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan pembaruan memori dalam 1 menit." },
        { status: 429 }
      );
    }

    const quotaCheck = await checkAndConsumeAiQuota(userId, {
      isUnlimited,
      dailyLimit: platformLimits.aiDailyLimit,
    });
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        { error: "Kuota harian AI Study Coach telah habis untuk hari ini." },
        { status: 429 }
      );
    }

    const currentMemory = normalizeAiMemory(pref.aiMemory);
    const ordered = [...recentMessages].reverse();
    const { systemInstruction, userPrompt } = buildMemoryExtractionPrompt(currentMemory, ordered);

    const rawOutput = await generateSimpleTextWithAiFallback({
      systemInstruction,
      userPrompt,
      temperature: 0.2,
      maxOutputTokens: 1200,
    });

    const nextMemory = parseMemoryJsonResponse(rawOutput, currentMemory);
    if (!nextMemory) {
      return NextResponse.json(
        { error: "Model belum menghasilkan format memori yang valid. Silakan coba lagi." },
        { status: 502 }
      );
    }

    await prisma.studyPreference.update({
      where: { userId },
      data: { aiMemory: nextMemory as unknown as Prisma.InputJsonValue },
    });

    return NextResponse.json({
      success: true,
      aiMemoryEnabled: pref.aiMemoryEnabled ?? false,
      aiMemory: nextMemory,
    });
  } catch (err: unknown) {
    console.error("[StudyCoach Memory Summarize POST Error]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.message === "NO_PROVIDER_CONFIGURED"
            ? "Belum ada API key AI yang aktif di server."
            : "Gagal merangkum memori dari riwayat percakapan.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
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

    const empty = createEmptyAiMemory();
    await prisma.studyPreference.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        aiMemoryEnabled: false,
        aiMemory: empty as unknown as Prisma.InputJsonValue,
      },
      update: {
        aiMemory: empty as unknown as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({ success: true, aiMemory: empty });
  } catch (err: unknown) {
    console.error("[StudyCoach Memory DELETE Error]", err);
    return NextResponse.json({ error: "Gagal mereset memori pengguna." }, { status: 500 });
  }
}
