import type { NextMark } from "../types/worker";
import { type Day, durationLabel, workedMinutes } from "./day";

export interface Confirmation {
  title: string;
  body: string;
  confirm: string;
  /** For an early exit, the hours as the canvas draws them: the arch, what was worked and what is left. */
  hours?: { worked: string; share: number; rest: string; remaining: string };
}

const EXIT_IS_NEAR = 60;

function clock(time: string): string {
  return time.replace(/^0(\d)/, "$1");
}

/**
 * The question before a mark that is easy to get wrong (the canvas' «Salida temprano», «Salida desde la comida» and
 * «Regresé a trabajar»); null when the mark goes straight. Confirming never asks for the finger twice.
 */
export function beforeMarking(day: Day, type: NextMark, now: Date): Confirmation | null {
  const last = day.marks.at(-1);
  const worked = workedMinutes(day.marks, now);
  const planned = day.schedule?.minutes ?? null;

  if (type === "start" && last?.type === "end") {
    return { title: "¿Regresó a trabajar hoy?", body: `Su jornada terminó a las ${clock(last.time)}. Esta será una segunda entrada.`, confirm: "Marcar mi regreso" };
  }
  if (type !== "end" || planned === null) return null;
  if (last?.type === "break_start") {
    return {
      title: "¿Terminar su jornada?",
      body: `Está en su comida y lleva ${durationLabel(worked)} de ${durationLabel(planned)}. Si va a regresar, toque «No, volver».`,
      confirm: "Sí, terminar mi jornada",
    };
  }
  const remaining = planned - worked;
  if (remaining <= EXIT_IS_NEAR) return null;
  return {
    title: "¿Terminar su jornada?",
    body: "Si vuelve a entrar hoy, Recursos Humanos lo revisará.",
    confirm: "Sí, marcar salida",
    hours: { worked: durationLabel(worked), share: worked / planned, rest: `de su jornada de ${durationLabel(planned)} · le faltan`, remaining: durationLabel(remaining) },
  };
}
