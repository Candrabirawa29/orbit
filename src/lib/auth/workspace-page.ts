import { notFound, redirect } from "next/navigation";
import { WorkspaceRole } from "@prisma/client";
import {
  WorkspaceAccessError,
  WorkspaceContext,
  requireWorkspaceContext,
} from "@/lib/auth/session";

/**
 * Shared loader for `/w/[slug]/*` Server Components.
 * Maps missing or non-member workspace errors uniformly to Next.js `notFound()`
 * to prevent workspace slug enumeration, and redirects role-denied members back to `/w/[slug]`.
 */
export async function getValidatedWorkspacePageContext(
  slug: string,
  allowedRoles?: readonly WorkspaceRole[]
): Promise<WorkspaceContext> {
  try {
    return await requireWorkspaceContext(slug, allowedRoles);
  } catch (err: unknown) {
    if (err instanceof WorkspaceAccessError) {
      if (err.code === "UNAUTHENTICATED") {
        redirect("/login");
      }
      if (err.code === "FORBIDDEN_ROLE") {
        redirect(`/w/${encodeURIComponent(slug)}`);
      }
      notFound();
    }
    throw err;
  }
}
