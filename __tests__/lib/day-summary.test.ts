import type { Day } from "../../lib/day";
import { daySummary, hoursClock, scheduleSummary, weekLine } from "../../lib/day-summary";

const STRONG = { qr: false, zone: true, key: true };
type Lunch = { lunchMinutes?: number | null; lunchCountedMinutes?: number | null; lunchRule?: "continuous" | "on_site" | "discontinuous" | null };
const day = (marks: Day["marks"], next: Day["next"], lunch: Lunch = { lunchMinutes: 60, lunchCountedMinutes: 0 }): Day => ({
  center: "Centro", timezone: "America/Mexico_City", schedule: { start: "09:00", minutes: 480, ...lunch }, marks, next,
});
// 9:22 in Mexico City.
const entry = { type: "start" as const, time: "09:22", at: "2026-12-09T15:22:00Z", evidence: STRONG };
const lunch = { type: "break_start" as const, time: "14:01", at: "2026-12-09T20:01:00Z", evidence: STRONG };
const back = { type: "break_end" as const, time: "15:01", at: "2026-12-09T21:01:00Z", evidence: STRONG };
const exit = { type: "end" as const, time: "18:24", at: "2026-12-10T00:24:00Z", evidence: STRONG };
const WEEK = { before: 1498, scheduled: 2400 };

describe("daySummary", () => {
  it("before the entry: the entry time and the exit of the schedule, with the lunch RH set", () => {
    const summary = daySummary(day([], ["start"]), new Date("2026-12-09T14:00:00Z"), WEEK);
    expect(summary).toMatchObject({ head: "Entrada a las 9:00", sub: "Su horario de hoy", left: "9:00", right: "18:00", now: null, weekRow: true });
  });

  it("working before lunch: the exit counting the lunch of the schedule, and says so", () => {
    // 3 h 12 min worked at 12:34.
    const summary = daySummary(day([entry], ["break_start", "end"]), new Date("2026-12-09T18:34:00Z"), WEEK);
    expect(summary).toMatchObject({ head: "Sale a las 18:22", sub: "Si come 1 h, como dice su horario", left: "9:22", right: "18:22" });
    expect(summary?.now).toBeCloseTo(192 / 540);
  });

  it("without a lunch set by RH it says the exit does not count it, never guesses one", () => {
    const summary = daySummary(day([entry], ["break_start", "end"], { lunchMinutes: null }), new Date("2026-12-09T18:34:00Z"), null);
    expect(summary).toMatchObject({ head: "Sale a las 17:22", sub: "Sin contar su comida", weekRow: false });
  });

  it("at lunch: the exit if the person comes back on time, and the lunch on the ruler", () => {
    // At lunch since 14:01 (4 h 39 min worked), 14:25 now.
    const summary = daySummary(day([entry, lunch], ["break_end", "end"]), new Date("2026-12-09T20:25:00Z"), WEEK);
    expect(summary).toMatchObject({ head: "Sale a las 18:22", sub: "Si regresa a las 15:01" });
    expect(summary?.segments.map((part) => part.kind)).toEqual(["work", "lunch"]);
  });

  it("once the day ended: when the person left and the week so far, the whole ruler, no «ahora»", () => {
    const summary = daySummary(day([entry, lunch, back, exit], ["start"]), new Date("2026-12-10T01:00:00Z"), WEEK);
    expect(summary).toMatchObject({ head: "Salió a las 18:24", sub: "Esta semana: 33:00 de 40 h", now: null, left: "9:22", right: "18:24", weekRow: false });
    expect(summary?.segments.map((part) => part.kind)).toEqual(["work", "lunch", "work"]);
    expect(summary?.segments.at(-1)?.to).toBe(1);
  });

  it("says the day is done when the agreed hours are worked and the person is still in", () => {
    const summary = daySummary(day([entry, lunch, back], ["break_start", "end"]), new Date("2026-12-10T00:30:00Z"), WEEK);
    expect(summary).toMatchObject({ head: "Ya cumplió su jornada", sub: "Puede marcar su salida" });
  });
});

