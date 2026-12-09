import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  canPublishDirectly,
  canViewSharedDocument,
  generateShareSlug,
  isUuidString,
  ModeratePublicDocumentSchema,
  sanitizeLinkedDocumentsForViewer,
  UpdateDocumentSharingSchema,
} from "../src/lib/knowledge/knowledge-logic";

const ROOT = process.cwd();

describe("Knowledge Sharing, Privacy & Moderation Logic", () => {
  test("canPublishDirectly hanya mengizinkan PJ dan ADMIN", () => {
    assert.equal(canPublishDirectly("ADMIN"), true);
    assert.equal(canPublishDirectly("PJ"), true);
    assert.equal(canPublishDirectly("MEMBER"), false);
    assert.equal(canPublishDirectly("GUEST"), false);
    assert.equal(canPublishDirectly(null), false);
    assert.equal(canPublishDirectly(undefined), false);
  });

  test("generateShareSlug membuat slug aman dengan akhiran docId", () => {
    const docId = "9107c8f3-f382-4a4a-ad09-ce13226951aa";
    const slug = generateShareSlug("Ringkasan Algoritma & Struktur Data!", docId);
    assert.equal(slug, "ringkasan-algoritma-struktur-data-9107c8f3");

    const fallbackSlug = generateShareSlug("!!! ???", docId);
    assert.equal(fallbackSlug, "catatan-9107c8f3");

    assert.equal(isUuidString(docId), true);
    assert.equal(isUuidString(slug), false);
  });

  test("canViewSharedDocument menegakkan akses PRIVATE, WORKSPACE, dan PUBLIC moderasi", () => {
    const ownerId = "owner-1";
    const wsId = "ws-class-1";
    const otherMember = {
      userId: "member-2",
      memberWorkspaceIds: [wsId],
      realRole: "MEMBER",
    };
    const outsiderMember = {
      userId: "member-other-ws",
      memberWorkspaceIds: ["ws-other"],
      realRole: "ADMIN",
    };
    const pjViewer = {
      userId: "pj-1",
      memberWorkspaceIds: [wsId],
      canModerateWorkspaceIds: [wsId],
      realRole: "PJ",
    };
    const adminViewer = {
      userId: "admin-1",
      memberWorkspaceIds: [wsId],
      canModerateWorkspaceIds: [wsId],
      realRole: "ADMIN",
    };
    const ownerViewer = { userId: ownerId, memberWorkspaceIds: [wsId], realRole: "MEMBER" };
    const guestViewer = null;

    // 1. PRIVATE: owner only
    const privateDoc = {
      ownerId,
      workspaceId: wsId,
      visibility: "PRIVATE" as const,
      publishStatus: "NONE" as const,
      archivedAt: null,
      deletedAt: null,
    };
    assert.equal(canViewSharedDocument(privateDoc, ownerViewer), true);
    assert.equal(canViewSharedDocument(privateDoc, otherMember), false);
    assert.equal(canViewSharedDocument(privateDoc, adminViewer), false);
    assert.equal(canViewSharedDocument(privateDoc, guestViewer), false);

    // 2. WORKSPACE: hanya anggota aktif ruang yang sama, ditolak bagi ruang lain & tamu
    const workspaceDoc = {
      ownerId,
      workspaceId: wsId,
      visibility: "WORKSPACE" as const,
      publishStatus: "NONE" as const,
      archivedAt: null,
      deletedAt: null,
    };
    assert.equal(canViewSharedDocument(workspaceDoc, ownerViewer), true);
    assert.equal(canViewSharedDocument(workspaceDoc, otherMember), true);
    assert.equal(canViewSharedDocument(workspaceDoc, outsiderMember), false);
    assert.equal(canViewSharedDocument(workspaceDoc, pjViewer), true);
    assert.equal(canViewSharedDocument(workspaceDoc, guestViewer), false);

    // 3. PUBLIC APPROVED: viewable by anyone including guest
    const approvedPublicDoc = {
      ownerId,
      workspaceId: wsId,
      visibility: "PUBLIC" as const,
      publishStatus: "APPROVED" as const,
      archivedAt: null,
      deletedAt: null,
    };
    assert.equal(canViewSharedDocument(approvedPublicDoc, guestViewer), true);
    assert.equal(canViewSharedDocument(approvedPublicDoc, otherMember), true);
    assert.equal(canViewSharedDocument(approvedPublicDoc, pjViewer), true);

    // 4. PUBLIC PENDING: owner + PJ/ADMIN moderator ruang terkait saja
    const pendingPublicDoc = {
      ownerId,
      workspaceId: wsId,
      visibility: "PUBLIC" as const,
      publishStatus: "PENDING" as const,
      archivedAt: null,
      deletedAt: null,
    };
    assert.equal(canViewSharedDocument(pendingPublicDoc, guestViewer), false);
    assert.equal(canViewSharedDocument(pendingPublicDoc, otherMember), false);
    assert.equal(canViewSharedDocument(pendingPublicDoc, ownerViewer), true);
    assert.equal(canViewSharedDocument(pendingPublicDoc, pjViewer), true);
    assert.equal(canViewSharedDocument(pendingPublicDoc, adminViewer), true);

    // 5. PUBLIC REJECTED: owner only
    const rejectedPublicDoc = {
      ownerId,
      visibility: "PUBLIC" as const,
      publishStatus: "REJECTED" as const,
      archivedAt: null,
    };
    assert.equal(canViewSharedDocument(rejectedPublicDoc, guestViewer), false);
    assert.equal(canViewSharedDocument(rejectedPublicDoc, otherMember), false);
    assert.equal(canViewSharedDocument(rejectedPublicDoc, pjViewer), false);
    assert.equal(canViewSharedDocument(rejectedPublicDoc, ownerViewer), true);

    // 6. Archived shared/public docs must be hidden from non-owners
    const archivedPublicDoc = { ...approvedPublicDoc, archivedAt: new Date() };
    assert.equal(canViewSharedDocument(archivedPublicDoc, guestViewer), false);
    assert.equal(canViewSharedDocument(archivedPublicDoc, otherMember), false);
    assert.equal(canViewSharedDocument(archivedPublicDoc, adminViewer), false);
    assert.equal(canViewSharedDocument(archivedPublicDoc, ownerViewer), true);
  });

  test("sanitizeLinkedDocumentsForViewer menyembunyikan dokumen PRIVATE & PENDING dari pembaca lain", () => {
    const linked = [
      {
        id: "d-priv",
        title: "Catatan Pribadi",
        type: "NOTE" as const,
        ownerId: "u1",
        workspaceId: "ws-1",
        visibility: "PRIVATE" as const,
        publishStatus: "NONE" as const,
        shareSlug: null,
        archivedAt: null,
        deletedAt: null,
      },
      {
        id: "d-ws",
        title: "Ringkasan Kelas",
        type: "SUMMARY" as const,
        ownerId: "u1",
        workspaceId: "ws-1",
        visibility: "WORKSPACE" as const,
        publishStatus: "NONE" as const,
        shareSlug: "ringkasan-kelas-1",
        archivedAt: null,
        deletedAt: null,
      },
      {
        id: "d-pub-pending",
        title: "Draf Menunggu ACC",
        type: "NOTE" as const,
        ownerId: "u1",
        workspaceId: "ws-1",
        visibility: "PUBLIC" as const,
        publishStatus: "PENDING" as const,
        shareSlug: "draf-pending-1",
        archivedAt: null,
        deletedAt: null,
      },
      {
        id: "d-pub-ok",
        title: "Cheat Sheet Terbit",
        type: "CHEAT_SHEET" as const,
        ownerId: "u1",
        workspaceId: "ws-1",
        visibility: "PUBLIC" as const,
        publishStatus: "APPROVED" as const,
        shareSlug: "cheat-sheet-terbit-1",
        archivedAt: null,
        deletedAt: null,
      },
    ];

    const guestVisible = sanitizeLinkedDocumentsForViewer(linked, null);
    assert.deepEqual(
      guestVisible.map((x) => x.id),
      ["d-pub-ok"]
    );

    const memberVisible = sanitizeLinkedDocumentsForViewer(linked, {
      userId: "member-other",
      memberWorkspaceIds: ["ws-1"],
      realRole: "MEMBER",
    });
    assert.deepEqual(
      memberVisible.map((x) => x.id),
      ["d-ws", "d-pub-ok"]
    );
  });

  test("Validasi skema UpdateDocumentSharingSchema (blokir PUBLIC di V1) & ModeratePublicDocumentSchema", () => {
    const validUuid = "9107c8f3-f382-4a4a-ad09-ce13226951aa";

    assert.equal(
      UpdateDocumentSharingSchema.safeParse({
        id: validUuid,
        visibility: "WORKSPACE",
        workspaceId: validUuid,
        allowFork: true,
      }).success,
      true
    );

    assert.equal(
      UpdateDocumentSharingSchema.safeParse({
        id: validUuid,
        visibility: "PUBLIC",
      }).success,
      false
    );

    assert.equal(
      UpdateDocumentSharingSchema.safeParse({
        id: validUuid,
        visibility: "INVALID",
      }).success,
      false
    );

    assert.equal(
      ModeratePublicDocumentSchema.safeParse({
        id: validUuid,
        decision: "APPROVE",
        reviewNote: "Materi rapi dan sesuai silabus.",
      }).success,
      true
    );

    assert.equal(
      ModeratePublicDocumentSchema.safeParse({
        id: "not-a-uuid",
        decision: "REVOKE",
      }).success,
      false
    );
  });

  test("Kontrak keamanan server action, rute publik /knowledge, dan isolasi data pribadi", () => {
    const publicDirPage = fs.readFileSync(
      path.join(ROOT, "src/app/knowledge/page.tsx"),
      "utf8"
    );
    assert.match(publicDirPage, /scope:\s*"PUBLIC"/);
    assert.match(publicDirPage, /listSharedStudyDocuments\([\s\S]*null\s*\)/);

    const publicDocPage = fs.readFileSync(
      path.join(ROOT, "src/app/knowledge/[slug]/page.tsx"),
      "utf8"
    );
    assert.match(publicDocPage, /doc\.visibility\s*!==\s*"PUBLIC"/);
    assert.match(publicDocPage, /notFound\(\)/);

    const actionsCode = fs.readFileSync(
      path.join(ROOT, "src/actions/knowledge.ts"),
      "utf8"
    );
    assert.match(actionsCode, /export async function moderatePublicDocumentAction/);
    assert.match(actionsCode, /requireWorkspaceContext\(/);
    assert.match(actionsCode, /KNOWLEDGE_PUBLIC_MODERATED/);
    assert.match(actionsCode, /export async function forkStudyDocumentAction/);

    const queriesCode = fs.readFileSync(
      path.join(ROOT, "src/lib/knowledge/knowledge-queries.ts"),
      "utf8"
    );
    assert.match(queriesCode, /hidePrivateFolder:\s*true/);
    assert.match(queriesCode, /linkedTerms:\s*\[\]/);
    assert.match(queriesCode, /isUuidString/);
  });
});
