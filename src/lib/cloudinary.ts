import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export const ALLOWED_IMAGE_FORMATS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);

export const ALLOWED_MATERIAL_FORMATS = new Set([
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "txt",
  ...ALLOWED_IMAGE_FORMATS,
]);

export interface VerifiedCloudinaryAsset {
  publicId: string;
  bytes: number;
  format: string;
  resourceType: "image" | "raw" | "video";
  secureUrl: string;
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

export function generateUploadSignature(folder: string = "orbit/materials") {
  const timestamp = Math.round(new Date().getTime() / 1000);
  const uploadPreset =
    process.env.CLOUDINARY_UPLOAD_PRESET?.trim() || "orbit_materials_preset";
  const allowedFormats = Array.from(ALLOWED_MATERIAL_FORMATS).join(",");

  const paramsToSign: Record<string, string | number> = {
    timestamp,
    folder,
    upload_preset: uploadPreset,
    allowed_formats: allowedFormats,
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    process.env.CLOUDINARY_API_SECRET || ""
  );

  return {
    timestamp,
    signature,
    uploadPreset,
    allowedFormats,
    apiKey: process.env.CLOUDINARY_API_KEY || "",
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
    folder,
  };
}

/**
 * Verifies an uploaded Cloudinary asset server-side via `cloudinary.api.resource`
 * so size, format, and URL cannot be spoofed by client requests.
 */
export async function verifyCloudinaryResource(
  publicId: string
): Promise<VerifiedCloudinaryAsset | null> {
  if (!publicId || !isCloudinaryConfigured()) return null;

  const resourceTypes: Array<"raw" | "image" | "video"> = ["raw", "image", "video"];
  for (const resourceType of resourceTypes) {
    try {
      const res = await cloudinary.api.resource(publicId, {
        resource_type: resourceType,
      });
      if (res && typeof res.bytes === "number") {
        const format =
          typeof res.format === "string" && res.format.trim()
            ? res.format.trim().toLowerCase()
            : publicId.split(".").pop()?.toLowerCase() || "";
        return {
          publicId: res.public_id || publicId,
          bytes: res.bytes,
          format,
          resourceType,
          secureUrl: res.secure_url || "",
        };
      }
    } catch {
      // Try next resource type
    }
  }

  return null;
}

export async function deleteCloudinaryAsset(
  publicId: string,
  resourceType: "image" | "raw" | "video" = "raw"
) {
  if (!publicId) return null;
  try {
    const res = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
    });
    if (res.result !== "ok") {
      return await cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
      });
    }
    return res;
  } catch (error) {
    console.error("Cloudinary delete asset error:", error);
    try {
      return await cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
      });
    } catch {
      return null;
    }
  }
}

export { cloudinary };
