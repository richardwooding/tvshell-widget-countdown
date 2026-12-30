import { describe, expect, it } from "vitest";
import fixtures from "./fixtures/targets.json";
import {
  calendarDaysBetween,
  countdown,
  daysText,
  formatTarget,
  msToNextMinute,
  parseTarget,
  readSettings,
} from "../src/countdown";

// Local wall-clock time in the test zone (America/New_York, see vitest.config.ts).
const at = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) => new Date(y, mo - 1, d, h, mi, s);

describe("time zone", () => {
  it("runs in New York so the DST cases are real", () => {
    expect(at(2027, 1, 15).getTimezoneOffset()).toBe(300);
    expect(at(2027, 7, 15).getTimezoneOffset()).toBe(240);
  });
});

describe("parseTarget", () => {
  for (const { in: input, out } of fixtures.valid) {
    it(`parses ${JSON.stringify(input)} as local time`, () => {
      const d = parseTarget(input);
      expect(d).not.toBeNull();
      expect([d!.getFullYear(), d!.getMonth() + 1, d!.getDate(), d!.getHours(), d!.getMinutes()]).toEqual(out);
    });
  }
  for (const input of fixtures.invalid) {
    it(`rejects ${JSON.stringify(input)}`, () => {
      expect(parseTarget(input)).toBeNull();
    });
  }
});

describe("readSettings", () => {
  it("applies defaults to missing keys", () => {
    expect(readSettings(undefined)).toEqual({
      title: "New Year",
      target: "2027-01-01T00:00",
      mode: "days",
      showDate: true,
    });
    expect(readSettings({ mode: "nonsense", showDate: false }).mode).toBe("days");
    expect(readSettings({ mode: "full", showDate: false })).toMatchObject({ mode: "full", showDate: false });
  });
});

describe("countdown", () => {
  it("counts days and hours to the default New Year target", () => {
    const c = countdown(at(2026, 12, 30, 19, 0), parseTarget("2027-01-01T00:00"));
    expect(c).toEqual({ kind: "future", days: 1, hours: 5, minutes: 0 });
    expect(daysText(c)).toEqual({ value: "1", unit: "day", sub: "and 5 hours" });
  });

  it("ignores seconds so it changes on the minute and never shows 0 minutes early", () => {
    const t = at(2027, 1, 1, 0, 0);
    expect(countdown(at(2026, 12, 31, 23, 59, 59), t)).toEqual({ kind: "future", days: 0, hours: 0, minutes: 1 });
    expect(countdown(at(2026, 12, 31, 23, 58, 1), t)).toEqual({ kind: "future", days: 0, hours: 0, minutes: 2 });
  });

  it("drops the hours line from 30 days out", () => {
    const t = at(2027, 6, 1, 0, 0);
    expect(daysText(countdown(at(2027, 4, 1, 12, 0), t))).toEqual({ value: "60", unit: "days", sub: "" });
    expect(daysText(countdown(at(2027, 5, 2, 12, 0), t))!.sub).toBe("and 12 hours");
  });

  it("shows hours then minutes on the last day", () => {
    const t = at(2027, 1, 1, 0, 0);
    expect(daysText(countdown(at(2026, 12, 31, 18, 45), t))).toEqual({
      value: "5",
      unit: "hours",
      sub: "and 15 minutes",
    });
    expect(daysText(countdown(at(2026, 12, 31, 23, 20), t))).toEqual({ value: "40", unit: "minutes", sub: "" });
    expect(daysText(countdown(at(2026, 12, 31, 23, 0), t))).toEqual({ value: "1", unit: "hour", sub: "" });
  });

  describe("across a DST change", () => {
    it("spring forward: two calendar days are 47 real hours but still 2 days", () => {
      const now = at(2027, 3, 13, 12, 0);
      const t = at(2027, 3, 15, 12, 0);
      expect((t.getTime() - now.getTime()) / 3_600_000).toBe(47);
      expect(countdown(now, t)).toEqual({ kind: "future", days: 2, hours: 0, minutes: 0 });
    });

    it("spring forward: days then real hours", () => {
      expect(countdown(at(2027, 3, 13, 12, 0), at(2027, 3, 14, 18, 0))).toEqual({
        kind: "future",
        days: 1,
        hours: 6,
        minutes: 0,
      });
      // Across the gap itself: 01:00 to 05:00 on the night of the change is 3 real hours.
      expect(countdown(at(2027, 3, 14, 1, 0), at(2027, 3, 14, 5, 0))).toEqual({
        kind: "future",
        days: 0,
        hours: 3,
        minutes: 0,
      });
    });

    it("fall back: 37 real hours are 1 day and 12 hours", () => {
      const now = at(2027, 11, 6, 12, 0);
      const t = at(2027, 11, 8, 0, 0);
      expect((t.getTime() - now.getTime()) / 3_600_000).toBe(37);
      expect(countdown(now, t)).toEqual({ kind: "future", days: 1, hours: 12, minutes: 0 });
    });

    it("counts calendar days, not 24-hour blocks, for days ago", () => {
      expect(calendarDaysBetween(at(2027, 3, 13, 23, 0), at(2027, 3, 15, 0, 30))).toBe(2);
      expect(countdown(at(2027, 3, 15, 0, 30), at(2027, 3, 13, 23, 0))).toEqual({ kind: "past", days: 2 });
      expect(countdown(at(2027, 11, 8, 0, 30), at(2027, 11, 6, 23, 0))).toEqual({ kind: "past", days: 2 });
    });
  });

  it("is 'today' from the target until local midnight", () => {
    const t = at(2027, 1, 1, 9, 0);
    expect(countdown(at(2027, 1, 1, 9, 0), t)).toEqual({ kind: "today" });
    expect(countdown(at(2027, 1, 1, 23, 59), t)).toEqual({ kind: "today" });
    expect(daysText({ kind: "today" })).toBeNull();
  });

  it("counts days ago once the target day is over", () => {
    const t = at(2027, 1, 1, 23, 30);
    expect(countdown(at(2027, 1, 2, 0, 5), t)).toEqual({ kind: "past", days: 1 });
    expect(daysText(countdown(at(2027, 1, 2, 0, 5), t))).toEqual({ value: "1", unit: "day ago", sub: "" });
    expect(daysText(countdown(at(2027, 3, 1, 12, 0), t))).toEqual({ value: "59", unit: "days ago", sub: "" });
  });

  it("reports an invalid date", () => {
    expect(countdown(at(2027, 1, 1), parseTarget("2027-02-30"))).toEqual({ kind: "invalid" });
    expect(countdown(at(2027, 1, 1), null)).toEqual({ kind: "invalid" });
  });
});

describe("formatTarget", () => {
  it("leaves the time off at midnight and shows it otherwise", () => {
    // ICU versions differ on the comma after the weekday, so match loosely.
    const midnight = formatTarget(at(2027, 1, 1), "en-GB");
    expect(midnight).toMatch(/^Fri,? 1 Jan 2027$/);
    expect(formatTarget(at(2027, 1, 31, 18, 30), "en-GB")).toMatch(/^Sun,? 31 Jan 2027, 18:30$/);
  });
});

describe("msToNextMinute", () => {
  it("lands just after the next minute boundary", () => {
    const t = at(2027, 1, 1, 12, 0, 20).getTime();
    expect(msToNextMinute(t)).toBe(40_050);
    expect(msToNextMinute(at(2027, 1, 1, 12, 0, 0).getTime())).toBe(60_050);
  });
});
