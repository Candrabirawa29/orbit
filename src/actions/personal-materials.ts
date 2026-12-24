"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  MaterialProvider,
  MaterialType,
  MaterialVisibility,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertCanMutate, requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import {
  ALLOWED_MATERIAL_FORMATS,
  deleteCloudinaryAsset,
  generateUploadSignature,
  isCloudinaryConfigured,
  verifyCloudinaryResource,
} from "@/lib/cloudinary";
import { verifyCloudinaryFolderPrefix } from "@/lib/storage/backup-limits";
import { evaluatePersonalStorageQuota } from "@/lib/storage/personal-material-logic";
import { logActivity } from "@/lib/activity";
import { LIMITS, isDemoOverrideEmail } from "@/lib/limits";
import { strictHttpsUrlSchema } from "@/lib/validations";

const personalMaterialSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter").max(150),
  description: z.string().trim().max(1000).optional().nullable(),
  courseId: z.string().uuid().optional().nullable(),
  materialType: z.nativeEnum(MaterialType).default(MaterialType.PDF),
  provider: z.nativeEnum(MaterialProvider).optional(),
  fileUrl: z.string().trim().optional().nullable(),
  publicId: z.string().trim().optional().nullable(),
  fileName: z.string().trim().max(200).optional().nullable(),
  fileSize: z.number().int().nonnegative().optional().nullable(),
  externalUrl: z.string().trim().optional().nullable(),
});

async function getPersonalStorageUsedBytes(userId: string): Promise<number> {
  const agg = await prisma.material.aggregate({
    where: {
      uploadedById: userId,
      workspaceId: null,
      deletedAt: null,
      provider: MaterialProvider.CLOUDINARY,
    },
    _sum: { fileSize: true },
  });
  return agg._sum.fileSize ?? 0;
}

/**
 * Menandatangani upload Cloudinary khusus materi pribadi solo (`workspaceId = null`)
 * dengan batas kuota 25 MB per user (`LIMITS.PERSONAL_STORAGE_MAX_BYTES`).
 */
export async function getPersonalMaterialSignatureAction() {
  const session = await requireUser();
  assertCanMutate(session);
  const userId = session.user!.id;

  const usedBytes = await getPersonalStorageUsedBytes(userId);
  const quotaCheck = evaluatePersonalStorageQuota({
    currentUsedBytes: usedBytes,
    incomingBytes: 0,
    bypassQuota: isDemoOverrideEmail(session.profile?.email),
  });
  if (!quotaCheck.allowed) {
    throw new Error(quotaCheck.reason || "Kuota penyimpanan materi pribadi penuh.");
  }

  const sigData = generateUploadSignature(`orbit/personal-materials/${userId}`);
  return {
    success: true,
    ...sigData,
    usedBytes,
    limitBytes: LIMITS.PERSONAL_STORAGE_MAX_BYTES,
  };
}

/**
 * Menyimpan materi pribadi (`workspaceId = null`) yang bekerja bahkan dengan 0 ruang kolaborasi.
 */
