import type { NextMark } from "../types/worker";
import type { Day, MarkEvidence } from "./day";

/** One row of «Marcas de hoy»: a mark made (with how it was proved), the next step (a ring) or one still ahead (gray). */
export interface TimelineRow {
  type: NextMark;
  label: string;
  time: string | null;
  state: "done" | "next" | "later";
  evidence: MarkEvidence | null;
  /** Kept in the phone without signal: «por enviar». */
  offline: boolean;
}

/** A mark kept in the phone without signal, not yet at the server. */
export interface PhoneMark {
  type: NextMark;
  at: number;
}

export const MARK_LABELS: Record<NextMark, string> = { start: "Entrada", break_start: "Comida", break_end: "Regreso", end: "Salida" };

function localTime(at: number, timezone: string): string {
  const time = new Intl.DateTimeFormat("es-MX", { timeZone: timezone, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
  return time.replace(/^0(\d)/, "$1");
}

/** What is still ahead after the last mark: one lunch a day is drawn; after it, only the exit. */
function ahead(types: readonly NextMark[]): NextMark[] {
  const last = types.at(-1);
  if (last === undefined) return ["start", "break_start", "break_end", "end"];
  if (last === "end") return [];
  if (last === "break_start") return ["break_end", "end"];
  return types.includes("break_start") ? ["end"] : ["break_start", "break_end", "end"];
}

/** «Marcas de hoy» as a timeline: what was marked, then what comes, the first of it as the next step. */
export function dayTimeline(day: Day, phone: readonly PhoneMark[]): TimelineRow[] {
  const made: TimelineRow[] = [
    ...day.marks.map((mark) => ({
      type: mark.type,
      label: MARK_LABELS[mark.type],
      time: mark.time.replace(/^0(\d)/, "$1"),
      state: "done" as const,
      evidence: mark.evidence ?? null,
      offline: false,
    })),
    ...phone.map((mark) => ({ type: mark.type, label: MARK_LABELS[mark.type], time: localTime(mark.at, day.timezone), state: "done" as const, evidence: null, offline: true })),
  ];
  const rest: TimelineRow[] = ahead(made.map((row) => row.type)).map((type, index) => ({
    type,
    label: MARK_LABELS[type],
    time: null,
    state: index === 0 ? "next" : "later",
    evidence: null,
    offline: false,
  }));
  return [...made, ...rest];
}
