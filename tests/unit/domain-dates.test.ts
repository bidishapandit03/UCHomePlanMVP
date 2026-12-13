import { describe, expect, it } from "vitest";

import {
  addCalendarDays,
  compareDateOnly,
  differenceInCalendarDays,
  formatDateOnly,
  isFutureDateOnly,
  isValidDateOnly,
  isValidTimeZone,
  isWithinPlanHorizon,
  monthKey,
  parseDateOnly,
  planHorizonEnd,
  todayInTimeZone,
} from "@/lib/domain/dates";
import { TEST_NOW } from "./helpers";

describe("date-only helpers", () => {
  it("validates real calendar dates", () => {
    expect(isValidDateOnly("2026-06-15")).toBe(true);
    expect(isValidDateOnly("2024-02-29")).toBe(true);
    expect(isValidDateOnly("2026-02-29")).toBe(false);
    expect(isValidDateOnly("15-06-2026")).toBe(false);
  });

  it("parses and formats without timezone drift", () => {
    const parsed = parseDateOnly("2026-06-15");
    expect(parsed).not.toBeNull();
    expect(formatDateOnly(parsed as Date)).toBe("2026-06-15");
  });

  it("adds calendar days across month and year boundaries", () => {
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("compares and measures date-only values", () => {
    expect(compareDateOnly("2026-06-15", "2026-06-16")).toBe(-1);
    expect(differenceInCalendarDays("2026-06-15", "2026-06-01")).toBe(14);
    expect(isFutureDateOnly("2026-06-16", "2026-06-15")).toBe(true);
    expect(monthKey("2026-06-15")).toBe("2026-06");
  });

  it("resolves today in the configured timezone", () => {
    const lateUtc = new Date("2026-06-15T20:00:00.000Z");
    expect(todayInTimeZone("Asia/Kolkata", lateUtc)).toBe("2026-06-16");
    expect(todayInTimeZone("UTC", lateUtc)).toBe("2026-06-15");
    expect(todayInTimeZone("Asia/Kolkata", TEST_NOW)).toBe("2026-06-15");
  });

  it("enforces the 90-day plan horizon", () => {
    const today = "2026-06-15";
    expect(planHorizonEnd(today)).toBe("2026-09-13");
    expect(isWithinPlanHorizon("2026-09-13", today)).toBe(true);
    expect(isWithinPlanHorizon("2026-09-14", today)).toBe(false);
  });

  it("validates IANA timezones", () => {
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
  });
});
