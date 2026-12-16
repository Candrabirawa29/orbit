import {
  extractPlainTextFromProseMirror,
  type ProseMirrorNode,
} from "./knowledge-logic";

export interface InstantNoteRecallItem {
  id: string;
  prompt: string;
  cueType: "heading" | "definition" | "paragraph";
  answer: string;
  summary: string;
}

export interface ExtractedRecallCardDraft {
  term: string;
  shortDefinition: string;
  body: string;
  tags: string[];
}

function summarizeAnswer(text: string, maxLen = 180): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  if (singleLine.length <= maxLen) return singleLine;
  return `${singleLine.slice(0, maxLen - 3).trimEnd()}...`;
}

function nodeToText(node: ProseMirrorNode | undefined): string {
  if (!node) return "";
  return extractPlainTextFromProseMirror(node);
}

/**
 * Ekstrak unit Uji Ingatan Instan langsung dari dokumen Tiptap/ProseMirror tanpa AI.
 * Prioritas ekstraksi:
 * 1. Heading-based (Cornell / Notion Toggle): setiap H1/H2/H3 jadi soal, isi di bawahnya jadi jawaban.
 * 2. Definition / Key-Value: baris "Istilah: penjelasan" atau teks bold di awal kalimat.
 * 3. Paragraph Chunk: potongan paragraf bermakna dengan pemicu awal kalimat.
 */
export function extractInstantRecallItemsFromDoc(
  docJson: unknown,
  docTitle: string,
  maxItems = 20
): InstantNoteRecallItem[] {
  const root = docJson as ProseMirrorNode | null | undefined;
  const blocks = Array.isArray(root?.content) ? root.content : [];

  // Strategi 1: Berbasis Heading (H1 / H2 / H3)
  const headingItems: InstantNoteRecallItem[] = [];
  let currentHeading: string | null = null;
  let currentAnswerChunks: string[] = [];

  const flushHeading = () => {
    if (!currentHeading) return;
    const answer = currentAnswerChunks.join("\n\n").trim();
    if (answer.length >= 8) {
      headingItems.push({
        id: `h-${headingItems.length + 1}`,
        prompt: currentHeading,
        cueType: "heading",
        answer,
        summary: summarizeAnswer(answer),
      });
    }
    currentHeading = null;
    currentAnswerChunks = [];
  };

  for (const block of blocks) {
    if (block.type === "heading") {
      flushHeading();
      const headingText = nodeToText(block).trim();
      if (headingText.length >= 2) {
        currentHeading = headingText;
      }
    } else if (currentHeading) {
      const txt = nodeToText(block).trim();
      if (txt) {
        currentAnswerChunks.push(txt);
      }
    }
  }
  flushHeading();

  if (headingItems.length > 0) {
    return headingItems.slice(0, maxItems);
  }

  // Strategi 2: Deteksi pola "Istilah: penjelasan" / "Konsep — penjelasan" di tiap baris/bullet
  const plainText = extractPlainTextFromProseMirror(docJson);
  const rawLines = plainText
    .split(/\n+/)
    .map((line) => line.replace(/^[-*•\d.)]+\s+/, "").trim())
    .filter((line) => line.length >= 12);

  const defItems: InstantNoteRecallItem[] = [];
  for (const line of rawLines) {
    const match = /^([^:—–-]{2,80})\s*(?::|—|–|\s-\s)\s*(.{10,})$/.exec(line);
    if (match) {
      const term = match[1].trim();
      const explanation = match[2].trim();
      if (term.length >= 2 && explanation.length >= 10) {
        defItems.push({
          id: `d-${defItems.length + 1}`,
          prompt: term,
          cueType: "definition",
          answer: explanation,
          summary: summarizeAnswer(explanation),
        });
      }
    }
  }

  if (defItems.length > 0) {
    return defItems.slice(0, maxItems);
  }

  // Strategi 3: Fallback per paragraf bermakna
  const paragraphItems: InstantNoteRecallItem[] = [];
  const paragraphs = plainText
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 20);

  const chunks = paragraphs.length > 0 ? paragraphs : rawLines;
  const cleanTitle = docTitle.trim() || "Catatan ini";

  for (let i = 0; i < chunks.length && paragraphItems.length < maxItems; i++) {
    const chunk = chunks[i];
    const words = chunk.split(/\s+/).filter(Boolean);
    const cuePrefix = words.slice(0, Math.min(6, words.length)).join(" ");
    const prompt =
      words.length > 8
        ? `${cleanTitle} — Bagian ${i + 1}: "${cuePrefix}..."`
        : `${cleanTitle} — Poin ${i + 1}`;

    paragraphItems.push({
      id: `p-${paragraphItems.length + 1}`,
      prompt,
      cueType: "paragraph",
      answer: chunk,
      summary: summarizeAnswer(chunk),
    });
  }

  return paragraphItems;
}

/**
 * Parsing aman hasil JSON kartu FSRS dari respons AI (mendukung code fence Markdown).
 */
export function parseAiExtractedRecallCards(
  rawText: string,
  maxCards = 8
): ExtractedRecallCardDraft[] {
  if (!rawText || typeof rawText !== "string") return [];

  let cleaned = rawText.trim();
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(cleaned);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  const startIdx = Math.min(
    ...[cleaned.indexOf("["), cleaned.indexOf("{")].filter((idx) => idx >= 0)
  );
  if (!Number.isFinite(startIdx) || startIdx < 0) return [];

  const candidateJson = cleaned.slice(startIdx);
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidateJson);
  } catch {
    // Coba potong hingga penutup array/objek terakhir jika ada teks tambahan sesudah JSON
    const lastBracket = Math.max(
      candidateJson.lastIndexOf("]"),
      candidateJson.lastIndexOf("}")
    );
    if (lastBracket <= 0) return [];
    try {
      parsed = JSON.parse(candidateJson.slice(0, lastBracket + 1));
    } catch {
      return [];
    }
  }

  const rawList: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed &&
      typeof parsed === "object" &&
      Array.isArray((parsed as { cards?: unknown[] }).cards)
    ? (parsed as { cards: unknown[] }).cards
    : [];

  const seen = new Set<string>();
  const results: ExtractedRecallCardDraft[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawTerm =
      typeof rec.term === "string"
        ? rec.term
        : typeof rec.question === "string"
        ? rec.question
        : "";
    const rawBody =
      typeof rec.body === "string"
        ? rec.body
        : typeof rec.answer === "string"
        ? rec.answer
        : "";
    const rawShort =
      typeof rec.shortDefinition === "string"
        ? rec.shortDefinition
        : typeof rec.summary === "string"
        ? rec.summary
        : "";

    const term = rawTerm.trim().slice(0, 120);
    const body = rawBody.trim().slice(0, 4000);
    if (!term || !body) continue;

    const dedupeKey = term.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const shortDefinition = (rawShort.trim() || summarizeAnswer(body, 180)).slice(
      0,
      300
    );

    const rawTags = Array.isArray(rec.tags) ? rec.tags : [];
    const tags = Array.from(
      new Set(
        rawTags
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.trim().toLowerCase().slice(0, 32))
          .filter(Boolean)
      )
    ).slice(0, 4);

    results.push({ term, shortDefinition, body, tags });
    if (results.length >= maxCards) break;
  }

  return results;
}
