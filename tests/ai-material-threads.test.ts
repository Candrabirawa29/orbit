import { describe, test } from "node:test";
import assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import { strToU8, zipSync } from "fflate";
import {
  extractDocxTextAndImages,
  extractPptxSlidesAndImages,
  extractTextFromDocxBuffer,
  extractTextFromMaterialBuffer,
  extractTextFromPptxBuffer,
  isSafeCloudinaryFetchUrl,
  sanitizeExtractedText,
} from "../src/lib/analytics/material-text-extractor";
import { buildAcademicOcrPrompt } from "../src/lib/analytics/ai-vision";
import {
  MAX_AI_THREAD_SOURCES,
  normalizeThreadSources,
} from "../src/lib/analytics/ai-sources";
import { deriveThreadTitle } from "../src/lib/analytics/ai-coach";
import { buildAiSystemInstruction } from "../src/lib/analytics/ai-persona";

describe("AI Multi-Thread, Multi-Source & Vision OCR Extraction", () => {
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

  test("3. extractTextFromDocxBuffer & extractDocxTextAndImages membaca teks dan gambar media", () => {
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      "<w:document><w:body>" +
      "<w:p><w:r><w:t>Hukum Ohm &amp; Dioda PN Junction</w:t></w:r></w:p>" +
      "<w:p><w:r><w:t>Arus mengalir saat tegangan V &gt; 0.7V.</w:t></w:r></w:p>" +
      "</w:body></w:document>";
    const fakeFormulaPng = new Uint8Array(6000).fill(0x89);
    const tinyIconPng = new Uint8Array(500).fill(0x89);

    const zipped = zipSync({
      "word/document.xml": strToU8(xml),
      "word/media/image1.png": fakeFormulaPng,
      "word/media/icon.png": tinyIconPng,
    });
    const text = extractTextFromDocxBuffer(zipped);
    assert.ok(text.includes("Hukum Ohm & Dioda PN Junction"));
    assert.ok(text.includes("Arus mengalir saat tegangan V > 0.7V."));

    const withImages = extractDocxTextAndImages(zipped);
    assert.strictEqual(withImages.images.length, 1, "Ikon kecil < 4KB harus dilewati");
    assert.strictEqual(withImages.images[0].mimeType, "image/png");
  });

  test("4. extractPptxSlidesAndImages mengurutkan slide & memfilter logo berulang serta ikon kecil", () => {
    const slide1 =
      "<p:sld><a:p><a:r><a:t>Pengantar Elektronika Dasar</a:t></a:r></a:p></p:sld>";
    const slide2 =
      "<p:sld><a:p><a:r><a:t>Penyearah Gelombang Penuh</a:t></a:r></a:p></p:sld>";
    const slide3 =
      "<p:sld><a:p><a:r><a:t>Rangkaian Dioda Zener</a:t></a:r></a:p></p:sld>";

    const relsWithLogoAndFormula =
      '<?xml version="1.0"?><Relationships>' +
      '<Relationship Id="rId1" Target="../media/logo.png"/>' +
      '<Relationship Id="rId2" Target="../media/rumus_dioda.png"/>' +
      '<Relationship Id="rId3" Target="../media/tiny.png"/>' +
      "</Relationships>";
    const relsLogoOnly =
      '<?xml version="1.0"?><Relationships>' +
      '<Relationship Id="rId1" Target="../media/logo.png"/>' +
      "</Relationships>";

    const zipped = zipSync({
      "ppt/slides/slide2.xml": strToU8(slide2),
      "ppt/slides/slide1.xml": strToU8(slide1),
      "ppt/slides/slide3.xml": strToU8(slide3),
      "ppt/slides/_rels/slide1.xml.rels": strToU8(relsLogoOnly),
      "ppt/slides/_rels/slide2.xml.rels": strToU8(relsWithLogoAndFormula),
      "ppt/slides/_rels/slide3.xml.rels": strToU8(relsLogoOnly),
      "ppt/media/logo.png": new Uint8Array(8000).fill(1),
      "ppt/media/rumus_dioda.png": new Uint8Array(9000).fill(2),
      "ppt/media/tiny.png": new Uint8Array(300).fill(3),
    });

    const text = extractTextFromPptxBuffer(zipped);
    const idx1 = text.indexOf("--- Slide 1 ---");
    const idx2 = text.indexOf("--- Slide 2 ---");
    assert.ok(idx1 !== -1 && idx2 !== -1 && idx1 < idx2, "Slide 1 harus tampil sebelum Slide 2");

    const parsed = extractPptxSlidesAndImages(zipped);
    assert.strictEqual(
      parsed.images.length,
      1,
      "Logo berulang (>=50% slide) dan ikon kecil harus difilter, rumus_dioda.png harus dipertahankan"
    );
    assert.strictEqual(parsed.images[0].slideNum, 2);
  });

  test("5. extractTextFromMaterialBuffer menjalankan Vision OCR untuk gambar langsung & gambar rumus di PPTX", async () => {
    let visionCalls = 0;
    const mockVision = async () => {
      visionCalls += 1;
      return "--- Slide 1 ---\nTegangan dioda silikon: $$V_D \\approx 0.7\\text{ V}$$, arus Shockley $I_D = I_S (e^{V_D / (n V_T)} - 1)$.";
    };

    const imgRes = await extractTextFromMaterialBuffer(new Uint8Array(5000).fill(0xff), {
      fileName: "rumus-eld.png",
      mimeType: "image/png",
      enableVision: true,
      visionExtractor: mockVision,
    });
    assert.strictEqual(imgRes.status, "extracted");
    assert.ok(imgRes.text.includes("V_D \\approx 0.7"));
    assert.strictEqual(visionCalls, 1);

    const pptxZip = zipSync({
      "ppt/slides/slide1.xml": strToU8("<p:sld><a:p><a:r><a:t>Persamaan Dioda</a:t></a:r></a:p></p:sld>"),
      "ppt/slides/_rels/slide1.xml.rels": strToU8(
        '<Relationships><Relationship Id="rId1" Target="../media/eq.png"/></Relationships>'
      ),
      "ppt/media/eq.png": new Uint8Array(6500).fill(9),
    });

    const pptxRes = await extractTextFromMaterialBuffer(pptxZip, {
      fileName: "eld-bab3.pptx",
      materialType: "PPT",
      enableVision: true,
      visionExtractor: mockVision,
    });
    assert.strictEqual(pptxRes.status, "extracted");
    assert.ok(pptxRes.text.includes("Persamaan Dioda"));
    assert.ok(pptxRes.text.includes("Shockley"));
    assert.strictEqual(visionCalls, 2);
  });

  test("6. extractTextFromMaterialBuffer menangani TXT, buffer kosong, dan format tidak didukung", async () => {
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

    const disabledImgRes = await extractTextFromMaterialBuffer(strToU8("fake binary bytes"), {
      fileName: "diagram.png",
      mimeType: "image/png",
      enableVision: false,
    });
    assert.strictEqual(disabledImgRes.status, "unsupported");
  });

  test("7. normalizeThreadSources melakukan validasi UUID, deduplikasi, dan batas maksimal 6 sumber", () => {
    const ids = [
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
      "77777777-7777-4777-8777-777777777777",
    ];
    const normalized = normalizeThreadSources([
      { type: "MATERIAL", id: ids[0] },
      { type: "MATERIAL", id: ids[0] }, // duplicate
      { type: "INVALID", id: ids[1] }, // invalid type
      { type: "COURSE", id: "not-a-uuid" }, // invalid uuid
      { type: "COURSE", id: ids[1] },
      { type: "DOCUMENT", id: ids[2] },
      { type: "MATERIAL", id: ids[3] },
      { type: "MATERIAL", id: ids[4] },
      { type: "MATERIAL", id: ids[5] },
      { type: "MATERIAL", id: ids[6] },
    ]);

    assert.strictEqual(normalized.length, MAX_AI_THREAD_SOURCES);
    assert.strictEqual(normalized[0].id, ids[0]);
    assert.strictEqual(normalized[1].id, ids[1]);
  });

  test("8. deriveThreadTitle mendukung judul kustom, multi-sumber, satu sumber, dan prompt pertama", () => {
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
        sourceLabels: ["Bab 1 Dioda", "Bab 2 BJT", "Bab 3 MOSFET"],
      }),
      "Bab 1 Dioda + 2 sumber"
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

  test("9. buildAcademicOcrPrompt & buildAiSystemInstruction memuat aturan rumus LaTeX & sintesis multi-sumber", () => {
    const ocrPrompt = buildAcademicOcrPrompt("Eldas Bab 3.pptx");
    assert.ok(ocrPrompt.includes("LaTeX"));
    assert.ok(ocrPrompt.includes("$$...$$"));
    assert.ok(ocrPrompt.includes("[Diagram:"));

    const multiPrompt = buildAiSystemInstruction(undefined, {
      isCasualGreeting: true,
      groundedSource: {
        sourceType: "MULTI",
        label: "Bab 1 Dioda + 1 sumber lainnya",
        labels: ["Bab 1 Dioda", "Bab 2 Transistor"],
        sourceCount: 2,
        status: "extracted",
      },
    });
    assert.ok(multiPrompt.includes("gabungan 2 sumber belajar".toUpperCase()));
    assert.ok(multiPrompt.includes("RUMUS & PERSAMAAN"));
    assert.ok(multiPrompt.includes("LaTeX"));
    assert.ok(!multiPrompt.includes("INSTRUKSI SAPAAN RINGAN"));
  });

  test("10. StudyCoachChat, CourseDetailTabs, dan migrasi multi-source terhubung lengkap", () => {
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
    assert.ok(chatSrc.includes("Baca Ulang OCR"));
    assert.ok(chatSrc.includes("/api/study-coach/sources/reextract"));
    assert.ok(chatSrc.includes("PanelLeftClose"));
    assert.ok(chatSrc.includes("PanelLeftOpen"));
    assert.ok(!chatSrc.includes(">Chat Baru<"), "Tombol Chat Baru yang redundan harus dihapus");
    assert.ok(courseTabsSrc.includes("/app/coach?materialId="));
    assert.ok(courseTabsSrc.includes("/app/coach?courseId="));
    assert.ok(migSrc.includes('ALTER TABLE "ai_chat_threads" ENABLE ROW LEVEL SECURITY'));
  });

  test("11. Sidebar utama (AppShell/Navbar/Sidebar) mendukung mode collapsible desktop", () => {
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
