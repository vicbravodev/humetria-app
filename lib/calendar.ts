/** A calendar month as `Y-m`, and its days as `Y-m-d`: dates of the company, never of a clock. */

export interface DateRange {
  start: string | null;
  end: string | null;
}

const MONTH_NAMES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

function parts(month: string): [number, number] {
  const [year = 1970, number = 1] = month.split("-").map(Number);
  return [year, number];
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The month in weeks from Monday to Sunday; a cell outside the month is null. */
export function monthGrid(month: string): (string | null)[][] {
  const [year, number] = parts(month);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= length; day += 1) cells.push(iso(new Date(Date.UTC(year, number - 1, day))));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let at = 0; at < cells.length; at += 7) weeks.push(cells.slice(at, at + 7));
  return weeks;
}

export function monthTitle(month: string): string {
  const [year, number] = parts(month);
  return `${MONTH_NAMES[number - 1] ?? ""} ${String(year)}`;
}

export function addMonths(month: string, count: number): string {
  const [year, number] = parts(month);
  return iso(new Date(Date.UTC(year, number - 1 + count, 1))).slice(0, 7);
}

/** A tap on the calendar: the first day, then the last; tapping before the first, or after a full range, starts again. */
export function pickDay(range: DateRange, date: string): DateRange {
  if (range.start === null || range.end !== null || date < range.start) return { start: date, end: null };
  return { start: range.start, end: date };
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const SHORT_WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const SHORT_MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function weekday(date: string): number {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** «martes 22 de diciembre»: how a screen reader says a day of the calendar. */
export function dayName(date: string): string {
  const [, month = 1, day = 1] = date.split("-").map(Number);
  return `${WEEKDAYS[weekday(date)] ?? ""} ${String(day)} de ${(MONTH_NAMES[month - 1] ?? "").toLowerCase()}`;
}

/** «sáb 26 dic». */
export function shortDate(date: string): string {
  const [, month = 1, day = 1] = date.split("-").map(Number);
  return `${SHORT_WEEKDAYS[weekday(date)] ?? ""} ${String(day)} ${SHORT_MONTHS[month - 1] ?? ""}`;
}

/** The Monday that opens the week of a day: weeks go from Monday to Sunday, as Mi semana. */
export function mondayOf(date: string): string {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  const back = (weekday(date) + 6) % 7;
  return iso(new Date(Date.UTC(year, month - 1, day - back)));
}

/** The day `count` days after (or before, when negative): a date of the company, never of a clock. */
export function addDays(date: string, count: number): string {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  return iso(new Date(Date.UTC(year, month - 1, day + count)));
}

/** «2026-10-27» at noon where the phone is: a date picker's day, never moved by the time zone. */
export function dateOf(day: string): Date {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 12);
}

/** The day a date picker gave, where the phone is: «2026-10-27». */
export function dayOf(date: Date): string {
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** The day Material's date picker gave (Android): it counts days at midnight UTC, which a phone west of UTC reads as the evening before. */
export function utcDayOf(date: Date): string {
  return iso(date);
}
