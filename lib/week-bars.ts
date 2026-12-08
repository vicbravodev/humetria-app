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

/** One axis for every day of the week, on whole hours: the days line up and read at a glance. */
export function weekAxis(days: readonly WeekDay[]): Axis {
  const ends = days.flatMap(daySegments).flatMap((segment) => (segment.to === null ? [segment.from] : [segment.from, segment.to]));
  const from = ends.length === 0 ? 540 : Math.floor(Math.min(...ends) / 60) * 60;
  const to = ends.length === 0 ? 1080 : Math.ceil(Math.max(...ends) / 60) * 60;
  return { from, to, ticks: [from, Math.round((from + to) / 120) * 60, to] };
}

/** The minutes agreed for the week. */
export function weekPlanned(days: readonly WeekDay[]): number {
  return days.reduce((total, day) => total + day.scheduledMinutes, 0);
}