describe("week hours", () => {
  it("writes the week as a clock and adds today", () => {
    expect(hoursClock(1690)).toBe("28:10");
    expect(weekLine(WEEK, 192)).toBe("28:10 de 40 h");
  });

  describe("the lunch as the law counts it (LFT 63 and 64)", () => {
    const continuous = { lunchMinutes: 60, lunchCountedMinutes: 30, lunchRule: "continuous" as const };
    const stays = { lunchMinutes: 60, lunchCountedMinutes: 60, lunchRule: "on_site" as const };

    it("before the entry: the half hour of a continuous day counts, so the exit comes 30 min sooner", () => {
      const summary = daySummary(day([], ["start"], continuous), new Date("2026-12-09T14:00:00Z"), WEEK);
      expect(summary).toMatchObject({ head: "Entrada a las 9:00", right: "17:30" });
    });

    it("working before lunch: the exit counts only the part of the lunch that is not paid", () => {
      expect(daySummary(day([entry], ["break_start", "end"], continuous), new Date("2026-12-09T18:34:00Z"), WEEK)).toMatchObject({ head: "Sale a las 17:52", sub: "Si come 1 h; 30 min cuentan como trabajo" });
      expect(daySummary(day([entry], ["break_start", "end"], stays), new Date("2026-12-09T18:34:00Z"), WEEK)).toMatchObject({ head: "Sale a las 17:22", sub: "Su comida de 1 h cuenta como trabajo" });
    });

    it("at lunch and after it, the exit stays where it was: the counted part is already work", () => {
      expect(daySummary(day([entry, lunch], ["break_end", "end"], continuous), new Date("2026-12-09T20:25:00Z"), WEEK)).toMatchObject({ head: "Sale a las 17:52", sub: "Si regresa a las 15:01" });
      expect(daySummary(day([entry, lunch, back], ["break_start", "end"], continuous), new Date("2026-12-09T22:00:00Z"), WEEK)).toMatchObject({ head: "Sale a las 17:52" });
    });

    it("says so when the schedule has no lunch", () => {
      expect(daySummary(day([entry], ["break_start", "end"], { lunchMinutes: 0, lunchCountedMinutes: 0, lunchRule: null }), new Date("2026-12-09T18:34:00Z"), WEEK)).toMatchObject({ head: "Sale a las 17:22", sub: "Su horario no tiene comida" });
    });

    it("a lunch longer than agreed moves the exit by its unpaid part", () => {
      expect(daySummary(day([entry, lunch], ["break_end", "end"], continuous), new Date("2026-12-09T21:30:00Z"), WEEK)).toMatchObject({ head: "Sale a las 18:21", sub: "Si regresa ahora" });
    });

    it("the day ended: the worked time includes the counted lunch", () => {
      expect(daySummary(day([entry, lunch, back, exit], ["start"], continuous), new Date("2026-12-10T01:00:00Z"), null)).toMatchObject({ sub: "Trabajó 8 h 32 min" });
    });
  });
});

describe("scheduleSummary (hours hidden: Victor, 2026-12-09, «Mantener la barra del horario»)", () => {
  it("keeps the agreed schedule from start to end, with nothing filled, no «ahora» and no exit time", () => {
    expect(scheduleSummary(day([entry, lunch], ["break_end", "end"]))).toEqual({
      head: "De 9:00 a 18:00", sub: "Su horario de hoy", segments: [], now: null, left: "9:00", right: "18:00", weekRow: false,
    });
  });

  it("says the length of the day when the schedule has no start time", () => {
    const loose: Day = { center: "Centro", timezone: "America/Mexico_City", schedule: { start: null, minutes: 480, lunchMinutes: 60, lunchCountedMinutes: 0 }, marks: [entry], next: ["end"] };
    expect(scheduleSummary(loose)).toMatchObject({ head: "Su jornada: 8 h", left: null, right: null });
  });

  it("is nothing without a schedule", () => {
    expect(scheduleSummary({ center: "Centro", timezone: "America/Mexico_City", schedule: null, marks: [entry], next: ["end"] })).toBeNull();
  });
});

describe("daySummary without a schedule (validation round 5)", () => {
  const free = (marks: Day["marks"], next: Day["next"], minutes: number | null): Day => ({
    center: "Centro", timezone: "America/Mexico_City", schedule: minutes === null ? null : { start: null, minutes, lunchMinutes: null, lunchCountedMinutes: null }, marks, next,
  });

  it.each([null, 0])("never says the day is done when there is no day to fulfil (schedule %p): what was worked, no exit time", (minutes) => {
    // 2 h 12 min after the entry of 9:22.
    const summary = daySummary(free([entry], ["break_start", "end"], minutes), new Date("2026-12-09T17:34:00Z"), null);
    expect(summary).toMatchObject({ head: "Sin horario para hoy", sub: "No hay hora de salida que calcular", left: "9:22", right: "11:34", now: null });
    expect(summary?.segments).toEqual([{ from: 0, to: 1, kind: "work" }]);
  });
});
