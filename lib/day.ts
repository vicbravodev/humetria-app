import type { NextMark } from "../types/worker";

/** With what a mark was proved: the center's QR, its zone, a key that asked for the face or the fingerprint. */
export interface MarkEvidence {
  qr: boolean;
  zone: boolean;
  key: boolean;
}

export interface DayMark {
  type: NextMark;
  /** Local time where the mark was taken, as the server wrote it. */
  time: string;
  at: string;
  /** Null from a server that does not say it. */
  evidence?: MarkEvidence | null;
}

export type LunchRule = "continuous" | "on_site" | "discontinuous";

export interface Day {
  center: string | null;
  timezone: string;
  /**
   * `lunchMinutes`: how long the lunch lasts, where RH set it (null or absent: not set, the app never guesses one).
   * `lunchCountedMinutes`: how much of it counts as worked (LFT 63 and 64): the half hour of a continuous day, all of it when
   * the person cannot leave (`on_site`), none in a discontinuous one. `lunchRule` says which; without it nothing counts.
   */
  schedule: {
    start: string | null;
    /** The agreed worked time, with the counted part of the lunch already in it. */
    minutes: number;
    lunchMinutes?: number | null;
    lunchCountedMinutes?: number | null;
    lunchRule?: LunchRule | null;
  } | null;
  marks: DayMark[];
  next: NextMark[];
}

export type DayState = "not_started" | "working" | "on_break" | "finished" | "none";

export interface DayAction {
  type: NextMark;
  label: string;
}

export interface DayPlan {
  state: DayState;
  title: string;
  detail: string | null;
  primary: DayAction | null;
  secondary: DayAction | null;
  worked: number;
  planned: number | null;
}

/** With this many minutes or fewer left, the exit is the probable next step. */
const EXIT_IS_NEAR = 60;

const OPENS: readonly NextMark[] = ["start", "break_end"];

export function workedMinutes(marks: readonly DayMark[], now: Date): number {
  let total = 0;
  let openedAt: number | null = null;
  for (const mark of marks) {
    const at = Date.parse(mark.at);
    if (OPENS.includes(mark.type)) openedAt = at;
    else if (openedAt !== null) {
      total += at - openedAt;
      openedAt = null;
    }
  }
  if (openedAt !== null) total += Math.max(0, now.getTime() - openedAt);
  return Math.floor(total / 60_000);
}

/** The pauses of the day that ended: from each «Salir a comer» to its return. One still going counts once it ends. */
function endedPauses(marks: readonly DayMark[]): number {
  let total = 0;
  let pausedAt: number | null = null;
  for (const mark of marks) {
    const at = Date.parse(mark.at);
    if (mark.type === "break_start") pausedAt = at;
    else if (pausedAt !== null) {
      total += at - pausedAt;
      pausedAt = null;
    }
  }
  return Math.floor(total / 60_000);
}

/**
 * How much of a pause of `minutes` counts as worked, per the schedule's rule (LFT 63 and 64): in a continuous day up to its
 * counted part (the half hour), all of it where the person cannot leave (`on_site`), none in a discontinuous day or without
 * a rule.
 */
export function countedOf(schedule: Day["schedule"], minutes: number): number {
  const rule = schedule?.lunchRule ?? null;
  if (rule === "on_site") return minutes;
  if (rule === "continuous") return Math.min(minutes, schedule?.lunchCountedMinutes ?? 0);
  return 0;
}

/** The worked time of the day as the law counts it, as the server does: the stretches between marks and the counted pauses. */
export function dayWorked(day: Day, now: Date): number {
  return workedMinutes(day.marks, now) + countedOf(day.schedule, endedPauses(day.marks));
}

export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${String(rest)} min`;
  return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`;
}

export function clock(time: string): string {
  return time.replace(/^0(\d)/, "$1");
}

function stateOf(marks: readonly DayMark[], next: readonly NextMark[]): DayState {
  const last = marks.at(-1);
  if (last === undefined) return next.includes("start") ? "not_started" : "none";
  if (last.type === "break_start") return "on_break";
  return last.type === "end" ? "finished" : "working";
}

function allowed(next: readonly NextMark[], action: DayAction | null): DayAction | null {
  return action !== null && next.includes(action.type) ? action : null;
}

function workingActions(day: Day, worked: number): [DayAction, DayAction] {
  const tookBreak = day.marks.some((mark) => mark.type === "break_start");
  const remaining = day.schedule === null ? null : day.schedule.minutes - worked;
  const pause: DayAction = { type: "break_start", label: tookBreak ? "Otra pausa" : "Salir a comer" };
  const exit: DayAction = { type: "end", label: "Marcar salida" };
  const lunchFirst = !tookBreak && (remaining === null || remaining > EXIT_IS_NEAR);
  return lunchFirst ? [pause, exit] : [exit, pause];
}

function plannedDetail(schedule: Day["schedule"]): string | null {
  if (schedule === null) return null;
  const hours = durationLabel(schedule.minutes);
  return schedule.start === null ? `Su jornada: ${hours}` : `Su jornada: ${hours} desde las ${clock(schedule.start)}`;
}

