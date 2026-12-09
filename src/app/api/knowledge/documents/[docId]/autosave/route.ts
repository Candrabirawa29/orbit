import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentSession } from "@/lib/auth/session";
import { executeStudyDocumentAutosave } from "@/lib/knowledge/knowledge-autosave";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ docId: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { docId } = await context.params;
    const session = await getCurrentSession();

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { success: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    const result = await executeStudyDocumentAutosave(session, {
      ...body,
      id: docId,
    });

    if (result.success) {
      try {
        revalidatePath("/home/kosakata");
      } catch {
        // Ignore if cache revalidation is unavailable in test/non-request runtime
      }
    }

    return NextResponse.json(result, { status: result.status });
  } catch (err: unknown) {
    console.error("[Knowledge Autosave API]", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error && err.message
            ? `Kesalahan server: ${err.message}`
            : "Terjadi kesalahan server saat menyimpan dokumen.",
      },
      { status: 500 }
    );
  }
}
