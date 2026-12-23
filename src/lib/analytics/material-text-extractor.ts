import { unzipSync, strFromU8 } from "fflate";
import { prisma } from "@/lib/prisma";
import {
  extractTextWithVision,
  MAX_VISION_IMAGES_PER_MATERIAL,
  type VisionExtractorFn,
  type VisionImageInput,
} from "@/lib/analytics/ai-vision";

const MAX_FETCH_BYTES = 12 * 1024 * 1024; // 12 MB safety ceiling
const MIN_MEANINGFUL_CHARS = 40;
const MIN_EMBEDDED_IMAGE_BYTES = 4_096; // Hindari ikon/bullet kecil
const MAX_EMBEDDED_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB per gambar
const DEFAULT_MAX_EXTRACTED_CHARS = 24_000;

/**
 * Hanya izinkan pengambilan berkas dari host resmi Cloudinary lewat HTTPS
 * untuk mencegah SSRF ke layanan internal/localhost/domain arbitrer.
 */
export function isSafeCloudinaryFetchUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return false;
    return parsed.hostname.toLowerCase() === "res.cloudinary.com";
  } catch {
    return false;
  }
}

export function sanitizeExtractedText(
  raw: string,
  maxChars: number = DEFAULT_MAX_EXTRACTED_CHARS
): string {
  if (!raw) return "";
  const cleaned = raw
    // Strip null bytes & non-printable control chars (keep \n, \r, \t)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars).trimEnd();
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function guessImageMimeFromPath(filePath: string): string | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  return null;
}

function isZipBuffer(buf: Uint8Array): boolean {
  return buf.byteLength >= 4 && buf[0] === 0x50 && buf[1] === 0x4b;
}

function isOle2LegacyOfficeBuffer(buf: Uint8Array): boolean {
  return (
    buf.byteLength >= 8 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0
  );
}

