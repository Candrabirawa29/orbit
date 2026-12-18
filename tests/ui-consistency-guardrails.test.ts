import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function readRepoFile(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

function collectFilesRecursive(dir: string, filename: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, filename));
    } else if (entry.name === filename) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("Orbit UI Consistency, Serialization & Mobile Guardrails", () => {
  test("AppShell uses single max-w-6xl container without marketing footer, Navbar is full-width, Sidebar holds legal links", () => {
    const appShell = readRepoFile("src/components/layout/AppShell.tsx");
    assert.ok(
      appShell.includes("max-w-6xl"),
      "AppShell harus menjadi satu-satunya pengatur kontainer max-w-6xl"
    );
    assert.ok(
      !appShell.toLowerCase().includes("<footer"),
      "AppShell workspace terautentikasi tidak boleh merender <footer> website"
    );

    const navbar = readRepoFile("src/components/layout/Navbar.tsx");
    assert.ok(
      !navbar.includes("max-w-6xl") && !navbar.includes("max-w-7xl"),
      "Navbar harus penuh (w-full) mengikuti lebar viewport tanpa pembatas max-w-6xl/7xl"
    );

    const sidebar = readRepoFile("src/components/layout/Sidebar.tsx");
    assert.ok(sidebar.includes('href="/privacy"'), "Sidebar harus memuat link micro /privacy");
    assert.ok(sidebar.includes('href="/terms"'), "Sidebar harus memuat link micro /terms");
    assert.ok(sidebar.includes('href="/research"'), "Sidebar harus memuat link micro /research");
  });

  test("Halaman di src/app/app/**/page.tsx tidak memakai outer max-w-* liar atau banner bg-gradient-to-br", () => {
    const appPages = collectFilesRecursive(path.join(ROOT, "src/app/app"), "page.tsx");
    assert.ok(appPages.length >= 10, "Harus mendeteksi halaman-halaman /app/*");

    const forbiddenWidthPattern = /\bmax-w-(2xl|3xl|4xl|5xl|6xl|7xl)\b/;

    for (const filePath of appPages) {
      const rel = path.relative(ROOT, filePath);
      const src = fs.readFileSync(filePath, "utf8");
      assert.ok(
        !forbiddenWidthPattern.test(src),
        `${rel} tidak boleh menambahkan wrapper max-w-2xl..7xl sendiri (sudah diatur AppShell)`
      );
      assert.ok(
        !src.includes("bg-gradient-to-br"),
        `${rel} tidak boleh memakai banner dekoratif bg-gradient-to-br`
      );
    }
  });

  test("MiniFocusFloatingWidget selalu memberi jarak mobile di atas MobileBottomNav", () => {
    const widget = readRepoFile("src/components/focus/MiniFocusFloatingWidget.tsx");
    const fixedBottomMatches = widget.match(/fixed bottom-\[[^\]]+\]/g) ?? [];
    assert.ok(
      fixedBottomMatches.length >= 2,
      "Harus memverifikasi kedua varian floating widget (ambient pill & timer aktif)"
    );
    for (const match of fixedBottomMatches) {
      assert.ok(
        match.includes("4.25rem"),
        `Floating widget mobile wajib menyertakan offset 4.25rem agar tidak menimpa MobileBottomNav (ditemukan: ${match})`
      );
    }
  });

  test("LearningEditorClient menyimpan draft Tiptap JSON lewat REST API (cegah React Error #441)", () => {
    const editor = readRepoFile("src/components/knowledge/LearningEditorClient.tsx");
    assert.ok(
      editor.includes('fetch("/api/knowledge/documents"'),
      "Pembuatan draft dokumen baru wajib lewat POST /api/knowledge/documents dengan JSON.stringify"
    );
    assert.ok(
      editor.includes("/autosave"),
      "Autosave editor wajib memakai endpoint REST /autosave"
    );
    assert.ok(
      !editor.includes("createStudyDocumentAction"),
      "Jangan kirim nested Tiptap JSON langsung ke Server Action createStudyDocumentAction"
    );
  });

  test("Tema default :root pada globals.css memakai putih & tinta netral murni (oklch chroma 0)", () => {
    const globalsCss = readRepoFile("src/app/globals.css");
    const rootMatch = globalsCss.match(/:root\s*\{([\s\S]*?)\}/);
    assert.ok(rootMatch, "Blok :root harus ditemukan di src/app/globals.css");
    const rootBlock = rootMatch[1];

    for (const token of ["--background", "--card", "--primary", "--muted", "--sidebar"]) {
      const tokenRegex = new RegExp(`${token}:\\s*oklch\\([^)]+\\s+0\\s+0\\);`);
      assert.ok(
        tokenRegex.test(rootBlock),
        `Token ${token} pada tema default :root wajib netral (chroma 0, tanpa semburat kuning/biru AI)`
      );
    }
  });

  test("Daftar berpaginasi utama merender PaginationBar agar data tidak terpotong diam-diam", () => {
    const paginatedClients = [
      "src/components/knowledge/KnowledgeSpaceClient.tsx",
      "src/components/glossary/GlossaryPageClient.tsx",
      "src/components/focus/FocusHistoryTable.tsx",
      "src/components/knowledge/PublicDirectoryClient.tsx",
      "src/components/audit/AuditLogClient.tsx",
    ];

    for (const rel of paginatedClients) {
      const src = readRepoFile(rel);
      assert.ok(
        src.includes("<PaginationBar"),
        `${rel} wajib merender <PaginationBar /> agar data tidak terpotong tanpa navigasi halaman`
      );
    }
  });
});
