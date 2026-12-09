import type { Day } from "./day";
import { countedOf, dayPlan, durationLabel } from "./day";

/*
 * «Su día» under the punch card of Hoy (canvas «La hora a la que sale»): when the person leaves, and the ruler of the day with
 * only the hours that matter (entry, now, exit), no axis. The lunch is counted only where RH set how long it lasts, and the
 * part of it the law counts as worked (LFT 63 and 64: the half hour of a continuous day, or all of it when the person cannot
 * leave) does not push the exit later.
 */

export interface RulerSegment {
  from: number;
  to: number;
  kind: "work" | "lunch";
}

export interface DaySummary {
  head: string;
  sub: string;
  segments: RulerSegment[];
  /** Where «ahora» stands on the ruler, 0 to 1; null once the day ended or before it starts. */
  now: number | null;
  left: string | null;
  right: string | null;
  /** «Esta semana» goes under the ruler until the day ends; then it is the line under the head. */
  weekRow: boolean;
}

export interface WeekHours {
  /** Worked this week before today. */
  before: number;
  scheduled: number;
}

const MINUTE = 60_000;

function localTime(at: number, timezone: string): string {
  return new Intl.DateTimeFormat("es-MX", { timeZone: timezone, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(new Date(at)).replace(/^0(\d)/, "$1");
}

function clock(time: string): string {
  return time.replace(/^0(\d)/, "$1");
}

/** «28:10»: hours and minutes of a week. */
export function hoursClock(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

/** «24:58 de 40 h». */
export function weekLine(week: WeekHours, today: number): string {
  return `${hoursClock(week.before + today)} de ${durationLabel(week.scheduled)}`;
}

function plusMinutes(time: string, minutes: number): string {
  const [hours, mins] = time.split(":").map((part) => Number.parseInt(part, 10));
  const total = (hours ?? 0) * 60 + (mins ?? 0) + minutes;
  return `${String(Math.floor(total / 60) % 24)}:${String(total % 60).padStart(2, "0")}`;
}

/** The stretches of the day between its marks, from `from` (ms) to `to` (ms): work, and the lunch between. */
function stretches(day: Day, until: number): { from: number; to: number; kind: "work" | "lunch" }[] {
  const out: { from: number; to: number; kind: "work" | "lunch" }[] = [];
  let open: { at: number; kind: "work" | "lunch" } | null = null;
  for (const mark of day.marks) {
    const at = Date.parse(mark.at);
    if (open !== null) out.push({ from: open.at, to: at, kind: open.kind });
    open = mark.type === "end" ? null : { at, kind: mark.type === "break_start" ? "lunch" : "work" };
  }
  if (open !== null) out.push({ from: open.at, to: until, kind: open.kind });
  return out;
}

/** The agreed schedule's start and end of today, with the part of the lunch the law does not count. */
function scheduleEnds(day: Day): { start: string | null; end: string | null } | null {
  const schedule = day.schedule;
  if (schedule === null) return null;
  const lunch = schedule.lunchMinutes ?? 0;
  const start = schedule.start === null ? null : clock(schedule.start);
  return { start, end: start === null ? null : plusMinutes(start, schedule.minutes + lunch - countedOf(schedule, lunch)) };
}

/**
 * With the hours hidden (Victor, 2026-12-09: «Mantener la barra del horario»): the agreed schedule stays, start to end, with
 * nothing filled, no «ahora» and no exit time, so it tells nothing of what was worked. It fills once the person confirms.
 */
export function scheduleSummary(day: Day): DaySummary | null {
  const ends = scheduleEnds(day);
  if (ends === null || day.schedule === null) return null;
  return {
    head: ends.start === null || ends.end === null ? `Su jornada: ${durationLabel(day.schedule.minutes)}` : `De ${ends.start} a ${ends.end}`,
    sub: "Su horario de hoy",
    segments: [],
    now: null,
    left: ends.start,
    right: ends.end,
    weekRow: false,
  };
}

export function daySummary(day: Day, now: Date, week: WeekHours | null): DaySummary | null {
  const plan = dayPlan(day, now);
  const schedule = day.schedule;
  const tz = day.timezone;
  const lunchMinutes = schedule?.lunchMinutes ?? null;
  const lunch = lunchMinutes ?? 0;
  // The part of the agreed lunch that counts as worked: it is already in `minutes`, so it does not push the exit later.
  const counted = countedOf(schedule ?? null, lunch);
  if (plan.state === "none") return null;

  if (plan.state === "not_started") {
    if (schedule === null) return null;
    const start = schedule.start === null ? null : clock(schedule.start);
    return {
      head: start === null ? `Su jornada: ${durationLabel(schedule.minutes)}` : `Entrada a las ${start}`,
      sub: "Su horario de hoy",
      segments: [],
      now: null,
      left: start,
      right: start === null ? null : plusMinutes(start, schedule.minutes + lunch - counted),
      weekRow: week !== null,
    };
  }

  const first = day.marks[0];
  if (first === undefined) return null;
  const begin = Date.parse(first.at);

  if (plan.state === "finished") {
    const last = day.marks.at(-1);
    const end = last === undefined ? now.getTime() : Date.parse(last.at);
    const span = Math.max(1, end - begin);
    const worked = plan.worked;
    return {
      head: `Salió a las ${clock(last?.time ?? "")}`,
      sub: week === null ? `Trabajó ${durationLabel(worked)}` : `Esta semana: ${weekLine(week, worked)}`,
      segments: stretches(day, end).map((part) => ({ from: (part.from - begin) / span, to: (part.to - begin) / span, kind: part.kind })),
      now: null,
      left: clock(first.time),
      right: clock(last?.time ?? ""),
      weekRow: false,
    };
  }

  // Without a schedule there is no day to fulfil and no exit to predict: the ruler shows what went by, up to now.
  if (schedule === null || schedule.minutes <= 0) {
    const span = Math.max(1, now.getTime() - begin);
    return {
      head: "Sin horario para hoy",
      sub: "No hay hora de salida que calcular",
      segments: stretches(day, now.getTime()).map((part) => ({ from: (part.from - begin) / span, to: (part.to - begin) / span, kind: part.kind })),
      now: null,
      left: clock(first.time),
      right: localTime(now.getTime(), tz),
      weekRow: week !== null,
    };
  }

  const remaining = Math.max(0, schedule.minutes - plan.worked);
  const tookLunch = day.marks.some((mark) => mark.type === "break_start");
  const last = day.marks.at(-1);
  let pending = 0;
  let sub: string;
  if (plan.state === "on_break") {
    const since = last === undefined ? now.getTime() : Date.parse(last.at);
    const lasted = (now.getTime() - since) / MINUTE;
    // The pause still going counts once it ends: as long as agreed, or as it already is if it ran past it.
    const pause = Math.max(lunch, lasted);
    pending = pause - lasted - countedOf(schedule, pause);
    const back = lunchMinutes === null || lasted >= lunch ? null : since + lunchMinutes * MINUTE;
    sub = back === null ? "Si regresa ahora" : `Si regresa a las ${localTime(back, tz)}`;
  } else if (!tookLunch) {
    pending = lunch - counted;
    sub =
      lunchMinutes === null
        ? "Sin contar su comida"
        : lunchMinutes === 0
          ? "Su horario no tiene comida"
          : counted === 0
          ? `Si come ${durationLabel(lunchMinutes)}, como dice su horario`
          : counted >= lunchMinutes
            ? `Su comida de ${durationLabel(lunchMinutes)} cuenta como trabajo`
            : `Si come ${durationLabel(lunchMinutes)}; ${durationLabel(counted)} cuentan como trabajo`;
  } else {
    sub = "Si no hace otra pausa";
  }
  const exit = Math.max(now.getTime(), now.getTime() + (remaining + pending) * MINUTE);
  const span = Math.max(1, exit - begin);
  const head = remaining === 0 && plan.state === "working" ? "Ya cumplió su jornada" : `Sale a las ${localTime(exit, tz)}`;
  return {
    head,
    sub: remaining === 0 && plan.state === "working" ? "Puede marcar su salida" : sub,
    segments: stretches(day, now.getTime()).map((part) => ({ from: (part.from - begin) / span, to: (part.to - begin) / span, kind: part.kind })),
    now: (now.getTime() - begin) / span,
    left: clock(first.time),
    right: localTime(exit, tz),
    weekRow: week !== null,
  };
}
