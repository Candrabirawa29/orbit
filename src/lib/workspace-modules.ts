import { WorkspaceRole, WorkspaceType } from "@prisma/client";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";

export type WorkspaceModuleKey =
  | "schedule"
  | "materials"
  | "tasks"
  | "announcements"
  | "knowledge"
  | "routines"
  | "goalCheckIns";

export type WorkspaceNavItemKey =
  | "home"
  | "schedule"
  | "materials"
  | "tasks"
  | "announcements"
  | "knowledge"
  | "routines"
  | "settings";

export interface WorkspaceNavItem {
  key: WorkspaceNavItemKey;
  href: string;
  label: string;
  exact?: boolean;
}

export interface WorkspaceModuleMeta {
  key: WorkspaceModuleKey;
  label: string;
  description: string;
}

export const ALL_WORKSPACE_MODULES: readonly WorkspaceModuleMeta[] = [
  {
    key: "schedule",
    label: "Jadwal Mingguan",
    description: "Slot jadwal kuliah/kajian rutin yang bisa tampil di Jadwal Hari Ini.",
  },
  {
    key: "materials",
    label: "Mata Kuliah / Materi",
    description: "Daftar mata kuliah, topik, berkas materi, dan arsip semester.",
  },
  {
    key: "tasks",
    label: "Tugas & Kanban",
    description: "Tugas bersama, tenggat waktu, papan Kanban, dan progres anggota.",
  },
  {
    key: "announcements",
    label: "Pengumuman",
    description: "Informasi resmi dan pengumuman tersemat di ruang.",
  },
  {
    key: "knowledge",
    label: "Knowledge Ruang",
    description: "Catatan, rangkuman, dan kartu Active Recall yang dibagikan di ruang.",
  },
  {
    key: "routines",
    label: "Template Rutinitas Bersama",
    description: "Katalog template Life Systems yang bisa diadopsi seluruh anggota ruang.",
  },
  {
    key: "goalCheckIns",
    label: "Check-In Target Mingguan",
    description: "Komitmen target belajar mingguan opt-in di beranda ruang.",
  },
];

const VALID_MODULE_KEYS = new Set<WorkspaceModuleKey>(
  ALL_WORKSPACE_MODULES.map((m) => m.key)
);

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
    modules: ["schedule", "materials", "routines", "announcements", "knowledge", "tasks", "goalCheckIns"],
    navOrder: ["home", "schedule", "materials", "routines", "announcements", "knowledge", "tasks"],
    scheduleLabel: "Jadwal Kajian",
    summary:
      "Jadwal kajian rutin, Modul & Pustaka, Template Rutinitas bersama, Pengumuman, Target mingguan & Tugas.",
    showTodayScheduleOnPersonalHome: true,
  },
  [WorkspaceType.COMMUNITY]: {
    type: WorkspaceType.COMMUNITY,
    modules: ["announcements", "materials", "routines", "knowledge", "tasks", "goalCheckIns"],
    navOrder: ["home", "announcements", "materials", "routines", "knowledge", "tasks"],
    scheduleLabel: null,
    summary:
      "Pengumuman komunitas, Pustaka Modul & Referensi, Template Rutinitas bersama, Knowledge kolaboratif, Target & Tugas.",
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

export function normalizeEnabledModules(raw: unknown): WorkspaceModuleKey[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<WorkspaceModuleKey>();
  const result: WorkspaceModuleKey[] = [];
  for (const item of raw) {
    if (
      typeof item === "string" &&
      VALID_MODULE_KEYS.has(item as WorkspaceModuleKey) &&
      !seen.has(item as WorkspaceModuleKey)
    ) {
      seen.add(item as WorkspaceModuleKey);
      result.push(item as WorkspaceModuleKey);
    }
  }
  return result.length > 0 ? result : null;
}

export function resolveWorkspaceModules(
  type: WorkspaceType | undefined,
  enabledModules?: unknown
): WorkspaceModuleKey[] {
  return normalizeEnabledModules(enabledModules) ?? [...getWorkspaceTypePreset(type).modules];
}

export function workspaceHasModule(
  type: WorkspaceType | undefined,
  mod: WorkspaceModuleKey,
  enabledModules?: unknown
): boolean {
  return resolveWorkspaceModules(type, enabledModules).includes(mod);
}

export function getWorkspaceNavItems(params: {
  slug: string;
  type: WorkspaceType;
  role: WorkspaceRole;
  enabledModules?: unknown;
}): WorkspaceNavItem[] {
  const { slug, type, role, enabledModules } = params;
  const preset = getWorkspaceTypePreset(type);
  const labels = getWorkspaceTypeLabels(type);
  const activeModules = new Set(resolveWorkspaceModules(type, enabledModules));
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
    routines: { key: "routines", href: `${base}/routines`, label: "Rutinitas" },
    announcements: {
      key: "announcements",
      href: `${base}/announcements`,
      label: "Pengumuman",
    },
    knowledge: { key: "knowledge", href: `${base}/knowledge`, label: "Knowledge" },
  };

  const orderedKeys: Array<Exclude<WorkspaceNavItemKey, "settings" | "home">> = [];
  const added = new Set<string>();
  const candidateOrder: Array<Exclude<WorkspaceNavItemKey, "settings">> = [
    ...preset.navOrder,
    "schedule",
    "materials",
    "tasks",
    "routines",
    "announcements",
    "knowledge",
  ];
  for (const key of candidateOrder) {
    if (key === "home" || added.has(key)) continue;
    added.add(key);
    orderedKeys.push(key);
  }

  const items: WorkspaceNavItem[] = [itemMap.home];
  for (const key of orderedKeys) {
    if (activeModules.has(key)) {
      items.push(itemMap[key]);
    }
  }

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
