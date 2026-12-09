import { test, describe } from "node:test";
import assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  CourseScheduleWindow,
  RoutineItemInput,
  calculateTemplateEffectivenessRate,
  filterVisibleRoutineItems,
  formatMinuteToHHMM,
  fuseRoutineItems,
  resolveCourseScheduleConflicts,
  simulateRoutinePlan,
} from "../src/lib/routines/routine-logic";
import { STARTER_ROUTINE_TEMPLATES } from "../src/lib/routines/starter-templates";
import { buildAiSystemInstruction } from "../src/lib/analytics/ai-persona";

describe("Life Systems: Daily Templates, Simulation, Fusion, Forking & Recovery Mode", () => {
  test("1. simulateRoutinePlan menghitung durasi 4 area, overload warning (>=8j), dan deteksi bentrok CourseSchedule", () => {
    const items: RoutineItemInput[] = [
      {
        timeBlock: "MORNING",
        startMinute: 330, // 05:30
        durationMin: 30,
        title: "Mobility",
        area: "PHYSICAL",
        linkedModule: "NONE",
        isEssential: true,
      },
      {
        timeBlock: "LEARNING",
        startMinute: 510, // 08:30
        durationMin: 60,
        title: "Deep Work",
        area: "INTELLECTUAL",
        linkedModule: "FOCUS",
        isEssential: true,
      },
    ];

    const schedules: CourseScheduleWindow[] = [
      {
        courseName: "Dasar Pemrograman",
        dayOfWeek: 1, // Senin
        startMinute: 480, // 08:00
        endMinute: 580, // 09:40
      },
      {
        courseName: "Dasar Pemrograman",
        dayOfWeek: 3, // Rabu
        startMinute: 480,
        endMinute: 580,
      },
    ];

    const sim = simulateRoutinePlan(items, schedules);
    assert.strictEqual(sim.totalItems, 2);
    assert.strictEqual(sim.totalMinutes, 90);
    assert.strictEqual(sim.overloadWarning, null);
    assert.strictEqual(sim.courseConflicts.length, 1);
    assert.strictEqual(sim.courseConflicts[0].itemTitle, "Deep Work");
    assert.strictEqual(sim.courseConflicts[0].courseName, "Dasar Pemrograman");
    assert.deepStrictEqual(sim.courseConflicts[0].dayLabels, ["Sen", "Rab"]);
    assert.strictEqual(sim.courseConflicts[0].suggestedStartMinute, 595); // 09:55

    const heavyItems: RoutineItemInput[] = [
      ...items,
      {
        timeBlock: "AFTERNOON",
        startMinute: 800,
        durationMin: 400,
        title: "Ultra Marathon Prep",
        area: "PHYSICAL",
        linkedModule: "NONE",
        isEssential: false,
      },
    ];
    const overloadSim = simulateRoutinePlan(heavyItems, []);
    assert.ok(overloadSim.overloadWarning !== null);
  });

  test("2. resolveCourseScheduleConflicts menggeser otomatis item yang bentrok ke setelah kuliah selesai", () => {
    const items: RoutineItemInput[] = [
      {
        timeBlock: "LEARNING",
        startMinute: 480, // 08:00 (bentrok)
        durationMin: 50,
        title: "Deep Work",
        area: "INTELLECTUAL",
        linkedModule: "FOCUS",
        isEssential: true,
      },
    ];
    const schedules: CourseScheduleWindow[] = [
      { courseName: "Matematika Diskrit", dayOfWeek: 1, startMinute: 480, endMinute: 570 },
      { courseName: "Logika Informatika", dayOfWeek: 1, startMinute: 580, endMinute: 660 },
    ];

    const { items: shifted, shiftedCount } = resolveCourseScheduleConflicts(items, schedules);
    assert.strictEqual(shiftedCount, 1);
    // 570 + 15 = 585 (masih bentrok Logika 580..660), lalu geser ke 660 + 15 = 675 (11:15)
    assert.strictEqual(shifted[0].startMinute, 675);
    assert.strictEqual(formatMinuteToHHMM(shifted[0].startMinute), "11:15");
  });

  test("3. fuseRoutineItems (Routine Fusion) menggabungkan item unik dan melewati duplikat", () => {
    const existing: RoutineItemInput[] = [
      {
        sourceItemKey: "pm-deep-work",
        timeBlock: "LEARNING",
        startMinute: 480,
        durationMin: 50,
        title: "Deep Work Coding",
        area: "INTELLECTUAL",
        linkedModule: "FOCUS",
        isEssential: true,
      },
    ];
    const incoming: RoutineItemInput[] = [
      {
        sourceItemKey: "pm-deep-work",
        timeBlock: "LEARNING",
        startMinute: 500,
        durationMin: 45,
        title: "Duplikat Key",
        area: "INTELLECTUAL",
        linkedModule: "FOCUS",
        isEssential: true,
      },
      {
        sourceItemKey: "other-key",
        timeBlock: "LEARNING",
        startMinute: 540,
        durationMin: 30,
        title: " deep work coding ",
        area: "INTELLECTUAL",
        linkedModule: "NONE",
        isEssential: false,
      },
      {
        sourceItemKey: "as-recovery-breath",
        timeBlock: "EVENING",
        startMinute: 1230,
        durationMin: 10,
        title: "Box Breathing Malam",
        area: "MENTAL",
        linkedModule: "BREATHING",
        isEssential: true,
      },
    ];

    const fused = fuseRoutineItems(existing, incoming);
    assert.strictEqual(fused.skippedDuplicates, 2);
    assert.strictEqual(fused.itemsToAdd.length, 1);
    assert.strictEqual(fused.itemsToAdd[0].title, "Box Breathing Malam");
  });

  test("4. Recovery Mode & Template Effectiveness Rate menghitung filter & rasio dengan benar", () => {
    const items = [
      { id: "1", isEnabled: true, isEssential: true },
      { id: "2", isEnabled: true, isEssential: false },
      { id: "3", isEnabled: false, isEssential: true },
    ];

    assert.strictEqual(filterVisibleRoutineItems(items, false).length, 2);
    const recovery = filterVisibleRoutineItems(items, true);
    assert.strictEqual(recovery.length, 1);
    assert.strictEqual(recovery[0].id, "1");

    assert.strictEqual(
      calculateTemplateEffectivenessRate({
        totalActiveAdopterItems: 0,
        totalCompletedLogsLast14Days: 0,
      }),
      null
    );
    assert.strictEqual(
      calculateTemplateEffectivenessRate({
        totalActiveAdopterItems: 10,
        totalCompletedLogsLast14Days: 112,
        windowDays: 14,
      }),
      80
    );
  });

  test("5. Starter templates valid, seimbang (tidak toxic), dan terisolasi dari hardcode 1-B agar siap fork", () => {
    assert.ok(STARTER_ROUTINE_TEMPLATES.length >= 3);
    const slugs = new Set(STARTER_ROUTINE_TEMPLATES.map((t) => t.slug));
    assert.strictEqual(slugs.size, STARTER_ROUTINE_TEMPLATES.length);

    for (const tmpl of STARTER_ROUTINE_TEMPLATES) {
      const sim = simulateRoutinePlan(tmpl.items, []);
      assert.ok(sim.totalItems >= 4, `${tmpl.title} minimal 4 item`);
      assert.strictEqual(
        sim.overloadWarning,
        null,
        `Starter template ${tmpl.title} tidak boleh overload >= 8 jam`
      );
    }

    const queriesSource = fs.readFileSync(
      path.join(process.cwd(), "src/lib/routines/routine-queries.ts"),
      "utf8"
    );
    const actionsSource = fs.readFileSync(
      path.join(process.cwd(), "src/actions/routines.ts"),
      "utf8"
    );
    assert.ok(
      !queriesSource.includes('"1-B"') && !actionsSource.includes('"1-B"'),
      "Modul Life Systems tidak boleh hardcode kode kelas 1-B agar siap di-fork"
    );
  });

  test("6. Wiring UI, Sidebar, Analitik, dan AI Study Coach ke /app/routines lengkap", () => {
    const coachPrompt = buildAiSystemInstruction("COACH");
    assert.ok(coachPrompt.includes("/app/routines"));

    const expectedFiles = [
      "src/app/app/routines/page.tsx",
      "src/components/routines/LifeSystemsClient.tsx",
      "src/components/routines/TemplatePreviewDialog.tsx",
      "src/components/routines/TemplateBuilderDialog.tsx",
      "src/components/routines/MySystemCustomizer.tsx",
      "prisma/migrations/20261208000000_init_orbit/migration.sql",
    ];
    for (const rel of expectedFiles) {
      assert.ok(fs.existsSync(path.join(process.cwd(), rel)), `${rel} wajib tersedia`);
    }

    const sidebarSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/layout/Sidebar.tsx"),
      "utf8"
    );
    const analyticsSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/analytics/StudyAnalyticsClient.tsx"),
      "utf8"
    );

    assert.ok(sidebarSource.includes("/app/routines"));
    assert.ok(sidebarSource.includes("Life Systems"));
    assert.ok(analyticsSource.includes("routineSummary"));
  });
});
