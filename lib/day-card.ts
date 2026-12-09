import type { NextMark } from "../types/worker";
import type { Day } from "./day";
import { dayTimeline, type PhoneMark } from "./timeline";

/*
 * The punch card of Hoy (canvas «La tarjeta»): the day in fixed boxes, Entrada, Comida, Regreso, Salida, as the paper card of
 * the time clock. A box is done (its time and what proved it), next («Sigue»), to come, flagged (amber), kept without signal
 * (dashed, «por enviar») or skipped (a day that ended without lunch).
 */

export type CellState = "done" | "next" | "todo" | "warn" | "queued" | "skipped";
export type Proof = "qr" | "key" | "zone" | "out" | "queued";

export interface CardCell {
  type: NextMark;
  label: string;
  time: string | null;
  state: CellState;
  proof: Proof[];
  /** Under an empty box: the time it is planned for. */
  note: string | null;
}

/** Why the server flagged a mark, as it answered when it was taken from this phone. */
export type FlagReason = "outside_zone" | "away_center" | "no_location";

export interface MarkFlag {
  reason: FlagReason;
  /** How far from the zone, when the phone knew. */
  meters: number | null;
}

/** The flags of today's marks, by type and local time: the API of Hoy does not say them, the answer to each mark does. */
export type DayFlags = Readonly<Record<string, MarkFlag>>;

export function flagKey(type: NextMark, time: string): string {
  return `${type}@${time.replace(/^0(\d)/, "$1")}`;
}

export interface Flagged {
  label: string;
  time: string;
  reason: FlagReason;
  meters: number | null;
}

export interface DayCard {
  cells: CardCell[];
  flagged: Flagged[];
}

function clock(time: string): string {
  return time.replace(/^0(\d)/, "$1");
}

/** «Comida» is the first pause; any pause after it is «Pausa». */
function labelled(types: readonly NextMark[]): string[] {
  let pauses = 0;
  return types.map((type) => {
    if (type === "start") return "Entrada";
    if (type === "end") return "Salida";
    if (type === "break_end") return "Regreso";
    pauses += 1;
    return pauses === 1 ? "Comida" : "Pausa";
  });
}

export function dayCard(day: Day, phone: readonly PhoneMark[], flags: DayFlags): DayCard {
  const rows = dayTimeline(day, phone);
  const labels = labelled(rows.map((row) => row.type));
  const flagged: Flagged[] = [];
  const cells: CardCell[] = rows.map((row, index) => {
    const label = labels[index] ?? row.label;
    if (row.state !== "done" || row.time === null) {
      const note = row.type === "start" && row.state === "next" && day.schedule?.start ? clock(day.schedule.start) : null;
      return { type: row.type, label, time: null, state: row.state === "next" ? "next" : "todo", proof: [], note };
    }
    if (row.offline) return { type: row.type, label, time: row.time, state: "queued", proof: ["queued"], note: null };
    const flag = flags[flagKey(row.type, row.time)];
    const evidence = row.evidence;
    const proof: Proof[] = [];
    if (evidence?.qr) proof.push("qr");
    if (evidence?.key) proof.push("key");
    if (flag !== undefined) proof.push("out");
    else if (evidence?.zone) proof.push("zone");
    if (flag !== undefined) flagged.push({ label: label.toLowerCase(), time: row.time, reason: flag.reason, meters: flag.meters });
    return { type: row.type, label, time: row.time, state: flag === undefined ? "done" : "warn", proof, note: null };
  });
  // A day that ended without lunch keeps its four boxes: the lunch ones say it was skipped, not that it is still to come.
  const ended = cells.at(-1)?.type === "end" && cells.at(-1)?.state !== "todo";
  if (ended && !cells.some((cell) => cell.type === "break_start")) {
    const skipped = (type: NextMark, label: string): CardCell => ({ type, label, time: null, state: "skipped", proof: [], note: null });
    cells.splice(cells.length - 1, 0, skipped("break_start", "Comida"), skipped("break_end", "Regreso"));
  }
  return { cells, flagged };
}