export async function createPersonalMaterialAction(
  rawInput: z.infer<typeof personalMaterialSchema>
) {
  const session = await requireUser();
  assertCanMutate(session);
  const userId = session.user!.id;
  const parsed = personalMaterialSchema.parse(rawInput);

  if (parsed.courseId) {
    const course = await prisma.course.findFirst({
      where: {
        id: parsed.courseId,
        ...visibleCoursesWhere(session, { includeArchived: false }),
      },
      select: { id: true },
    });
    if (!course) {
      throw new Error("Topik atau mata kuliah tidak ditemukan atau tidak dapat diakses.");
    }
  }

  const provider =
    parsed.provider ||
    (parsed.externalUrl ? MaterialProvider.EXTERNAL : MaterialProvider.CLOUDINARY);

  if (provider === MaterialProvider.DB_BACKUP) {
    throw new Error("Unggahan cadangan darurat DB harus melalui endpoint backup khusus.");
  }

  const verifiedExternalUrl = parsed.externalUrl
    ? strictHttpsUrlSchema.parse(parsed.externalUrl)
    : null;
  let verifiedFileUrl = parsed.fileUrl
    ? strictHttpsUrlSchema.parse(parsed.fileUrl)
    : null;
  let verifiedFileSize = parsed.fileSize ?? null;

  if (provider === MaterialProvider.CLOUDINARY || parsed.publicId) {
    if (!parsed.publicId) {
      throw new Error("publicId berkas Cloudinary wajib disertakan.");
    }
    const expectedFolderPrefix = `orbit/personal-materials/${userId}/`;

    if (isCloudinaryConfigured()) {
      const verified = await verifyCloudinaryResource(parsed.publicId);
      if (!verified) {
        throw new Error("Verifikasi server Cloudinary gagal: berkas tidak ditemukan.");
      }

      if (!verifyCloudinaryFolderPrefix(verified.publicId, expectedFolderPrefix)) {
        await deleteCloudinaryAsset(verified.publicId, verified.resourceType);
        throw new Error("Akses ditolak: Berkas Cloudinary tidak berada di folder pribadi Anda.");
      }

      const usedBytes = await getPersonalStorageUsedBytes(userId);
      const formatOk = ALLOWED_MATERIAL_FORMATS.has(verified.format);
      const quotaCheck = evaluatePersonalStorageQuota({
        currentUsedBytes: usedBytes,
        incomingBytes: verified.bytes,
        bypassQuota: isDemoOverrideEmail(session.profile?.email),
      });

      if (!formatOk || !quotaCheck.allowed) {
        await deleteCloudinaryAsset(verified.publicId, verified.resourceType);
        if (!formatOk) {
          throw new Error(
            `Format berkas (.${verified.format || "?"}) tidak diizinkan dan telah dihapus.`
          );
        }
        throw new Error(
          quotaCheck.reason ||
            "Kuota penyimpanan materi pribadi (25 MB) terlampaui; berkas dihapus otomatis."
        );
      }

      verifiedFileUrl = verified.secureUrl || verifiedFileUrl;
      verifiedFileSize = verified.bytes;
    } else if (verifiedFileSize) {
      const usedBytes = await getPersonalStorageUsedBytes(userId);
      const quotaCheck = evaluatePersonalStorageQuota({
        currentUsedBytes: usedBytes,
        incomingBytes: verifiedFileSize,
        bypassQuota: isDemoOverrideEmail(session.profile?.email),
      });
      if (!quotaCheck.allowed) {
        throw new Error(quotaCheck.reason || "Kuota penyimpanan materi pribadi terlampaui.");
      }
    }
  } else if (!verifiedExternalUrl) {
    throw new Error("Sertakan tautan eksternal https:// yang valid atau unggah berkas.");
  }

  const created = await prisma.material.create({
    data: {
      workspaceId: null,
      courseId: parsed.courseId ?? null,
      title: parsed.title,
      description: parsed.description || null,
      materialType: parsed.materialType,
      provider,
      fileUrl: verifiedFileUrl,
      publicId: parsed.publicId || null,
      fileName: parsed.fileName || null,
      fileSize: verifiedFileSize,
      externalUrl: verifiedExternalUrl,
      visibility: MaterialVisibility.AUTHENTICATED,
      uploadedById: userId,
    },
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.USER,
    actorId: userId,
    action: ActivityAction.MATERIAL_UPLOADED,
    entityType: "PersonalMaterial",
    entityId: created.id,
    metadata: {
      title: created.title,
      provider: created.provider,
      fileSize: created.fileSize,
    },
  });

  revalidatePath("/app/materials");
  revalidatePath("/app/knowledge");
  revalidatePath("/app");
  return { success: true, id: created.id };
}

export async function listPersonalMaterialsAction() {
  const session = await requireUser();
  const userId = session.user!.id;

  const [items, usedBytes] = await Promise.all([
    prisma.material.findMany({
      where: {
        uploadedById: userId,
        workspaceId: null,
        deletedAt: null,
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    getPersonalStorageUsedBytes(userId),
  ]);

  return {
    items: items.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      materialType: m.materialType,
      provider: m.provider,
      fileUrl: m.fileUrl,
      fileName: m.fileName,
      fileSize: m.fileSize,
      externalUrl: m.externalUrl,
      createdAt: m.createdAt.toISOString(),
      course: m.course,
    })),
    usedBytes,
    limitBytes: LIMITS.PERSONAL_STORAGE_MAX_BYTES,
  };
}

export async function deletePersonalMaterialAction(materialId: string) {
  const session = await requireUser();
  assertCanMutate(session);
  const userId = session.user!.id;

  const material = await prisma.material.findFirst({
    where: {
      id: materialId,
      uploadedById: userId,
      workspaceId: null,
      deletedAt: null,
    },
  });

  if (!material) {
    throw new Error("Materi pribadi tidak ditemukan.");
  }

  if (material.publicId) {
    await deleteCloudinaryAsset(material.publicId);
  }

  await prisma.material.update({
    where: { id: material.id },
    data: {
      deletedAt: new Date(),
      deletedById: userId,
    },
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.USER,
    actorId: userId,
    action: ActivityAction.MATERIAL_DELETED,
    entityType: "PersonalMaterial",
    entityId: material.id,
    metadata: { title: material.title },
  });

  revalidatePath("/app/materials");
  revalidatePath("/app/knowledge");
  return { success: true };
}
