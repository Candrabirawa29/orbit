import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "../src/lib/security/headers";

const ROOT = process.cwd();

function readRepoFile(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

describe("Production Security Headers, Mobile Performance & CI Hardening", () => {
  test("buildSecurityHeaders memuat header keamanan inti di production termasuk HSTS dan CSP", () => {
    const prodHeaders = buildSecurityHeaders(true);
    const byKey = new Map(prodHeaders.map((h) => [h.key, h.value]));

    assert.equal(byKey.get("X-Frame-Options"), "DENY");
    assert.equal(byKey.get("X-Content-Type-Options"), "nosniff");
    assert.equal(byKey.get("Referrer-Policy"), "strict-origin-when-cross-origin");
    assert.ok(byKey.get("Permissions-Policy")?.includes("camera=()"));
    assert.ok(byKey.get("Strict-Transport-Security")?.includes("max-age=63072000"));

    const csp = byKey.get("Content-Security-Policy") ?? "";
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes("frame-ancestors 'none'"));
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes("https://*.supabase.co"));
    assert.ok(csp.includes("https://api.cloudinary.com"));
    assert.ok(csp.includes("upgrade-insecure-requests"));
  });

  test("Mode non-production tidak memaksa upgrade-insecure-requests / HSTS agar localhost tetap lancar", () => {
    const devHeaders = buildSecurityHeaders(false);
    const byKey = new Map(devHeaders.map((h) => [h.key, h.value]));

    assert.equal(byKey.has("Strict-Transport-Security"), false);
    const devCsp = buildContentSecurityPolicy(false);
    assert.equal(devCsp.includes("upgrade-insecure-requests"), false);
  });

  test("next.config.ts mengaktifkan security headers, poweredByHeader=false, dan optimizePackageImports", () => {
    const configSrc = readRepoFile("next.config.ts");
    assert.ok(configSrc.includes("buildSecurityHeaders"));
    assert.ok(configSrc.includes("poweredByHeader: false"));
    assert.ok(configSrc.includes("optimizePackageImports"));
    assert.ok(configSrc.includes("lucide-react"));
    assert.ok(configSrc.includes("recharts"));
    assert.ok(configSrc.includes("date-fns"));
  });

  test("KaTeX CSS tidak lagi dimuat global di RootLayout melainkan hanya di route yang membutuhkannya", () => {
    const rootLayout = readRepoFile("src/app/layout.tsx");
    assert.equal(
      rootLayout.includes("katex/dist/katex.min.css"),
      false,
      "katex.min.css tidak boleh dimuat global di src/app/layout.tsx"
    );

    const katexRoutes = [
      "src/app/app/knowledge/layout.tsx",
      "src/app/app/coach/page.tsx",
      "src/app/knowledge/layout.tsx",
      "src/app/w/[slug]/knowledge/layout.tsx",
    ];

    for (const rel of katexRoutes) {
      assert.ok(
        readRepoFile(rel).includes("katex/dist/katex.min.css"),
        `${rel} wajib mengimpor katex/dist/katex.min.css untuk render rumus matematika`
      );
    }
  });

  test("OrbitHelpDrawer dan PictureInPicturePortal dimuat lazy (next/dynamic) agar tidak membebani first load mobile", () => {
    const helpTrigger = readRepoFile("src/components/layout/OrbitHelpDrawer.tsx");
    assert.ok(helpTrigger.includes("next/dynamic"));
    assert.ok(helpTrigger.includes("OrbitHelpDrawerSheet"));
    assert.equal(
      helpTrigger.includes("orbit-guide"),
      false,
      "Trigger ringan OrbitHelpDrawer tidak boleh langsung mengimpor katalog teks orbit-guide"
    );

    const deferredPip = readRepoFile("src/components/focus/DeferredPipPortal.tsx");
    assert.ok(deferredPip.includes("next/dynamic"));
    assert.ok(deferredPip.includes("PictureInPicturePortal"));

    const appShell = readRepoFile("src/components/layout/AppShell.tsx");
    assert.ok(appShell.includes("DeferredPipPortal"));
  });

  test("CI workflow GitHub Actions dan skrip test:coverage tersedia", () => {
    const pkg = readRepoFile("package.json");
    assert.ok(pkg.includes('"test:coverage"'));

    const ci = readRepoFile(".github/workflows/ci.yml");
    assert.ok(ci.includes("npx tsc --noEmit"));
    assert.ok(ci.includes("npm run lint"));
    assert.ok(ci.includes("npm run test:coverage"));
  });
});
