import { NextRequest, NextResponse } from "next/server";
import { ActivityAction, ActivityScope } from "@prisma/client";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import { logSystemError } from "@/lib/activity";
import { sanitizeClientStack, sanitizeClientUrl } from "@/lib/error-handling";
import { LIMITS } from "@/lib/limits";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const ClientErrorSchema = z.object({
  source: z.string().trim().min(1).max(80),
  message: z.string().trim().min(1).max(500),
  stack: z.string().trim().max(1000).optional(),
  url: z.string().trim().max(240).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session.user) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    const oneMinuteAgo = new Date(Date.now() - 60_000);
    const recentCount = await prisma.activityLog.count({
      where: {
        actorId: session.user.id,
        scope: ActivityScope.SYSTEM,
        action: ActivityAction.SYSTEM_ERROR,
        createdAt: { gte: oneMinuteAgo },
      },
    });
    if (recentCount >= LIMITS.CLIENT_ERROR_RATE_PER_MINUTE) {
      return NextResponse.json({ ok: false, rateLimited: true }, { status: 429 });
    }

    const body = await req.json();
    const parsed = ClientErrorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const { source, message, stack, url } = parsed.data;
    await logSystemError({
      actorId: session.user.id,
      source: source.startsWith("Client") || source.includes(":") ? source : `Client:${source}`,
      message,
      metadata: {
        url: sanitizeClientUrl(url),
        clientStack: sanitizeClientStack(stack),
        userAgent: req.headers.get("user-agent")?.slice(0, 180) ?? null,
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
