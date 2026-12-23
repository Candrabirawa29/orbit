import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { visibleCoursesSql } from "@/lib/courses/course-filter";
import { BreathingSummaryDto, summarizeBreathingSessions } from "@/lib/focus/breathing-logic";

/**
 * Fragmen SQL untuk mengonversi kolom timestamp Prisma (tanpa zona waktu, menyimpan UTC)
 * ke waktu lokal Asia/Jakarta (WIB, UTC+07:00).
 *
 * Sesuai aturan SQL PostgreSQL:
 * (("col" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta')
 * Mengonversi UTC timestamp-without-timezone menjadi timestamp-without-timezone lokal WIB.
 */
export function wibLocal(col: string = '"startedAt"'): Prisma.Sql {
  return Prisma.raw(`((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta')`);
}

export interface DailyAggregationRow {
  day_key: string;
  total_minutes: number;
  session_count: number;
}

export interface HourDayMatrixRow {
  hour_of_day: number; // 0 - 23
  day_of_week: number; // 1 (Senin) - 7 (Minggu)
  session_count: number;
  total_minutes: number;
}

export interface CourseBreakdownRow {
  course_id: string | null;
  course_name: string;
  course_code: string | null;
  kind?: string | null;
  total_minutes: number;
  session_count: number;
}

export interface TaskBreakdownRow {
  task_id: string;
  task_title: string;
  course_name: string | null;
  total_minutes: number;
  session_count: number;
  task_status: string;
}

/**
 * Mengambil ringkasan harian untuk rentang tanggal tertentu (WIB).
 * Sesi dihitung pada hari startedAt berdasarkan waktu lokal WIB.
 */
export async function getDailyStudyAggregation(
  userId: string,
  startDateKey: string,
  endDateKey: string
): Promise<DailyAggregationRow[]> {
  const rows = await prisma.$queryRaw<DailyAggregationRow[]>(Prisma.sql`
    SELECT
      to_char(${wibLocal('"startedAt"')}, 'YYYY-MM-DD') AS day_key,
      ROUND(COALESCE(SUM("accumulatedSec"), 0) / 60.0)::integer AS total_minutes,
      COUNT(*)::integer AS session_count
    FROM "focus_sessions"
    WHERE "userId" = ${userId}
      AND ("status" = 'COMPLETED' OR ("status" = 'STOPPED_EARLY' AND "accumulatedSec" > 0))
      AND ${wibLocal('"startedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('"startedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp
    GROUP BY day_key
    ORDER BY day_key ASC;
  `);

  return rows;
}

/**
 * Mengambil seluruh data harian untuk heatmap tahunan ala GitHub.
 * Rentang waktu: 53 minggu terakhir (atau 365 hari terakhir) menurut WIB.
 */
export async function getAnnualHeatmapData(
  userId: string,
  startDateKey: string,
  endDateKey: string
): Promise<Map<string, { minutes: number; sessionCount: number }>> {
  const rows = await prisma.$queryRaw<DailyAggregationRow[]>(Prisma.sql`
    SELECT
      to_char(${wibLocal('"startedAt"')}, 'YYYY-MM-DD') AS day_key,
      ROUND(COALESCE(SUM("accumulatedSec"), 0) / 60.0)::integer AS total_minutes,
      COUNT(*)::integer AS session_count
    FROM "focus_sessions"
    WHERE "userId" = ${userId}
      AND ("status" = 'COMPLETED' OR ("status" = 'STOPPED_EARLY' AND "accumulatedSec" > 0))
      AND ${wibLocal('"startedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('"startedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp
    GROUP BY day_key
    ORDER BY day_key ASC;
  `);

  const map = new Map<string, { minutes: number; sessionCount: number }>();
  for (const r of rows) {
    map.set(r.day_key, {
      minutes: Number(r.total_minutes) || 0,
      sessionCount: Number(r.session_count) || 0,
    });
  }

  return map;
}

/**
 * Mengambil matriks Jam x Hari (Hour of Day 0..23 vs Day of Week 1..7 ISO).
 * Jam dan hari-dalam-minggu diambil dari nilai lokal WIB.
 */
