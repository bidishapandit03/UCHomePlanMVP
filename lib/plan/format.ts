import { addCalendarDays, formatDateOnly, parseDateOnly } from "@/lib/domain/dates";

export const weekdayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const weekdayDateFormatter = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const monthFormatter = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatShortDate(value: string): string {
  const date = parseDateOnly(value);
  return date ? dateFormatter.format(date) : value;
}

export function formatTaskDate(value: string, today: string): string {
  if (value === today) return "Today";
  if (value === addCalendarDays(today, 1)) return "Tomorrow";
  const date = parseDateOnly(value);
  return date ? weekdayDateFormatter.format(date) : value;
}

export function formatMonth(month: string): string {
  const date = parseDateOnly(`${month}-01`);
  return date ? monthFormatter.format(date) : month;
}

export function currentMonth(today: string): string {
  return today.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const date = parseDateOnly(`${month}-01`);
  if (!date) return month;
  date.setUTCMonth(date.getUTCMonth() + delta);
  return formatDateOnly(date).slice(0, 7);
}

export type MonthCell = {
  date: string;
  day: number;
  inMonth: boolean;
};

export function monthCells(month: string): MonthCell[] {
  const first = parseDateOnly(`${month}-01`);
  if (!first) return [];
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const start = addCalendarDays(`${month}-01`, -mondayOffset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = addCalendarDays(start, index);
    return {
      date,
      day: Number(date.slice(8, 10)),
      inMonth: date.slice(0, 7) === month,
    };
  });
}

export function isSameMonth(value: string, month: string): boolean {
  return value.slice(0, 7) === month;
}
