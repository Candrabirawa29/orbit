import type { MaterialProvider, MaterialType, WorkspaceType } from "@prisma/client";
import {
  splitActiveAndArchivedWorkspaces,
  workspaceHasModule,
} from "@/lib/workspace-modules";

export type MaterialsHubScope = "all" | "personal" | "archived" | string;

export interface MaterialsSwitcherWorkspaceInput {
  id: string;
  slug: string;
  name: string;
  type: WorkspaceType;
  enabledModules?: unknown;
  archivedAt?: Date | string | null;
  archivedByMemberAt?: Date | string | null;
}

export interface MaterialsSwitcherWorkspace {
  id: string;
  slug: string;
  name: string;
  type: WorkspaceType;
  hasSchedule: boolean;
  hasMaterials: boolean;
  archived: boolean;
}

export interface HubScheduleItem {
  id: string;
  courseId: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  room: string | null;
  workspaceId: string;
  workspaceSlug: string;
  workspaceName: string;
  course: {
    id: string;
    name: string;
    code: string | null;
    lecturer: string | null;
  };
}

export interface HubCourseItem {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  lecturer: string | null;
  termLabel: string | null;
  kind: "REGULAR" | "EXTRA";
  scope: "WORKSPACE" | "PRIVATE";
  archivedAt: string | null;
  workspaceId: string | null;
  workspaceSlug: string | null;
  workspaceName: string | null;
  workspaceArchived: boolean;
  materialCount: number;
  taskCount: number;
}

export interface HubPersonalMaterialItem {
  id: string;
  title: string;
  description: string | null;
  materialType: MaterialType;
  provider: MaterialProvider;
  fileUrl: string | null;
  fileName: string | null;
  fileSize: number | null;
  externalUrl: string | null;
  createdAt: string;
  courseId: string | null;
  courseName: string | null;
  courseCode: string | null;
  courseWorkspaceId: string | null;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  totalPages: number;
  totalCount: number;
}

/**
 * Memisahkan ruang belajar pengguna (aktif & arsip) beserta status modul jadwal/materi
 * untuk switcher dinamis di halaman Jadwal & Materi pribadi maupun ruang spesifik.
 */
export function buildMaterialsSwitcherWorkspaces(
  workspaces: readonly MaterialsSwitcherWorkspaceInput[]
): {
  active: MaterialsSwitcherWorkspace[];
  archived: MaterialsSwitcherWorkspace[];
} {
  const { active, archived } = splitActiveAndArchivedWorkspaces(workspaces);

  const mapItem = (
    ws: MaterialsSwitcherWorkspaceInput,
    isArchived: boolean
  ): MaterialsSwitcherWorkspace => ({
    id: ws.id,
    slug: ws.slug,
    name: ws.name,
    type: ws.type,
    hasSchedule: workspaceHasModule(ws.type, "schedule", ws.enabledModules),
    hasMaterials: workspaceHasModule(ws.type, "materials", ws.enabledModules),
    archived: isArchived,
  });

  return {
    active: active.map((ws) => mapItem(ws, false)),
    archived: archived.map((ws) => mapItem(ws, true)),
  };
}

/**
 * Menyaring daftar jadwal mingguan lintas ruang berdasarkan scope aktif.
 */
export function filterHubSchedules(
  schedules: readonly HubScheduleItem[],
  scope: MaterialsHubScope
): HubScheduleItem[] {
  if (scope === "personal" || scope === "archived") {
    return [];
  }
  if (scope === "all") {
    return [...schedules];
  }
  return schedules.filter((s) => s.workspaceId === scope);
}

/**
 * Menyaring mata kuliah / topik belajar berdasarkan scope dan kata kunci pencarian.
 */
export function filterHubCourses(
  courses: readonly HubCourseItem[],
  scope: MaterialsHubScope,
  query: string = ""
): HubCourseItem[] {
  const byScope = courses.filter((c) => {
    const isArchived = Boolean(c.archivedAt) || c.workspaceArchived;
    if (scope === "archived") return isArchived;
    if (scope === "all") return !isArchived;
    if (scope === "personal") {
      return !c.archivedAt && (c.workspaceId === null || c.scope === "PRIVATE");
    }
    return !isArchived && c.workspaceId === scope;
  });

  const q = query.trim().toLowerCase();
  if (!q) return byScope;

  return byScope.filter((c) => {
    return (
      c.name.toLowerCase().includes(q) ||
      (c.code?.toLowerCase().includes(q) ?? false) ||
      (c.lecturer?.toLowerCase().includes(q) ?? false) ||
      (c.termLabel?.toLowerCase().includes(q) ?? false) ||
      (c.workspaceName?.toLowerCase().includes(q) ?? false)
    );
  });
}

/**
 * Menyaring materi pribadi berdasarkan scope, topik terpilih, dan kata kunci pencarian.
 */
export function filterHubPersonalMaterials(
  materials: readonly HubPersonalMaterialItem[],
  scope: MaterialsHubScope,
  topicCourseId: string | null = null,
  query: string = ""
): HubPersonalMaterialItem[] {
  if (scope === "archived") {
    return [];
  }

  let list =
    scope !== "all" && scope !== "personal"
      ? materials.filter((m) => m.courseWorkspaceId === scope)
      : [...materials];

  if (topicCourseId) {
    list = list.filter((m) => m.courseId === topicCourseId);
  }

  const q = query.trim().toLowerCase();
  if (!q) return list;

  return list.filter((m) => {
    return (
      m.title.toLowerCase().includes(q) ||
      (m.description?.toLowerCase().includes(q) ?? false) ||
      (m.fileName?.toLowerCase().includes(q) ?? false) ||
      (m.courseName?.toLowerCase().includes(q) ?? false)
    );
  });
}

/**
 * Paginasi array murni dengan clamping nomor halaman agar selalu valid.
 */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number
): PaginatedResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page || 1)), totalPages);
  const start = (safePage - 1) * safePageSize;

  return {
    items: items.slice(start, start + safePageSize),
    page: safePage,
    totalPages,
    totalCount,
  };
}
