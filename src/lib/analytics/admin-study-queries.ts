import { Prisma, StudyShareMode, WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { LIMITS } from "@/lib/limits";
import { wibLocal } from "@/lib/analytics/study-queries";
import {
  formatWib,
  offsetDateKey,
  parseWibLocal,
  wibDayKey,
} from "@/lib/datetime";
import {
  AdminStudyPeriod,
  CohortPrivacyPolicyStatus,
  WorkspaceActivityTrendPoint,
  WorkspaceMemberStudySummaryListResponse,
  WorkspaceMemberStudySummaryRow,
  WorkspaceStudyOverviewKpis,
} from "@/types/admin-study-analytics";

export function evaluateCohortPrivacyPolicy(params: {
  sharedMembersCount: number;
  minCohortSize?: number;
  demoOverride?: boolean;
}): CohortPrivacyPolicyStatus {
  const cohortThreshold = params.minCohortSize ?? LIMITS.COHORT_K_ANONYMITY_MIN;
  const isCohortSufficient = params.sharedMembersCount >= cohortThreshold;
  const demoAllowed = Boolean(params.demoOverride);
  const canDisplayCohortAggregates = isCohortSufficient || demoAllowed;
  return {
    cohortThreshold,
    isCohortSufficient,
    canDisplayCohortAggregates,
    isDemoRelaxed: !isCohortSufficient && demoAllowed,
  };
}

function calculatePercentDelta(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Mengambil batas rentang tanggal (WIB) berdasarkan period identifier.
 */
export function getAdminPeriodDates(
  filter: AdminStudyPeriod,
  customTodayKey?: string
): {
  currentStartKey: string;
  currentEndKey: string;
  prevStartKey: string;
  prevEndKey: string;
  daysCount: number;
} {
  const todayKey = customTodayKey || wibDayKey(new Date());
  let currentStartKey: string;
  const currentEndKey: string = todayKey;
  let prevStartKey: string;
  let prevEndKey: string;
  let daysCount: number;

  if (filter === "7d") {
    daysCount = 7;
    currentStartKey = offsetDateKey(todayKey, -6);
    prevEndKey = offsetDateKey(todayKey, -7);
    prevStartKey = offsetDateKey(todayKey, -13);
  } else if (filter === "14d") {
    daysCount = 14;
    currentStartKey = offsetDateKey(todayKey, -13);
    prevEndKey = offsetDateKey(todayKey, -14);
    prevStartKey = offsetDateKey(todayKey, -27);
  } else if (filter === "30d") {
    daysCount = 30;
    currentStartKey = offsetDateKey(todayKey, -29);
    prevEndKey = offsetDateKey(todayKey, -30);
    prevStartKey = offsetDateKey(todayKey, -59);
  } else if (filter === "90d") {
    daysCount = 90;
    currentStartKey = offsetDateKey(todayKey, -89);
    prevEndKey = offsetDateKey(todayKey, -90);
    prevStartKey = offsetDateKey(todayKey, -179);
  } else {
    daysCount = 365;
    currentStartKey = offsetDateKey(todayKey, -364);
    prevEndKey = offsetDateKey(todayKey, -365);
    prevStartKey = offsetDateKey(todayKey, -729);
  }

  return { currentStartKey, currentEndKey, prevStartKey, prevEndKey, daysCount };
}

export interface PrivacyStudySessionInput {
  userId: string;
  workspaceId: string | null;
  status: string;
  accumulatedSec: number;
  note?: string | null;
}

export interface PrivacyWorkspaceMemberInput {
  profileId: string;
  name: string | null;
  avatarUrl: string | null;
  role: WorkspaceRole;
  studyShareMode: StudyShareMode;
}

/**
 * Pure privacy enforcement helper for 2-level StudyShareMode:
 * - Anggota dengan mode `HIDDEN` tidak pernah menyumbangkan total menit atau jumlah sesi.
 * - Anggota dengan mode `SHARED` HANYA mengagregasikan total menit dan jumlah sesi selesai
 *   milik `workspaceId` terkait (sesi ruang lain / personal `null` selalu dikecualikan).
 * - Tidak pernah mengekspos rincian jam per jam maupun `FocusSession.note`.
 */
export function aggregateSharedWorkspaceStudyRows(params: {
  workspaceId: string;
  members: PrivacyWorkspaceMemberInput[];
  sessions: PrivacyStudySessionInput[];
}): {
  rows: WorkspaceMemberStudySummaryRow[];
  totalStudyMinutes: number;
  totalCompletedSessions: number;
  sharedCount: number;
  hiddenCount: number;
} {
  const sharedMemberIds = new Set(
    params.members
      .filter((m) => m.studyShareMode === StudyShareMode.SHARED)
      .map((m) => m.profileId)
  );

  const statsByUser = new Map<string, { totalSec: number; completedCount: number }>();

  for (const s of params.sessions) {
    if (s.workspaceId !== params.workspaceId) continue;
    if (!sharedMemberIds.has(s.userId)) continue;
    if (
      s.status !== "COMPLETED" &&
      !(s.status === "STOPPED_EARLY" && s.accumulatedSec > 0)
    ) {
      continue;
    }

    const current = statsByUser.get(s.userId) ?? { totalSec: 0, completedCount: 0 };
    current.totalSec += Math.max(0, s.accumulatedSec);
    if (s.status === "COMPLETED") {
      current.completedCount += 1;
    }
    statsByUser.set(s.userId, current);
  }

  let totalStudyMinutes = 0;
  let totalCompletedSessions = 0;
  let sharedCount = 0;
  let hiddenCount = 0;

  const rows: WorkspaceMemberStudySummaryRow[] = params.members.map((m) => {
    if (m.studyShareMode !== StudyShareMode.SHARED) {
      hiddenCount += 1;
      return {
        profileId: m.profileId,
        name: m.name?.trim() || "Anggota",
        avatarUrl: m.avatarUrl,
        role: m.role,
        studyShareMode: StudyShareMode.HIDDEN,
        totalStudyMinutes: null,
        completedSessionsCount: null,
      };
    }

    sharedCount += 1;
    const agg = statsByUser.get(m.profileId) ?? { totalSec: 0, completedCount: 0 };
    const minutes = Math.round(agg.totalSec / 60);
    totalStudyMinutes += minutes;
    totalCompletedSessions += agg.completedCount;

    return {
      profileId: m.profileId,
      name: m.name?.trim() || "Anggota",
      avatarUrl: m.avatarUrl,
      role: m.role,
      studyShareMode: StudyShareMode.SHARED,
      totalStudyMinutes: minutes,
      completedSessionsCount: agg.completedCount,
    };
  });

  return {
    rows,
    totalStudyMinutes,
    totalCompletedSessions,
    sharedCount,
    hiddenCount,
  };
}

/**
 * 1. Overview KPIs untuk satu workspace:
 * Hanya mengagregasikan total menit & jumlah sesi dari anggota `studyShareMode = SHARED`
 * pada `FocusSession.workspaceId === workspaceId`.
 */
export async function getWorkspaceStudyOverviewKpis(
  workspaceId: string,
  startDateKey: string,
  endDateKey: string,
  prevStartKey: string,
  prevEndKey: string
): Promise<WorkspaceStudyOverviewKpis> {
  const [totalMembers, sharedMembersCount] = await Promise.all([
    prisma.workspaceMember.count({ where: { workspaceId } }),
    prisma.workspaceMember.count({
      where: { workspaceId, studyShareMode: StudyShareMode.SHARED },
    }),
  ]);

  const hiddenMembersCount = Math.max(0, totalMembers - sharedMembersCount);
  const shareParticipationRate =
    totalMembers > 0 ? Math.round((sharedMembersCount / totalMembers) * 100) : 0;

  const cohortPrivacy = evaluateCohortPrivacyPolicy({
    sharedMembersCount,
    minCohortSize: LIMITS.COHORT_K_ANONYMITY_MIN,
    demoOverride: LIMITS.ENABLE_DEMO_OVERRIDE,
  });

  if (!cohortPrivacy.canDisplayCohortAggregates) {
    return {
      workspaceId,
      totalMembers,
      sharedMembersCount,
      hiddenMembersCount,
      activeSharedUsers: 0,
      totalCompletedSessions: 0,
      totalStudyMinutes: 0,
      avgMinutesPerSharedUser: 0,
      shareParticipationRate,
      cohortPrivacy,
      prevPeriod: {
        activeSharedUsers: 0,
        totalCompletedSessions: 0,
        totalStudyMinutes: 0,
        avgMinutesPerSharedUser: 0,
      },
      deltas: {
        activeUsersPercent: null,
        completedSessionsPercent: null,
        studyMinutesPercent: null,
        avgMinutesPercent: null,
      },
    };
  }

  const currentPeriodRows = await prisma.$queryRaw<
    {
      active_users: number;
      completed_sessions: number;
      total_minutes: number;
    }[]
  >(Prisma.sql`
    SELECT
      COUNT(DISTINCT fs."userId") FILTER (WHERE fs."accumulatedSec" > 0)::integer AS active_users,
      COUNT(fs.id) FILTER (WHERE fs."status" = 'COMPLETED')::integer AS completed_sessions,
      ROUND(COALESCE(SUM(fs."accumulatedSec") FILTER (WHERE fs."status" = 'COMPLETED' OR (fs."status" = 'STOPPED_EARLY' AND fs."accumulatedSec" > 0)), 0) / 60.0)::integer AS total_minutes
    FROM "focus_sessions" fs
    INNER JOIN "workspace_members" wm
      ON wm."profileId" = fs."userId"
      AND wm."workspaceId" = ${workspaceId}
      AND wm."studyShareMode" = 'SHARED'
    WHERE fs."workspaceId" = ${workspaceId}
      AND fs."status" != 'CANCELLED'
      AND ${wibLocal('fs."startedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('fs."startedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp;
  `);

  const activeSharedUsers = Number(currentPeriodRows[0]?.active_users) || 0;
  const totalCompletedSessions =
    Number(currentPeriodRows[0]?.completed_sessions) || 0;
  const totalStudyMinutes = Number(currentPeriodRows[0]?.total_minutes) || 0;
  const avgMinutesPerSharedUser =
    activeSharedUsers > 0
      ? Math.round(totalStudyMinutes / activeSharedUsers)
      : 0;

  const prevPeriodRows = await prisma.$queryRaw<
    {
      active_users: number;
      completed_sessions: number;
      total_minutes: number;
    }[]
  >(Prisma.sql`
    SELECT
      COUNT(DISTINCT fs."userId") FILTER (WHERE fs."accumulatedSec" > 0)::integer AS active_users,
      COUNT(fs.id) FILTER (WHERE fs."status" = 'COMPLETED')::integer AS completed_sessions,
      ROUND(COALESCE(SUM(fs."accumulatedSec") FILTER (WHERE fs."status" = 'COMPLETED' OR (fs."status" = 'STOPPED_EARLY' AND fs."accumulatedSec" > 0)), 0) / 60.0)::integer AS total_minutes
    FROM "focus_sessions" fs
    INNER JOIN "workspace_members" wm
      ON wm."profileId" = fs."userId"
      AND wm."workspaceId" = ${workspaceId}
      AND wm."studyShareMode" = 'SHARED'
    WHERE fs."workspaceId" = ${workspaceId}
      AND fs."status" != 'CANCELLED'
      AND ${wibLocal('fs."startedAt"')} >= (${prevStartKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('fs."startedAt"')} <= (${prevEndKey} || ' 23:59:59.999')::timestamp;
  `);

  const prevActiveUsers = Number(prevPeriodRows[0]?.active_users) || 0;
  const prevCompletedSessions = Number(prevPeriodRows[0]?.completed_sessions) || 0;
  const prevTotalMinutes = Number(prevPeriodRows[0]?.total_minutes) || 0;
  const prevAvgMinutes =
    prevActiveUsers > 0 ? Math.round(prevTotalMinutes / prevActiveUsers) : 0;

  return {
    workspaceId,
    totalMembers,
    sharedMembersCount,
    hiddenMembersCount,
    activeSharedUsers,
    totalCompletedSessions,
    totalStudyMinutes,
    avgMinutesPerSharedUser,
    shareParticipationRate,
    cohortPrivacy,
    prevPeriod: {
      activeSharedUsers: prevActiveUsers,
      totalCompletedSessions: prevCompletedSessions,
      totalStudyMinutes: prevTotalMinutes,
      avgMinutesPerSharedUser: prevAvgMinutes,
    },
    deltas: {
      activeUsersPercent: calculatePercentDelta(activeSharedUsers, prevActiveUsers),
      completedSessionsPercent: calculatePercentDelta(
        totalCompletedSessions,
        prevCompletedSessions
      ),
      studyMinutesPercent: calculatePercentDelta(
        totalStudyMinutes,
        prevTotalMinutes
      ),
      avgMinutesPercent: calculatePercentDelta(
        avgMinutesPerSharedUser,
        prevAvgMinutes
      ),
    },
  };
}

/**
 * 2. Activity Trends per hari (agregat ruang terkait saja, tanpa detail jam per jam atau catatan):
 */
export async function getWorkspaceActivityTrends(
  workspaceId: string,
  startDateKey: string,
  endDateKey: string,
  prevStartKey?: string,
  prevEndKey?: string
): Promise<WorkspaceActivityTrendPoint[]> {
  const sharedMembersCount = await prisma.workspaceMember.count({
    where: { workspaceId, studyShareMode: StudyShareMode.SHARED },
  });
  const cohortPrivacy = evaluateCohortPrivacyPolicy({
    sharedMembersCount,
    minCohortSize: LIMITS.COHORT_K_ANONYMITY_MIN,
    demoOverride: LIMITS.ENABLE_DEMO_OVERRIDE,
  });
  if (!cohortPrivacy.canDisplayCohortAggregates) {
    return [];
  }

  const currentRows = await prisma.$queryRaw<
    {
      day_key: string;
      total_minutes: number;
      completed_sessions: number;
    }[]
  >(Prisma.sql`
    SELECT
      to_char(${wibLocal('fs."startedAt"')}, 'YYYY-MM-DD') AS day_key,
      ROUND(COALESCE(SUM(fs."accumulatedSec") FILTER (WHERE fs."status" = 'COMPLETED' OR (fs."status" = 'STOPPED_EARLY' AND fs."accumulatedSec" > 0)), 0) / 60.0)::integer AS total_minutes,
      COUNT(fs.id) FILTER (WHERE fs."status" = 'COMPLETED')::integer AS completed_sessions
    FROM "focus_sessions" fs
    INNER JOIN "workspace_members" wm
      ON wm."profileId" = fs."userId"
      AND wm."workspaceId" = ${workspaceId}
      AND wm."studyShareMode" = 'SHARED'
    WHERE fs."workspaceId" = ${workspaceId}
      AND fs."status" != 'CANCELLED'
      AND ${wibLocal('fs."startedAt"')} >= (${startDateKey} || ' 00:00:00')::timestamp
      AND ${wibLocal('fs."startedAt"')} <= (${endDateKey} || ' 23:59:59.999')::timestamp
    GROUP BY day_key
    ORDER BY day_key ASC;
  `);

  const currentMap = new Map(currentRows.map((r) => [r.day_key, r]));

  const prevRows =
    prevStartKey && prevEndKey
      ? await prisma.$queryRaw<
          {
            day_key: string;
            total_minutes: number;
            completed_sessions: number;
          }[]
        >(Prisma.sql`
          SELECT
            to_char(${wibLocal('fs."startedAt"')}, 'YYYY-MM-DD') AS day_key,
            ROUND(COALESCE(SUM(fs."accumulatedSec") FILTER (WHERE fs."status" = 'COMPLETED' OR (fs."status" = 'STOPPED_EARLY' AND fs."accumulatedSec" > 0)), 0) / 60.0)::integer AS total_minutes,
            COUNT(fs.id) FILTER (WHERE fs."status" = 'COMPLETED')::integer AS completed_sessions
          FROM "focus_sessions" fs
          INNER JOIN "workspace_members" wm
            ON wm."profileId" = fs."userId"
            AND wm."workspaceId" = ${workspaceId}
            AND wm."studyShareMode" = 'SHARED'
          WHERE fs."workspaceId" = ${workspaceId}
            AND fs."status" != 'CANCELLED'
            AND ${wibLocal('fs."startedAt"')} >= (${prevStartKey} || ' 00:00:00')::timestamp
            AND ${wibLocal('fs."startedAt"')} <= (${prevEndKey} || ' 23:59:59.999')::timestamp
          GROUP BY day_key
          ORDER BY day_key ASC;
        `)
      : [];

  const prevMap = new Map(prevRows.map((r) => [r.day_key, r]));
  const result: WorkspaceActivityTrendPoint[] = [];

  let cursorKey = startDateKey;
  let prevCursorKey = prevStartKey;

  while (cursorKey <= endDateKey) {
    const cur = currentMap.get(cursorKey);
    const prev = prevCursorKey ? prevMap.get(prevCursorKey) : undefined;
    const dObj = parseWibLocal(`${cursorKey}T00:00:00`) ?? new Date(cursorKey);

    result.push({
      dateKey: cursorKey,
      label: formatWib(dObj, "date-short"),
      totalMinutes: Number(cur?.total_minutes) || 0,
      completedSessions: Number(cur?.completed_sessions) || 0,
      ...(prevCursorKey
        ? {
            previousDateKey: prevCursorKey,
            previousMinutes: Number(prev?.total_minutes) || 0,
            previousSessions: Number(prev?.completed_sessions) || 0,
          }
        : {}),
    });

    cursorKey = offsetDateKey(cursorKey, 1);
    if (prevCursorKey) {
      prevCursorKey = offsetDateKey(prevCursorKey, 1);
    }
  }

  return result;
}

/**
 * 3. Ringkasan Studi Anggota per Workspace:
 * - Anggota `HIDDEN` tidak menampilkan angka menit/sesi (dikembalikan sebagai `null`).
 * - Anggota `SHARED` hanya menampilkan agregat `totalStudyMinutes` & `completedSessionsCount`
 *   pada `workspaceId` ini dalam rentang periode terpilih.
 */
export async function getWorkspaceMemberStudySummaryList(params: {
  workspaceId: string;
  page: number;
  pageSize: number;
  search?: string;
  sortBy?: "duration" | "sessions" | "name";
  sortOrder?: "asc" | "desc";
  startDateKey: string;
  endDateKey: string;
}): Promise<WorkspaceMemberStudySummaryListResponse> {
  const { workspaceId } = params;
  const searchTerm = params.search?.trim().toLowerCase() ?? "";

  const memberRecords = await prisma.workspaceMember.findMany({
    where: {
      workspaceId,
      profile: {
        isActive: true,
        deletedAt: null,
        ...(searchTerm
          ? { name: { contains: searchTerm, mode: "insensitive" } }
          : {}),
      },
    },
    select: {
      profileId: true,
      role: true,
      studyShareMode: true,
      profile: {
        select: {
          name: true,
          avatarUrl: true,
        },
      },
    },
  });

  let sharedCount = 0;
  let hiddenCount = 0;

  // Privasi k-anonymity: daftar anggota TIDAK pernah mengembalikan menit/sesi per individu.
  const allRows: WorkspaceMemberStudySummaryRow[] = memberRecords.map((m) => {
    const isShared = m.studyShareMode === StudyShareMode.SHARED;
    if (isShared) {
      sharedCount += 1;
    } else {
      hiddenCount += 1;
    }
    return {
      profileId: m.profileId,
      name: m.profile.name?.trim() || "Anggota",
      avatarUrl: m.profile.avatarUrl,
      role: m.role,
      studyShareMode: m.studyShareMode,
      totalStudyMinutes: null,
      completedSessionsCount: null,
    };
  });

  const sortOrder = params.sortOrder === "asc" ? 1 : -1;
  allRows.sort((a, b) => {
    if (params.sortBy === "name") {
      return a.name.localeCompare(b.name) * sortOrder;
    }
    const aHidden = a.studyShareMode !== StudyShareMode.SHARED;
    const bHidden = b.studyShareMode !== StudyShareMode.SHARED;
    if (aHidden !== bHidden) return aHidden ? 1 : -1;
    if (params.sortBy === "sessions") {
      return (
        ((a.completedSessionsCount ?? -1) - (b.completedSessionsCount ?? -1)) *
        sortOrder
      );
    }
    return ((a.totalStudyMinutes ?? -1) - (b.totalStudyMinutes ?? -1)) * sortOrder;
  });

  const safePageSize = Math.min(50, Math.max(5, params.pageSize || 10));
  const totalCount = allRows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const safePage = Math.min(Math.max(1, params.page || 1), totalPages);
  const start = (safePage - 1) * safePageSize;

  return {
    members: allRows.slice(start, start + safePageSize),
    totalCount,
    sharedCount,
    hiddenCount,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
}
