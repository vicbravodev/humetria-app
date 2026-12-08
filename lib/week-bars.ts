import type { WeekDay } from "./week";

/** A stretch worked, in minutes from the day's midnight; `to` is null while it is open. */
export interface Segment {
  from: number;
  to: number | null;
}

export interface Axis {
  from: number;
  to: number;
  /** The start, the middle and the end, on whole hours. */
  ticks: number[];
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
  if (last?.type !== "end" || day.missingEnd || day.scheduledMinutes === 0) return 0;
  return Math.max(0, day.scheduledMinutes - day.workedMinutes);
}

function clock(total: number): string {
  const inDay = total % 1440;
  return `${String(Math.floor(inDay / 60))}:${String(inDay % 60).padStart(2, "0")}`;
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
  return parts.join(" · ");
}

/** The day the scale shows every week, 8 to 20: it only widens when a mark falls outside it. */
const DAY_FROM = 480;
const DAY_TO = 1200;
const TICK_EVERY = 240;

/** One axis for every day of every week, on whole hours: the days line up and the scale does not move between weeks. */
export function weekAxis(days: readonly WeekDay[]): Axis {
  const ends = days.flatMap((day) => {
    const segments = daySegments(day);
    const last = segments.at(-1)?.to ?? null;
    const short = dayShortfall(day);
    const tail = last !== null && short > 0 ? [last + short] : [];
    return [...segments.flatMap((segment) => (segment.to === null ? [segment.from] : [segment.from, segment.to])), ...tail];
  });
  const from = Math.min(DAY_FROM, ...ends.map((end) => Math.floor(end / 60) * 60));
  const to = Math.max(DAY_TO, ...ends.map((end) => Math.ceil(end / 60) * 60));
  const ticks: number[] = [];
  for (let tick = Math.ceil(from / TICK_EVERY) * TICK_EVERY; tick <= to; tick += TICK_EVERY) ticks.push(tick);
  return { from, to, ticks };
}

/** The minutes agreed for the week. */
export function weekPlanned(days: readonly WeekDay[]): number {
  return days.reduce((total, day) => total + day.scheduledMinutes, 0);
}
