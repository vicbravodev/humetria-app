import type { PunchMark } from "./punch";

// The same words as Marcar on the web (resources/js/lib/attendance/punch.ts of the backend), in «usted».

const ASK_RH = "Si no puede, pida a Recursos Humanos una corrección de su marca.";

const REFUSALS: Record<string, string> = {
  outside_zone: `Está fuera de la zona de su centro de trabajo. Acérquese e intente de nuevo. ${ASK_RH}`,
  accuracy_too_low: `Su ubicación no es lo bastante precisa. Active la ubicación precisa o salga a un lugar abierto e intente de nuevo. ${ASK_RH}`,
  no_location: `Para marcar se necesita su ubicación en este momento. Permita el acceso a la ubicación e intente de nuevo. ${ASK_RH}`,
  qr_required: `Escanee con la cámara el código QR de la pantalla de su centro de trabajo para marcar. ${ASK_RH}`,
  qr_invalid: `Ese código no sirve para marcar. Escanee el código que muestra la pantalla de su centro. ${ASK_RH}`,
  qr_expired: `Ese código ya venció. Escanee el que muestra la pantalla ahora. ${ASK_RH}`,
  qr_other_center: `Ese código es de otro centro. Escanee el de la pantalla de su centro. ${ASK_RH}`,
  center_not_ready: "Su centro aún no está listo para marcar. Avise a Recursos Humanos; mientras tanto puede pedir una corrección.",
  day_already_open: "Ya marcó su entrada.",
  day_not_open: "Primero marque su entrada.",
  already_on_break: "Ya marcó su salida a comer.",
  not_on_break: "Aún no marca su salida a comer.",
  agreement_not_accepted: "Para marcar, primero firme el acuerdo de registro electrónico.",
};

const NAMES: Record<PunchMark["type"], string> = {
  start: "entrada",
  break_start: "salida a comer",
  break_end: "regreso de comer",
  end: "salida",
};

// The flags the person is told about; the others only the panel reads.
const FLAGGED: Record<string, string> = {
  outside_zone: "Quedó fuera de zona",
  no_location: "Quedó sin ubicación",
  away_center: "Quedó fuera de su centro",
};

/** What to tell the person when the mark was not taken; with the center whose code they read, when it was another one. */
export function refusalMessage(reason: string, center: string | null = null): string {
  if (reason === "qr_other_center" && center !== null) {
    return `Ese código es del centro ${center}. Escanee el de la pantalla de su centro. ${ASK_RH}`;
  }
  return REFUSALS[reason] ?? "No se pudo marcar. Intente de nuevo.";
}

/** Which mark was taken and at what time, and whether RH will see it flagged. */
export function doneMessage(marks: readonly PunchMark[], flag: string | null): string {
  const last = marks.at(-1);
  if (last === undefined) return "Listo.";
  const done = `Listo: se registró su ${NAMES[last.type]} a las ${last.time}.`;
  const flagged = FLAGGED[flag ?? ""];
  return flagged === undefined ? done : `${done} ${flagged} y Recursos Humanos la verá señalada.`;
}
