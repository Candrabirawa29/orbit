import { unzipSync, strFromU8 } from "fflate";
import { prisma } from "@/lib/prisma";

const MAX_FETCH_BYTES = 12 * 1024 * 1024; // 12 MB safety ceiling
const MIN_MEANINGFUL_CHARS = 40;
const DEFAULT_MAX_EXTRACTED_CHARS = 18_000;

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

/**
 * Ekstraksi teks dari berkas .docx menggunakan unzip murni JS (fflate)
 * tanpa dependensi native.
 */
export function extractTextFromDocxBuffer(buf: Uint8Array): string {
  const entries = unzipSync(buf);
  const docEntry = entries["word/document.xml"];
  if (!docEntry) return "";

  const xml = strFromU8(docEntry);
  const withBreaks = xml
    .replace(/<w:tab[^>]*\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<\/w:tr>/g, "\n")
    .replace(/<\/w:tc>/g, " | ")
    .replace(/<[^>]+>/g, "");

  return sanitizeExtractedText(decodeXmlEntities(withBreaks));
}

/**
 * Ekstraksi teks dari berkas .pptx dengan menjaga urutan nomor slide.
 */
export function extractTextFromPptxBuffer(buf: Uint8Array): string {
  const entries = unzipSync(buf);
  const slidePaths = Object.keys(entries)
    .map((key) => {
      const match = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(key);
      if (!match) return null;
      return { key, num: Number.parseInt(match[1], 10) };
    })
    .filter((item): item is { key: string; num: number } => item !== null)
    .sort((a, b) => a.num - b.num);

  if (slidePaths.length === 0) return "";

  const blocks: string[] = [];
  for (const slide of slidePaths) {
    const xml = strFromU8(entries[slide.key]);
    const textMatches = Array.from(xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)).map((m) =>
      decodeXmlEntities(m[1] || "")
    );
    const body = sanitizeExtractedText(
      xml
        .replace(/<a:br[^>]*\/>/g, "\n")
        .replace(/<\/a:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
    );
    const slideText = decodeXmlEntities(body || textMatches.join(" ")).trim();
    if (slideText) {
      blocks.push(`--- Slide ${slide.num} ---\n${slideText}`);
    }
  }

  return sanitizeExtractedText(blocks.join("\n\n"));
}

/**
 * Ekstraksi teks dari berkas PDF menggunakan unpdf (pure JS, serverless-friendly).
 */
export async function extractTextFromPdfBuffer(buf: Uint8Array): Promise<string> {
  const { extractText } = await import("unpdf");
  const result = await extractText(buf, { mergePages: true });
  const raw = Array.isArray(result.text) ? result.text.join("\n\n") : String(result.text || "");
  return sanitizeExtractedText(raw);
}

function detectExtension(opts: {
  fileName?: string | null;
  materialType?: string | null;
  mimeType?: string | null;
}): "pdf" | "docx" | "pptx" | "text" | "unsupported" {
  const lowerName = (opts.fileName || "").toLowerCase();
  const lowerMime = (opts.mimeType || "").toLowerCase();
  const lowerType = (opts.materialType || "").toUpperCase();

  if (lowerName.endsWith(".pdf") || lowerMime === "application/pdf") return "pdf";
  if (
    lowerName.endsWith(".docx") ||
    lowerMime.includes("wordprocessingml.document")
  ) {
    return "docx";
  }
  if (
    lowerName.endsWith(".pptx") ||
    lowerMime.includes("presentationml.presentation")
  ) {
    return "pptx";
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

  // Fallback jika nama berkas tidak ber-ekstensi eksplisit
  if (lowerType === "PDF") return "pdf";
  if (lowerType === "NOTES") return "text";

  return "unsupported";
}

export async function extractTextFromMaterialBuffer(
  buf: Uint8Array,
  opts: { fileName?: string | null; materialType?: string | null; mimeType?: string | null }
): Promise<{ text: string; status: "extracted" | "empty" | "unsupported" }> {
  if (!buf || buf.byteLength === 0) {
    return { text: "", status: "empty" };
  }

  const ext = detectExtension(opts);
  if (ext === "unsupported") {
    return { text: "", status: "unsupported" };
  }

  try {
    let text = "";
    if (ext === "pdf") {
      text = await extractTextFromPdfBuffer(buf);
    } else if (ext === "docx") {
      text = extractTextFromDocxBuffer(buf);
    } else if (ext === "pptx") {
      text = extractTextFromPptxBuffer(buf);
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
 * dari DB Backup / Cloudinary HTTPS lalu menyimpannya ke DB.
 */
export async function getOrExtractMaterialText(
  material: MaterialForTextExtraction
): Promise<{ text: string; status: "extracted" | "metadata_only"; note?: string }> {
  if (material.extractedText && material.extractedText.trim().length >= MIN_MEANINGFUL_CHARS) {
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
        signal: AbortSignal.timeout(10_000),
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
      extracted.status === "unsupported"
        ? "Format berkas ini belum mendukung ekstraksi teks otomatis (contoh: .doc/.ppt lama atau gambar); menggunakan judul, deskripsi, dan catatan terkait."
        : "Berkas tidak memiliki lapisan teks terbaca (kemungkinan PDF hasil scan/gambar); menggunakan judul, deskripsi, dan catatan terkait.",
  };
}
