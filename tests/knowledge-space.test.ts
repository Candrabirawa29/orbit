import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  AutosaveStudyDocumentSchema,
  computeDocumentMetrics,
  CreateStudyDocumentSchema,
  DOCUMENT_TYPE_OPTIONS,
  extractPlainTextFromProseMirror,
  FolderMutationSchema,
  getStarterDocumentContent,
  UpdateDocumentMetadataSchema,
} from "../src/lib/knowledge/knowledge-logic";
import { executeStudyDocumentAutosave } from "../src/lib/knowledge/knowledge-autosave";
import type { CurrentUserSession } from "../src/lib/auth/session";

const ROOT = process.cwd();

describe("Knowledge Space (Ruang Pengetahuan) - Logic & Validation", () => {
  test("Menyediakan 8 tipe StudyDocument (termasuk CONCEPT) beserta starter template ProseMirror yang valid", () => {
    assert.equal(DOCUMENT_TYPE_OPTIONS.length, 8);
    const expectedTypes = [
      "NOTE",
      "CONCEPT",
      "SUMMARY",
      "CHEAT_SHEET",
      "LECTURE_NOTE",
      "STUDY_GUIDE",
      "IDEA",
      "RESOURCE",
    ];

    for (const type of expectedTypes) {
      assert.ok(
        DOCUMENT_TYPE_OPTIONS.some((opt) => opt.value === type),
        `Tipe ${type} harus tersedia`
      );
      const doc = getStarterDocumentContent(
        type as (typeof DOCUMENT_TYPE_OPTIONS)[number]["value"]
      );
      assert.equal(doc.type, "doc");
      assert.ok(Array.isArray(doc.content) && doc.content.length > 0);
      const plain = extractPlainTextFromProseMirror(doc);
      if (type !== "NOTE" && type !== "CONCEPT") {
        assert.ok(plain.length > 10, `Starter template ${type} harus memiliki teks awal`);
      }
    }
  });

  test("extractPlainTextFromProseMirror dan computeDocumentMetrics mengekstrak teks, callout, dan rumus", () => {
    const sampleDoc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Algoritma Sorting" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Kompleksitas rata-rata Merge Sort adalah " },
            { type: "mathInline", attrs: { latex: "O(n \\log n)" } },
          ],
        },
        {
          type: "callout",
          attrs: { tone: "tip" },
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Gunakan divide and conquer secara rekursif." }],
            },
          ],
        },
      ],
    };

    const plain = extractPlainTextFromProseMirror(sampleDoc);
    assert.ok(plain.includes("Algoritma Sorting"));
    assert.ok(plain.includes("O(n \\log n)"));
    assert.ok(plain.includes("divide and conquer"));

    const metrics = computeDocumentMetrics(sampleDoc);
    assert.ok(metrics.wordCount >= 12);
    assert.equal(metrics.readingTimeMinutes, 1);

    const emptyMetrics = computeDocumentMetrics({ type: "doc", content: [] });
    assert.equal(emptyMetrics.wordCount, 0);
    assert.equal(emptyMetrics.readingTimeMinutes, 0);
  });

  test("Validasi Zod menolak input tidak valid dan menormalisasi tag/judul", () => {
    const validCreate = CreateStudyDocumentSchema.safeParse({
      title: "  Ringkasan Basis Data  ",
      type: "SUMMARY",
    });
    assert.equal(validCreate.success, true);
    if (validCreate.success) {
      assert.equal(validCreate.data.title, "Ringkasan Basis Data");
    }

    const invalidCreate = CreateStudyDocumentSchema.safeParse({
      title: "",
      type: "GLOSSARY",
    });
    assert.equal(invalidCreate.success, false);

    const validAutosave = AutosaveStudyDocumentSchema.safeParse({
      id: "11111111-1111-4111-8111-111111111111",
      title: "Catatan Pertemuan 4",
      content: { type: "doc", content: [] },
      expectedVersion: 3,
    });
    assert.equal(validAutosave.success, true);

    const validMeta = UpdateDocumentMetadataSchema.safeParse({
      id: "11111111-1111-4111-8111-111111111111",
      type: "CHEAT_SHEET",
      tags: ["SQL", "  Join  "],
    });
    assert.equal(validMeta.success, true);
    if (validMeta.success) {
      assert.deepEqual(validMeta.data.tags, ["SQL", "Join"]);
    }

    const validFolder = FolderMutationSchema.safeParse({ name: "Semester 2" });
    assert.equal(validFolder.success, true);
  });
});

