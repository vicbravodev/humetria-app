import type { NextMark } from "../types/worker";
import type { CorrectionChange, WeekDay } from "./week";

/** A mark of the day being corrected: as it was taken (`was`) and as the person proposes it. */
export interface DraftEntry {
  markId: string | null;
  type: NextMark;
  was: string | null;
  time: string;
  nextDay: boolean;
}

const NAMES: Record<NextMark, string> = { start: "la entrada", break_start: "la salida a comer", break_end: "el regreso", end: "la salida" };

export function dayDraft(day: WeekDay): DraftEntry[] {
  return day.marks.map((mark) => ({ markId: mark.id, type: mark.type, was: mark.time, time: mark.time, nextDay: mark.nextDay }));
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function minutesOf(entry: DraftEntry): number {
  const [hours = 0, minutes = 0] = entry.time.split(":").map(Number);
  return (entry.nextDay ? 24 * 60 : 0) + hours * 60 + minutes;
}

function capital(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** What keeps the day from being sent, in words, or null: every hour written, and each after the one before. */
export function draftProblem(draft: readonly DraftEntry[]): string | null {
  const blank = draft.find((entry) => !TIME.test(entry.time));
  if (blank !== undefined) return `Escriba la hora de ${NAMES[blank.type]}.`;
  for (let index = 1; index < draft.length; index += 1) {
    const before = draft[index - 1];
    const after = draft[index];
    if (before !== undefined && after !== undefined && minutesOf(before) >= minutesOf(after)) {
      return `${capital(NAMES[before.type])} (${before.time.replace(/^0/, "")}) queda después de${NAMES[after.type].startsWith("el") ? "l" : ""} ${NAMES[after.type].replace(/^el /, "")} (${after.time.replace(/^0/, "")}). Cambie una de las dos para poder enviar.`;
    }
  }
  return null;
}

export function nextDate(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

/** The changes to ask for: a mark whose hour changed and every mark added, each at its own day's clock. */
export function correctionChanges(date: string, draft: readonly DraftEntry[]): CorrectionChange[] {
  return draft
    .filter((entry) => entry.markId === null || entry.time !== entry.was)
    .map((entry) => ({ markId: entry.markId, type: entry.type, proposedAt: `${entry.nextDay ? nextDate(date) : date} ${entry.time}` }));
}

/** What a day can gain: its entry, a lunch (both halves) and its exit. */
export type MissingMark = "start" | "lunch" | "end";

/** The marks the day lacks; a day with half a lunch is not offered a second one. */
export function missingMarks(draft: readonly DraftEntry[]): MissingMark[] {
  const has = (type: NextMark) => draft.some((entry) => entry.type === type);
  const missing: MissingMark[] = [];
  if (!has("start")) missing.push("start");
  if (!has("break_start") && !has("break_end")) missing.push("lunch");
  if (!has("end")) missing.push("end");
  return missing;
}

const ORDER: Record<NextMark, number> = { start: 0, break_start: 1, break_end: 2, end: 3 };

function blank(type: NextMark): DraftEntry {
  return { markId: null, type, was: null, time: "", nextDay: false };
}

/** The draft with the marks added, blank, where they fall in the day. */
export function withMark(draft: readonly DraftEntry[], which: MissingMark): DraftEntry[] {
  const first: NextMark = which === "lunch" ? "break_start" : which;
  const added = which === "lunch" ? [blank("break_start"), blank("break_end")] : [blank(which)];
  const rank = ORDER[first];
  const at = draft.findIndex((entry) => ORDER[entry.type] > rank);
  return at === -1 ? [...draft, ...added] : [...draft.slice(0, at), ...added, ...draft.slice(at)];
}

/** The picker's date for an hour written `H:i` (or its usual hour when blank), on the phone's own clock. */
export function clockDate(time: string, usual: string): Date {
  const [hours = 0, minutes = 0] = (TIME.test(time) ? time : usual).split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes);
}

export function timeOfClock(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function hourOf(draft: readonly DraftEntry[], type: NextMark): string | null {
  const found = draft.find((entry) => entry.type === type);
  return found === undefined ? null : found.time.replace(/^0(\d)/, "$1");
}

/** «9:00 a 18:00, comida de 14:00 a 15:00»: the day as the draft would leave it. */
export function draftLine(draft: readonly DraftEntry[]): string {
  const start = hourOf(draft, "start");
  const end = hourOf(draft, "end");
  const lunchFrom = hourOf(draft, "break_start");
  const lunchTo = hourOf(draft, "break_end");
  const span = end === null ? `Desde las ${start ?? ""}, sin salida` : `${start ?? ""} a ${end}`;
  return lunchFrom !== null && lunchTo !== null ? `${span}, comida de ${lunchFrom} a ${lunchTo}` : span;
}
