import { describe, expect, it } from "vitest";

import {
  formatMonth,
  formatTaskDate,
  monthCells,
  shiftMonth,
} from "@/lib/plan/format";

describe("plan formatting", () => {
  it("builds a Monday-first six-week month grid with outside days", () => {
    const cells = monthCells("2026-12");
    expect(cells).toHaveLength(42);
    expect(cells[0]).toMatchObject({ date: "2026-11-30", inMonth: false });
    expect(cells[1]).toMatchObject({ date: "2026-12-01", inMonth: true });
    expect(cells[41]?.date).toBe("2027-01-10");
  });

  it("shifts months across year boundaries", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(formatMonth("2026-12")).toMatch(/December 2026/);
  });

  it("labels today, tomorrow and other dates without timezone drift", () => {
    expect(formatTaskDate("2026-12-13", "2026-12-13")).toBe("Today");
    expect(formatTaskDate("2026-12-14", "2026-12-13")).toBe("Tomorrow");
    expect(formatTaskDate("2026-12-23", "2026-12-13")).toMatch(/23 Dec/);
  });
});
