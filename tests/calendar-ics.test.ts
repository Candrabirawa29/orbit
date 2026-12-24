import { describe, test } from "node:test";
import assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  buildCalendarFeedUrls,
  buildGoogleCalendarScheduleUrl,
  buildGoogleCalendarTaskUrl,
  buildIcsCalendar,
  escapeIcsText,
  foldIcsLine,
  isValidCalendarFeedToken,
} from "../src/lib/calendar/ics";

describe("Calendar Integration: RFC 5545 .ics Export & Google Calendar Links", () => {
  test("1. escapeIcsText dan foldIcsLine mengikuti format RFC 5545", () => {
    assert.strictEqual(escapeIcsText("Bab 1; Dioda, Transistor\\BJT\nBaris 2"), "Bab 1\\; Dioda\\, Transistor\\\\BJT\\nBaris 2");

    const longLine = `SUMMARY:${"A".repeat(120)}`;
    const folded = foldIcsLine(longLine);
    const parts = folded.split("\r\n");
    assert.ok(parts.length >= 2, "Baris > 75 karakter harus dilipat");
    assert.strictEqual(parts[0].length, 75);
    assert.ok(parts[1].startsWith(" "), "Baris lanjutan harus diawali spasi");
  });

  test("2. buildIcsCalendar menghasilkan VCALENDAR, VTIMEZONE WIB, tugas ber-alarm, dan jadwal mingguan RRULE", () => {
    const fixedNow = new Date("2026-12-23T02:00:00.000Z"); // Rabu, 09:00 WIB
    const ics = buildIcsCalendar({
      calendarName: "Orbit — Tugas & Jadwal",
      now: fixedNow,
      tasks: [
        {
          id: "t1",
          title: "Laporan Elektronika Dasar",
          deadline: "2026-12-25T16:59:00.000Z",
          courseName: "Elektronika Dasar",
          workspaceName: "1-B",
          description: "Kumpulkan PDF di portal kampus.",
        },
      ],
      schedules: [
        {
          id: "s1",
          courseName: "Pendidikan Kewarganegaraan",
          courseCode: "PKWN-101",
          lecturer: "Nurul Faizah Rozy, M.T.I",
          room: "Studio-fst-4",
          dayOfWeek: 3, // Rabu
          startMinute: 8 * 60,
          endMinute: 9 * 60 + 40,
          workspaceName: "1-B",
        },
      ],
    });

    assert.ok(ics.includes("BEGIN:VCALENDAR\r\n"));
    assert.ok(ics.includes("TZID:Asia/Jakarta\r\n"));
    assert.ok(ics.includes("UID:orbit-task-t1@orbit.local\r\n"));
    assert.ok(ics.includes("TRIGGER:-P1D\r\n"));
    assert.ok(ics.includes("TRIGGER:-PT1H\r\n"));
    assert.ok(ics.includes("UID:orbit-schedule-s1@orbit.local\r\n"));
    assert.ok(ics.includes("RRULE:FREQ=WEEKLY;BYDAY=WE\r\n"));
    assert.ok(ics.includes("LOCATION:Studio-fst-4\r\n"));
    assert.ok(ics.includes("TRIGGER:-PT15M\r\n"));
    assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  });

  test("3. buildGoogleCalendarTaskUrl membuat URL template 1 jam sebelum deadline di Asia/Jakarta", () => {
    const urlStr = buildGoogleCalendarTaskUrl({
      title: "Tugas Dioda",
      deadline: "2026-12-25T10:00:00.000Z",
      courseName: "Elektronika Dasar",
      workspaceName: "1-B",
      description: "Latihan soal bab 3",
    });
    const url = new URL(urlStr);
    assert.strictEqual(url.origin + url.pathname, "https://calendar.google.com/calendar/render");
    assert.strictEqual(url.searchParams.get("action"), "TEMPLATE");
    assert.strictEqual(url.searchParams.get("text"), "[Elektronika Dasar] Tugas Dioda");
    assert.strictEqual(url.searchParams.get("dates"), "20261225T090000Z/20261225T100000Z");
    assert.strictEqual(url.searchParams.get("ctz"), "Asia/Jakarta");
  });

  test("4. buildGoogleCalendarScheduleUrl menyertakan RRULE mingguan dan lokasi ruang", () => {
    const fixedNow = new Date("2026-12-23T02:00:00.000Z"); // Rabu 23 Des 2026 WIB
    const urlStr = buildGoogleCalendarScheduleUrl(
      {
        courseName: "Elektronika Dasar",
        courseCode: "B-503",
        lecturer: "Dr. Feri",
        room: "Lab Eldas",
        dayOfWeek: 4, // Kamis -> 24 Des 2026
        startMinute: 10 * 60,
        endMinute: 11 * 60 + 40,
        workspaceName: "1-B",
      },
      fixedNow
    );
    const url = new URL(urlStr);
    assert.strictEqual(url.searchParams.get("recur"), "RRULE:FREQ=WEEKLY;BYDAY=TH");
    assert.strictEqual(url.searchParams.get("location"), "Lab Eldas");
    assert.strictEqual(url.searchParams.get("dates"), "20261224T100000/20261224T114000");
    assert.strictEqual(url.searchParams.get("ctz"), "Asia/Jakarta");
  });

  test("5. Route API & UI terhubung aman dengan auth + requireWorkspaceContext (anti-IDOR)", () => {
    const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf-8");
    const routeSrc = read("src/app/api/calendar/ics/route.ts");
    const tasksPageSrc = read("src/app/app/tasks/page.tsx");
    const boardSrc = read("src/components/tasks/PersonalTasksBoard.tsx");
    const detailSrc = read("src/components/tasks/TaskDetailModal.tsx");
    const scheduleSrc = read("src/components/courses/WeeklySchedule.tsx");

    assert.ok(routeSrc.includes("getCurrentSession"));
    assert.ok(routeSrc.includes("requireWorkspaceContext"));
    assert.ok(routeSrc.includes("text/calendar; charset=utf-8"));
    assert.ok(tasksPageSrc.includes("CalendarExportMenu"));
    assert.ok(boardSrc.includes("buildGoogleCalendarTaskUrl"));
    assert.ok(detailSrc.includes("buildGoogleCalendarTaskUrl"));
    assert.ok(scheduleSrc.includes("buildGoogleCalendarScheduleUrl"));
    assert.ok(scheduleSrc.includes("/api/calendar/ics?scope=schedules"));
  });

  test("6. isValidCalendarFeedToken & buildCalendarFeedUrls menghasilkan URL webcal & Google Subscribe yang valid", () => {
    const validToken = "aB12cD34eF56gH78iJ90kL12mN34oP56qR78sT90uV1";
    assert.strictEqual(isValidCalendarFeedToken(validToken), true);
    assert.strictEqual(isValidCalendarFeedToken("short"), false);
    assert.strictEqual(isValidCalendarFeedToken(`${validToken}!@#`), false);
    assert.strictEqual(isValidCalendarFeedToken(null), false);

    const urls = buildCalendarFeedUrls("https://orbit-mauve-eight.vercel.app/", validToken, "tasks");
    assert.strictEqual(
      urls.httpsUrl,
      `https://orbit-mauve-eight.vercel.app/api/calendar/feed/${validToken}.ics?scope=tasks`
    );
    assert.strictEqual(
      urls.webcalUrl,
      `webcal://orbit-mauve-eight.vercel.app/api/calendar/feed/${validToken}.ics?scope=tasks`
    );
    assert.ok(urls.googleSubscribeUrl.startsWith("https://calendar.google.com/calendar/r?cid="));
    assert.ok(urls.googleSubscribeUrl.includes(encodeURIComponent(urls.webcalUrl)));
  });

  test("7. Live feed endpoint & token API menerapkan validasi token, inline header, noindex, dan assertCanMutate", () => {
    const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf-8");
    const feedRouteSrc = read("src/app/api/calendar/feed/[token]/route.ts");
    const tokenRouteSrc = read("src/app/api/calendar/feed-token/route.ts");
    const menuSrc = read("src/components/tasks/CalendarExportMenu.tsx");

    assert.ok(feedRouteSrc.includes("isValidCalendarFeedToken"));
    assert.ok(feedRouteSrc.includes("isActive"));
    assert.ok(feedRouteSrc.includes("inline; filename="));
    assert.ok(feedRouteSrc.includes("noindex, nofollow"));
    assert.ok(tokenRouteSrc.includes("assertCanMutate"));
    assert.ok(tokenRouteSrc.includes("ensure"));
    assert.ok(tokenRouteSrc.includes("rotate"));
    assert.ok(tokenRouteSrc.includes("revoke"));
    assert.ok(menuSrc.includes("Hubungkan ke Google Calendar"));
    assert.ok(menuSrc.includes("googleSubscribeUrl"));
  });
});
