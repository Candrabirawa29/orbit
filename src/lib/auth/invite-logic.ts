import crypto from "crypto";
import { WorkspaceJoinPolicy, WorkspaceRole } from "@prisma/client";
import { LIMITS } from "../limits";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateRawInviteToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function generateShortInviteCode(length = 8): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function normalizeInviteCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function sanitizeRedirectNext(nextUrl?: string | null, fallback = "/app"): string {
  if (!nextUrl) return fallback;
  const trimmed = nextUrl.trim();
  if (
    !trimmed ||
    trimmed.length > 300 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return fallback;
  }
  return trimmed;
}

export function canCreateInviteWithRole(
  actorRole: WorkspaceRole,
  requestedDefaultRole: WorkspaceRole
): boolean {
  if (requestedDefaultRole === WorkspaceRole.OWNER) return false;
  if (actorRole === WorkspaceRole.OWNER) {
    return (
      requestedDefaultRole === WorkspaceRole.ADMIN ||
      requestedDefaultRole === WorkspaceRole.PJ ||
      requestedDefaultRole === WorkspaceRole.MEMBER
    );
  }
  if (actorRole === WorkspaceRole.ADMIN) {
    return (
      requestedDefaultRole === WorkspaceRole.PJ ||
      requestedDefaultRole === WorkspaceRole.MEMBER
    );
  }
  return false;
}

export interface InviteEligibilityInput {
  workspace: {
    deletedAt: Date | null;
    archivedAt: Date | null;
  } | null;
  invite: {
    expiresAt: Date;
    revokedAt: Date | null;
    maxUses: number | null;
    useCount: number;
  } | null;
  activeMemberCount: number;
  maxMembers?: number;
  bypassLimits?: boolean;
  alreadyMember?: boolean;
  now?: Date;
}

export type InviteEligibilityResult =
  | { ok: true }
  | {
      ok: false;
      reason: "NOT_FOUND" | "ARCHIVED" | "REVOKED" | "EXPIRED" | "MAX_USES" | "WORKSPACE_FULL";
      message: string;
    };

export function evaluateInviteEligibility(input: InviteEligibilityInput): InviteEligibilityResult {
  const now = input.now ?? new Date();
  const maxMembers = input.maxMembers ?? LIMITS.MAX_MEMBERS_PER_WORKSPACE;

  if (!input.workspace || input.workspace.deletedAt || !input.invite) {
    return {
      ok: false,
      reason: "NOT_FOUND",
      message: "Tautan undangan tidak ditemukan atau ruang sudah tidak aktif.",
    };
  }

  if (input.workspace.archivedAt) {
    return {
      ok: false,
      reason: "ARCHIVED",
      message: "Ruang belajar ini sedang diarsipkan (read-only) dan tidak menerima anggota baru.",
    };
  }

  if (input.alreadyMember) {
    return { ok: true };
  }

  if (input.invite.revokedAt) {
    return {
      ok: false,
      reason: "REVOKED",
      message: "Tautan undangan ini telah dicabut oleh pengurus ruang.",
    };
  }

  if (input.invite.expiresAt.getTime() <= now.getTime()) {
    return {
      ok: false,
      reason: "EXPIRED",
      message: "Tautan undangan ini telah kedaluwarsa.",
    };
  }

  if (input.invite.maxUses !== null && input.invite.useCount >= input.invite.maxUses) {
    return {
      ok: false,
      reason: "MAX_USES",
      message: "Kuota pemakaian tautan undangan ini telah habis.",
    };
  }

  if (!input.bypassLimits && input.activeMemberCount >= maxMembers) {
    return {
      ok: false,
      reason: "WORKSPACE_FULL",
      message: `Kapasitas anggota ruang penuh (maksimal ${maxMembers} anggota).`,
    };
  }

  return { ok: true };
}

export function evaluateCodeJoinPolicy(
  joinPolicy: WorkspaceJoinPolicy
):
  | { ok: true; immediateMember: boolean }
  | { ok: false; message: string } {
  if (joinPolicy === WorkspaceJoinPolicy.INVITE_ONLY) {
    return {
      ok: false,
      message: "Ruang ini hanya menerima anggota melalui tautan undangan khusus (INVITE_ONLY).",
    };
  }
  if (joinPolicy === WorkspaceJoinPolicy.OPEN_CODE) {
    return { ok: true, immediateMember: true };
  }
  return { ok: true, immediateMember: false };
}
