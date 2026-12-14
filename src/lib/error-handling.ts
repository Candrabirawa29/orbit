/**
 * Pure utilities for classifying, sanitizing, and formatting server/client errors
 * without leaking DB credentials, raw connection strings, or stack internals.
 */

export function sanitizeSensitiveText(input: string): string {
  return input
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED_DB_URL]")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/(password|secret|token|apiKey)\s*[:=]\s*\S+/gi, "$1=[REDACTED]");
}

export function isTransientDatabaseError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: unknown; message?: unknown; name?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  if (["P1001", "P1002", "P1008", "P1017", "P2024"].includes(code)) {
    return true;
  }

  const msg = typeof e.message === "string" ? e.message.toLowerCase() : "";
  return (
    msg.includes("can't reach database") ||
    msg.includes("timed out fetching a new connection") ||
    msg.includes("connection pool") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("server has closed the connection")
  );
}

export function isNextRedirectOrNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const digest = (err as { digest?: unknown }).digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") ||
      digest.startsWith("NEXT_NOT_FOUND") ||
      digest.startsWith("NEXT_HTTP_ERROR_FALLBACK"))
  );
}

export function formatFriendlyServerError(
  err: unknown,
  fallback = "Terjadi gangguan pada server. Silakan coba lagi."
): string {
  if (isTransientDatabaseError(err)) {
    return "Koneksi ke database sedang padat atau terputus sebentar. Silakan coba lagi beberapa detik lagi.";
  }
  if (err instanceof Error) {
    const clean = sanitizeSensitiveText(err.message).trim();
    if (
      clean &&
      clean.length <= 240 &&
      !clean.includes("Invalid `prisma.") &&
      !clean.includes("PrismaClient")
    ) {
      return clean;
    }
  }
  return fallback;
}

/**
 * Sanitasi pesan error di sisi klien agar React error produksi (#441, mismatch Server Action, dll)
 * tidak tampil mentah di toast/UI pengguna.
 */
export function sanitizeClientErrorMessage(
  err: unknown,
  fallback = "Terjadi kendala saat memproses permintaan. Silakan coba lagi."
): string {
  if (err instanceof Error) {
    const msg = sanitizeSensitiveText(err.message || "").trim();
    if (!msg) return fallback;
    if (
      msg.includes("Minified React error #") ||
      msg.includes("An error occurred in the Server Components") ||
      msg.includes("Failed to find Server Action")
    ) {
      return "Koneksi ke server sedang terganggu atau aplikasi baru saja diperbarui. Silakan coba lagi atau muat ulang halaman.";
    }
    return msg;
  }
  return fallback;
}

export function extractSanitizedErrorDetails(err: unknown): {
  errorName: string;
  errorCode: string | null;
  errorMessage: string;
  stackPreview: string | null;
} {
  if (err instanceof Error) {
    const e = err as Error & { code?: unknown };
    const cleanMessage = sanitizeSensitiveText(e.message || e.name || "Unknown error").slice(0, 500);
    const cleanStack = e.stack
      ? sanitizeSensitiveText(
          e.stack
            .split("\n")
            .slice(0, 5)
            .map((line) => line.trim())
            .join(" | ")
        ).slice(0, 500)
      : null;

    return {
      errorName: e.name || "Error",
      errorCode: typeof e.code === "string" ? e.code : null,
      errorMessage: cleanMessage,
      stackPreview: cleanStack,
    };
  }

  return {
    errorName: "UnknownError",
    errorCode: null,
    errorMessage: sanitizeSensitiveText(String(err ?? "Unknown error")).slice(0, 500),
    stackPreview: null,
  };
}

/**
 * Strip query string & hash fragment dari URL client agar token/code tidak tersimpan di log.
 */
export function sanitizeClientUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, "https://orbit.local");
    return `${parsed.pathname}`.slice(0, 200);
  } catch {
    return sanitizeSensitiveText(trimmed.split(/[?#]/)[0] || "").slice(0, 200) || null;
  }
}

export function sanitizeClientStack(rawStack: string | null | undefined): string | null {
  if (!rawStack) return null;
  const cleaned = sanitizeSensitiveText(
    rawStack
      .split("\n")
      .slice(0, 5)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(" | ")
  ).slice(0, 500);
  return cleaned || null;
}