export async function getHourDayMatrix(
  userId: string,
  startDateKey: string,
  endDateKey: string
): Promise<HourDayMatrixRow[]> {
  const rows = await prisma.$queryRaw<HourDayMatrixRow[]>(Prisma.sql`
    SELECT
      EXTRACT(HOUR FROM ${wibLocal('"startedAt"')})::integer AS hour_of_day,
      EXTRACT(ISODOW FROM ${wibLocal('"startedAt"')})::integer AS day_of_week,
      COUNT(*)::integer AS session_count,
      ROUND(COALESCE(SUM("accumulatedSec"), 0) / 60.0)::integer AS total_minutes
    FROM "focus_sessions"
    WHERE "userId" = ${userId}
      AND ("status" = 'COMPLETED' OR ("status" = 'STOPPED_EARLY' AND "accumulatedSec" > 0))
      AND ${wibLocal('"startedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('"startedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp
    GROUP BY hour_of_day, day_of_week
    ORDER BY day_of_week ASC, hour_of_day ASC;
  `);

  return rows;
}

/**
 * Distribusi fokus per Mata Kuliah.
 */
export async function getCourseBreakdown(
  userId: string,
  startDateKey: string,
  endDateKey: string,
  allowedWorkspaceIds?: string[]
): Promise<CourseBreakdownRow[]> {
  let wsIds = allowedWorkspaceIds;
  if (!wsIds) {
    const memberships = await prisma.workspaceMember.findMany({
      where: {
        profileId: userId,
        workspace: { deletedAt: null },
      },
      select: { workspaceId: true },
    });
    wsIds = memberships.map((m) => m.workspaceId);
  }

  const rows = await prisma.$queryRaw<CourseBreakdownRow[]>(Prisma.sql`
    SELECT
      fs."courseId" AS course_id,
      COALESCE(c."name", 'Umum / Mandiri') AS course_name,
      c."code" AS course_code,
      c."kind"::text AS kind,
      ROUND(COALESCE(SUM(fs."accumulatedSec"), 0) / 60.0)::integer AS total_minutes,
      COUNT(fs.id)::integer AS session_count
    FROM "focus_sessions" fs
    LEFT JOIN "courses" c ON fs."courseId" = c.id
    WHERE fs."userId" = ${userId}
      AND (fs."status" = 'COMPLETED' OR (fs."status" = 'STOPPED_EARLY' AND fs."accumulatedSec" > 0))
      AND ${wibLocal('fs."startedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('fs."startedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp
      ${visibleCoursesSql(userId, { courseAlias: "c", allowedWorkspaceIds: wsIds })}
    GROUP BY fs."courseId", c."name", c."code", c."kind"
    ORDER BY total_minutes DESC;
  `);

  return rows;
}

export function isTaskAccessibleForBreakdown(
  task: { workspaceId: string | null; createdById: string },
  userId: string,
  allowedWorkspaceIds: string[]
): boolean {
  if (task.workspaceId === null) {
    return task.createdById === userId;
  }
  return allowedWorkspaceIds.includes(task.workspaceId);
}

/**
 * Distribusi fokus per Task (mencakup tugas pribadi `workspaceId = null` dan tugas ruang).
 * Aturan: Hanya dikembalikan jika jumlah distinct task yang dikerjakan >= 10.
 * Menghindari penarikan kesimpulan statistik dari sampel kecil.
 */
