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
