import { z } from "zod";

export const AiMemorySectionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(60),
  items: z.array(z.string().trim().min(1).max(260)).max(10),
});

export const AiUserMemorySchema = z.object({
  overview: z.string().trim().max(700).default(""),
  sections: z.array(AiMemorySectionSchema).max(6),
  updatedAt: z.string().nullable().default(null),
});

export type AiMemorySection = z.infer<typeof AiMemorySectionSchema>;
export type AiUserMemory = z.infer<typeof AiUserMemorySchema>;

export const DEFAULT_MEMORY_SECTION_TEMPLATES: { id: string; title: string; placeholder: string }[] = [
  {
    id: "profile_bg",
    title: "Hal-Hal Utama & Latar Belakang",
    placeholder: "Mis. Pelajar/mahasiswa tingkat akhir, fokus persiapan riset atau kompetisi...",
  },
  {
    id: "academics_tech",
    title: "Studi, Minat & Proyek",
    placeholder: "Mis. Fokus Next.js/Flutter, topik prioritas, target proyek portofolio...",
  },
  {
    id: "habits_routine",
    title: "Olahraga, Rutinitas & Aktivitas",
    placeholder: "Mis. Olahraga rutin malam, jam belajar efektif, target tidur...",
  },
  {
    id: "values_style",
    title: "Nilai, Gaya Belajar & Cara Berpikir",
    placeholder: "Mis. Suka koreksi terstruktur & spesifik, menyukai contoh konkret...",
  },
];

export function createEmptyAiMemory(): AiUserMemory {
  return {
    overview: "",
    sections: DEFAULT_MEMORY_SECTION_TEMPLATES.map((tpl) => ({
      id: tpl.id,
      title: tpl.title,
      items: [],
    })),
    updatedAt: null,
  };
}

export function normalizeAiMemory(raw: unknown): AiUserMemory {
  if (!raw || typeof raw !== "object") {
    return createEmptyAiMemory();
  }

  const candidate = raw as {
    overview?: unknown;
    sections?: unknown;
    updatedAt?: unknown;
  };

  const overview = typeof candidate.overview === "string" ? candidate.overview.trim().slice(0, 700) : "";
  const updatedAt = typeof candidate.updatedAt === "string" ? candidate.updatedAt : null;

  const rawSections = Array.isArray(candidate.sections) ? candidate.sections : [];
  const normalizedSections: AiMemorySection[] = [];
  const seenIds = new Set<string>();

  for (const sec of rawSections) {
    if (!sec || typeof sec !== "object") continue;
    const s = sec as { id?: unknown; title?: unknown; items?: unknown };
    const id = typeof s.id === "string" && s.id.trim() ? s.id.trim().slice(0, 40) : `sec_${normalizedSections.length + 1}`;
    const title = typeof s.title === "string" && s.title.trim() ? s.title.trim().slice(0, 60) : "Catatan Lainnya";
    const items = Array.isArray(s.items)
      ? s.items
          .map((item) => (typeof item === "string" ? item.trim().slice(0, 260) : ""))
          .filter(Boolean)
          .slice(0, 10)
      : [];

    if (!seenIds.has(id) && normalizedSections.length < 6) {
      seenIds.add(id);
      normalizedSections.push({ id, title, items });
    }
  }

  // Pastikan 4 kategori bawaan tetap ada bila semua belum pernah diisi
  if (normalizedSections.length === 0) {
    return {
      overview,
      sections: DEFAULT_MEMORY_SECTION_TEMPLATES.map((tpl) => ({
        id: tpl.id,
        title: tpl.title,
        items: [],
      })),
      updatedAt,
    };
  }

  return {
    overview,
    sections: normalizedSections,
    updatedAt,
  };
}

export function hasAiMemoryContent(memory: AiUserMemory): boolean {
  if (memory.overview.trim().length > 0) return true;
  return memory.sections.some((sec) => sec.items.length > 0);
}

const MAX_MEMORY_PROMPT_CHARS = 2200;

/**
 * Mengubah memori user menjadi teks ringkas agar irit token di Gemini/Groq/OpenRouter.
 */
export function formatAiMemoryForPrompt(rawMemory: unknown): string {
  const memory = normalizeAiMemory(rawMemory);
  if (!hasAiMemoryContent(memory)) return "";

  const lines: string[] = [];
  if (memory.overview.trim()) {
    lines.push(`Overview: ${memory.overview.trim()}`);
  }

  for (const sec of memory.sections) {
    if (sec.items.length === 0) continue;
    lines.push(`- ${sec.title}:`);
    for (const item of sec.items) {
      lines.push(`  * ${item}`);
    }
  }

  const joined = lines.join("\n").slice(0, MAX_MEMORY_PROMPT_CHARS);
  return `[MEMORI JANGKA PANJANG PENGGUNA (Konteks personal lintas percakapan, dapat diedit oleh pengguna)]:\n${joined}`;
}

