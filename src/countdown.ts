// Pure countdown logic: no DOM, and the clock is always passed in so tests
// can fix it.

export type Mode = "days" | "full";

export interface Settings {
  title: string;
  target: string;
  mode: Mode;
  showDate: boolean;
}

export const DEFAULTS: Settings = {
  title: "New Year",
  target: "2027-01-01T00:00",
  mode: "days",
  showDate: true,
};

/** Apply defaults to whatever the shell handed us (keys may be missing). */
export function readSettings(raw: Record<string, unknown> | undefined): Settings {
  const s = raw ?? {};
  return {
    title: typeof s.title === "string" ? s.title : DEFAULTS.title,
    target: typeof s.target === "string" ? s.target : DEFAULTS.target,
    mode: s.mode === "full" ? "full" : "days",
    showDate: typeof s.showDate === "boolean" ? s.showDate : DEFAULTS.showDate,
  };
}

const TARGET_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * Parse "2027-01-01T18:30", "2027-01-01T18:30:00" or "2027-01-01" (midnight)
 * as LOCAL time. Returns null for anything else, including impossible dates
 * like 2027-02-30 and values with a zone suffix.
 */
export function parseTarget(value: string): Date | null {
  const m = TARGET_RE.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [h, mi, s] = [Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0)];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const date = new Date(y, mo - 1, d, h, mi, s);
  // new Date rolls 2027-02-30 over to 2 March; reject that.
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}

/** Whole calendar days from a's local date to b's local date (DST-proof). */
export function calendarDaysBetween(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86_400_000);
}

/** The same local wall-clock time n calendar days later. */
function addDays(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  r.setDate(r.getDate() + n);
  return r;
}

export type Countdown =
  | { kind: "invalid" }
  | { kind: "future"; days: number; hours: number; minutes: number }
  | { kind: "today" }
  | { kind: "past"; days: number };

/**
 * Time from now to target. The clock is truncated to the whole minute, so the
 * figure never shows "0 minutes" before the target and changes exactly on the
 * minute boundary.
 *
 * Days are calendar days (the same wall-clock time on a later date), so a day
 * that spans a DST change still counts as one day; hours and minutes are the
 * real time left after those days.
 */
export function countdown(now: Date, target: Date | null): Countdown {
  if (!target || Number.isNaN(target.getTime())) return { kind: "invalid" };
  const n = new Date(now.getTime());
  n.setSeconds(0, 0);

  if (n.getTime() >= target.getTime()) {
    const days = calendarDaysBetween(target, n);
    return days <= 0 ? { kind: "today" } : { kind: "past", days };
  }

  let days = Math.max(0, calendarDaysBetween(n, target));
  while (days > 0 && addDays(n, days).getTime() > target.getTime()) days--;
  const rest = Math.max(0, target.getTime() - addDays(n, days).getTime());
  const totalMinutes = Math.floor(rest / 60_000);
  return {
    kind: "future",
    days,
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** Text for the "days" mode: a big number, its unit, and an optional sub-line. */
export interface DaysText {
  value: string;
  unit: string;
  sub: string;
}

export function daysText(c: Countdown): DaysText | null {
  switch (c.kind) {
    case "future":
      if (c.days >= 1) {
        const sub =
          c.days < 30 && c.hours > 0 ? `and ${c.hours} ${plural(c.hours, "hour", "hours")}` : "";
        return { value: String(c.days), unit: plural(c.days, "day", "days"), sub };
      }
      if (c.hours >= 1) {
        const sub = c.minutes > 0 ? `and ${c.minutes} ${plural(c.minutes, "minute", "minutes")}` : "";
        return { value: String(c.hours), unit: plural(c.hours, "hour", "hours"), sub };
      }
      return { value: String(c.minutes), unit: plural(c.minutes, "minute", "minutes"), sub: "" };
    case "past":
      return { value: String(c.days), unit: `${plural(c.days, "day", "days")} ago`, sub: "" };
    default:
      return null;
  }
}

/** The target as a short local date, with the time unless it is midnight. */
export function formatTarget(target: Date, locale?: string): string {
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(target);
  if (target.getHours() === 0 && target.getMinutes() === 0) return date;
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(target);
  return `${date}, ${time}`;
}

/** Milliseconds until the next local minute boundary (plus a little slack). */
export function msToNextMinute(nowMs: number): number {
  return 60_000 - (nowMs % 60_000) + 50;
}