export async function getTaskBreakdownIfSufficient(
  userId: string,
  startDateKey: string,
  endDateKey: string,
  allowedWorkspaceIds?: string[]
): Promise<{ sufficientData: boolean; tasks: TaskBreakdownRow[]; totalTasksCount: number }> {
  let wsIds = allowedWorkspaceIds;
  if (!wsIds) {
    const memberships = await prisma.workspaceMember.findMany({
      where: {
        profileId: userId,
        workspace: { deletedAt: null },
      },
      select: { workspaceId: true },
    });
    wsIds = memberships.map((m) => m.workspaceId);
  }

  const workspaceScopeSql =
    wsIds.length > 0
      ? Prisma.sql`((t."workspaceId" IS NULL AND t."createdById" = ${userId}) OR t."workspaceId" IN (${Prisma.join(wsIds)}))`
      : Prisma.sql`(t."workspaceId" IS NULL AND t."createdById" = ${userId})`;

  const rows = await prisma.$queryRaw<TaskBreakdownRow[]>(Prisma.sql`
    SELECT
      fs."taskId" AS task_id,
      t."title" AS task_title,
      c."name" AS course_name,
      t."status"::text AS task_status,
      ROUND(COALESCE(SUM(fs."accumulatedSec"), 0) / 60.0)::integer AS total_minutes,
      COUNT(fs.id)::integer AS session_count
    FROM "focus_sessions" fs
    JOIN "tasks" t ON fs."taskId" = t.id
    LEFT JOIN "courses" c ON t."courseId" = c.id
    WHERE fs."userId" = ${userId}
      AND fs."taskId" IS NOT NULL
      AND t."deletedAt" IS NULL
      AND ${workspaceScopeSql}
      AND (fs."status" = 'COMPLETED' OR (fs."status" = 'STOPPED_EARLY' AND fs."accumulatedSec" > 0))
      AND ${wibLocal('fs."startedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('fs."startedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp
    GROUP BY fs."taskId", t."title", c."name", t."status"
    ORDER BY total_minutes DESC;
  `);

  const distinctCount = rows.length;
  if (distinctCount < 10) {
    return {
      sufficientData: false,
      tasks: [],
      totalTasksCount: distinctCount,
    };
  }

  return {
    sufficientData: true,
    tasks: rows,
    totalTasksCount: distinctCount,
  };
}

/**
 * Statistik Sesi: Total Dimulai vs Selesai dan Rasio.
 */
export async function getSessionCompletionRatio(
  userId: string,
  startDateKey: string,
  endDateKey: string
): Promise<{ startedCount: number; completedCount: number; stoppedEarlyCount: number; completionRatio: number }> {
  const counts = await prisma.$queryRaw<{ status: string; count: number }[]>(Prisma.sql`
    SELECT
      "status"::text,
      COUNT(*)::integer AS count
    FROM "focus_sessions"
    WHERE "userId" = ${userId}
      AND "status" != 'CANCELLED'
      AND "mode" = 'FOCUS'
      AND ${wibLocal('"startedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('"startedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp
    GROUP BY "status";
  `);

  let completedCount = 0;
  let stoppedEarlyCount = 0;

  for (const c of counts) {
    const n = Number(c.count) || 0;
    if (c.status === "COMPLETED") completedCount += n;
    if (c.status === "STOPPED_EARLY") stoppedEarlyCount += n;
  }

  const totalRelevant = completedCount + stoppedEarlyCount;
  const completionRatio = totalRelevant > 0 ? Math.round((completedCount / totalRelevant) * 100) : 100;

  return {
    startedCount: totalRelevant,
    completedCount,
    stoppedEarlyCount,
    completionRatio,
  };
}

/**
 * Mengambil tanggal sesi pertama user untuk mengetahui hari ke berapa sejak mulai belajar.
 */
export async function getFirstSessionDate(userId: string): Promise<Date | null> {
  const row = await prisma.focusSession.findFirst({
    where: {
      userId,
      status: { not: "CANCELLED" },
    },
    orderBy: { startedAt: "asc" },
    select: { startedAt: true },
  });
  return row ? row.startedAt : null;
}

/**
 * Mengambil total menit per periode 7 hari bergulir (rolling 7-day windows)
 * yang berakhir hari ini (WIB), agar perbandingan tren tetap adil di hari apa pun
 * (tidak membandingkan Senin yang baru 1 hari dengan minggu penuh sebelumnya).
 * bucket_index 0 = [hari ini - 6 .. hari ini], bucket_index 1 = [hari ini - 13 .. hari ini - 7], dst.
 */
