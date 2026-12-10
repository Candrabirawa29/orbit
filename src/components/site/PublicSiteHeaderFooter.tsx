import Link from "next/link";
import Image from "next/image";
import type { CurrentUserSession } from "@/lib/auth/session";
import { isPlatformStaffRole } from "@/lib/platform/permissions";
import type { SiteNavigationItem, SiteThemeTokens } from "@/lib/platform/schemas";
import { buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { ShieldAlert } from "lucide-react";

function filterVisibleNav(
  items: SiteNavigationItem[],
  isLoggedIn: boolean
): SiteNavigationItem[] {
  return items.filter((item) => {
    if (item.visibility === "GUEST_ONLY") return !isLoggedIn;
    if (item.visibility === "AUTH_ONLY") return isLoggedIn;
    return true;
  });
}

function NavLinkItem({ item }: { item: SiteNavigationItem }) {
  const isExternal = item.external || item.href.startsWith("https://");
  if (isExternal) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        {item.label}
      </a>
    );
  }
  return (
    <Link
      href={item.href}
      className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
    >
      {item.label}
    </Link>
  );
}

export function PublicSiteHeader({
  theme,
  navItems,
  session,
}: {
  theme: SiteThemeTokens;
  navItems: SiteNavigationItem[];
  session: CurrentUserSession;
}) {
  const isLoggedIn = Boolean(session.user && session.profile);
  const isStaff = isPlatformStaffRole(session.profile?.platformRole);
  const visibleItems = filterVisibleNav(navItems, isLoggedIn);
  const logoSrc = theme.logoUrl || "/icon-192.png";

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur">
      <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6 max-w-6xl mx-auto">
        <div className="flex items-center gap-6 min-w-0">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <Image
              src={logoSrc}
              alt={`Logo ${theme.appName}`}
              width={36}
              height={36}
              unoptimized
              className="h-9 w-9 rounded-full object-contain shrink-0"
            />
            <span className="font-bold text-sm tracking-tight">{theme.appName}</span>
          </Link>

          <nav className="hidden md:flex items-center gap-5">
            {visibleItems.map((item) => (
              <NavLinkItem key={item.id} item={item} />
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {isStaff && (
            <Link
              href="/admin"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "h-8 text-xs gap-1.5 hidden sm:inline-flex",
              })}
            >
              <ShieldAlert className="h-3.5 w-3.5 text-purple-600" />
              Control Center
            </Link>
          )}
          {isLoggedIn ? (
            <Link
              href="/app"
              className={buttonVariants({ size: "sm", className: "h-8 text-xs font-medium" })}
              style={{ backgroundColor: theme.accentHex, color: "#ffffff" }}
            >
              Buka /app
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "h-8 text-xs font-medium",
                })}
              >
                Masuk
              </Link>
              <Link
                href="/register"
                className={buttonVariants({ size: "sm", className: "h-8 text-xs font-medium" })}
                style={{ backgroundColor: theme.accentHex, color: "#ffffff" }}
              >
                Daftar Gratis
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicSiteFooter({
  theme,
  navItems,
  isLoggedIn,
}: {
  theme: SiteThemeTokens;
  navItems: SiteNavigationItem[];
  isLoggedIn: boolean;
}) {
  const visibleItems = filterVisibleNav(navItems, isLoggedIn);

  return (
    <footer className="border-t bg-muted/20 py-8 mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
        <div className="text-center sm:text-left">
          <span className="font-semibold text-foreground">{theme.appName}</span>
          <span className="mx-2">·</span>
          <span>{theme.footerText}</span>
        </div>
        <nav className="flex flex-wrap items-center justify-center gap-4">
          {visibleItems.map((item) => (
            <NavLinkItem key={item.id} item={item} />
          ))}
        </nav>
      </div>
    </footer>
  );
}
