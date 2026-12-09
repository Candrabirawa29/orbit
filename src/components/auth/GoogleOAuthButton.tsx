"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { mapGoogleOAuthStartError } from "@/lib/auth/auth-errors";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

interface GoogleOAuthButtonProps {
  mode: "login" | "register";
  nextPath?: string;
  onError?: (message: string) => void;
  disabled?: boolean;
}

function toSafeClientNextPath(nextPath?: string): string | null {
  if (!nextPath) return null;
  const trimmed = nextPath.trim();
  if (
    !trimmed ||
    trimmed.length > 300 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return null;
  }
  return trimmed;
}

export function GoogleOAuthButton({
  mode,
  nextPath,
  onError,
  disabled = false,
}: GoogleOAuthButtonProps) {
  const [isRedirecting, setIsRedirecting] = React.useState(false);

  const handleGoogleSignIn = async () => {
    setIsRedirecting(true);
    try {
      const supabase = createClient();
      const safeNext = toSafeClientNextPath(nextPath);
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (safeNext) {
        callbackUrl.searchParams.set("next", safeNext);
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (error) {
        const msg = mapGoogleOAuthStartError(error);
        onError?.(msg);
        toast.error(msg);
        setIsRedirecting(false);
        return;
      }

      if (!data?.url) {
        setIsRedirecting(false);
      }
    } catch {
      const msg = mapGoogleOAuthStartError(null);
      onError?.(msg);
      toast.error(msg);
      setIsRedirecting(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled || isRedirecting}
      onClick={handleGoogleSignIn}
      className="w-full h-9 text-xs font-medium gap-2"
    >
      {isRedirecting ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3.02c-1.07.72-2.45 1.15-4.05 1.15-3.11 0-5.75-2.1-6.69-4.93H1.3v3.1A12 12 0 0 0 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.31 14.29A7.2 7.2 0 0 1 4.93 12c0-.8.14-1.57.38-2.29V6.61H1.3a12 12 0 0 0 0 10.78l4.01-3.1Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.61l4.01 3.1C6.25 6.88 8.89 4.78 12 4.78Z"
          />
        </svg>
      )}
      {isRedirecting
        ? "Mengalihkan ke Google..."
        : mode === "register"
          ? "Daftar dengan Google"
          : "Masuk dengan Google"}
    </Button>
  );
}
