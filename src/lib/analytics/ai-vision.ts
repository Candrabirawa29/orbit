import { GoogleGenAI } from "@google/genai";

export const MAX_VISION_IMAGES_PER_MATERIAL = 12;
export const MAX_VISION_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export interface VisionImageInput {
  label: string;
  mimeType: string;
  data: Uint8Array;
}

export interface VisionExtractionParams {
  contextLabel: string;
  pdfBuffer?: Uint8Array;
  images?: VisionImageInput[];
}

export type VisionExtractorFn = (
  params: VisionExtractionParams
) => Promise<string>;

/**
 * Prompt OCR akademik terstruktur yang meminta transkripsi teks penuh,
 * konversi seluruh rumus ke LaTeX ($...$ / $$...$$), serta deskripsi ringkas diagram/tabel.
 */
export function buildAcademicOcrPrompt(contextLabel: string): string {
  return [
    `Kamu adalah sistem OCR & transkripsi akademik presisi tinggi untuk materi kuliah "${contextLabel}".`,
    "Ekstrak seluruh informasi yang terlihat dari gambar/halaman/slide yang diberikan dengan aturan ketat:",
    "1. TRANSKRIPSI TEKS: Salin seluruh teks yang terbaca (judul, poin, definisi, keterangan gambar, tabel, angka, satuan) dalam bahasa aslinya (Indonesia/Inggris). Jangan menambahkan opini atau menjawab soal.",
    "2. RUMUS & PERSAMAAN (WAJIB LATEX): Ubah SEMUA rumus matematika, fisika, kimia, dan elektronika (pecahan, pangkat, subskrip, huruf Yunani, integral, sigma, matriks, hukum rangkaian, dll.) menjadi sintaks LaTeX yang valid: inline `$...$` atau blok `$$...$$`.",
    "3. DIAGRAM, RANGKAIAN, & GRAFIK: Jika terdapat skema rangkaian, diagram blok, grafik/gelombang, atau flowchart, tulis deskripsi singkat komponen, label sumbu/nilai, dan hubungan utamanya dalam tanda `[Diagram: ...]`.",
    "4. STRUKTUR: Pertahankan penanda urutan bagian/slide seperti `--- Slide N ---` atau `--- Gambar N ---` sesuai label yang diberikan.",
    "5. JUJUR: Jika ada bagian yang buram atau tidak terbaca, tulis `[tidak terbaca]` — jangan mengarang.",
    "Keluarkan langsung hasil transkripsi dalam Markdown yang rapi tanpa kalimat pembuka/penutup.",
  ].join("\n");
}

function getUniqueGeminiVisionModels(env: Record<string, string | undefined>): string[] {
  const candidates = [
    env.GEMINI_VISION_MODEL?.trim(),
    "gemini-2.5-flash",
    env.GEMINI_MODEL?.trim() || "gemini-2.5-flash-lite",
  ].filter((m): m is string => Boolean(m));
  return Array.from(new Set(candidates));
}

async function runGeminiVisionPdf(
  params: { contextLabel: string; pdfBuffer: Uint8Array },
  apiKey: string,
  env: Record<string, string | undefined>
): Promise<string> {
  if (params.pdfBuffer.byteLength > MAX_VISION_PDF_BYTES) {
    return "";
  }
  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildAcademicOcrPrompt(params.contextLabel);
  const base64Pdf = Buffer.from(params.pdfBuffer).toString("base64");
  const models = getUniqueGeminiVisionModels(env);

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: "application/pdf",
                  data: base64Pdf,
                },
              },
            ],
          },
        ],
        config: {
          temperature: 0.1,
          maxOutputTokens: 4096,
          abortSignal: AbortSignal.timeout(35_000),
        },
      });
      const text = response.text?.trim() || "";
      if (text.length >= 20) return text;
    } catch (err) {
      console.warn(
        `[AiVision] Gemini PDF (${model}) gagal:`,
        err instanceof Error ? err.message : err
      );
    }
  }
  return "";
}

