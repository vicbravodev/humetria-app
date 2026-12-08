import type { NextMark } from "../../types/worker";

/* What the person reads about the marks made without a connection, in «usted»: the portal's words (offline-text.ts). */

export const SAVED_TITLE = "Guardada sin conexión";
export const SAVED_BODY = "Aún no la recibe Recursos Humanos. Se enviará sola en cuanto el teléfono tenga internet.";
export const LOSS_WARNING = "Si borra la app antes de que se envíe, esta marca se pierde.";
export const FEW_TICKETS = "Pocos permisos para marcar sin internet: abra la app con internet para recibir más.";

const NAMES: Record<NextMark, string> = { start: "Entrada", break_start: "Salida a comer", break_end: "Regreso de comer", end: "Salida" };

const GENERIC_NOTE = "Recursos Humanos la revisará";

const NOTES: Partial<Record<string, string>> = {
  ticket_expired: "la app llevaba más de 35 días sin internet",
  person_inactive: "su registro no está activo",
  agreement_not_accepted: "faltaba aceptar el acuerdo de registro",
  sequence_conflict: "no sigue el orden de sus otras marcas (puede ser una marca repetida)",
  wrong_center: "el centro no es el suyo",
  ticket_invalid: "la app no pudo comprobar su permiso para marcar sin internet",
  signature_invalid: "no se pudo comprobar su llave, o ya no era válida a esa hora",
  ticket_reused: "ese permiso para marcar ya se había usado en otra marca",
  malformed: "la marca se guardó dañada en el teléfono",
};

/** The reasons that leave no row at the server: dropping the mark loses it for good. */
const NOT_AT_SERVER = ["ticket_invalid", "signature_invalid", "ticket_reused", "malformed"];

export function queueCount(count: number): string {
  return `${String(count)} ${count === 1 ? "marca" : "marcas"} sin enviar`;
}

/** «Entrada · 9:02»: the mark and the phone's hour when it was made, in the person's zone. */
export function markLine(type: NextMark, at: number, timeZone: string): string {
  const time = new Intl.DateTimeFormat("es-MX", { timeZone, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
  return `${NAMES[type]} · ${time.replace(/^0(\d)/, "$1")}`;
}

export function refusedText(reason: string | null): string {
  return `No aceptada: ${(reason === null ? undefined : NOTES[reason]) ?? GENERIC_NOTE}. Puede pedir una corrección.`;
}

export function unsavedOnServer(reason: string | null): boolean {
  return reason !== null && NOT_AT_SERVER.includes(reason);
}
