import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Compass,
  Info,
  Layers,
  ShieldCheck,
  Sparkles,
  Timer,
  Users,
  Wind,
  AlertTriangle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AllowedBlockIcon, SiteBlock, SiteThemeTokens } from "@/lib/platform/schemas";

export interface PublicLiveStats {
  totalUsers: number;
  totalWorkspaces: number;
  totalFocusHours: number;
}

interface SiteBlockRendererProps {
  blocks: SiteBlock[];
  theme: SiteThemeTokens;
  liveStats?: PublicLiveStats;
  isLoggedIn?: boolean;
  previewMode?: boolean;
}

const ICON_MAP: Record<AllowedBlockIcon, React.ComponentType<{ className?: string }>> = {
  timer: Timer,
  wind: Wind,
  layers: Layers,
  book: BookOpen,
  brain: Brain,
  shield: ShieldCheck,
  users: Users,
  sparkles: Sparkles,
  check: CheckCircle2,
  compass: Compass,
};

function ActionLink({
  href,
  label,
  variant = "default",
  accentHex,
  previewMode,
}: {
  href: string;
  label: string;
  variant?: "default" | "outline" | "ghost";
  accentHex?: string;
  previewMode?: boolean;
}) {
  const isExternal = href.startsWith("https://");
  const buttonEl = (
    <Button
      size="default"
      variant={variant}
      className="gap-2 text-xs sm:text-sm"
      style={
        variant === "default" && accentHex
          ? { backgroundColor: accentHex, color: "#ffffff", borderColor: accentHex }
          : undefined
      }
      type="button"
    >
      {label}
      {variant === "default" && <ArrowRight className="h-4 w-4" />}
    </Button>
  );

  if (previewMode) {
    return <span className="inline-block cursor-default">{buttonEl}</span>;
  }

  if (isExternal) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {buttonEl}
      </a>
    );
  }

  return <Link href={href}>{buttonEl}</Link>;
}

