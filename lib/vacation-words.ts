import type { BadgeTone } from "./components/Badge";
import type { DateRange } from "./calendar";
import type { LeavePreview, LeaveRequest, Vacations } from "./vacations";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function split(date: string): [number, number, number] {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return [year, month, day];
}

function dayMonth(date: string): string {
  const [, month, day] = split(date);
  return `${String(day)} de ${MONTHS[month - 1] ?? ""}`;
}

function whole(date: string): string {
  return `${dayMonth(date)} de ${String(split(date)[0])}`;
}

function count(days: number, one: string, many: string): string {
  return `${String(days)} ${days === 1 ? one : many}`;
}

/** «22 al 24 de diciembre de 2026»: the month and the year said once when the days share them, as the portal says it. */
export function dateSpan(startsOn: string, endsOn: string): string {
  if (startsOn === endsOn) return whole(startsOn);
  const [startYear, startMonth, startDay] = split(startsOn);
  const [endYear, endMonth] = split(endsOn);
  if (startYear !== endYear) return `${whole(startsOn)} al ${whole(endsOn)}`;
  return `${startMonth === endMonth ? String(startDay) : dayMonth(startsOn)} al ${whole(endsOn)}`;
}

export function availableDays(vacations: Vacations): number {
  return vacations.periods.reduce((days, period) => days + period.available, 0);
}

/** The line under the total: the period when there is one, the order of use when there are several, and the days waiting. */
export function balanceNote(vacations: Vacations): string {
  const [only] = vacations.periods;
  const period = vacations.periods.length === 1 && only !== undefined
    ? `Periodo ${String(only.year)}, de ${count(only.granted, "día otorgado", "días otorgados")}. Disfrútelos antes del ${whole(only.enjoyBy)}.`
    : "Se usan primero los del periodo más antiguo.";
  return period;
}

export interface DayChips {
  total: number;
  free: number;
  waiting: number;
  label: string;
}

/**
 * The days as chips: the free ones filled, the ones waiting for an answer striped. The waiting days are still in the balance
 * (they are not discounted until approved), so they are part of the total.
 */
export function dayChips(vacations: Vacations): DayChips {
  const total = availableDays(vacations);
  const waiting = Math.min(total, Math.max(0, vacations.waiting));
  const free = total - waiting;
  const label = waiting === 0
    ? count(free, "día libre", "días libres")
    : `${count(total, "día", "días")}: ${count(free, "libre", "libres")} y ${String(waiting)} en espera`;
  return { total, free, waiting, label };
}

export function requestSubtitle(request: LeaveRequest): string {
  return `${request.type ?? "Vacaciones"} · ${count(request.workingDays, "día", "días")}`;
}

export const LEAVE_STATUS_TONE: Partial<Record<string, BadgeTone>> = { requested: "warning", approved: "success", rejected: "danger", cancelled: "muted", taken: "muted" };

export function holidaysIn(holidays: readonly string[], start: string, end: string): string[] {
  return holidays.filter((holiday) => holiday >= start && holiday <= end);
}

const CONTINUOUS = "La ley le da derecho a 12 días seguidos de vacaciones. Dividirlos es decisión suya.";

/** What the picked days would be: the working days, the holidays that do not count and what would be left. */
export function previewWords(preview: LeavePreview, range: DateRange, vacations: Vacations, leaveTypeId: string | null = null): { title: string; body: string } {
  const title = preview.workingDays === 1 ? "Es 1 día laborable" : `Son ${String(preview.workingDays)} días laborables`;
  const lines: string[] = [];
  const holidays = range.start === null ? [] : holidaysIn(vacations.holidays, range.start, range.end ?? range.start);
  if (holidays.length === 1 && holidays[0] !== undefined) lines.push(`El ${dayMonth(holidays[0])} es festivo y no cuenta.`);
  if (holidays.length > 1) lines.push(`${String(holidays.length)} días festivos no cuentan.`);
  if (leaveTypeId !== null) return { title, body: lines.join(" ") };
  lines.push(
    preview.hadBalance
      ? `Le quedarían ${String(Math.max(0, availableDays(vacations) - preview.workingDays))}.`
      : "No tiene días disponibles para estas fechas. Puede enviar la solicitud; quien la apruebe lo verá.",
  );
  if (preview.continuousNotice) lines.push(CONTINUOUS);
  return { title, body: lines.join(" ") };
}

/** The portal's words for each refusal (`PortalLeaveRequest`). */
export const LEAVE_REFUSALS: Partial<Record<string, string>> = {
  in_the_past: "La fecha de inicio ya pasó. Elija una fecha de hoy en adelante.",
  before_hire: "Esas fechas son anteriores a su ingreso. Elija una fecha desde el día en que empezó.",
  overlaps: "Ya tiene una solicitud en esas fechas. Cancélela o elija otras fechas.",
  no_working_days: "Esas fechas no incluyen ningún día laborable.",
  too_long: "Una solicitud no puede durar más de un año. Divídala en varias.",
  type_unavailable: "Ese tipo de permiso ya no está disponible. Elija otro.",
};

const SHORT_MONTHS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];

function stampDay(date: string): string {
  const [, month, day] = split(date);
  return `${String(day)} ${SHORT_MONTHS[month - 1] ?? ""}`;
}

/** «28 AL 31 DIC 2026», around the bottom of the stamp: the month and the year once when the days share them. */
function stampSpan(startsOn: string, endsOn: string): string {
  const [startYear, startMonth, startDay] = split(startsOn);
  const [endYear, endMonth] = split(endsOn);
  if (startsOn === endsOn) return `${stampDay(startsOn)} ${String(startYear)}`;
  if (startYear === endYear && startMonth === endMonth) return `${String(startDay)} AL ${stampDay(endsOn)} ${String(endYear)}`;
  return `${stampDay(startsOn)} AL ${stampDay(endsOn)} ${String(endYear)}`;
}

export interface SentWords {
  time: string;
  top: string;
  bottom: string;
  label: string;
  body: string;
}

/**
 * «Solicitud enviada»: the stamp of the days asked and what follows. `before` is the balance as it was before sending: the
 * days just asked are now waiting too, still in the balance until someone approves them.
 */
/** `after`: the balance read once the request was sent, the same Vacaciones shows; without it, the one before less the days. */
export function sentWords(request: LeaveRequest, before: Vacations, after: Vacations | null = null): SentWords {
  const days = count(request.workingDays, "día", "días");
  const vacation = request.type === null;
  const what = request.type === null ? "vacaciones solicitadas" : `${request.type.toLowerCase()} solicitado`;
  const span = dateSpan(request.startsOn, request.endsOn);
  const free = after === null ? Math.max(0, dayChips(before).free - request.workingDays) : dayChips(after).free;
  return {
    time: days,
    top: vacation ? "VACACIONES · SOLICITADAS" : "PERMISO · SOLICITADO",
    bottom: stampSpan(request.startsOn, request.endsOn),
    label: `Sello: ${what}, ${days}, del ${span}`,
    body: vacation && request.hadBalance
      ? `Le avisamos cuando responda. Mientras, ${request.workingDays === 1 ? "ese día cuenta" : `esos ${days} cuentan`} como «en espera» y le ${free === 1 ? "queda 1 libre" : `quedan ${String(free)} libres`}.`
      : "Le avisamos cuando responda.",
  };
}
