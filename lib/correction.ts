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
