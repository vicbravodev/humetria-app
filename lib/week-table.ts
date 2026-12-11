import type { Week, WeekDay } from "./week";
import { agreedMinutes, clockLabel } from "./week";
import { type DayClock, dayExtra, dayShortfall, openMinutes, weekPlanned } from "./week-bars";
import { fullDay, shortDay } from "./week-words";

/*
 * Semana as the canvas draws it (DsSemana, «el talonario»): one row a day, each mark in its column (Entrada, Comida, Regreso,
 * Salida, Total), a thin bar of what was met with the missing part dashed in amber and the extra in its own capsule.
 */

export type RowTone = "ok" | "miss" | "open" | "today";

export interface WorkRow {
  kind: "work";
  date: string;
  label: string;
  /** Entrada, Comida, Regreso, Salida: «9:00», «—» when not taken, «falta» for a missing exit, blank while to come. */
  cells: [string, string, string, string];
  total: string;
  tone: RowTone;
  /** Of the agreed hours, 0 to 1. */
  share: number;
  missing: boolean;
  extra: number;
  /** A correction of this day waits for RH. */
  asked: boolean;
  /** The marks the four columns leave out (a second entry), in words: «Salió 12:00 · volvió 14:06». */
  more: string | null;
}

export interface RestRow {
  kind: "rest";
  date: string;
  label: string;
  rest: string;
}

export type WeekRow = WorkRow | RestRow;

