import { wibDayKey, getWibDayOfWeek, offsetDateKey } from "@/lib/datetime";

export const DAY_OF_WEEK_TO_BYDAY: Record<number, string> = {
  1: "MO",
  2: "TU",
  3: "WE",
  4: "TH",
  5: "FR",
  6: "SA",
  7: "SU",
};

export interface IcsTaskEventInput {
  id: string;
  title: string;
  deadline: Date | string;
  description?: string | null;
  courseName?: string | null;
  workspaceName?: string | null;
  attachmentUrl?: string | null;
  isDone?: boolean;
}

export interface IcsScheduleEventInput {
  id: string;
  courseName: string;
  courseCode?: string | null;
  lecturer?: string | null;
  room?: string | null;
  dayOfWeek: number; // 1 (Senin) .. 7 (Minggu)
  startMinute: number;
  endMinute: number;
  workspaceName?: string | null;
}

export type CalendarFeedScope = "all" | "tasks" | "schedules";

/**
 * Validates revocable private calendar feed tokens (base64url, 32–128 chars).
 */
export function isValidCalendarFeedToken(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== "string") return false;
  return /^[A-Za-z0-9_-]{32,128}$/.test(raw.trim());
}

/**
 * Builds HTTPS, webcal:// (Apple/Outlook), and 1-click Google Calendar subscribe URLs.
 */
export function buildCalendarFeedUrls(
  origin: string,
  token: string,
  scope: CalendarFeedScope = "all"
): { httpsUrl: string; webcalUrl: string; googleSubscribeUrl: string } {
  const cleanOrigin = origin.trim().replace(/\/+$/, "");
  const query = scope !== "all" ? `?scope=${scope}` : "";
  const httpsUrl = `${cleanOrigin}/api/calendar/feed/${encodeURIComponent(token)}.ics${query}`;
  const webcalUrl = httpsUrl.replace(/^https?:\/\//i, "webcal://");
  const googleSubscribeUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;
  return { httpsUrl, webcalUrl, googleSubscribeUrl };
}

/**
 * Escapes text values per RFC 5545 Section 3.3.11.
 */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Folds long content lines at 75 characters using CRLF + space per RFC 5545 Section 3.1.
 */
export function foldIcsLine(line: string): string {
  const maxLen = 75;
  if (line.length <= maxLen) return line;
  const parts: string[] = [];
  let remaining = line;
  parts.push(remaining.slice(0, maxLen));
  remaining = remaining.slice(maxLen);
  while (remaining.length > 0) {
    parts.push(` ${remaining.slice(0, maxLen - 1)}`);
    remaining = remaining.slice(maxLen - 1);
  }
  return parts.join("\r\n");
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

export function formatIcsUtcDate(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}T` +
    `${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

/**
 * Computes the next upcoming WIB (Asia/Jakarta) YYYY-MM-DD matching `dayOfWeek` (1=Mon .. 7=Sun).
 */
export function getNextWibDateKeyForWeekday(
  dayOfWeek: number,
  referenceDate: Date = new Date()
): string {
  const target = dayOfWeek >= 1 && dayOfWeek <= 7 ? dayOfWeek : 1;
  const todayKey = wibDayKey(referenceDate);
  const currentDow = getWibDayOfWeek(todayKey);
  const deltaDays = (target - currentDow + 7) % 7;
  return offsetDateKey(todayKey, deltaDays);
}

/**
 * Formats a WIB local datetime string `YYYYMMDDTHHMMSS` from `YYYY-MM-DD` and minutes from midnight.
 */
export function formatWibLocalStamp(dateKey: string, minutesFromMidnight: number): string {
  const safeMinutes = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutesFromMidnight)));
  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  return `${dateKey.replace(/-/g, "")}T${pad2(hours)}${pad2(mins)}00`;
}

