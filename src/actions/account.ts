"use server";

import { z } from "zod";
import {
  ActivityAction,
  ActivityScope,
  CourseKind,
  CourseScope,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser, assertCanMutate } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/activity";
import {
  ACCOUNT_DELETION_CONFIRM_PHRASE,
  AccountDeletionMode,
  computeSoftDeletePurgeDate,
  findSoleOwnerWorkspaces,
} from "@/lib/auth/account-lifecycle";

const deleteAccountSchema = z.object({
  mode: z.enum(["KEEP_SHARED_MANTAN", "SOFT_DELETE_30_DAYS"]),
  confirmPhrase: z.string().trim(),
});

export async function deleteAccountAction(input: {
  mode: AccountDeletionMode;
  confirmPhrase: string;
}) {
  const session = await requireUser();
  if (!session.user || !session.profile) {
    throw new Error("Anda harus masuk terlebih dahulu.");
  }
  assertCanMutate(session);

  const parsed = deleteAccountSchema.parse(input);
  if (parsed.confirmPhrase.toUpperCase() !== ACCOUNT_DELETION_CONFIRM_PHRASE) {
    throw new Error(
      `Konfirmasi gagal: Ketik "${ACCOUNT_DELETION_CONFIRM_PHRASE}" untuk melanjutkan penghapusan akun.`
    );
  }

  const userId = session.profile.id;

  // Cek seluruh ruang aktif tempat user berperan OWNER agar tidak ada ruang menjadi yatim tanpa pemilik
  const ownedMemberships = await prisma.workspaceMember.findMany({
    where: {
      profileId: userId,
      role: WorkspaceRole.OWNER,
      workspace: { deletedAt: null },
    },
    include: {
      workspace: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  });

  if (ownedMemberships.length > 0) {
    const ownerCounts = await Promise.all(
      ownedMemberships.map(async (m) => {
        const activeOwnerCount = await prisma.workspaceMember.count({
          where: {
            workspaceId: m.workspace.id,
            role: WorkspaceRole.OWNER,
            profile: { isActive: true, deletedAt: null },
          },
        });
        return {
          workspaceId: m.workspace.id,
          name: m.workspace.name,
          slug: m.workspace.slug,
          activeOwnerCount,
        };
      })
    );

    const soleOwned = findSoleOwnerWorkspaces(ownerCounts);
    if (soleOwned.length > 0) {
      const names = soleOwned.map((w) => `"${w.name}"`).join(", ");
      throw new Error(
        `Tidak dapat menghapus akun karena Anda masih menjadi Pemilik tunggal ruang: ${names}. Transfer peran OWNER ke anggota lain atau hapus ruang terlebih dahulu di Pengaturan Ruang.`
      );
    }
  }

  const now = new Date();
  const supabase = await createClient();

  if (parsed.mode === "KEEP_SHARED_MANTAN") {
    // Mode 1: Lepas identitas pribadi namun pertahankan artefak kolaborasi ruang sebagai "Mantan anggota" (SetNull)
    await prisma.$transaction(async (tx) => {
      // Hapus course EXTRA pribadi & tugas pribadi murni (`workspaceId: null`) agar tidak yatim
      await tx.course.deleteMany({
        where: {
          ownerId: userId,
          kind: CourseKind.EXTRA,
          scope: CourseScope.PRIVATE,
        },
      });
      await tx.task.deleteMany({
        where: {
          workspaceId: null,
          createdById: userId,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: null,
          scope: ActivityScope.USER,
          actorId: null,
          action: ActivityAction.ACCOUNT_DELETED,
          entityType: "Profile",
          entityId: userId,
          metadata: JSON.stringify({
            mode: "KEEP_SHARED_MANTAN",
            executedAt: now.toISOString(),
          }),
        },
      });

      // Hapus record Profile -> memicu onDelete: SetNull pada Task, Material, Announcement, RoutineTemplate, Course.createdBy, ActivityLog.actor
      await tx.profile.delete({
        where: { id: userId },
      });
    });

    await supabase.auth.signOut().catch(() => {});

    // Cabut akun Supabase Auth agar email dibebaskan dan sesi tak bisa dipakai ulang
    const adminClient = createAdminClient();
    if (adminClient) {
      await adminClient.auth.admin.deleteUser(userId).catch(() => {});
    }

    return {
      success: true,
      mode: parsed.mode,
      message:
        'Akun dan data pribadi Anda telah dihapus. Materi, tugas, dan pengumuman kolaborasi Anda di ruang tetap tersimpan sebagai "Mantan anggota".',
    };
  }

  // Mode 2: Soft-Delete 30 hari — nonaktifkan akun & sembunyikan kontribusi sebelum pembersihan permanen
  const purgeScheduledAt = computeSoftDeletePurgeDate(now);

  await prisma.$transaction(async (tx) => {
    await tx.workspaceMember.deleteMany({
      where: { profileId: userId },
    });
    await tx.coursePJ.deleteMany({
      where: { userId },
    });
    await tx.taskAssignment.deleteMany({
      where: { profileId: userId },
    });

    await tx.material.updateMany({
      where: { uploadedById: userId, deletedAt: null },
      data: { deletedAt: now, deletedById: userId },
    });
    await tx.task.updateMany({
      where: { createdById: userId, deletedAt: null },
      data: { deletedAt: now, deletedById: userId },
    });
    await tx.announcement.updateMany({
      where: { createdById: userId, deletedAt: null },
      data: { deletedAt: now, deletedById: userId },
    });
    await tx.studyDocument.updateMany({
      where: { ownerId: userId, deletedAt: null },
      data: { deletedAt: now, deletedById: userId },
    });
    await tx.routineTemplate.updateMany({
      where: { authorId: userId, deletedAt: null },
      data: { deletedAt: now, deletedById: userId },
    });
    await tx.course.updateMany({
      where: { ownerId: userId, kind: CourseKind.EXTRA, deletedAt: null },
      data: { deletedAt: now },
    });

    await tx.profile.update({
      where: { id: userId },
      data: {
        isActive: false,
        deletedAt: now,
      },
    });
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.USER,
    actorId: userId,
    action: ActivityAction.ACCOUNT_DELETED,
    entityType: "Profile",
    entityId: userId,
    metadata: {
      mode: "SOFT_DELETE_30_DAYS",
      deletedAt: now.toISOString(),
      purgeScheduledAt: purgeScheduledAt.toISOString(),
    },
  });

  await supabase.auth.signOut().catch(() => {});

  return {
    success: true,
    mode: parsed.mode,
    purgeScheduledAt: purgeScheduledAt.toISOString(),
    message:
      "Akun Anda dinonaktifkan dan dijadwalkan untuk penghapusan permanen dalam 30 hari.",
  };
}
