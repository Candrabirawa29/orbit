import { z } from "zod";

export type GoalCheckInStatusValue = "PLANNED" | "IN_PROGRESS" | "COMPLETED";

export const workspaceGoalCheckInSchema = z.object({
  workspaceId: z.string().uuid("ID ruang tidak valid"),
  weekStartKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format minggu tidak valid"),
  goalText: z
    .string()
    .trim()
    .min(5, "Tuliskan target belajar mingguan minimal 5 karakter")
    .max(300, "Target mingguan maksimal 300 karakter"),
  status: z.enum(["PLANNED", "IN_PROGRESS", "COMPLETED"]).default("PLANNED"),
});

export interface SafeWorkspaceGoalCheckInDto {
  id: string;
  workspaceId: string;
  profileId: string;
  memberName: string;
  weekStartKey: string;
  goalText: string;
  status: GoalCheckInStatusValue;
  updatedAt: string;
  isMine: boolean;
}

/**
 * Pure serializer untuk feed check-in target mingguan opt-in (SC-03 / SC-05):
 * Hanya mengekspos teks komitmen opt-in & statusnya — TIDAK pernah menyertakan menit fokus,
 * peringkat/leaderboard, StudyShareMode.HIDDEN, maupun FocusSession.note.
 */
export function sanitizeGoalCheckInRow(
  row: {
    id: string;
    workspaceId: string;
    profileId: string;
    weekStartKey: string;
    goalText: string;
    status: GoalCheckInStatusValue;
    updatedAt: Date | string;
    profile?: { name: string | null } | null;
  },
  viewerUserId: string
): SafeWorkspaceGoalCheckInDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    profileId: row.profileId,
    memberName: row.profile?.name?.trim() || "Anggota Ruang",
    weekStartKey: row.weekStartKey,
    goalText: row.goalText.trim(),
    status: row.status,
    updatedAt:
      row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
    isMine: row.profileId === viewerUserId,
  };
}