function resolvePptxRelativeTarget(target: string): string | null {
  const cleaned = target.trim().replace(/\\/g, "/");
  if (!cleaned || /^https?:\/\//i.test(cleaned)) return null;
  if (cleaned.startsWith("/ppt/")) return cleaned.slice(1);
  if (cleaned.startsWith("../")) {
    return `ppt/${cleaned.replace(/^\.\.\//, "")}`;
  }
  if (cleaned.startsWith("ppt/")) return cleaned;
  return `ppt/slides/${cleaned}`;
}

export interface PptxExtractionResult {
  slides: Array<{ num: number; xmlText: string }>;
  images: Array<VisionImageInput & { slideNum: number }>;
  combinedXmlText: string;
}

/**
 * Ekstraksi teks XML (termasuk Office Math `<m:t>`) dan gambar bermakna dari .pptx.
 * Memfilter logo/background yang berulang di >= 50% slide (saat jumlah slide >= 3)
 * serta ikon kecil < 4 KB agar Vision OCR hanya memproses konten & rumus nyata.
 */
export function extractPptxSlidesAndImages(buf: Uint8Array): PptxExtractionResult {
  const entries = unzipSync(buf);
  const slidePaths = Object.keys(entries)
    .map((key) => {
      const match = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(key);
      if (!match) return null;
      return { key, num: Number.parseInt(match[1], 10) };
    })
    .filter((item): item is { key: string; num: number } => item !== null)
    .sort((a, b) => a.num - b.num);

  if (slidePaths.length === 0) {
    return { slides: [], images: [], combinedXmlText: "" };
  }

  const slides: Array<{ num: number; xmlText: string }> = [];
  const slideMediaRefs = new Map<number, string[]>();
  const mediaUsageCount = new Map<string, number>();

  for (const slide of slidePaths) {
    const xml = strFromU8(entries[slide.key]);
    // Ambil teks biasa (<a:t>) dan Office Math (<m:t>) sambil menjaga jeda baris
    const body = sanitizeExtractedText(
      decodeXmlEntities(
        xml
          .replace(/<a:br[^>]*\/>/g, "\n")
          .replace(/<\/a:p>/g, "\n")
          .replace(/<\/m:oMath>/g, "\n")
          .replace(/<[^>]+>/g, "")
      )
    );
    slides.push({ num: slide.num, xmlText: body });

    const relsPath = `ppt/slides/_rels/slide${slide.num}.xml.rels`;
    const relsEntry = entries[relsPath];
    if (!relsEntry) continue;

    const relsXml = strFromU8(relsEntry);
    const targets = Array.from(relsXml.matchAll(/Target="([^"]+)"/gi))
      .map((m) => resolvePptxRelativeTarget(m[1] || ""))
      .filter((p): p is string => Boolean(p && /^ppt\/media\//i.test(p) && guessImageMimeFromPath(p)));

    const uniqueTargets = Array.from(new Set(targets));
    slideMediaRefs.set(slide.num, uniqueTargets);
    for (const t of uniqueTargets) {
      mediaUsageCount.set(t, (mediaUsageCount.get(t) ?? 0) + 1);
    }
  }

  const slideCount = slidePaths.length;
  const candidateImages: Array<{
    slideNum: number;
    mediaPath: string;
    mimeType: string;
    data: Uint8Array;
    isSparseSlide: boolean;
  }> = [];

  const seenMedia = new Set<string>();
  for (const slide of slides) {
    const refs = slideMediaRefs.get(slide.num) ?? [];
    const isSparseSlide = slide.xmlText.length < 220;

    for (const mediaPath of refs) {
      if (seenMedia.has(mediaPath)) continue;
      const count = mediaUsageCount.get(mediaPath) ?? 0;
      // Lewati logo/watermark/background yang berulang di >= 50% slide
      if (slideCount >= 3 && count / slideCount >= 0.5) continue;

      const data = entries[mediaPath];
      const mimeType = guessImageMimeFromPath(mediaPath);
      if (!data || !mimeType) continue;
      if (data.byteLength < MIN_EMBEDDED_IMAGE_BYTES || data.byteLength > MAX_EMBEDDED_IMAGE_BYTES) {
        continue;
      }

      seenMedia.add(mediaPath);
      candidateImages.push({
        slideNum: slide.num,
        mediaPath,
        mimeType,
        data,
        isSparseSlide,
      });
    }
  }

  // Prioritaskan gambar pada slide yang teks XML-nya minim (slide berupa gambar / rumus)
  candidateImages.sort((a, b) => {
    if (a.isSparseSlide !== b.isSparseSlide) return a.isSparseSlide ? -1 : 1;
    return a.slideNum - b.slideNum;
  });

  const selectedImages = candidateImages
    .slice(0, MAX_VISION_IMAGES_PER_MATERIAL)
    .sort((a, b) => a.slideNum - b.slideNum)
    .map((img, idx) => ({
      slideNum: img.slideNum,
      label: `Slide ${img.slideNum} — Gambar ${idx + 1}`,
      mimeType: img.mimeType,
      data: img.data,
    }));

  const combinedBlocks = slides
    .filter((s) => s.xmlText.trim().length > 0)
    .map((s) => `--- Slide ${s.num} ---\n${s.xmlText}`);

  return {
    slides,
    images: selectedImages,
    combinedXmlText: sanitizeExtractedText(combinedBlocks.join("\n\n")),
  };
}

/**
 * Ekstraksi teks sinkron dari berkas .pptx (tetap dipertahankan untuk kompatibilitas).
 */
export function extractTextFromPptxBuffer(buf: Uint8Array): string {
  return extractPptxSlidesAndImages(buf).combinedXmlText;
}

export interface DocxExtractionResult {
  xmlText: string;
  images: VisionImageInput[];
}

/**
 * Ekstraksi teks & gambar bermakna dari berkas .docx.
 */
export function extractDocxTextAndImages(buf: Uint8Array): DocxExtractionResult {
  const entries = unzipSync(buf);
  const docEntry = entries["word/document.xml"];
  let xmlText = "";

  if (docEntry) {
    const xml = strFromU8(docEntry);
    const withBreaks = xml
      .replace(/<w:tab[^>]*\/>/g, "\t")
      .replace(/<w:br[^>]*\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<\/w:tr>/g, "\n")
      .replace(/<\/w:tc>/g, " | ")
      .replace(/<\/m:oMath>/g, "\n")
      .replace(/<[^>]+>/g, "");
    xmlText = sanitizeExtractedText(decodeXmlEntities(withBreaks));
  }

  const images: VisionImageInput[] = [];
  const mediaKeys = Object.keys(entries)
    .filter((k) => /^word\/media\//i.test(k) && guessImageMimeFromPath(k))
    .sort();

  for (const key of mediaKeys) {
    if (images.length >= 8) break;
    const data = entries[key];
    const mimeType = guessImageMimeFromPath(key);
    if (!data || !mimeType) continue;
    if (data.byteLength < MIN_EMBEDDED_IMAGE_BYTES || data.byteLength > MAX_EMBEDDED_IMAGE_BYTES) {
      continue;
    }
    images.push({
      label: `Gambar ${images.length + 1} (${key.split("/").pop() || "media"})`,
      mimeType,
      data,
    });
  }

  return { xmlText, images };
}

/**
 * Ekstraksi teks dari berkas .docx menggunakan unzip murni JS (fflate)
 * tanpa dependensi native.
 */
export function extractTextFromDocxBuffer(buf: Uint8Array): string {
  return extractDocxTextAndImages(buf).xmlText;
}

/**
 * Ekstraksi teks per halaman dari berkas PDF menggunakan unpdf (pure JS, serverless-friendly).
 */
export async function extractPagesFromPdfBuffer(buf: Uint8Array): Promise<string[]> {
  const { extractText } = await import("unpdf");
  const result = await extractText(buf, { mergePages: false });
  if (Array.isArray(result.text)) {
    return result.text.map((p) => sanitizeExtractedText(String(p || "")));
  }
  const single = sanitizeExtractedText(String(result.text || ""));
  return single ? [single] : [];
}

export async function extractTextFromPdfBuffer(buf: Uint8Array): Promise<string> {
  const pages = await extractPagesFromPdfBuffer(buf);
  return sanitizeExtractedText(pages.filter(Boolean).join("\n\n"));
}

function detectExtension(opts: {
  fileName?: string | null;
  materialType?: string | null;
  mimeType?: string | null;
  buf?: Uint8Array;
}): "pdf" | "docx" | "pptx" | "text" | "image" | "legacy_office" | "unsupported" {
  const lowerName = (opts.fileName || "").toLowerCase();
  const lowerMime = (opts.mimeType || "").toLowerCase();
  const lowerType = (opts.materialType || "").toUpperCase();

  if (
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".webp") ||
    lowerName.endsWith(".gif") ||
    lowerMime.startsWith("image/")
  ) {
    return "image";
  }
  if (lowerName.endsWith(".pdf") || lowerMime === "application/pdf") return "pdf";
  if (
    lowerName.endsWith(".pptx") ||
    lowerMime.includes("presentationml.presentation")
  ) {
    return "pptx";
  }
  if (
    lowerName.endsWith(".docx") ||
    lowerMime.includes("wordprocessingml.document")
  ) {
    return "docx";
  }
  if (
    lowerName.endsWith(".txt") ||
    lowerName.endsWith(".md") ||
    lowerName.endsWith(".csv") ||
    lowerName.endsWith(".json") ||
    lowerMime.startsWith("text/") ||
    lowerMime === "application/json"
  ) {
    return "text";
  }

  // Fallback deteksi magic bytes bila ekstensi tidak lengkap
  if (opts.buf) {
    if (isZipBuffer(opts.buf)) {
      if (lowerType === "PPT") return "pptx";
      if (lowerType === "DOC") return "docx";
    }
    if (isOle2LegacyOfficeBuffer(opts.buf)) {
      return "legacy_office";
    }
  }

  if (lowerName.endsWith(".ppt") || lowerName.endsWith(".doc")) {
    return "legacy_office";
  }

  if (lowerType === "PDF") return "pdf";
  if (lowerType === "NOTES") return "text";

  return "unsupported";
}

export async function extractTextFromMaterialBuffer(
  buf: Uint8Array,
  opts: {
    fileName?: string | null;
    materialType?: string | null;
    mimeType?: string | null;
    enableVision?: boolean;
    visionExtractor?: VisionExtractorFn;
  }
): Promise<{ text: string; status: "extracted" | "empty" | "unsupported" | "legacy_office" }> {
  if (!buf || buf.byteLength === 0) {
    return { text: "", status: "empty" };
  }

  const ext = detectExtension({ ...opts, buf });
  if (ext === "unsupported" || ext === "legacy_office") {
    return { text: "", status: ext };
  }

  const enableVision = opts.enableVision ?? false;
  const runVision: VisionExtractorFn = opts.visionExtractor ?? extractTextWithVision;
  const contextLabel = opts.fileName || opts.materialType || "Materi Kuliah";

  try {
    let text = "";

    if (ext === "image") {
      if (!enableVision) return { text: "", status: "unsupported" };
      const mimeType =
        opts.mimeType && opts.mimeType.startsWith("image/")
          ? opts.mimeType
          : guessImageMimeFromPath(opts.fileName || ".png") || "image/png";
      text = sanitizeExtractedText(
        await runVision({
          contextLabel,
          images: [{ label: contextLabel, mimeType, data: buf }],
        })
      );
    } else if (ext === "pdf") {
      const pages = await extractPagesFromPdfBuffer(buf);
      const xmlMerged = sanitizeExtractedText(pages.filter(Boolean).join("\n\n"));
      const avgCharsPerPage = pages.length > 0 ? xmlMerged.length / pages.length : 0;
      const isImageHeavyOrFormulaSparse =
        xmlMerged.length < 300 || (pages.length > 0 && avgCharsPerPage < 180);

      if (enableVision && isImageHeavyOrFormulaSparse) {
        const visionText = sanitizeExtractedText(
          await runVision({ contextLabel, pdfBuffer: buf })
        );
        if (visionText.length >= MIN_MEANINGFUL_CHARS) {
          text =
            xmlMerged.length >= MIN_MEANINGFUL_CHARS && visionText.length < xmlMerged.length * 1.2
              ? sanitizeExtractedText(`${xmlMerged}\n\n--- Transkripsi Visual & Rumus ---\n${visionText}`)
              : visionText;
        } else {
          text = xmlMerged;
        }
      } else {
        text = xmlMerged;
      }
    } else if (ext === "pptx") {
      const { combinedXmlText, images } = extractPptxSlidesAndImages(buf);
      if (enableVision && images.length > 0) {
        const visionText = sanitizeExtractedText(
          await runVision({ contextLabel, images })
        );
        if (visionText.length >= MIN_MEANINGFUL_CHARS) {
          text = combinedXmlText
            ? sanitizeExtractedText(
                `${combinedXmlText}\n\n--- Transkripsi Gambar & Rumus Slide ---\n${visionText}`
              )
            : visionText;
        } else {
          text = combinedXmlText;
        }
      } else {
        text = combinedXmlText;
      }
    } else if (ext === "docx") {
      const { xmlText, images } = extractDocxTextAndImages(buf);
      const shouldRunVision =
        enableVision && images.length > 0 && (xmlText.length < 400 || images.length <= 6);
      if (shouldRunVision) {
        const visionText = sanitizeExtractedText(
          await runVision({ contextLabel, images })
        );
        if (visionText.length >= MIN_MEANINGFUL_CHARS) {
          text = xmlText
            ? sanitizeExtractedText(
                `${xmlText}\n\n--- Transkripsi Gambar & Rumus Dokumen ---\n${visionText}`
              )
            : visionText;
        } else {
          text = xmlText;
        }
      } else {
        text = xmlText;
      }
    } else {
      text = sanitizeExtractedText(new TextDecoder("utf-8", { fatal: false }).decode(buf));
    }

    if (text.trim().length < MIN_MEANINGFUL_CHARS) {
      return { text: "", status: "empty" };
    }
    return { text, status: "extracted" };
  } catch (err) {
    console.warn(
      "[MaterialTextExtractor] Gagal mengekstrak teks:",
      err instanceof Error ? err.message : err
    );
    return { text: "", status: "empty" };
  }
}

export interface MaterialForTextExtraction {
  id: string;
  provider: string;
  fileUrl: string | null;
  fileName: string | null;
  materialType: string;
  extractedText: string | null;
  backupBlob?: {
    data: Uint8Array | Buffer;
    mimeType: string;
    fileName: string;
  } | null;
}

/**
 * Mengambil teks dari cache DB (`Material.extractedText`) atau mengekstrak sekali
 * dari DB Backup / Cloudinary HTTPS (dengan Vision OCR aktif untuk gambar, PPTX bergambar,
 * dan PDF scan/minim teks) lalu menyimpannya ke DB.
 */
export async function getOrExtractMaterialText(
  material: MaterialForTextExtraction,
  options?: { forceReextract?: boolean }
): Promise<{ text: string; status: "extracted" | "metadata_only"; note?: string }> {
  const forceReextract = Boolean(options?.forceReextract);
  if (
    !forceReextract &&
    material.extractedText &&
    material.extractedText.trim().length >= MIN_MEANINGFUL_CHARS
  ) {
    return { text: material.extractedText, status: "extracted" };
  }

  let buffer: Uint8Array | null = null;
  let mimeType: string | null = null;
  let fileName: string | null = material.fileName;

  if (material.provider === "DB_BACKUP" && material.backupBlob?.data) {
    buffer = new Uint8Array(material.backupBlob.data);
    mimeType = material.backupBlob.mimeType || null;
    fileName = material.backupBlob.fileName || material.fileName;
  } else if (material.provider === "CLOUDINARY" && isSafeCloudinaryFetchUrl(material.fileUrl)) {
    try {
      const response = await fetch(material.fileUrl!, {
        method: "GET",
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) {
        const contentLength = Number(response.headers.get("content-length") || "0");
        if (!contentLength || contentLength <= MAX_FETCH_BYTES) {
          mimeType = response.headers.get("content-type");
          const arrayBuf = await response.arrayBuffer();
          if (arrayBuf.byteLength > 0 && arrayBuf.byteLength <= MAX_FETCH_BYTES) {
            buffer = new Uint8Array(arrayBuf);
          }
        }
      }
    } catch (err) {
      console.warn(
        "[MaterialTextExtractor] Gagal mengunduh berkas Cloudinary:",
        err instanceof Error ? err.message : err
      );
    }
  } else {
    return {
      text: "",
      status: "metadata_only",
      note: "Materi berupa tautan eksternal atau format non-teks; menggunakan judul, deskripsi, dan catatan terkait.",
    };
  }

  if (!buffer) {
    return {
      text: "",
      status: "metadata_only",
      note: "Berkas materi tidak dapat dibaca saat ini; menggunakan judul, deskripsi, dan catatan terkait.",
    };
  }

  const extracted = await extractTextFromMaterialBuffer(buffer, {
    fileName,
    materialType: material.materialType,
    mimeType,
    enableVision: true,
  });

  if (extracted.status === "extracted" && extracted.text.length >= MIN_MEANINGFUL_CHARS) {
    try {
      await prisma.material.update({
        where: { id: material.id },
        data: {
          extractedText: extracted.text,
          extractedAt: new Date(),
        },
      });
    } catch (err) {
      console.warn(
        "[MaterialTextExtractor] Gagal menyimpan cache extractedText:",
        err instanceof Error ? err.message : err
      );
    }
    return { text: extracted.text, status: "extracted" };
  }

  return {
    text: "",
    status: "metadata_only",
    note:
      extracted.status === "legacy_office"
        ? "Berkas berformat .ppt/.doc lama (non-PPTX/DOCX); ekspor ke PDF atau .pptx/.docx agar isi slide, gambar, dan rumus terbaca penuh."
        : extracted.status === "unsupported"
          ? "Format berkas ini belum mendukung ekstraksi teks otomatis; menggunakan judul, deskripsi, dan catatan terkait."
          : "Berkas tidak memiliki teks terbaca (pastikan API key Gemini/Groq/OpenRouter aktif untuk membaca gambar/PDF scan).",
  };
}
