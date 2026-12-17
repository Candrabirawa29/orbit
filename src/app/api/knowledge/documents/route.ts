import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ContentScope, DocumentType, Prisma } from "@prisma/client";
import { assertCanMutate, getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { logSystemError } from "@/lib/activity";
import {
  formatFriendlyServerError,
  isTransientDatabaseError,
} from "@/lib/error-handling";
import {
  CreateStudyDocumentSchema,
  DOCUMENT_TYPE_MAP,
  computeDocumentMetrics,
  getStarterDocumentContent,
} from "@/lib/knowledge/knowledge-logic";

export const runtime = "nodejs";

/**
 * REST endpoint for persisting a new lazy-draft StudyDocument.
 * Using standard JSON over fetch avoids React 19 Flight temporary client references
 * when sending deeply nested ProseMirror/Tiptap JSON documents.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session.user || !session.profile) {
      return NextResponse.json(
        { success: false, error: "Sesi login berakhir. Silakan muat ulang atau login kembali." },
        { status: 401 }
      );
    }

    if (session.profile.mustChangePassword) {
      return NextResponse.json(
        { success: false, error: "Harap selesaikan penggantian password terlebih dahulu." },
        { status: 403 }
      );
    }

    try {
      assertCanMutate(session);
    } catch (err: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: err instanceof Error ? err.message : "Aksi pembuatan dokumen ditolak.",
        },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    const parsed = CreateStudyDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Input dokumen tidak valid." },
        { status: 400 }
      );
    }

    const userId = session.user.id;
    const data = parsed.data;

    let resolvedWorkspaceId: string | null = null;
    if (data.courseId) {
      const allowedCourse = await prisma.course.findFirst({
        where: { id: data.courseId, ...visibleCoursesWhere(session) },
        select: { id: true, workspaceId: true },
      });
      if (!allowedCourse) {
        return NextResponse.json(
          { success: false, error: "Mata kuliah tidak ditemukan atau tidak dapat diakses." },
          { status: 404 }
        );
      }
      resolvedWorkspaceId = allowedCourse.workspaceId ?? null;
    }

    if (data.folderId) {
      const ownedFolder = await prisma.documentFolder.findFirst({
        where: { id: data.folderId, ownerId: userId },
        select: { id: true },
      });
      if (!ownedFolder) {
        return NextResponse.json(
          { success: false, error: "Folder tidak ditemukan." },
          { status: 404 }
        );
      }
    }

    const initialContent =
      data.content && typeof data.content === "object"
        ? data.content
        : getStarterDocumentContent(data.type);
    const metrics = computeDocumentMetrics(initialContent);
    const defaultTitle = DOCUMENT_TYPE_MAP[data.type]?.defaultTitle || "Dokumen Baru";

    const created = await prisma.studyDocument.create({
      data: {
        ownerId: userId,
        workspaceId: resolvedWorkspaceId,
        title: data.title?.trim() || defaultTitle,
        type: data.type as DocumentType,
        courseId: data.courseId ?? null,
        folderId: data.folderId ?? null,
        content: initialContent as unknown as Prisma.InputJsonValue,
        plainText: metrics.plainText,
        excerpt: metrics.excerpt,
        wordCount: metrics.wordCount,
        visibility: ContentScope.PRIVATE,
      },
      select: { id: true, version: true },
    });

    try {
      revalidatePath("/app/knowledge");
      revalidatePath("/home/kosakata");
      revalidatePath(`/app/knowledge/${created.id}`);
    } catch {
      // Ignore if cache revalidation is unavailable in test/non-request runtime
    }

    return NextResponse.json(
      {
        success: true,
        documentId: created.id,
        version: created.version,
        wordCount: metrics.wordCount,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("[Knowledge Create API]", err);
    const friendly = formatFriendlyServerError(
      err,
      "Terjadi kesalahan server saat menyimpan dokumen baru."
    );
    await logSystemError({
      source: "Knowledge:create",
      message: friendly,
      error: err,
    }).catch(() => {});
    return NextResponse.json(
      {
        success: false,
        error: friendly,
      },
      { status: isTransientDatabaseError(err) ? 503 : 500 }
    );
  }
}