function describe(state: DayState, day: Day): Pick<DayPlan, "title" | "detail"> {
  const last = day.marks.at(-1);
  const first = day.marks.at(0);
  switch (state) {
    case "not_started":
      return { title: "Listo para su entrada", detail: plannedDetail(day.schedule) };
    case "working":
      return { title: "Está trabajando", detail: last?.type === "break_end" ? `Regresó a las ${clock(last.time)}` : `Entró a las ${clock(last?.time ?? "")}` };
    case "on_break":
      return { title: "En la comida", detail: `Desde las ${clock(last?.time ?? "")}` };
    case "finished":
      return { title: "Jornada terminada", detail: `${clock(first?.time ?? "")} a ${clock(last?.time ?? "")}` };
    case "none":
      return { title: "Hoy no tiene marcas por hacer", detail: null };
  }
}

function actions(state: DayState, day: Day, worked: number): [DayAction | null, DayAction | null] {
  switch (state) {
    case "not_started":
      return [{ type: "start", label: "Marcar entrada" }, null];
    case "working":
      return workingActions(day, worked);
    case "on_break":
      return [{ type: "break_end", label: "Regresar de comer" }, { type: "end", label: "Terminar mi jornada" }];
    case "finished":
      return [null, { type: "start", label: "Regresé a trabajar" }];
    case "none":
      return [null, null];
  }
}

/** The day as Inicio shows it: what is happening and the probable next step big, the other small (PWA logic). */
export function dayPlan(day: Day, now: Date): DayPlan {
  const state = stateOf(day.marks, day.next);
  const worked = dayWorked(day, now);
  const [primary, secondary] = actions(state, day, worked);
  const big = allowed(day.next, primary);
  const small = allowed(day.next, secondary);
  // An ended day keeps its one way back small; any other day makes its only step the big one.
  const promote = big === null && state !== "finished";
  return {
    state,
    ...describe(state, day),
    primary: promote ? small : big,
    secondary: promote ? null : small,
    worked,
    planned: day.schedule?.minutes ?? null,
  };
}

/**
 * One field of the date in the center's zone. Each field is formatted alone: Hermes (the phone's engine) labels the parts of a
 * combined format wrongly, and the phone read «Lunes 7 de 21».
 */
type Field = "weekday" | "day" | "month" | "year" | "hour" | "minute";

const FIELDS: Record<Field, Intl.DateTimeFormatOptions> = {
  weekday: { weekday: "long" },
  day: { day: "numeric" },
  month: { month: "long" },
  year: { year: "numeric" },
  hour: { hour: "numeric", hourCycle: "h23" },
  minute: { minute: "numeric" },
};

function localField(at: Date, timezone: string, field: Field): string {
  const options = FIELDS[field];
  return new Intl.DateTimeFormat("es-MX", { timeZone: timezone, ...options }).format(at);
}

export function greeting(firstName: string, at: Date, timezone: string): string {
  const hour = Number.parseInt(localField(at, timezone, "hour"), 10);
  const salute = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  return `${salute}, ${firstName}`;
}

export function longDate(at: Date, timezone: string): string {
  const weekday = localField(at, timezone, "weekday");
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${localField(at, timezone, "day")} de ${localField(at, timezone, "month")}`;
}

/** «7 de diciembre de 2026»: the day under a signature. */
export function fullDate(at: Date, timezone: string): string {
  return `${localField(at, timezone, "day")} de ${localField(at, timezone, "month")} de ${localField(at, timezone, "year")}`;
}

/** «7 dic · 9:01»: when something was signed, short. */
export function shortStamp(at: Date, timezone: string): string {
  const month = localField(at, timezone, "month").slice(0, 3);
  const minute = localField(at, timezone, "minute").padStart(2, "0");
  const hour = Number.parseInt(localField(at, timezone, "hour"), 10);
  return `${localField(at, timezone, "day")} ${month} · ${String(hour)}:${minute}`;
}

/** The one line under the hours, on the band of Hoy: what is happening and since when. */
export function bandLine(day: Day, now: Date): string {
  const plan = dayPlan(day, now);
  const last = day.marks.at(-1);
  const since = clock(last?.time ?? "");
  switch (plan.state) {
    case "working":
      return `Trabajando desde las ${since}`;
    case "on_break":
      return `En la comida desde las ${since}`;
    case "finished":
      return `Jornada terminada a las ${since}`;
    case "not_started":
      return plannedDetail(day.schedule) ?? "Listo para su entrada";
    case "none":
      return "Hoy no tiene marcas por hacer";
  }
}

/** «Lunes 7 dic»: the day on the band of Hoy. */
export function bandDate(at: Date, timezone: string): string {
  const weekday = localField(at, timezone, "weekday");
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${localField(at, timezone, "day")} ${localField(at, timezone, "month").slice(0, 3)}`;
}

/** «2026-12-09»: the local date of a moment where the center is. */
/** The middle and the date around a stamp: «8:58» and «9 dic 2026», in the center's zone. */
export function stampParts(at: Date, timezone: string): { time: string; date: string } {
  const hour = Number.parseInt(localField(at, timezone, "hour"), 10);
  const minute = localField(at, timezone, "minute").padStart(2, "0");
  const month = localField(at, timezone, "month").slice(0, 3);
  return { time: `${String(hour)}:${minute}`, date: `${localField(at, timezone, "day")} ${month} ${localField(at, timezone, "year")}` };
}

export function localDate(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/**
 * «Hoy» of a copy read without signal: the copy says the day it was read, which may be days ago; the phone's clock, where
 * the company is, says today. The later of the two, so a clock set back never moves the copy's day back.
 */
export function offlineToday(copy: string, now: Date, timezone: string): string {
  const phone = localDate(now, timezone);
  return phone > copy ? phone : copy;
}
