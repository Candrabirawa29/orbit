import { WorkspaceRole, WorkspaceType } from "@prisma/client";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";

export type WorkspaceModuleKey =
  | "schedule"
  | "materials"
  | "tasks"
  | "announcements"
  | "knowledge"
  | "goalCheckIns";

export type WorkspaceNavItemKey =
  | "home"
  | "schedule"
  | "materials"
  | "tasks"
  | "announcements"
  | "knowledge"
  | "settings";

export interface WorkspaceNavItem {
  key: WorkspaceNavItemKey;
  href: string;
  label: string;
  exact?: boolean;
}

export interface WorkspaceTypePreset {
  type: WorkspaceType;
  modules: readonly WorkspaceModuleKey[];
  navOrder: readonly Exclude<WorkspaceNavItemKey, "settings">[];
  scheduleLabel: string | null;
  summary: string;
  showTodayScheduleOnPersonalHome: boolean;
}

export const WORKSPACE_TYPE_PRESETS: Record<WorkspaceType, WorkspaceTypePreset> = {
  [WorkspaceType.CLASS]: {
    type: WorkspaceType.CLASS,
    modules: ["schedule", "materials", "tasks", "announcements", "knowledge"],
    navOrder: ["home", "schedule", "materials", "tasks", "announcements", "knowledge"],
    scheduleLabel: "Jadwal Kelas",
    summary:
      "Jadwal mingguan terhubung ke Beranda, Mata Kuliah + Arsip Semester, PJ Matkul, Tugas & Pengumuman.",
    showTodayScheduleOnPersonalHome: true,
  },
  [WorkspaceType.STUDY_GROUP]: {
    type: WorkspaceType.STUDY_GROUP,
    modules: ["tasks", "materials", "knowledge", "announcements", "goalCheckIns"],
    navOrder: ["home", "tasks", "materials", "knowledge", "announcements"],
    scheduleLabel: null,
    summary:
      "Target mingguan opt-in, Tugas/Kanban tim, Topik referensi & Knowledge bersama (tanpa jadwal kelas).",
    showTodayScheduleOnPersonalHome: false,
  },
  [WorkspaceType.DORM]: {
    type: WorkspaceType.DORM,
    modules: ["schedule", "materials", "announcements", "knowledge", "tasks", "goalCheckIns"],
    navOrder: ["home", "schedule", "materials", "announcements", "knowledge", "tasks"],
    scheduleLabel: "Jadwal Kajian",
    summary:
      "Jadwal kajian rutin, Modul & Pustaka, Pengumuman pembinaan, Target mingguan & Tugas.",
    showTodayScheduleOnPersonalHome: true,
  },
  [WorkspaceType.COMMUNITY]: {
    type: WorkspaceType.COMMUNITY,
    modules: ["announcements", "materials", "knowledge", "tasks", "goalCheckIns"],
    navOrder: ["home", "announcements", "materials", "knowledge", "tasks"],
    scheduleLabel: null,
    summary:
      "Pengumuman komunitas, Pustaka Modul & Referensi, Knowledge kolaboratif, Target & Tugas.",
    showTodayScheduleOnPersonalHome: false,
  },
  [WorkspaceType.OTHER]: {
    type: WorkspaceType.OTHER,
    modules: ["tasks", "materials", "announcements", "knowledge"],
    navOrder: ["home", "tasks", "materials", "announcements", "knowledge"],
    scheduleLabel: null,
    summary: "Ruang fleksibel dengan Tugas, Topik & Catatan, Pengumuman, dan Knowledge.",
    showTodayScheduleOnPersonalHome: false,
  },
};

export function getWorkspaceTypePreset(
  type: WorkspaceType = WorkspaceType.STUDY_GROUP
): WorkspaceTypePreset {
  return WORKSPACE_TYPE_PRESETS[type] ?? WORKSPACE_TYPE_PRESETS[WorkspaceType.STUDY_GROUP];
}

export function workspaceHasModule(
  type: WorkspaceType | undefined,
  mod: WorkspaceModuleKey
): boolean {
  return getWorkspaceTypePreset(type).modules.includes(mod);
}

export function getWorkspaceNavItems(params: {
  slug: string;
  type: WorkspaceType;
  role: WorkspaceRole;
}): WorkspaceNavItem[] {
  const { slug, type, role } = params;
  const preset = getWorkspaceTypePreset(type);
  const labels = getWorkspaceTypeLabels(type);
  const base = `/w/${slug}`;

  const itemMap: Record<Exclude<WorkspaceNavItemKey, "settings">, WorkspaceNavItem> = {
    home: { key: "home", href: base, label: "Beranda", exact: true },
    schedule: {
      key: "schedule",
      href: `${base}/schedule`,
      label: preset.scheduleLabel ?? "Jadwal",
    },
    materials: {
      key: "materials",
      href: `${base}/materials`,
      label: labels.courseLabelPlural,
    },
    tasks: { key: "tasks", href: `${base}/tasks`, label: "Tugas" },
    announcements: {
      key: "announcements",
      href: `${base}/announcements`,
      label: "Pengumuman",
    },
    knowledge: { key: "knowledge", href: `${base}/knowledge`, label: "Knowledge" },
  };

  const items: WorkspaceNavItem[] = preset.navOrder.map((key) => itemMap[key]);

  if (role === WorkspaceRole.OWNER || role === WorkspaceRole.ADMIN) {
    items.push({
      key: "settings",
      href: `${base}/manage/settings`,
      label: "Pengaturan",
    });
  }

  return items;
}

export function getWorkspaceManageTabs(slug: string): Array<{ href: string; label: string }> {
  const base = `/w/${slug}/manage`;
  return [
    { href: `${base}/settings`, label: "Umum & Arsip" },
    { href: `${base}/members`, label: "Anggota & Peran" },
    { href: `${base}/study-analytics`, label: "Analitik Ruang" },
    { href: `${base}/audit`, label: "Log Audit" },
  ];
}

export function splitActiveAndArchivedWorkspaces<
  T extends { archivedAt?: Date | string | null },
>(workspaces: readonly T[]): { active: T[]; archived: T[] } {
  const active: T[] = [];
  const archived: T[] = [];

  for (const ws of workspaces) {
    if (ws.archivedAt) {
      archived.push(ws);
    } else {
      active.push(ws);
    }
  }

  return { active, archived };
}