export function SiteBlockRenderer({
  blocks,
  theme,
  liveStats = { totalUsers: 0, totalWorkspaces: 0, totalFocusHours: 0 },
  isLoggedIn = false,
  previewMode = false,
}: SiteBlockRendererProps) {
  const visibleBlocks = blocks.filter((block) => block.visible !== false);

  return (
    <div className="space-y-12 sm:space-y-16">
      {visibleBlocks.map((block) => {
        switch (block.type) {
          case "banner": {
            const toneStyle =
              block.props.tone === "warning"
                ? "border-amber-300/70 bg-amber-50/80 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
                : block.props.tone === "accent"
                  ? "border-primary/25 bg-primary/5 text-foreground"
                  : "border-border bg-muted/40 text-foreground";
            const Icon = block.props.tone === "warning" ? AlertTriangle : Info;
            const hasLink = Boolean(block.props.linkLabel && block.props.linkHref);

            return (
              <section key={block.id}>
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm ${toneStyle}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <p className="leading-snug">{block.props.text}</p>
                  </div>
                  {hasLink &&
                    (previewMode ? (
                      <span className="font-semibold underline underline-offset-4 text-xs shrink-0">
                        {block.props.linkLabel}
                      </span>
                    ) : block.props.linkHref.startsWith("https://") ? (
                      <a
                        href={block.props.linkHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold underline underline-offset-4 text-xs shrink-0"
                      >
                        {block.props.linkLabel}
                      </a>
                    ) : (
                      <Link
                        href={block.props.linkHref}
                        className="font-semibold underline underline-offset-4 text-xs shrink-0"
                      >
                        {block.props.linkLabel}
                      </Link>
                    ))}
                </div>
              </section>
            );
          }

          case "hero": {
            const isCenter = block.props.alignment !== "left";
            const primaryHref =
              isLoggedIn && (block.props.primaryCta.href === "/register" || block.props.primaryCta.href === "/login")
                ? "/app"
                : block.props.primaryCta.href;
            const primaryLabel =
              isLoggedIn && (block.props.primaryCta.href === "/register" || block.props.primaryCta.href === "/login")
                ? "Buka Area Belajar (/app)"
                : block.props.primaryCta.label;

            return (
              <section
                key={block.id}
                className={
                  isCenter
                    ? "text-center max-w-3xl mx-auto space-y-5 pt-2"
                    : "max-w-3xl space-y-5 pt-2"
                }
              >
                {block.props.badge && (
                  <div className={isCenter ? "flex justify-center" : "flex justify-start"}>
                    <Badge
                      variant="outline"
                      className="text-[11px] gap-1.5 px-3 py-1 font-medium"
                      style={{ borderColor: `${theme.accentHex}55` }}
                    >
                      <Sparkles className="h-3 w-3" style={{ color: theme.accentHex }} />
                      {block.props.badge}
                    </Badge>
                  </div>
                )}

                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
                  {block.props.title}
                </h1>

                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                  {block.props.subtitle}
                </p>

                <div
                  className={`flex flex-wrap items-center gap-3 pt-2 ${
                    isCenter ? "justify-center" : "justify-start"
                  }`}
                >
                  <ActionLink
                    href={primaryHref}
                    label={primaryLabel}
                    variant="default"
                    accentHex={theme.accentHex}
                    previewMode={previewMode}
                  />
                  {!isLoggedIn && block.props.primaryCta.href === "/register" && (
                    <ActionLink
                      href="/login"
                      label="Masuk"
                      variant="outline"
                      previewMode={previewMode}
                    />
                  )}
                  {block.props.secondaryCta && (
                    <ActionLink
                      href={block.props.secondaryCta.href}
                      label={block.props.secondaryCta.label}
                      variant="ghost"
                      previewMode={previewMode}
                    />
                  )}
                </div>
              </section>
            );
          }

          case "feature_grid": {
            const gridCols =
              block.props.columns === 2
                ? "grid-cols-1 sm:grid-cols-2"
                : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";
            return (
              <section key={block.id} className="space-y-6">
                <div className="space-y-1.5 max-w-2xl">
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                    {block.props.heading}
                  </h2>
                  {block.props.subheading && (
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      {block.props.subheading}
                    </p>
                  )}
                </div>

                <div className={`grid gap-4 ${gridCols}`}>
                  {block.props.items.map((item, idx) => {
                    const Icon = ICON_MAP[item.icon] ?? Sparkles;
                    return (
                      <Card key={`${block.id}-item-${idx}`} className="h-full border-border/80">
                        <CardHeader className="pb-2">
                          <div
                            className="h-9 w-9 rounded-lg flex items-center justify-center mb-2 border"
                            style={{
                              backgroundColor: `${theme.accentHex}14`,
                              borderColor: `${theme.accentHex}33`,
                              color: theme.accentHex,
                            }}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <CardTitle className="text-sm font-semibold">{item.title}</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <CardDescription className="text-xs leading-relaxed">
                            {item.description}
                          </CardDescription>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          }

          case "stats": {
            return (
              <section key={block.id} className="space-y-4">
                {block.props.heading && (
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                    {block.props.heading}
                  </h2>
                )}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {block.props.items.map((item, idx) => {
                    const resolvedValue =
                      item.source === "live_users"
                        ? liveStats.totalUsers.toLocaleString("id-ID")
                        : item.source === "live_workspaces"
                          ? liveStats.totalWorkspaces.toLocaleString("id-ID")
                          : item.source === "live_focus_hours"
                            ? `${liveStats.totalFocusHours.toLocaleString("id-ID")} jam`
                            : item.value;

                    return (
                      <Card key={`${block.id}-stat-${idx}`} className="border-border/80">
                        <CardContent className="p-4 sm:p-5">
                          <div
                            className="text-2xl sm:text-3xl font-bold tracking-tight"
                            style={{ color: theme.accentHex }}
                          >
                            {resolvedValue}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">{item.label}</div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          }

          case "faq": {
            return (
              <section key={block.id} className="space-y-5">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                  {block.props.heading}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {block.props.items.map((item, idx) => (
                    <Card key={`${block.id}-faq-${idx}`} className="border-border/80">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold leading-snug">
                          {item.question}
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {item.answer}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            );
          }

          case "cta": {
            const isAccent = block.props.tone === "accent";
            const ctaHref =
              isLoggedIn && block.props.button.href === "/register"
                ? "/app"
                : block.props.button.href;
            const ctaLabel =
              isLoggedIn && block.props.button.href === "/register"
                ? "Buka Area Belajar Saya"
                : block.props.button.label;

            return (
              <section key={block.id}>
                <div
                  className="rounded-2xl border p-6 sm:p-10 text-center space-y-4"
                  style={
                    isAccent
                      ? {
                          backgroundColor: `${theme.accentHex}10`,
                          borderColor: `${theme.accentHex}38`,
                        }
                      : undefined
                  }
                >
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                    {block.props.title}
                  </h2>
                  {block.props.subtitle && (
                    <p className="text-xs sm:text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
                      {block.props.subtitle}
                    </p>
                  )}
                  <div className="pt-1 flex justify-center">
                    <ActionLink
                      href={ctaHref}
                      label={ctaLabel}
                      variant="default"
                      accentHex={theme.accentHex}
                      previewMode={previewMode}
                    />
                  </div>
                </div>
              </section>
            );
          }
        }
      })}
    </div>
  );
}
