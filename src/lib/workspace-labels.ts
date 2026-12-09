import { WorkspaceRole, WorkspaceType } from "@prisma/client";

export interface WorkspaceTypeVocabulary {
  typeLabel: string;
  badgeClass: string;
  courseLabel: string;
  courseLabelPlural: string;
  pjLabel: string;
  pjTitle: string;
}

const WORKSPACE_TYPE_MAP: Record<WorkspaceType, WorkspaceTypeVocabulary> = {
  CLASS: {
    typeLabel: "Kelas / Matkul",
    badgeClass:
      "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900",
    courseLabel: "Mata Kuliah",
    courseLabelPlural: "Mata Kuliah & Materi",
    pjLabel: "PJ",
    pjTitle: "Penanggung Jawab Mata Kuliah",
  },
  STUDY_GROUP: {
    typeLabel: "Kelompok Belajar",
    badgeClass:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900",
    courseLabel: "Topik Belajar",
    courseLabelPlural: "Topik & Materi",
    pjLabel: "Koordinator",
    pjTitle: "Koordinator Topik",
  },
  DORM: {
    typeLabel: "Asrama / Pesantren",
    badgeClass:
      "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-900",
    courseLabel: "Kajian / Modul",
    courseLabelPlural: "Kajian & Materi",
    pjLabel: "Musyrif",
    pjTitle: "Koordinator Kajian",
  },
  COMMUNITY: {
    typeLabel: "Komunitas / Riset",
    badgeClass:
      "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300 border-violet-200 dark:border-violet-900",
    courseLabel: "Modul Riset",
    courseLabelPlural: "Modul & Referensi",
    pjLabel: "Lead",
    pjTitle: "Koordinator Modul",
  },
  OTHER: {
    typeLabel: "Ruang Umum",
    badgeClass:
      "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700",
    courseLabel: "Topik",
    courseLabelPlural: "Topik & Catatan",
    pjLabel: "PJ",
    pjTitle: "Pengelola Topik",
  },
};

export function getWorkspaceTypeLabels(
  type: WorkspaceType = WorkspaceType.STUDY_GROUP
): WorkspaceTypeVocabulary {
  return WORKSPACE_TYPE_MAP[type] ?? WORKSPACE_TYPE_MAP.STUDY_GROUP;
}

export function getWorkspaceRoleMeta(role: WorkspaceRole): {
  label: string;
  badgeClass: string;
} {
  switch (role) {
    case WorkspaceRole.OWNER:
      return {
        label: "OWNER",
        badgeClass:
          "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800",
      };
    case WorkspaceRole.ADMIN:
      return {
        label: "ADMIN",
        badgeClass:
          "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-900",
      };
    case WorkspaceRole.PJ:
      return {
        label: "PJ",
        badgeClass:
          "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900",
      };
    case WorkspaceRole.MEMBER:
    default:
      return {
        label: "MEMBER",
        badgeClass:
          "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700",
      };
  }
}

export function slugifyWorkspaceName(rawName: string): string {
  return rawName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}
