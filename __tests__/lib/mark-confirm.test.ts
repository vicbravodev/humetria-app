import type { DayMark } from "../../lib/day";
import type { NextMark } from "../../types/worker";
import { beforeMarking } from "../../lib/mark-confirm";

const start: DayMark = { type: "start", time: "09:02", at: "2026-12-07T15:02:00Z" };
const lunch: DayMark = { type: "break_start", time: "14:00", at: "2026-12-07T20:00:00Z" };
const out: DayMark = { type: "end", time: "18:04", at: "2026-12-08T00:04:00Z" };

function day(marks: DayMark[], minutes: number | null = 480) {
  return { center: null, timezone: "America/Mexico_City", schedule: minutes === null ? null : { start: "09:00", minutes }, marks, next: [] };
}

describe("beforeMarking: asks only when it is easy to get wrong", () => {
  it("asks before ending the day with more than an hour to go", () => {
    expect(beforeMarking(day([start]), "end", new Date("2026-12-07T18:12:00Z"))).toEqual({
      title: "¿Terminar su jornada?",
      body: "Lleva 3 h 10 min de 8 h. Después de marcar su salida ya no puede marcar otra pausa hoy.",
      confirm: "Marcar salida",
    });
  });

  it("does not ask with an hour or less to go", () => {
    expect(beforeMarking(day([start]), "end", new Date("2026-12-07T22:02:00Z"))).toBeNull();
  });

  it("does not ask without an agreed day", () => {
    expect(beforeMarking(day([start], null), "end", new Date("2026-12-07T18:12:00Z"))).toBeNull();
  });

  it("asks before ending the day from the lunch, the most common mix-up", () => {
    expect(beforeMarking(day([start, lunch]), "end", new Date("2026-12-07T20:58:00Z"))).toEqual({
      title: "¿Terminar su jornada?",
      body: "Está en su comida y lleva 4 h 58 min de 8 h. Si va a regresar, toque «Cancelar».",
      confirm: "Terminar mi jornada",
    });
  });

  it("asks before a second entry once the day ended", () => {
    expect(beforeMarking(day([start, out]), "start", new Date("2026-12-08T01:00:00Z"))).toEqual({
      title: "¿Regresó a trabajar hoy?",
      body: "Su jornada terminó a las 18:04. Esta será una segunda entrada.",
      confirm: "Marcar mi regreso",
    });
  });

  it.each<NextMark>(["start", "break_start", "break_end"])("does not ask for an ordinary %s", (type) => {
    expect(beforeMarking(day([start]), type, new Date("2026-12-07T18:12:00Z"))).toBeNull();
  });

  it("does not ask for the first entry of the day", () => {
    expect(beforeMarking(day([]), "start", new Date("2026-12-07T14:50:00Z"))).toBeNull();
  });
});

describe("beforeMarking with the hours hidden (round 5: the dialog said what the band hides)", () => {
  it("asks about the early exit without saying how long was worked", () => {
    expect(beforeMarking(day([start]), "end", new Date("2026-12-07T18:12:00Z"), false)).toEqual({
      title: "¿Terminar su jornada?",
      body: "Aún falta para su hora de salida. Después de marcar su salida ya no puede marcar otra pausa hoy.",
      confirm: "Marcar salida",
    });
  });

  it("asks about ending from the lunch without the hours", () => {
    expect(beforeMarking(day([start, lunch]), "end", new Date("2026-12-07T20:58:00Z"), false)?.body).toBe("Está en su comida. Si va a regresar, toque «Cancelar».");
  });
});
