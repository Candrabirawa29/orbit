import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession, assertCanMutate } from "@/lib/auth/session";
import {
  ALLOWED_IMAGE_FORMATS,
  cloudinary,
  deleteCloudinaryAsset,
  verifyCloudinaryResource,
} from "@/lib/cloudinary";
import { logSystemError } from "@/lib/activity";
import { LIMITS } from "@/lib/limits";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = LIMITS.IMAGE_MAX_BYTES;
const ALLOWED_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function hasValidImageMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return true;
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return true;
  }
  // GIF: GIF8
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return true;
  }
  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }
  return false;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session.user || !session.profile) {
      return NextResponse.json({ error: "Sesi tidak valid. Silakan login kembali." }, { status: 401 });
    }

    try {
      assertCanMutate(session);
    } catch (err: unknown) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Aksi ditolak." },
        { status: 403 }
      );
    }

    if (
      !process.env.CLOUDINARY_CLOUD_NAME ||
      !process.env.CLOUDINARY_API_KEY ||
      !process.env.CLOUDINARY_API_SECRET
    ) {
      return NextResponse.json(
        {
          error:
            "Upload gambar belum dikonfigurasi di server. Gunakan opsi sisipkan URL gambar https://.",
        },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File gambar tidak ditemukan." }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Ukuran gambar harus antara 1 byte hingga 4 MB." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIMES.has(file.type)) {
      return NextResponse.json(
        { error: "Format gambar harus PNG, JPG, WEBP, atau GIF." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageMagicBytes(new Uint8Array(buffer))) {
      return NextResponse.json(
        { error: "Isi file tidak cocok dengan format gambar yang diizinkan." },
        { status: 400 }
      );
    }

    const userId = session.user.id;
    const uploadResult = await new Promise<{ secure_url: string; public_id: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `knowledge_space/${userId}`,
            resource_type: "image",
            allowed_formats: ["png", "jpg", "jpeg", "webp", "gif"],
          },
          (error, result) => {
            if (error || !result) {
              reject(error || new Error("Upload gagal."));
              return;
            }
            resolve({ secure_url: result.secure_url, public_id: result.public_id });
          }
        );
        stream.end(buffer);
      }
    );

    const verified = await verifyCloudinaryResource(uploadResult.public_id);
    if (
      !verified ||
      verified.bytes > MAX_IMAGE_BYTES ||
      !ALLOWED_IMAGE_FORMATS.has(verified.format) ||
      !verified.publicId.startsWith(`knowledge_space/${userId}/`)
    ) {
      await deleteCloudinaryAsset(uploadResult.public_id, "image");
      return NextResponse.json(
        { error: "Verifikasi gambar di server gagal (format atau ukuran tidak valid)." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      url: verified.secureUrl || uploadResult.secure_url,
      publicId: verified.publicId,
    });
  } catch (err: unknown) {
    await logSystemError({
      source: "Knowledge:uploadImage",
      message: "Gagal mengunggah gambar di Learning Editor",
      error: err,
    });
    return NextResponse.json({ error: "Gagal mengunggah gambar." }, { status: 500 });
  }
}
