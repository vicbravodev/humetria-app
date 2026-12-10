import type { BadgeTone } from "./components/Badge";
import { longDate } from "./day";
import { clockLabel, type Week, type WeekRequest } from "./week";

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** «mar 1»: the short weekday and the day of the month of a `Y-m-d` date. */
const FULL_WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** «viernes 4»: the weekday in full and the day of the month, for a step or a title (Victor, 2026-12-09: never «vie 4»). */
export function fullDay(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return `${FULL_WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? ""} ${String(day)}`;
}

export function shortDay(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? ""} ${String(day)}`;
}

export const WEEK_STATUS: Record<Week["status"], { label: string; tone: BadgeTone }> = {
  open: { label: "En curso", tone: "muted" },
  pending: { label: "Sin confirmar", tone: "warning" },
  confirmed: { label: "Confirmada", tone: "success" },
  disputed: { label: "No está de acuerdo", tone: "danger" },
};

export const BLOCKED: Partial<Record<string, string>> = {
  no_marks: "Esta semana no tiene marcas que confirmar.",
  day_open: "Un día de esta semana no tiene salida. Pida la corrección para poder confirmarla.",
  uncovered_days: "Faltan marcas en días que debía trabajar. Pida la corrección para poder confirmarla.",
};

export const WEEK_REFUSALS: Partial<Record<string, string>> = {
  week_changed: "Su semana cambió mientras la leía. Revísela de nuevo antes de confirmar.",
  week_not_over: "La semana aún no termina.",
  week_disputed: "Ya dijo que no está de acuerdo con esta semana.",
  already_disputed: "Ya dijo que no está de acuerdo con esta semana.",
  ...BLOCKED,
};

const DISPLAY_ZONE = "America/Mexico_City";

/** «La confirmó el lunes 7 de diciembre a las 9:05.» */
export function answeredLine(week: Week): string | null {
  if (week.answeredAt === null) return null;
  const at = new Date(week.answeredAt);
  const time = new Intl.DateTimeFormat("es-MX", { timeZone: DISPLAY_ZONE, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(at);
  const date = longDate(at, DISPLAY_ZONE);
  const verb = week.status === "disputed" ? "Respondió" : "La confirmó";
  return `${verb} el ${date.charAt(0).toLowerCase()}${date.slice(1)} a las ${clockLabel(time)}.`;
}

export const MARK_NAMES: Record<WeekRequest["type"], string> = { start: "Entrada", break_start: "Salida a comer", break_end: "Regreso de comer", end: "Salida" };

export const REQUEST_STATUS: Partial<Record<string, { label: string; tone: BadgeTone }>> = {
  pending: { label: "Pendiente", tone: "warning" },
  approved: { label: "Aprobada", tone: "success" },
  rejected: { label: "Rechazada", tone: "danger" },
};

/** «Entrada del mar 1: 9:14 → 9:00», or the hour asked for a mark that was missing. */
export function requestLine(request: WeekRequest): string {
  const change = request.previous === null ? clockLabel(request.time) : `${clockLabel(request.previous)} → ${clockLabel(request.time)}`;
  return `${MARK_NAMES[request.type]} del ${shortDay(request.day)}: ${change}`;
}

export const CORRECTION_REFUSALS: Partial<Record<string, string>> = {
  reason_invalid: "Escriba el motivo con al menos 10 letras.",
  future_time: "Una de las horas aún no llega. Revise que sea la del día que corrige.",
  too_old: "Ese día tiene más de 35 días. Pida el cambio directamente a RH.",
  too_many_pending: "Ya tiene 10 correcciones sin respuesta. Espere a que RH las revise.",
  sequence_invalid: "Las horas no siguen el orden del día. Revíselas.",
  type_mismatch: "Una marca de ese día cambió mientras la corregía. Vuelva a abrir el día.",
  already_requested: "Ya pidió esta corrección. RH la está revisando.",
};
