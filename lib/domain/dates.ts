export const DEFAULT_TIMEZONE = "Asia/Kolkata";
export const PLAN_HORIZON_DAYS = 90;

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function parseDateOnly(value: string): Date | null {
  if (!DATE_ONLY_PATTERN.test(value)) return null;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

export function isValidDateOnly(value: string): boolean {
  return parseDateOnly(value) !== null;
}

export function formatDateOnly(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function todayInTimeZone(
  timeZone: string = DEFAULT_TIMEZONE,
  at: Date = new Date(),
): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(at);

    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "";

    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    const utc = new Date(
      Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()),
    );
    return formatDateOnly(utc);
  }
}

export function addCalendarDays(value: string, days: number): string {
  const date = parseDateOnly(value);
  if (!date) throw new Error(`Invalid date-only value: ${value}`);

  date.setUTCDate(date.getUTCDate() + days);
  return formatDateOnly(date);
}

export function differenceInCalendarDays(
  later: string,
  earlier: string,
): number {
  const laterDate = parseDateOnly(later);
  const earlierDate = parseDateOnly(earlier);
  if (!laterDate || !earlierDate) {
    throw new Error(`Invalid date-only values: ${later}, ${earlier}`);
  }

  return Math.round(
    (laterDate.getTime() - earlierDate.getTime()) / 86_400_000,
  );
}

export function compareDateOnly(a: string, b: string): number {
  return a.localeCompare(b);
}

export function isFutureDateOnly(value: string, today: string): boolean {
  return compareDateOnly(value, today) > 0;
}

export function isWithinPlanHorizon(
  value: string,
  today: string,
  horizonDays: number = PLAN_HORIZON_DAYS,
): boolean {
  const difference = differenceInCalendarDays(value, today);
  return difference >= 0 && difference <= horizonDays;
}

export function planHorizonEnd(
  today: string,
  horizonDays: number = PLAN_HORIZON_DAYS,
): string {
  return addCalendarDays(today, horizonDays);
}

export function monthKey(value: string): string {
  return value.slice(0, 7);
}
