import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession, requireWorkspaceContext } from "@/lib/auth/session";
import { generateUserCalendarIcs } from "@/lib/calendar/feed";
import type { CalendarFeedScope } from "@/lib/calendar/ics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

export async function GET(req: NextRequest) {
  const session = await getCurrentSession();
  if (!session.user || !session.profile) {
    return NextResponse.json({ error: "Sesi tidak valid. Silakan login kembali." }, { status: 401 });
  }

  const scopeParam = req.nextUrl.searchParams.get("scope") || "all";
  const scope: CalendarFeedScope =
    scopeParam === "tasks" || scopeParam === "schedules" ? scopeParam : "all";
  const includeDone = req.nextUrl.searchParams.get("includeDone") === "1";
  const rawWorkspaceId = req.nextUrl.searchParams.get("workspaceId");

  let scopedWorkspace: { id: string; name: string; slug: string } | null = null;
  if (rawWorkspaceId) {
    if (!UuidSchema.safeParse(rawWorkspaceId).success) {
      return NextResponse.json({ error: "ID ruang tidak valid." }, { status: 400 });
    }
    try {
      const ctx = await requireWorkspaceContext(rawWorkspaceId);
      scopedWorkspace = {
        id: ctx.workspace.id,
        name: ctx.workspace.name,
        slug: ctx.workspace.slug,
      };
    } catch {
      return NextResponse.json(
        { error: "Akses ditolak: Anda bukan anggota ruang ini." },
        { status: 403 }
      );
    }
  }

  const { icsContent, fileStem } = await generateUserCalendarIcs({
    userId: session.user.id,
    scope,
    workspace: scopedWorkspace,
    includeDone,
  });

  return new NextResponse(icsContent, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileStem}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