async function runGeminiVisionImagesBatch(
  contextLabel: string,
  batch: VisionImageInput[],
  apiKey: string,
  env: Record<string, string | undefined>
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildAcademicOcrPrompt(contextLabel);
  const models = getUniqueGeminiVisionModels(env);

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: prompt }];

  for (const img of batch) {
    parts.push({ text: `[Bagian: ${img.label}]` });
    parts.push({
      inlineData: {
        mimeType: img.mimeType,
        data: Buffer.from(img.data).toString("base64"),
      },
    });
  }

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          temperature: 0.1,
          maxOutputTokens: 4096,
          abortSignal: AbortSignal.timeout(35_000),
        },
      });
      const text = response.text?.trim() || "";
      if (text.length >= 20) return text;
    } catch (err) {
      console.warn(
        `[AiVision] Gemini Images (${model}) gagal:`,
        err instanceof Error ? err.message : err
      );
    }
  }
  return "";
}

async function runOpenAiVisionImagesBatch(
  provider: "groq" | "openrouter",
  contextLabel: string,
  batch: VisionImageInput[],
  apiKey: string,
  env: Record<string, string | undefined>
): Promise<string> {
  const endpoint =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://openrouter.ai/api/v1/chat/completions";
  const model =
    provider === "groq"
      ? env.GROQ_VISION_MODEL?.trim() || "meta-llama/llama-4-scout-17b-16e-instruct"
      : env.OPENROUTER_VISION_MODEL?.trim() || "openrouter/free";

  const contentParts: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [{ type: "text", text: buildAcademicOcrPrompt(contextLabel) }];

  for (const img of batch) {
    contentParts.push({ type: "text", text: `[Bagian: ${img.label}]` });
    const b64 = Buffer.from(img.data).toString("base64");
    contentParts.push({
      type: "image_url",
      image_url: { url: `data:${img.mimeType};base64,${b64}` },
    });
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    headers["X-Title"] = "Orbit Study Vision OCR";
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: contentParts }],
        temperature: 0.1,
        max_tokens: 4096,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.warn(`[AiVision] ${provider} HTTP ${res.status}:`, body.slice(0, 150));
      return "";
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || "";
  } catch (err) {
    console.warn(
      `[AiVision] ${provider} gagal:`,
      err instanceof Error ? err.message : err
    );
    return "";
  }
}

/**
 * Ekstraksi teks, rumus LaTeX, dan deskripsi diagram menggunakan model multimodal.
 * Rantai fallback: Gemini (PDF & Gambar) -> Groq Vision (Gambar) -> OpenRouter Vision (Gambar).
 * Selalu fail-safe mengembalikan "" bila seluruh provider gagal agar chat tidak crash.
 */
export async function extractTextWithVision(
  params: VisionExtractionParams,
  env: Record<string, string | undefined> = process.env
): Promise<string> {
  const geminiKey = env.GEMINI_API_KEY?.trim();
  const groqKey = env.GROQ_API_KEY?.trim();
  const openRouterKey = env.OPENROUTER_API_KEY?.trim();

  if (params.pdfBuffer && params.pdfBuffer.byteLength > 0) {
    if (geminiKey) {
      return runGeminiVisionPdf(
        { contextLabel: params.contextLabel, pdfBuffer: params.pdfBuffer },
        geminiKey,
        env
      );
    }
    return "";
  }

  const images = (params.images ?? []).slice(0, MAX_VISION_IMAGES_PER_MATERIAL);
  if (images.length === 0) return "";

  const chunks: string[] = [];

  // Batch hingga 6 gambar untuk Gemini (2 batch = maks 12 gambar)
  if (geminiKey) {
    for (let i = 0; i < images.length; i += 6) {
      const batch = images.slice(i, i + 6);
      const out = await runGeminiVisionImagesBatch(
        params.contextLabel,
        batch,
        geminiKey,
        env
      );
      if (out) chunks.push(out);
    }
    if (chunks.length > 0) return chunks.join("\n\n");
  }

  // Fallback Groq Vision (batch 4 gambar)
  if (groqKey) {
    for (let i = 0; i < images.length; i += 4) {
      const batch = images.slice(i, i + 4);
      const out = await runOpenAiVisionImagesBatch(
        "groq",
        params.contextLabel,
        batch,
        groqKey,
        env
      );
      if (out) chunks.push(out);
    }
    if (chunks.length > 0) return chunks.join("\n\n");
  }

  // Fallback OpenRouter Vision (batch 4 gambar)
  if (openRouterKey) {
    for (let i = 0; i < images.length; i += 4) {
      const batch = images.slice(i, i + 4);
      const out = await runOpenAiVisionImagesBatch(
        "openrouter",
        params.contextLabel,
        batch,
        openRouterKey,
        env
      );
      if (out) chunks.push(out);
    }
    if (chunks.length > 0) return chunks.join("\n\n");
  }

  return "";
}