describe("Knowledge Space - Schema, Security & Wiring Contracts", () => {
  test("Prisma schema menjaga GlossaryTerm/Leitner dan menambah model Knowledge Space dengan relasi aman", () => {
    const schema = fs.readFileSync(path.join(ROOT, "prisma/schema.prisma"), "utf8");
    assert.ok(schema.includes("model GlossaryTerm"));
    assert.ok(schema.includes("box             Int"));
    assert.ok(schema.includes("nextReviewAt"));

    assert.ok(schema.includes("model StudyDocument"));
    assert.ok(schema.includes("model DocumentFolder"));
    assert.ok(schema.includes("model DocumentTag"));
    assert.ok(schema.includes("model DocumentTermLink"));
    assert.ok(schema.includes("model DocumentLink"));

    assert.ok(schema.includes("onDelete: SetNull"));
  });

  test("Autosave handler & route menegakkan session, assertCanMutate, PRIVATE ownership, dan optimistic concurrency", () => {
    const autosaveLibSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/knowledge/knowledge-autosave.ts"),
      "utf8"
    );
    assert.ok(autosaveLibSrc.includes("assertCanMutate(session)"));
    assert.ok(autosaveLibSrc.includes("ownerId: userId"));
    assert.ok(autosaveLibSrc.includes("expectedVersion"));
    assert.ok(autosaveLibSrc.includes("conflict: true"));

    const autosaveRouteSrc = fs.readFileSync(
      path.join(ROOT, "src/app/api/knowledge/documents/[docId]/autosave/route.ts"),
      "utf8"
    );
    assert.ok(autosaveRouteSrc.includes("getCurrentSession()"));
    assert.ok(autosaveRouteSrc.includes("executeStudyDocumentAutosave"));

    const actionsSrc = fs.readFileSync(
      path.join(ROOT, "src/actions/knowledge.ts"),
      "utf8"
    );
    assert.ok(actionsSrc.includes("requireUser()"));
    assert.ok(actionsSrc.includes("assertCanMutate(session)"));
    assert.ok(actionsSrc.includes("executeStudyDocumentAutosave"));

    const uploadSrc = fs.readFileSync(
      path.join(ROOT, "src/app/api/knowledge/upload-image/route.ts"),
      "utf8"
    );
    assert.ok(uploadSrc.includes("getCurrentSession()"));
    assert.ok(uploadSrc.includes("assertCanMutate(session)"));
    assert.ok(uploadSrc.includes("MAX_IMAGE_BYTES"));
    assert.ok(uploadSrc.includes("hasValidImageMagicBytes"));
  });

  test("Komponen Learning Editor, Hub Ruang Pengetahuan, dan Sidebar terhubung dengan benar", () => {
    const sidebarSrc = fs.readFileSync(
      path.join(ROOT, "src/components/layout/Sidebar.tsx"),
      "utf8"
    );
    assert.ok(sidebarSrc.includes('label: "Ruang Pengetahuan"'));
    assert.ok(sidebarSrc.includes('href: "/app/knowledge"'));

    const hubSrc = fs.readFileSync(
      path.join(ROOT, "src/components/knowledge/KnowledgeSpaceClient.tsx"),
      "utf8"
    );
    assert.ok(hubSrc.includes("Konsep Pengetahuan"));
    assert.ok(hubSrc.includes("Kartu Recall"));
    assert.ok(hubSrc.includes("GlossaryPageClient"));
    assert.ok(hubSrc.includes("/app/knowledge/"));
    assert.ok(hubSrc.includes("CourseSearchCombobox"));
    assert.ok(hubSrc.includes("FolderSearchCombobox"));
    assert.ok(hubSrc.includes("TagSearchCombobox"));
    assert.ok(!hubSrc.includes("Personal Knowledge & Learning Workspace"));
    assert.ok(!hubSrc.includes("Kamus & Leitner"));

    const editorSrc = fs.readFileSync(
      path.join(ROOT, "src/components/knowledge/LearningEditorClient.tsx"),
      "utf8"
    );
    assert.ok(editorSrc.includes("immediatelyRender: false"));
    assert.ok(editorSrc.includes("SlashCommandMenu"));
    assert.ok(editorSrc.includes("EditorToolbar"));
    assert.ok(editorSrc.includes("beforeunload"));
    assert.ok(editorSrc.includes("CourseSearchCombobox"));
    assert.ok(editorSrc.includes("FolderSearchCombobox"));
    assert.ok(editorSrc.includes("KnowledgeLinkCombobox"));

    const editorPageSrc = fs.readFileSync(
      path.join(ROOT, "src/app/app/knowledge/[docId]/page.tsx"),
      "utf8"
    );
    assert.ok(
      editorPageSrc.includes("getOwnedStudyDocumentDetail(userId, docId"),
      "Urutan argumen getOwnedStudyDocumentDetail harus (userId, docId) agar tidak memicu 404"
    );
  });

  test("executeStudyDocumentAutosave menolak sesi invalid (401), akun nonaktif (403), dan payload invalid (400)", async () => {
    const anonSession: CurrentUserSession = {
      user: null,
      profile: null,
      workspaces: [],
    };

    const r401 = await executeStudyDocumentAutosave(anonSession, {});
    assert.equal(r401.success, false);
    assert.equal(r401.status, 401);

    const inactiveSession: CurrentUserSession = {
      user: { id: "u1", email: "user@example.com" },
      profile: {
        id: "u1",
        email: "user@example.com",
        name: "User",
        avatarUrl: null,
        platformRole: "USER",
        mustChangePassword: false,
        isActive: false,
        activatedAt: new Date(),
      },
      workspaces: [
        {
          id: "ws_1b",
          name: "Kelas 1-B",
          slug: "kelas-1b",
          type: "CLASS",
          isPublic: false,
          role: "ADMIN",
          studyShareMode: "HIDDEN",
        },
      ],
    };

    const r403 = await executeStudyDocumentAutosave(inactiveSession, {});
    assert.equal(r403.success, false);
    assert.equal(r403.status, 403);
    assert.ok(r403.error?.includes("tidak aktif"));

    const activeSession: CurrentUserSession = {
      ...inactiveSession,
      profile: {
        ...inactiveSession.profile!,
        isActive: true,
      },
    };

    const r400 = await executeStudyDocumentAutosave(activeSession, {
      id: "not-a-uuid",
      expectedVersion: 1,
      title: "",
      content: {},
    });
    assert.equal(r400.success, false);
    assert.equal(r400.status, 400);
  });
});
