"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  MaterialProvider,
  MaterialType,
  MaterialVisibility,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertCanMutateWorkspace,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { canManageMaterial, canUploadMaterial } from "@/lib/auth/rbac";
import {
  ALLOWED_MATERIAL_FORMATS,
  deleteCloudinaryAsset,
  generateUploadSignature,
  isCloudinaryConfigured,
  verifyCloudinaryResource,
} from "@/lib/cloudinary";
import { verifyCloudinaryFolderPrefix } from "@/lib/storage/backup-limits";
import { deleteFromStorage } from "@/lib/supabase/storage";
import { logActivity } from "@/lib/activity";
import { LIMITS, isDemoOverrideEmail } from "@/lib/limits";
import { createMaterialSchema, strictHttpsUrlSchema } from "@/lib/validations";

function revalidateMaterialPaths(slug: string, courseId: string | null) {
  revalidatePath("/app/materials");
  revalidatePath(`/w/${slug}`, "layout");
  revalidatePath(`/w/${slug}/materials`);
  if (courseId) {
    revalidatePath(`/w/${slug}/materials/${courseId}`);
  }
  revalidatePath(`/p/${slug}`);
}

export async function getCloudinaryUploadSignatureAction(
  workspaceId: string,
  courseId: string
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
    WorkspaceRole.PJ,
  ]);
  assertCanMutateWorkspace(ctx);

  const course = await prisma.course.findFirst({
    where: {
      id: courseId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
  });

  if (!course || course.kind !== "REGULAR") {
    throw new Error(
      "Unggah berkas hanya didukung untuk mata kuliah resmi (REGULAR)."
    );
  }

  if (!canUploadMaterial(ctx, course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin mengunggah materi di mata kuliah ini."
    );
  }

  if (!isDemoOverrideEmail(ctx.profile.email)) {
    const wsStorage = await prisma.workspace.findUnique({
      where: { id: ctx.workspace.id },
      select: { storageUsedBytes: true },
    });
    if ((wsStorage?.storageUsedBytes ?? 0) >= LIMITS.WORKSPACE_STORAGE_MAX_BYTES) {
      throw new Error(
        "Kuota penyimpanan ruang belajar sudah penuh. Gunakan tautan eksternal atau hapus materi lama."
      );
    }
  }

  const sigData = generateUploadSignature(
    `orbit/materials/${ctx.workspace.id}/${course.id}`
  );
  return { success: true, ...sigData };
}

