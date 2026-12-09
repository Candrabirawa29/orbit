import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { sanitizeRedirectNext } from "@/lib/auth/invite-logic";

const PUBLIC_PASS_THROUGH_PREFIXES = [
  "/privacy",
  "/terms",
  "/knowledge",
  "/research",
  "/register",
  "/forgot-password",
  "/verify-email",
  "/auth/callback",
];

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token"));
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isPurePublicRoute =
    pathname === "/" ||
    PUBLIC_PASS_THROUGH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  if (isPurePublicRoute && !hasSupabaseAuthCookie(request)) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key";

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Proteksi rute privat /app/*, /home/* (legacy redirect), dan /admin/*
  if (
    pathname.startsWith("/app") ||
    pathname.startsWith("/home") ||
    pathname.startsWith("/admin") ||
    /^\/w\/[^/]+\/manage(\/|$)/.test(pathname)
  ) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
  }

  // Jika sudah login dan mencoba membuka /login atau /register
  if ((pathname === "/login" || pathname === "/register") && user) {
    if (pathname === "/login" && request.nextUrl.searchParams.get("error") === "deactivated") {
      return supabaseResponse;
    }
    const targetPath = sanitizeRedirectNext(request.nextUrl.searchParams.get("next"), "/app");
    const url = request.nextUrl.clone();
    url.pathname = targetPath.split("?")[0];
    url.search = targetPath.includes("?") ? `?${targetPath.split("?").slice(1).join("?")}` : "";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
