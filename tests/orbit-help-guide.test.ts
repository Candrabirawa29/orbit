import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ORBIT_FAQ_ITEMS,
  ORBIT_PAGE_GUIDES,
  ORBIT_SCIENCE_INSIGHTS,
  filterOrbitHelpContent,
  resolvePageGuideByPath,
} from "../src/lib/help/orbit-guide";

const ROOT = process.cwd();

describe("Orbit Help & Learning Science Guide (Panduan & Sains Belajar)", () => {
  test("resolvePageGuideByPath mendeteksi konteks halaman Orbit secara akurat", () => {
    assert.equal(resolvePageGuideByPath("/app/knowledge").id, "knowledge");
    assert.equal(resolvePageGuideByPath("/app/knowledge/5bf25d8a-doc").id, "knowledge");
    assert.equal(resolvePageGuideByPath("/app/focus").id, "focus");
    assert.equal(resolvePageGuideByPath("/app/breathing").id, "breathing");
    assert.equal(resolvePageGuideByPath("/app/tasks").id, "tasks");
    assert.equal(resolvePageGuideByPath("/w/kelas-1b/tasks").id, "tasks");
    assert.equal(resolvePageGuideByPath("/app/routines").id, "routines");
    assert.equal(resolvePageGuideByPath("/app/analytics").id, "analytics");
    assert.equal(resolvePageGuideByPath("/app/coach").id, "coach");
    assert.equal(resolvePageGuideByPath("/w/kelas-1b").id, "workspace");
    assert.equal(resolvePageGuideByPath("/app").id, "home");
  });

  test("filterOrbitHelpContent menyaring panduan, FAQ, dan kartu riset secara instan", () => {
    const all = filterOrbitHelpContent("");
    assert.equal(all.guides.length, ORBIT_PAGE_GUIDES.length);
    assert.equal(all.faqs.length, ORBIT_FAQ_ITEMS.length);
    assert.equal(all.insights.length, ORBIT_SCIENCE_INSIGHTS.length);

    const fsrs = filterOrbitHelpContent("FSRS");
    assert.ok(fsrs.guides.some((g) => g.id === "knowledge"));
    assert.ok(fsrs.faqs.some((f) => f.id === "faq-fsrs-flow"));
    assert.ok(fsrs.insights.some((s) => s.id === "fsrs-active-recall"));

    const breathing = filterOrbitHelpContent("cyclic sighing");
    assert.ok(breathing.guides.some((g) => g.id === "breathing"));
    assert.ok(breathing.insights.some((s) => s.id === "guided-breathing"));
  });

  test("Seluruh referensi science ID dan sitasi jurnal valid serta tidak kosong", () => {
    const scienceIds = new Set(ORBIT_SCIENCE_INSIGHTS.map((s) => s.id));
    for (const guide of ORBIT_PAGE_GUIDES) {
      assert.ok(guide.steps.length >= 3, `Guide ${guide.id} minimal 3 langkah`);
      for (const sid of guide.relatedScienceIds) {
        assert.ok(scienceIds.has(sid), `Science ID '${sid}' pada guide '${guide.id}' harus valid`);
      }
    }

    for (const insight of ORBIT_SCIENCE_INSIGHTS) {
      assert.ok(insight.citations.length >= 2, `Insight ${insight.id} harus memiliki sitasi jurnal`);
      assert.ok(insight.honestNote.length > 10, `Insight ${insight.id} harus mencantumkan keterbatasan jujur`);
    }
  });

  test("Navbar memasang OrbitHelpDrawer tanpa konflik dengan ThemeToggle", () => {
    const navbarSrc = fs.readFileSync(
      path.join(ROOT, "src/components/layout/Navbar.tsx"),
      "utf8"
    );
    assert.ok(navbarSrc.includes("OrbitHelpDrawer"));
    assert.ok(navbarSrc.includes("<OrbitHelpDrawer />"));
    assert.ok(navbarSrc.includes("<ThemeToggle />"));
  });
});