export async function createMaterialAction(
  workspaceId: string,
  data: {
    title: string;
    description?: string;
    courseId: string;
    topicId?: string | null;
    materialType: MaterialType;
    provider?: MaterialProvider;
    fileUrl?: string | null;
    publicId?: string | null;
    fileName?: string | null;
    fileSize?: number | null;
    externalUrl?: string | null;
    visibility?: MaterialVisibility;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const course = await prisma.course.findFirst({
    where: {
      id: data.courseId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
  });
  if (!course) {
    throw new Error("Mata kuliah tidak ditemukan di ruang ini.");
  }

  if (!canUploadMaterial(ctx, course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin menambahkan materi di mata kuliah ini."
    );
  }

  if (
    course.kind === "EXTRA" &&
    (data.provider === MaterialProvider.CLOUDINARY || data.fileUrl || data.publicId)
  ) {
    throw new Error(
      "Materi Belajar Tambahan hanya mendukung link atau catatan, tanpa unggah berkas."
    );
  }

  const parsed = createMaterialSchema.parse(data);

  if (parsed.topicId) {
    const topic = await prisma.topic.findFirst({
      where: { id: parsed.topicId, courseId: course.id },
      select: { id: true },
    });
    if (!topic) {
      throw new Error("Sub-topik tidak ditemukan pada mata kuliah ini.");
    }
  }

  const provider =
    parsed.provider ||
    (parsed.externalUrl ? MaterialProvider.EXTERNAL : MaterialProvider.CLOUDINARY);

  let verifiedFileUrl = parsed.fileUrl
    ? strictHttpsUrlSchema.parse(parsed.fileUrl)
    : null;
  let verifiedFileSize = parsed.fileSize ?? null;
  let storageDeltaBytes = 0;

  if (provider === MaterialProvider.DB_BACKUP) {
    throw new Error(
      "Unggahan cadangan darurat database harus melalui endpoint /api/materials/backup."
    );
  }

  if (provider === MaterialProvider.CLOUDINARY || parsed.publicId) {
    if (!parsed.publicId) {
      throw new Error("publicId berkas Cloudinary wajib disertakan.");
    }

    const expectedFolderPrefix = `orbit/materials/${ctx.workspace.id}/`;

    if (isCloudinaryConfigured()) {
      const verified = await verifyCloudinaryResource(parsed.publicId);
      if (!verified) {
        throw new Error(
          "Verifikasi server Cloudinary gagal: berkas tidak ditemukan."
        );
      }

      if (!verifyCloudinaryFolderPrefix(verified.publicId, expectedFolderPrefix)) {
        throw new Error(
          "Akses ditolak: Berkas Cloudinary tidak berada di folder ruang belajar ini."
        );
      }

      const bypassQuota = isDemoOverrideEmail(ctx.profile.email);
      const formatOk = ALLOWED_MATERIAL_FORMATS.has(verified.format);
      const sizeOk = verified.bytes <= LIMITS.MATERIAL_MAX_BYTES;

      const wsStorage = await prisma.workspace.findUnique({
        where: { id: ctx.workspace.id },
        select: { storageUsedBytes: true },
      });
      const currentUsed = wsStorage?.storageUsedBytes ?? 0;
      const quotaOk =
        bypassQuota || currentUsed + verified.bytes <= LIMITS.WORKSPACE_STORAGE_MAX_BYTES;

      if (!formatOk || !sizeOk || !quotaOk) {
        await deleteCloudinaryAsset(verified.publicId, verified.resourceType);
        if (!formatOk) {
          throw new Error(
            `Format berkas (.${verified.format || "?"}) tidak diizinkan dan langsung dihapus.`
          );
        }
        if (!sizeOk) {
          throw new Error(
            "Ukuran berkas melebihi batas 10 MB dan telah dibersihkan dari server."
          );
        }
        throw new Error(
          "Kuota penyimpanan ruang belajar (100 MB) terlampaui; berkas dihapus otomatis."
        );
      }

      verifiedFileUrl = verified.secureUrl || verifiedFileUrl;
      verifiedFileSize = verified.bytes;
      storageDeltaBytes = verified.bytes;
    } else if (verifiedFileSize && verifiedFileSize > LIMITS.MATERIAL_MAX_BYTES) {
      throw new Error("Ukuran berkas melebihi batas maksimal 10 MB.");
    }
  }

  const material = await prisma.$transaction(async (tx) => {
    const created = await tx.material.create({
      data: {
        workspaceId: ctx.workspace.id,
        courseId: course.id,
        topicId: parsed.topicId || null,
        title: parsed.title,
        description: parsed.description || null,
        materialType: parsed.materialType,
        provider,
        fileUrl: verifiedFileUrl,
        publicId: parsed.publicId || null,
        fileName: parsed.fileName || null,
        fileSize: verifiedFileSize,
        externalUrl: parsed.externalUrl || null,
        visibility: parsed.visibility || MaterialVisibility.AUTHENTICATED,
        uploadedById: ctx.user.id,
      },
    });

    if (storageDeltaBytes > 0) {
      await tx.workspace.update({
        where: { id: ctx.workspace.id },
        data: {
          storageUsedBytes: { increment: storageDeltaBytes },
        },
      });
    }

    return created;
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.MATERIAL_UPLOADED,
    entityType: "Material",
    entityId: material.id,
    metadata: {
      title: material.title,
      courseId: material.courseId,
      topicId: material.topicId,
      fileName: material.fileName,
      provider: material.provider,
    },
  });

  revalidateMaterialPaths(ctx.workspace.slug, course.id);
  return { success: true, materialId: material.id };
}

export async function updateMaterialAction(
  workspaceId: string,
  materialId: string,
  data: {
    title: string;
    description?: string | null;
    topicId?: string | null;
    materialType?: MaterialType;
    externalUrl?: string | null;
    visibility?: MaterialVisibility;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const existing = await prisma.material.findFirst({
    where: {
      id: materialId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
    include: { course: true },
  });
  if (!existing) {
    throw new Error("Materi tidak ditemukan di ruang ini.");
  }

  if (!canManageMaterial(existing, ctx)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk mengedit materi ini."
    );
  }

  const nextTopicId =
    data.topicId !== undefined
      ? data.topicId === "none" || !data.topicId
        ? null
        : data.topicId
      : existing.topicId;

  if (nextTopicId && nextTopicId !== existing.topicId) {
    if (!existing.courseId) {
      throw new Error("Materi ini tidak terikat pada mata kuliah.");
    }
    const topic = await prisma.topic.findFirst({
      where: { id: nextTopicId, courseId: existing.courseId },
      select: { id: true },
    });
    if (!topic) {
      throw new Error("Sub-topik tidak ditemukan pada mata kuliah ini.");
    }
  }

  const nextExternalUrl =
    data.externalUrl !== undefined
      ? strictHttpsUrlSchema.parse(data.externalUrl) ?? null
      : existing.externalUrl;

  const updated = await prisma.material.update({
    where: { id: existing.id },
    data: {
      title: data.title.trim(),
      description:
        data.description !== undefined
          ? data.description
            ? data.description.trim()
            : null
          : existing.description,
      topicId: nextTopicId,
      materialType: data.materialType || existing.materialType,
      externalUrl: nextExternalUrl,
      visibility: data.visibility || existing.visibility,
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.MATERIAL_UPLOADED,
    entityType: "Material",
    entityId: updated.id,
    metadata: {
      actionType: "MATERIAL_UPDATED",
      title: updated.title,
      courseId: updated.courseId,
      topicId: updated.topicId,
    },
  });

  revalidateMaterialPaths(ctx.workspace.slug, updated.courseId);
  return { success: true };
}

export async function deleteMaterialAction(
  workspaceId: string,
  materialId: string
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const material = await prisma.material.findFirst({
    where: {
      id: materialId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
    include: { course: true },
  });
  if (!material) {
    throw new Error("Materi tidak ditemukan di ruang ini.");
  }

  if (!canManageMaterial(material, ctx)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk menghapus materi ini."
    );
  }

  if (material.publicId) {
    await deleteCloudinaryAsset(material.publicId);
  }

  if (material.storagePath) {
    await deleteFromStorage("materials", material.storagePath);
  }

  await prisma.$transaction(async (tx) => {
    await tx.material.update({
      where: { id: material.id },
      data: {
        deletedAt: new Date(),
        deletedById: ctx.user.id,
      },
    });

    if (material.fileSize && material.fileSize > 0) {
      const ws = await tx.workspace.findUnique({
        where: { id: ctx.workspace.id },
        select: { storageUsedBytes: true },
      });
      const nextUsed = Math.max(
        0,
        (ws?.storageUsedBytes ?? 0) - material.fileSize
      );
      await tx.workspace.update({
        where: { id: ctx.workspace.id },
        data: { storageUsedBytes: nextUsed },
      });
    }
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.MATERIAL_DELETED,
    entityType: "Material",
    entityId: material.id,
    metadata: {
      title: material.title,
      courseId: material.courseId,
    },
  });

  revalidateMaterialPaths(ctx.workspace.slug, material.courseId);
  return { success: true };
}