const ABSENCES: Partial<Record<string, string>> = { vacation: "Vacaciones", leave: "Permiso" };
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «8:02»: hours and minutes. */
function hours(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

function parts(date: string): { year: number; month: number; day: number } {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return { year, month, day };
}

type Mark = WeekDay["marks"][number];

/** The marks in the four columns: the first entry, lunch and return, and the exit only when it is the day's last mark. */
function shownMarks(day: WeekDay): [Mark | undefined, Mark | undefined, Mark | undefined, Mark | undefined] {
  const first = (type: string) => day.marks.find((mark) => mark.type === type);
  const last = day.marks.at(-1);
  return [first("start"), first("break_start"), first("break_end"), last?.type === "end" ? last : undefined];
}

function cellsOf(day: WeekDay, today: boolean): WorkRow["cells"] {
  const [start, lunch, back, exit] = shownMarks(day);
  const ended = exit !== undefined;
  // While today goes on, what has not happened is blank, not «—».
  const none = today && !ended ? "" : "—";
  const at = (found: Mark | undefined) => (found === undefined ? none : clockLabel(found.time));
  const exitCell = exit !== undefined ? clockLabel(exit.time) : day.missingEnd ? "falta" : today ? "" : "—";
  return [at(start), at(lunch), at(back), exitCell];
}

const MORE: Record<Mark["type"], string> = { start: "volvió", break_start: "salió a comer", break_end: "regresó", end: "salió" };

function moreOf(day: WeekDay): string | null {
  const shown = new Set(shownMarks(day));
  const rest = day.marks.filter((mark) => !shown.has(mark)).map((mark) => `${MORE[mark.type]} ${clockLabel(mark.time)}`);
  if (rest.length === 0) return null;
  const line = rest.join(" · ");
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}`;
}

function workRow(day: WeekDay, now: DayClock, asked: boolean): WorkRow {
  const today = day.date === now.date;
  const open = openMinutes(day, now);
  const worked = day.workedMinutes + open;
  const shortfall = dayShortfall(day);
  const tone: RowTone = day.missingEnd ? "open" : open > 0 ? "today" : shortfall > 0 || (day.uncovered && day.marks.length === 0) ? "miss" : "ok";
  return {
    kind: "work",
    date: day.date,
    label: shortDay(day.date),
    cells: cellsOf(day, today),
    total: hours(worked),
    tone,
    share: agreedMinutes(day) > 0 ? Math.min(1, worked / agreedMinutes(day)) : 0,
    missing: tone === "miss" || tone === "open",
    extra: dayExtra(day),
    asked,
    more: moreOf(day),
  };
}

/** The days of the week as rows; rest days that follow each other share one («sáb–dom»). */
export function weekRows(week: Week, now: DayClock): WeekRow[] {
  const rows: WeekRow[] = [];
  const asked = new Set(week.requests.filter((request) => request.status === "pending" && !request.superseded).map((request) => request.day));
  for (const day of week.days) {
    const absence = day.absence === null ? undefined : (ABSENCES[day.absence] ?? "Ausencia");
    if (day.holiday === true && day.marks.length === 0) {
      rows.push({ kind: "rest", date: day.date, label: shortDay(day.date), rest: "Festivo" });
      continue;
    }
    if (absence !== undefined && day.marks.length === 0) {
      rows.push({ kind: "rest", date: day.date, label: shortDay(day.date), rest: absence });
      continue;
    }
    if (day.restDay && day.marks.length === 0) {
      const before = rows.at(-1);
      if (before?.kind === "rest" && before.rest === "Descanso") {
        before.label = `${before.label.split(" ")[0] ?? ""}–${shortDay(day.date).split(" ")[0] ?? ""}`;
      } else {
        rows.push({ kind: "rest", date: day.date, label: shortDay(day.date), rest: "Descanso" });
      }
      continue;
    }
    rows.push(workRow(day, now, asked.has(day.date)));
  }
  return rows;
}

export interface WeekHead {
  range: string;
  status: string;
  /** The status asks for something: amber. */
  warn: boolean;
  worked: string;
  planned: string | null;
  missing: string | null;
  extra: string | null;
}

/** «30 nov al 6 dic». */
function range({ start, end }: Week["week"]): string {
  const from = parts(start);
  const to = parts(end);
  return `${String(from.day)} ${MONTHS[from.month - 1] ?? ""} al ${String(to.day)} ${MONTHS[to.month - 1] ?? ""}`;
}

const STATUS: Record<Week["status"], string> = { open: "en curso", pending: "por confirmar", confirmed: "confirmada", disputed: "en desacuerdo" };

/** Over the table: which week it is and what it waits for, its total of the agreed, and what is missing or extra. */
export function weekHead(week: Week, now: DayClock): WeekHead {
  const current = week.week.start <= now.date && now.date <= week.week.end;
  const past = week.week.end < now.date;
  const when = current ? "Esta semana" : past ? (daysBetween(week.week.end, now.date) <= 7 ? "Semana pasada" : null) : null;
  const status = STATUS[week.status];
  const worked = week.summary.ordinaryMinutes + week.summary.overtimeMinutes + week.days.reduce((total, day) => total + openMinutes(day, now), 0);
  const planned = weekPlanned(week.days);
  const extra = week.days.reduce((total, day) => total + dayExtra(day), 0);
  const missing = Math.max(0, planned - worked);
  return {
    range: range(week.week),
    status: when === null ? `${status.slice(0, 1).toUpperCase()}${status.slice(1)}` : `${when} · ${status}`,
    warn: week.status === "pending" || week.status === "disputed",
    worked: hours(worked),
    planned: planned > 0 ? `de ${String(Math.round(planned / 60))} h` : null,
    missing: past && missing > 0 ? `faltan ${hours(missing)}` : null,
    extra: extra > 0 ? `y +${hours(extra)} extra` : null,
  };
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export interface WeekAction {
  /** Why the week cannot be confirmed yet, in amber over the buttons. */
  note: string | null;
  primary: { kind: "correct"; label: string; date: string } | { kind: "confirm"; label: string } | null;
  dispute: boolean;
}

/** The right step, fixed over the tabs: correct the day that blocks the week, or confirm it; and «Desacuerdo» beside. */
export function weekAction(week: Week): WeekAction | null {
  const blocking = week.status === "pending" ? week.days.find((day) => day.missingEnd) ?? week.days.find((day) => day.uncovered) : undefined;
  if (blocking !== undefined && (week.blocked === "day_open" || week.blocked === "uncovered_days")) {
    const { year, month, day } = parts(blocking.date);
    const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? "";
    const why = blocking.missingEnd ? "no tiene salida" : "no tiene marcas";
    return {
      note: `El ${weekday} ${String(day)} ${why}: corríjalo para poder confirmar.`,
      primary: { kind: "correct", label: `Corregir ${fullDay(blocking.date)}`, date: blocking.date },
      dispute: week.mayDispute,
    };
  }
  if (!week.mayConfirm && !week.mayDispute) return null;
  return { note: null, primary: week.mayConfirm ? { kind: "confirm", label: "Confirmar semana" } : null, dispute: week.mayDispute };
}

/** The table's own limit with large text: its figures grow up to this much, the rest of the page as the person asked. */
export const TABLE_TEXT_LIMIT = 1.3;
/** Day and total columns at the normal size, the gaps between the six columns and the row's side padding. */
const FIXED_COLUMNS = 52 + 54;
const GAPS = 5 * 4;
const PADDING = 2 * 14;
const CELL_SLACK = 2;

/**
 * One text size for the whole table (headings, hours, day and total): the person's, up to the table's limit, and only as far as
 * the widest heading or hour (`widest`, measured at the normal size) still fits its column. Shrinking each text to its own cell
 * left headings and hours at different sizes.
 */
export function tableScale(fontScale: number, tableWidth: number, widest: number): number {
  const wanted = Math.min(Math.max(fontScale, 1), TABLE_TEXT_LIMIT);
  if (tableWidth <= 0 || widest <= 0) return 1;
  const fits = (tableWidth - PADDING - GAPS - 4 * CELL_SLACK) / (4 * widest + FIXED_COLUMNS);
  return Math.max(1, Math.min(wanted, fits));
}
