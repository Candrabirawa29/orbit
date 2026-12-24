import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateUserCalendarIcs } from "@/lib/calendar/feed";
import { isValidCalendarFeedToken, type CalendarFeedScope } from "@/lib/calendar/ics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token: rawToken } = await context.params;
  const cleanToken = (rawToken || "").replace(/\.ics$/i, "").trim();

  if (!isValidCalendarFeedToken(cleanToken)) {
    return NextResponse.json({ error: "Feed tidak ditemukan." }, { status: 404 });
  }

  const pref = await prisma.studyPreference.findUnique({
    where: { calendarFeedToken: cleanToken },
    select: {
      userId: true,
      user: {
        select: { isActive: true, deletedAt: true },
      },
    },
  });

  if (!pref || !pref.user?.isActive || pref.user?.deletedAt) {
    return NextResponse.json({ error: "Feed tidak ditemukan." }, { status: 404 });
  }

  const scopeParam = req.nextUrl.searchParams.get("scope") || "all";
  const scope: CalendarFeedScope =
    scopeParam === "tasks" || scopeParam === "schedules" ? scopeParam : "all";
  const includeDone = req.nextUrl.searchParams.get("includeDone") === "1";

  const { icsContent } = await generateUserCalendarIcs({
    userId: pref.userId,
    scope,
    includeDone,
  });

  return new NextResponse(icsContent, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="orbit-calendar.ics"',
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
