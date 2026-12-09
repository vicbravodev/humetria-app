import type { Day } from "../../lib/day";
import { dayCard, flagKey } from "../../lib/day-card";

const STRONG = { qr: false, zone: true, key: true };
const day = (marks: Day["marks"], next: Day["next"], schedule: Day["schedule"] = { start: "09:00", minutes: 480 }): Day => ({
  center: "Centro de distribución",
  timezone: "America/Mexico_City",
  schedule,
  marks,
  next,
});
const entry = { type: "start" as const, time: "09:22", at: "2026-12-09T15:22:00Z", evidence: STRONG };
const lunch = { type: "break_start" as const, time: "14:01", at: "2026-12-09T20:01:00Z", evidence: STRONG };
const back = { type: "break_end" as const, time: "15:01", at: "2026-12-09T21:01:00Z", evidence: { qr: false, zone: false, key: true } };
const exit = { type: "end" as const, time: "18:24", at: "2026-12-10T00:24:00Z", evidence: STRONG };

describe("dayCard", () => {
  it("draws the four boxes of the punch card before the entry: Entrada is next with its time from the schedule", () => {
    const card = dayCard(day([], ["start"]), [], {});
    expect(card.cells.map((cell) => [cell.label, cell.state, cell.time, cell.note])).toEqual([
      ["Entrada", "next", null, "9:00"],
      ["Comida", "todo", null, null],
      ["Regreso", "todo", null, null],
      ["Salida", "todo", null, null],
    ]);
  });

  it("fills a box with its time and what proved it; the next one says «Sigue»", () => {
    const card = dayCard(day([entry], ["break_start", "end"]), [], {});
    expect(card.cells[0]).toMatchObject({ label: "Entrada", state: "done", time: "9:22", proof: ["key", "zone"] });
    expect(card.cells[1]).toMatchObject({ label: "Comida", state: "next" });
  });

  it("turns amber a mark this phone was told is outside the zone, and counts it", () => {
    const flags = { [flagKey("break_end", "15:01")]: { reason: "outside_zone" as const, meters: 917 } };
    const card = dayCard(day([entry, lunch, back, exit], ["start"]), [], flags);
    expect(card.cells[2]).toMatchObject({ label: "Regreso", state: "warn", proof: ["key", "out"] });
    expect(card.flagged).toEqual([{ label: "regreso", time: "15:01", reason: "outside_zone", meters: 917 }]);
  });

  it("draws a mark kept without signal dashed, «por enviar»", () => {
    const card = dayCard(day([], ["start"]), [{ type: "start", at: Date.parse("2026-12-09T15:22:00Z") }], {});
    expect(card.cells[0]).toMatchObject({ label: "Entrada", state: "queued", time: "9:22", proof: ["queued"] });
    expect(card.cells[1]?.state).toBe("next");
  });

  it("keeps the lunch boxes of a day that ended without lunch, as skipped, not as to come", () => {
    const card = dayCard(day([entry, exit], ["start"]), [], {});
    expect(card.cells.map((cell) => [cell.label, cell.state])).toEqual([["Entrada", "done"], ["Comida", "skipped"], ["Regreso", "skipped"], ["Salida", "done"]]);
  });

  it("adds a second pause after the four, as «Pausa»", () => {
    const pause = { type: "break_start" as const, time: "16:30", at: "2026-12-09T22:30:00Z", evidence: STRONG };
    const card = dayCard(day([entry, lunch, back, pause], ["break_end", "end"]), [], {});
    expect(card.cells.map((cell) => cell.label)).toEqual(["Entrada", "Comida", "Regreso", "Pausa", "Regreso", "Salida"]);
  });

  it("proves a mark with the center's QR first", () => {
    const card = dayCard(day([{ ...entry, evidence: { qr: true, zone: true, key: true } }], ["break_start", "end"]), [], {});
    expect(card.cells[0]?.proof).toEqual(["qr", "key", "zone"]);
  });
});
