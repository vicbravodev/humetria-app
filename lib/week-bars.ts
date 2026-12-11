import { agreedMinutes, type WeekDay } from "./week";

/** A stretch worked, in minutes from the day's midnight; `to` is null while it is open. */
export interface Segment {
  from: number;
  to: number | null;
}


const OPENS = new Set(["start", "break_end"]);

function minutes(time: string, nextDay: boolean): number {
  const [hours = "0", rest = "0"] = time.split(":");
  return Number.parseInt(hours, 10) * 60 + Number.parseInt(rest, 10) + (nextDay ? 1440 : 0);
}

/** The bars of a day in Semana: from each entry or return to the next lunch or exit. */
export function daySegments(day: WeekDay): Segment[] {
  const segments: Segment[] = [];
  let open: number | null = null;
  for (const mark of day.marks) {
    const at = minutes(mark.time, mark.nextDay);
    if (OPENS.has(mark.type)) open = at;
    else if (open !== null) {
      segments.push({ from: open, to: at });
      open = null;
    }
  }
  if (open !== null) segments.push({ from: open, to: null });
  return segments;
}

/** The lunch and any other time away: between one stretch worked and the next. */
export function dayGaps(day: WeekDay): Segment[] {
  const segments = daySegments(day);
  return segments.slice(1).flatMap((segment, index) => {
    const before = segments[index];
    return before?.to === null || before === undefined ? [] : [{ from: before.to, to: segment.from }];
  });
}

/** What a closed day lacks to its agreed hours; none while it is open, without its exit, or with nothing agreed. */
export function dayShortfall(day: WeekDay): number {
  const last = day.marks.at(-1);
  if (last?.type !== "end" || day.missingEnd || agreedMinutes(day) === 0) return 0;
  return Math.max(0, agreedMinutes(day) - day.workedMinutes);
}

function clock(total: number): string {
  const inDay = total % 1440;
  return `${String(Math.floor(inDay / 60))}:${String(inDay % 60).padStart(2, "0")}`;
}

/** What a closed day worked past its agreed hours; none while it is open or with nothing agreed. */
export function dayExtra(day: WeekDay): number {
  const last = day.marks.at(-1);
  if (last?.type !== "end" || day.missingEnd || agreedMinutes(day) === 0) return 0;
  return Math.max(0, day.workedMinutes - agreedMinutes(day));
}

/** The date and the minute of the day where the company is: what «now» means for a day of the week. */
export interface DayClock {
  date: string;
  minutes: number;
}

export function clockAt(at: Date, timezone: string): DayClock {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, minutes: Number.parseInt(part("hour"), 10) * 60 + Number.parseInt(part("minute"), 10) };
}

/** The open stretch of today, up to now: the server counts only the closed ones. */
export function openMinutes(day: WeekDay, now: DayClock): number {
  const last = daySegments(day).at(-1);
  if (day.date !== now.date || last === undefined || last.to !== null) return 0;
  return Math.max(0, now.minutes - last.from);
}

/** Under the day in Semana: «9:02 a 18:04 · comida 1:00», with what is missing when something is. */
export function dayDetail(day: WeekDay, now?: DayClock): string {
  const segments = daySegments(day);
  const first = segments.at(0);
  const last = segments.at(-1);
  if (first === undefined || last === undefined) return "";
  if (now !== undefined && day.date === now.date && last.to === null && !day.missingEnd) {
    return `Hoy, desde las ${clock(first.from)} · van ${clock(day.workedMinutes + openMinutes(day, now))}`;
  }
  const closed = day.marks.at(-1)?.type === "end" && !day.missingEnd && last.to !== null;
  const parts = [closed && last.to !== null ? `${clock(first.from)} a ${clock(last.to)}` : `Desde las ${clock(first.from)}`];
  const lunch = dayGaps(day).reduce((total, gap) => total + ((gap.to ?? gap.from) - gap.from), 0);
  if (lunch > 0) parts.push(`comida ${clock(lunch)}`);
  if (day.missingEnd) parts.push("falta la salida");
  const short = dayShortfall(day);
  if (short > 0) parts.push(`faltan ${clock(short)}`);
  const extra = dayExtra(day);
  if (extra > 0) parts.push(`extra ${clock(extra)}`);
  return parts.join(" · ");
}

/** Room past the agreed day on every bar, for the extra hours. */
const EXTRA_ROOM = 120;

/**
 * The measure of every bar of the week: the agreed day (8 h when none) plus two hours, so its line stays in the same place
 * every week; it grows only for a day worked longer than that.
 */
export function weekScale(days: readonly WeekDay[], now: DayClock): number {
  const agreed = Math.max(0, ...days.map((day) => day.scheduledMinutes));
  const longest = Math.max(0, ...days.map((day) => day.workedMinutes + openMinutes(day, now)));
  return Math.max((agreed === 0 ? 480 : agreed) + EXTRA_ROOM, longest);
}

/** The minutes agreed for the week. */
export function weekPlanned(days: readonly WeekDay[]): number {
  return days.reduce((total, day) => total + agreedMinutes(day), 0);
}

/** A piece of the agreed bar, in minutes from its start: worked, lunch, today's open stretch or what is missing. */
export interface Piece {
  kind: "work" | "lunch" | "open" | "missing";
  at: number;
  minutes: number;
}

/**
 * The agreed bar of a day in its own order: each stretch worked (up to the agreed hours; past them is extra), the lunch
 * between them, and at the end what a closed day lacks.
 */
export function dayPieces(day: WeekDay, now: DayClock): Piece[] {
  const pieces: Piece[] = [];
  const agreed = day.scheduledMinutes;
  let at = 0;
  let worked = 0;
  let before: Segment | undefined;
  for (const segment of daySegments(day)) {
    if (before?.to != null) {
      pieces.push({ kind: "lunch", at, minutes: segment.from - before.to });
      at += segment.from - before.to;
    }
    const open = segment.to === null;
    const length = open ? openMinutes(day, now) : (segment.to ?? segment.from) - segment.from;
    const minutes = Math.min(length, Math.max(0, agreed - worked));
    if (minutes > 0) pieces.push({ kind: open ? "open" : "work", at, minutes });
    at += minutes;
    worked += minutes;
    before = segment;
  }
  const short = dayShortfall(day);
  if (short > 0) pieces.push({ kind: "missing", at, minutes: short });
  return pieces;
}

/** Room for the lunch in every agreed bar of the week: its longest lunch, so the bars keep one length. */
export function weekLunchRoom(days: readonly WeekDay[]): number {
  return Math.max(0, ...days.flatMap((day) => dayGaps(day).map((gap) => (gap.to ?? gap.from) - gap.from)));
}

/** What a day's agreed bar measures: its agreed hours plus its own lunch, so the bar ends full when the day is complete. */
export function dayLength(day: WeekDay): number {
  return day.scheduledMinutes + dayGaps(day).reduce((total, gap) => total + ((gap.to ?? gap.from) - gap.from), 0);
}
