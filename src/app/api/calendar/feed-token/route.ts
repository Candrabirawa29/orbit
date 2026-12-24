import * as crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertCanMutate, getCurrentSession } from "@/lib/auth/session";
import { buildCalendarFeedUrls, type CalendarFeedScope } from "@/lib/calendar/ics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BodySchema = z.object({
  action: z.enum(["ensure", "rotate", "revoke"]).default("ensure"),
  scope: z.enum(["all", "tasks", "schedules"]).default("all"),
});

function generateFeedToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function resolveOrigin(req: NextRequest): string {
  const fromReq = req.nextUrl.origin;
  if (fromReq && /^https?:\/\//i.test(fromReq)) return fromReq;
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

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

    const rawBody = await req.json().catch(() => ({}));
    const parsed = BodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Permintaan token kalender tidak valid." }, { status: 400 });
    }

    const { action, scope } = parsed.data;
    const userId = session.user.id;
    let token: string | null = null;

    if (action === "revoke") {
      await prisma.studyPreference.upsert({
        where: { userId },
        create: { userId, calendarFeedToken: null },
        update: { calendarFeedToken: null },
      });
      return NextResponse.json({ token: null, urls: null });
    }

    if (action === "ensure") {
      const existing = await prisma.studyPreference.findUnique({
        where: { userId },
        select: { calendarFeedToken: true },
      });
      if (existing?.calendarFeedToken) {
        token = existing.calendarFeedToken;
      } else {
        token = generateFeedToken();
        await prisma.studyPreference.upsert({
          where: { userId },
          create: { userId, calendarFeedToken: token },
          update: { calendarFeedToken: token },
        });
      }
    } else {
      token = generateFeedToken();
      await prisma.studyPreference.upsert({
        where: { userId },
        create: { userId, calendarFeedToken: token },
        update: { calendarFeedToken: token },
      });
    }

    const origin = resolveOrigin(req);
    const urls = buildCalendarFeedUrls(origin, token, scope as CalendarFeedScope);

    return NextResponse.json({ token, urls });
  } catch (err: unknown) {
    console.error("[Calendar Feed Token POST]", err);
    return NextResponse.json(
      { error: "Gagal mengelola link langganan kalender." },
      { status: 500 }
    );
  }
}
