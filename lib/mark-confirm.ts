import type { NextMark } from "../types/worker";
import { type Day, durationLabel, dayWorked } from "./day";

export interface Confirmation {
  title: string;
  body: string;
  confirm: string;
}

const EXIT_IS_NEAR = 60;

function clock(time: string): string {
  return time.replace(/^0(\d)/, "$1");
}

/**
 * The question before a mark that is easy to get wrong (the canvas' «Salida temprano», «Salida desde la comida» and
 * «Regresé a trabajar»); null when the mark goes straight. Confirming never asks for the finger twice. With the hours hidden
 * (Hoy hides them until the person confirms) it asks without saying how long was worked.
 */
export function beforeMarking(day: Day, type: NextMark, now: Date, hoursVisible: boolean = true): Confirmation | null {
  const last = day.marks.at(-1);
  const worked = dayWorked(day, now);
  const planned = day.schedule?.minutes ?? null;

  if (type === "start" && last?.type === "end") {
    return { title: "¿Regresó a trabajar hoy?", body: `Su jornada terminó a las ${clock(last.time)}. Esta será una segunda entrada.`, confirm: "Marcar mi regreso" };
  }
  if (type !== "end" || planned === null) return null;
  if (last?.type === "break_start") {
    return {
      title: "¿Terminar su jornada?",
      body: hoursVisible
        ? `Está en su comida y lleva ${durationLabel(worked)} de ${durationLabel(planned)}. Si va a regresar, toque «Cancelar».`
        : "Está en su comida. Si va a regresar, toque «Cancelar».",
      confirm: "Terminar mi jornada",
    };
  }
  const remaining = planned - worked;
  if (remaining <= EXIT_IS_NEAR) return null;
  return {
    title: "¿Terminar su jornada?",
    body: `${hoursVisible ? `Lleva ${durationLabel(worked)} de ${durationLabel(planned)}.` : "Aún falta para su hora de salida."} Después de marcar su salida ya no puede marcar otra pausa hoy.`,
    confirm: "Marcar salida",
  };
}
