import { describe, test } from "node:test";
import assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import { strToU8, zipSync } from "fflate";
import {
  extractTextFromDocxBuffer,
  extractTextFromMaterialBuffer,
  extractTextFromPptxBuffer,
  isSafeCloudinaryFetchUrl,
  sanitizeExtractedText,
} from "../src/lib/analytics/material-text-extractor";
import { deriveThreadTitle } from "../src/lib/analytics/ai-coach";
import { buildAiSystemInstruction } from "../src/lib/analytics/ai-persona";

describe("AI Multi-Thread & Material Text Extraction", () => {
  test("1. isSafeCloudinaryFetchUrl hanya mengizinkan https://res.cloudinary.com", () => {
    assert.strictEqual(
      isSafeCloudinaryFetchUrl("https://res.cloudinary.com/demo/raw/upload/v1/orbit/eld.pdf"),
      true
    );
    assert.strictEqual(
      isSafeCloudinaryFetchUrl("http://res.cloudinary.com/demo/raw/upload/v1/orbit/eld.pdf"),
      false
    );
    assert.strictEqual(isSafeCloudinaryFetchUrl("https://localhost:3000/secret.pdf"), false);
    assert.strictEqual(isSafeCloudinaryFetchUrl("http://127.0.0.1/latest/meta-data"), false);
    assert.strictEqual(isSafeCloudinaryFetchUrl("http://169.254.169.254/latest/meta-data"), false);
    assert.strictEqual(isSafeCloudinaryFetchUrl("https://evil.example.com/file.pdf"), false);
    assert.strictEqual(isSafeCloudinaryFetchUrl("https://res.cloudinary.com.evil.com/x.pdf"), false);
    assert.strictEqual(isSafeCloudinaryFetchUrl(""), false);
    assert.strictEqual(isSafeCloudinaryFetchUrl(null), false);
  });

  test("2. sanitizeExtractedText menghapus null byte, control char, dan memotong batas karakter", () => {
    const dirty = "Bab 1\u0000 Dioda\u0007\r\n\r\n\r\n\r\nTegangan   maju  0,7V   \n";
    assert.strictEqual(sanitizeExtractedText(dirty), "Bab 1 Dioda\n\nTegangan maju 0,7V");
    assert.strictEqual(sanitizeExtractedText("a".repeat(200), 50).length, 50);
  });

  test("3. extractTextFromDocxBuffer membaca paragraf word/document.xml dan decode entitas XML", () => {
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      "<w:document><w:body>" +
      "<w:p><w:r><w:t>Hukum Ohm &amp; Dioda PN Junction</w:t></w:r></w:p>" +
      "<w:p><w:r><w:t>Arus mengalir saat tegangan V &gt; 0.7V.</w:t></w:r></w:p>" +
      "</w:body></w:document>";
    const zipped = zipSync({ "word/document.xml": strToU8(xml) });
    const text = extractTextFromDocxBuffer(zipped);

    assert.ok(text.includes("Hukum Ohm & Dioda PN Junction"));
    assert.ok(text.includes("Arus mengalir saat tegangan V > 0.7V."));
  });

  test("4. extractTextFromPptxBuffer mengekstrak teks sesuai urutan nomor slide", () => {
    const slide2 =
      "<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Penyearah Gelombang Penuh</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>";
    const slide1 =
      "<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Pengantar Elektronika Dasar</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>";

    const zipped = zipSync({
      "ppt/slides/slide2.xml": strToU8(slide2),
      "ppt/slides/slide1.xml": strToU8(slide1),
    });

    const text = extractTextFromPptxBuffer(zipped);
    const idx1 = text.indexOf("--- Slide 1 ---");
    const idx2 = text.indexOf("--- Slide 2 ---");
    assert.ok(idx1 !== -1 && idx2 !== -1 && idx1 < idx2, "Slide 1 harus tampil sebelum Slide 2");
    assert.ok(text.includes("Pengantar Elektronika Dasar"));
    assert.ok(text.includes("Penyearah Gelombang Penuh"));
  });

  test("5. extractTextFromMaterialBuffer menangani TXT, buffer kosong, dan format tidak didukung", async () => {
    const content =
      "Transistor Bipolar Junction (BJT) memiliki tiga kaki utama: Basis, Kolektor, dan Emitor untuk penguatan arus.";
    const txtRes = await extractTextFromMaterialBuffer(strToU8(content), {
      fileName: "catatan-bjt.txt",
      materialType: "NOTES",
    });
    assert.strictEqual(txtRes.status, "extracted");
    assert.ok(txtRes.text.includes("Transistor Bipolar Junction"));

    const emptyRes = await extractTextFromMaterialBuffer(new Uint8Array(), {
      fileName: "kosong.txt",
    });
    assert.strictEqual(emptyRes.status, "empty");

    const imgRes = await extractTextFromMaterialBuffer(strToU8("fake binary bytes"), {
      fileName: "diagram.png",
      mimeType: "image/png",
      materialType: "DOC",
    });
    assert.strictEqual(imgRes.status, "unsupported");
  });

  test("6. deriveThreadTitle memprioritaskan judul kustom, lalu label sumber, lalu potongan prompt pertama", () => {
    assert.strictEqual(
      deriveThreadTitle({
        customTitle: "  Diskusi UTS Eldas  ",
        sourceLabel: "Bab 3 Dioda",
        firstPrompt: "Apa itu bias maju?",
      }),
      "Diskusi UTS Eldas"
    );
    assert.strictEqual(
      deriveThreadTitle({
        sourceLabel: "Bab 3 Dioda.pdf",
        firstPrompt: "Jelaskan halaman 1",
      }),
      "Bab 3 Dioda.pdf"
    );
    assert.strictEqual(
      deriveThreadTitle({
        firstPrompt: "Bagaimana cara menghitung resistansi paralel dari tiga resistor berbeda nilai?",
      }),
      "Bagaimana cara menghitung resistansi paralel dari tiga re..."
    );
    assert.strictEqual(deriveThreadTitle({}), "Obrolan Baru");
  });

  test("7. buildAiSystemInstruction menyuntikkan instruksi tutor sumber spesifik dan catatan jujur metadata_only", () => {
    const extractedPrompt = buildAiSystemInstruction(undefined, {
      isCasualGreeting: true,
      groundedSource: {
        sourceType: "MATERIAL",
        label: "Bab 3 Dioda.pdf",
        status: "extracted",
      },
    });
    assert.ok(extractedPrompt.includes("MODE TUTOR & BRAINSTORMING SUMBER SPESIFIK"));
    assert.ok(extractedPrompt.includes("Bab 3 Dioda.pdf"));
    assert.ok(
      !extractedPrompt.includes("INSTRUKSI SAPAAN RINGAN"),
      "Thread bersumber materi tidak boleh memotong konteks sebagai sapaan ringan"
    );

    const metadataPrompt = buildAiSystemInstruction(undefined, {
      groundedSource: {
        sourceType: "MATERIAL",
        label: "Slide Scan.pdf",
        status: "metadata_only",
      },
    });
    assert.ok(metadataPrompt.includes("tidak dapat diekstrak otomatis"));
    assert.ok(metadataPrompt.includes("jangan pernah mengarang isi halaman"));
  });

  test("8. StudyCoachChat & CourseDetailTabs terhubung dengan shortcut Tanya AI dan multi-thread UI", () => {
    const chatSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/analytics/StudyCoachChat.tsx"),
      "utf-8"
    );
    const courseTabsSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/courses/CourseDetailTabs.tsx"),
      "utf-8"
    );
    const migSrc = fs.readFileSync(
      path.join(
        process.cwd(),
        "prisma/migrations/20261223111500_ai_chat_threads_and_material_text/migration.sql"
      ),
      "utf-8"
    );

    assert.ok(chatSrc.includes("AiSourcePickerDialog"));
    assert.ok(chatSrc.includes("X-Ai-Thread-Id"));
    assert.ok(chatSrc.includes("PanelLeftClose"));
    assert.ok(chatSrc.includes("PanelLeftOpen"));
    assert.ok(!chatSrc.includes(">Chat Baru<"), "Tombol Chat Baru yang redundan harus dihapus");
    assert.ok(courseTabsSrc.includes("/app/coach?materialId="));
    assert.ok(courseTabsSrc.includes("/app/coach?courseId="));
    assert.ok(migSrc.includes('ALTER TABLE "ai_chat_threads" ENABLE ROW LEVEL SECURITY'));
  });

  test("9. Sidebar utama (AppShell/Navbar/Sidebar) mendukung mode collapsible desktop", () => {
    const appShellSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/layout/AppShell.tsx"),
      "utf-8"
    );
    const navbarSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/layout/Navbar.tsx"),
      "utf-8"
    );
    const sidebarSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/layout/Sidebar.tsx"),
      "utf-8"
    );

    assert.ok(appShellSrc.includes("sidebarCollapsed"));
    assert.ok(appShellSrc.includes("onToggleSidebar"));
    assert.ok(navbarSrc.includes("onToggleSidebar"));
    assert.ok(navbarSrc.includes("PanelLeftClose"));
    assert.ok(navbarSrc.includes("PanelLeftOpen"));
    assert.ok(sidebarSrc.includes("-translate-x-full"));
  });
});