export async function getWeeklyTrendRecords(
  userId: string
): Promise<{
  thisWeekMinutes: number;
  pastWeeksMinutes: number[];
  availableWeeksCount: number;
  weeklyRows: { weekStart: string; totalMinutes: number }[];
}> {
  const rows = await prisma.$queryRaw<
    { bucket_index: number; bucket_start: string; total_minutes: number }[]
  >(Prisma.sql`
    WITH bucketed AS (
      SELECT
        FLOOR(((NOW() AT TIME ZONE 'Asia/Jakarta')::date - (${wibLocal('"startedAt"')})::date) / 7.0)::integer AS bucket_index,
        "accumulatedSec"
      FROM "focus_sessions"
      WHERE "userId" = ${userId}
        AND ("status" = 'COMPLETED' OR ("status" = 'STOPPED_EARLY' AND "accumulatedSec" > 0))
        AND ((NOW() AT TIME ZONE 'Asia/Jakarta')::date - (${wibLocal('"startedAt"')})::date) >= 0
        AND ((NOW() AT TIME ZONE 'Asia/Jakarta')::date - (${wibLocal('"startedAt"')})::date) < 56
    )
    SELECT
      bucket_index,
      to_char(((NOW() AT TIME ZONE 'Asia/Jakarta')::date - ((bucket_index * 7) + 6)), 'YYYY-MM-DD') AS bucket_start,
      ROUND(COALESCE(SUM("accumulatedSec"), 0) / 60.0)::integer AS total_minutes
    FROM bucketed
    GROUP BY bucket_index
    ORDER BY bucket_index ASC;
  `);

  if (rows.length === 0) {
    return {
      thisWeekMinutes: 0,
      pastWeeksMinutes: [],
      availableWeeksCount: 0,
      weeklyRows: [],
    };
  }

  const bucketMap = new Map<number, { weekStart: string; totalMinutes: number }>();
  let maxBucket = 0;
  for (const r of rows) {
    const idx = Number(r.bucket_index);
    if (!Number.isFinite(idx) || idx < 0 || idx >= 8) continue;
    if (idx > maxBucket) maxBucket = idx;
    bucketMap.set(idx, {
      weekStart: r.bucket_start,
      totalMinutes: Number(r.total_minutes) || 0,
    });
  }

  const thisWeekMinutes = bucketMap.get(0)?.totalMinutes ?? 0;
  const pastWeeksMinutes: number[] = [];
  const pastLimit = Math.min(3, maxBucket);
  for (let i = 1; i <= pastLimit; i++) {
    pastWeeksMinutes.push(bucketMap.get(i)?.totalMinutes ?? 0);
  }

  const weeklyRows: { weekStart: string; totalMinutes: number }[] = [];
  const rowsLimit = Math.min(5, maxBucket);
  for (let i = 0; i <= rowsLimit; i++) {
    const entry = bucketMap.get(i);
    if (entry) {
      weeklyRows.push(entry);
    }
  }

  return {
    thisWeekMinutes,
    pastWeeksMinutes,
    availableWeeksCount: maxBucket + 1,
    weeklyRows,
  };
}

interface RawBreathingRow {
  pattern_key: string;
  cycles: number;
  duration_sec: number;
  mood_before: string | null;
  mood_after: string | null;
}

/**
 * Mengambil ringkasan sesi Box Breathing dalam rentang tanggal WIB tertentu.
 */
export async function getBreathingAnalyticsSummary(
  userId: string,
  startDateKey: string,
  endDateKey: string
): Promise<BreathingSummaryDto> {
  try {
    const rows = await prisma.$queryRaw<RawBreathingRow[]>(Prisma.sql`
      SELECT
        "patternKey" AS pattern_key,
        "cycles",
        "durationSec" AS duration_sec,
        "moodBefore" AS mood_before,
        "moodAfter" AS mood_after
      FROM "breathing_sessions"
      WHERE "userId" = ${userId}
        AND ${wibLocal('"completedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
        AND ${wibLocal('"completedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp
      ORDER BY "completedAt" DESC;
    `);

    return summarizeBreathingSessions(
      rows.map((r) => ({
        patternKey: r.pattern_key,
        cycles: Number(r.cycles) || 0,
        durationSec: Number(r.duration_sec) || 0,
        moodBefore: r.mood_before,
        moodAfter: r.mood_after,
      }))
    );
  } catch (err: unknown) {
    const e = err as { code?: string; meta?: { code?: string } };
    if (e?.code === "P2021" || e?.code === "P2022" || e?.meta?.code === "42P01") {
      return summarizeBreathingSessions([]);
    }
    throw err;
  }
}