const EXPLICIT_MEMORY_KEYWORDS =
  /\b(ingat|catat|memori|memory|simpan|mulai sekarang|jangan panggil|panggil aku|kesukaan|hobi|hobiku|jadwalku|latihan|belajar|topik|proyek|prinsip|karakterku|tentang aku)\b/i;

const PERSONAL_CONTEXT_KEYWORDS =
  /\b(target|olahraga|gym|tidur|malam|pagi|fokus|nilai|jadwal|proyek|riset|deadline)\b/i;

/**
 * Menentukan apakah giliran chat ini layak memicu pembaruan memori otomatis di latar
 * tanpa menghabiskan kuota free-tier untuk sapaan singkat atau pertanyaan metrik rutin.
 */
export function shouldTriggerAutoMemoryUpdate(
  userPrompt: string,
  recentMessageCount: number
): boolean {
  const clean = userPrompt.trim();
  if (clean.length < 24) return false;
  if (EXPLICIT_MEMORY_KEYWORDS.test(clean)) return true;
  if (clean.length >= 90 && PERSONAL_CONTEXT_KEYWORDS.test(clean)) return true;
  if (recentMessageCount > 0 && recentMessageCount % 6 === 0 && clean.length >= 40) return true;
  return false;
}

/**
 * Mem-parse respons JSON dari LLM menjadi AiUserMemory tervalidasi.
 */
export function parseMemoryJsonResponse(
  rawText: string,
  fallbackMemory: AiUserMemory
): AiUserMemory | null {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const jsonStart = stripped.indexOf("{");
  const jsonEnd = stripped.lastIndexOf("}");
  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
    return null;
  }

  try {
    const parsedJson = JSON.parse(stripped.slice(jsonStart, jsonEnd + 1));
    const normalized = normalizeAiMemory({
      ...parsedJson,
      updatedAt: new Date().toISOString(),
    });
    if (!hasAiMemoryContent(normalized) && hasAiMemoryContent(fallbackMemory)) {
      return fallbackMemory;
    }
    return normalized;
  } catch {
    return null;
  }
}

export function buildMemoryExtractionPrompt(
  currentMemory: AiUserMemory,
  recentMessages: Array<{ role: string; content: string; mode?: string }>
): { systemInstruction: string; userPrompt: string } {
  const systemInstruction = `
Anda adalah modul penyusun **User Memory Summary** untuk platform belajar **Orbit**.
Tugas Anda mengekstrak fakta jangka panjang yang relevan tentang pengguna dari riwayat percakapan lalu menggabungkannya dengan memori yang sudah ada (gaya ringkas ala memori ChatGPT & Gemini).

ATURAN KETAT:
1. Keluaran HARUS berupa JSON valid saja, tanpa teks pembuka atau penutup di luar JSON.
2. Struktur JSON tepat seperti ini:
{
  "overview": "1 paragraf singkat (maks 500 karakter) gambaran utama pengguna & preferensi gaya responnya.",
  "sections": [
    { "id": "profile_bg", "title": "Hal-Hal Utama & Latar Belakang", "items": ["..."] },
    { "id": "academics_tech", "title": "Kuliah, Minat & Proyek", "items": ["..."] },
    { "id": "habits_routine", "title": "Olahraga, Rutinitas & Aktivitas", "items": ["..."] },
    { "id": "values_style", "title": "Nilai, Gaya Belajar & Cara Berpikir", "items": ["..."] }
  ]
}
3. PERTAHANKAN seluruh fakta valid dan suntingan manual yang sudah ada di memori saat ini, KECUALI jika pengguna secara eksplisit mengoreksi atau meminta mengubahnya.
4. Simpan HANYA fakta persisten yang berguna untuk personalisasi belajar & interaksi jangka panjang (nama/latar belakang, jurusan, hobi, rutinitas olahraga/jadwal, nilai/prinsip hidup, gaya umpan balik yang disukai/tidak disukai, topik belajar).
5. JANGAN simpan pertanyaan sesaat seperti "berapa menit belajarku minggu ini?" atau angka metrik statistik harian yang sudah ada di database.
6. Jangan pernah menyertakan rahasia keamanan/password/API key, maupun informasi sensitif terkait agama, ibadah, kesehatan mental, atau relasi keluarga. Tulis tiap item secara padat dan natural dalam Bahasa Indonesia (sudut pandang "kamu").
`.trim();

  const condensedTranscript = recentMessages
    .slice(-16)
    .map((m) => `[${m.role === "assistant" ? "AI" : "User"}]: ${m.content.slice(0, 500)}`)
    .join("\n");

  const userPrompt = `MEMORI SAAT INI:
${JSON.stringify(currentMemory)}

PERCAKAPAN TERBARU:
${condensedTranscript}

Perbarui memori di atas dalam format JSON murni:`;

  return { systemInstruction, userPrompt };
}