function toDateOrNull(val: Date | string): Date | null {
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function buildTaskTitle(input: { title: string; courseName?: string | null }): string {
  const prefix = input.courseName?.trim() ? `[${input.courseName.trim()}] ` : "[Tugas] ";
  return `${prefix}${input.title.trim()}`;
}

function buildTaskDetails(input: {
  description?: string | null;
  workspaceName?: string | null;
  courseName?: string | null;
  attachmentUrl?: string | null;
}): string {
  const lines: string[] = [];
  if (input.workspaceName?.trim()) lines.push(`Ruang: ${input.workspaceName.trim()}`);
  if (input.courseName?.trim()) lines.push(`Mata Kuliah: ${input.courseName.trim()}`);
  if (input.description?.trim()) lines.push("", input.description.trim());
  if (input.attachmentUrl?.trim()) lines.push("", `Referensi: ${input.attachmentUrl.trim()}`);
  lines.push("", "Diekspor dari Orbit");
  return lines.join("\n").trim();
}

/**
 * Builds a 1-click Google Calendar event template URL for a task deadline (1-hour slot ending at deadline).
 */
export function buildGoogleCalendarTaskUrl(input: {
  title: string;
  deadline: Date | string;
  description?: string | null;
  courseName?: string | null;
  workspaceName?: string | null;
  attachmentUrl?: string | null;
}): string {
  const end = toDateOrNull(input.deadline);
  if (!end) return "https://calendar.google.com/calendar";
  const start = new Date(end.getTime() - 60 * 60 * 1000);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: buildTaskTitle(input),
    dates: `${formatIcsUtcDate(start)}/${formatIcsUtcDate(end)}`,
    ctz: "Asia/Jakarta",
    details: buildTaskDetails(input),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Builds a 1-click recurring weekly Google Calendar URL for a class schedule entry.
 */
export function buildGoogleCalendarScheduleUrl(
  input: {
    courseName: string;
    courseCode?: string | null;
    lecturer?: string | null;
    room?: string | null;
    dayOfWeek: number;
    startMinute: number;
    endMinute: number;
    workspaceName?: string | null;
  },
  referenceDate: Date = new Date()
): string {
  const dateKey = getNextWibDateKeyForWeekday(input.dayOfWeek, referenceDate);
  const byDay = DAY_OF_WEEK_TO_BYDAY[input.dayOfWeek] || "MO";
  const title = input.courseCode?.trim()
    ? `${input.courseName.trim()} (${input.courseCode.trim()})`
    : input.courseName.trim();

  const detailLines = [
    input.workspaceName?.trim() ? `Ruang Belajar: ${input.workspaceName.trim()}` : null,
    input.lecturer?.trim() ? `Dosen: ${input.lecturer.trim()}` : null,
    input.room?.trim() ? `Ruangan: ${input.room.trim()}` : null,
    "",
    "Diekspor dari Orbit",
  ].filter((line): line is string => line !== null);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${formatWibLocalStamp(dateKey, input.startMinute)}/${formatWibLocalStamp(
      dateKey,
      input.endMinute
    )}`,
    ctz: "Asia/Jakarta",
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
    details: detailLines.join("\n").trim(),
  });
  if (input.room?.trim()) {
    params.set("location", input.room.trim());
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Generates an RFC 5545 iCalendar (`.ics`) document compatible with Google, Apple, and Outlook Calendar.
 */
export function buildIcsCalendar(params: {
  calendarName: string;
  tasks?: IcsTaskEventInput[];
  schedules?: IcsScheduleEventInput[];
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const dtStamp = formatIcsUtcDate(now);
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Orbit//Study Calendar//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(params.calendarName)}`,
    "X-WR-TIMEZONE:Asia/Jakarta",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Jakarta",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0700",
    "TZOFFSETTO:+0700",
    "TZNAME:WIB",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const task of params.tasks ?? []) {
    const end = toDateOrNull(task.deadline);
    if (!end) continue;
    const start = new Date(end.getTime() - 60 * 60 * 1000);
    const summary = task.isDone ? `✓ ${buildTaskTitle(task)}` : buildTaskTitle(task);

    lines.push(
      "BEGIN:VEVENT",
      `UID:orbit-task-${task.id}@orbit.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatIcsUtcDate(start)}`,
      `DTEND:${formatIcsUtcDate(end)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(buildTaskDetails(task))}`,
      `STATUS:${task.isDone ? "COMPLETED" : "CONFIRMED"}`,
      "BEGIN:VALARM",
      "TRIGGER:-P1D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(`Pengingat H-1: ${task.title}`)}`,
      "END:VALARM",
      "BEGIN:VALARM",
      "TRIGGER:-PT1H",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(`Tenggat 1 jam lagi: ${task.title}`)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  }

  for (const sched of params.schedules ?? []) {
    const dateKey = getNextWibDateKeyForWeekday(sched.dayOfWeek, now);
    const byDay = DAY_OF_WEEK_TO_BYDAY[sched.dayOfWeek] || "MO";
    const summary = sched.courseCode?.trim()
      ? `${sched.courseName.trim()} (${sched.courseCode.trim()})`
      : sched.courseName.trim();
    const descParts = [
      sched.workspaceName?.trim() ? `Ruang Belajar: ${sched.workspaceName.trim()}` : null,
      sched.lecturer?.trim() ? `Dosen: ${sched.lecturer.trim()}` : null,
      sched.room?.trim() ? `Ruangan: ${sched.room.trim()}` : null,
    ].filter((v): v is string => Boolean(v));

    lines.push(
      "BEGIN:VEVENT",
      `UID:orbit-schedule-${sched.id}@orbit.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Asia/Jakarta:${formatWibLocalStamp(dateKey, sched.startMinute)}`,
      `DTEND;TZID=Asia/Jakarta:${formatWibLocalStamp(dateKey, sched.endMinute)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
      `SUMMARY:${escapeIcsText(summary)}`
    );
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`);
    }
    if (sched.room?.trim()) {
      lines.push(`LOCATION:${escapeIcsText(sched.room.trim())}`);
    }
    lines.push(
      "BEGIN:VALARM",
      "TRIGGER:-PT15M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(`Kelas 15 menit lagi: ${sched.courseName}`)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}
