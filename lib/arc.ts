import type { Day } from "./day";
import { countedLunch, dayWorked } from "./day";

export interface ArcFill {
  /** The share of the agreed day worked, from 0 to 1. */
  worked: number;
  /** During the lunch, the stretch after the hours worked that it has lasted, so the arch says it is a pause. */
  pause: { from: number; to: number } | null;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** How the symbol's arch fills with the day: the hours worked, and the lunch while it lasts. */
export function arcFill(day: Day, now: Date): ArcFill {
  const planned = day.schedule?.minutes ?? null;
  if (planned === null || planned === 0) return { worked: 0, pause: null };
  const worked = clamp(dayWorked(day, now) / planned);
  const last = day.marks.at(-1);
  if (last?.type !== "break_start") return { worked, pause: null };
  const lasted = Math.max(0, now.getTime() - Date.parse(last.at)) / 60_000;
  // The counted part of the lunch is already in the hours worked: the pause shows only the rest.
  return { worked, pause: { from: worked, to: clamp(worked + Math.max(0, lasted - countedLunch(day, now)) / planned) } };
}
