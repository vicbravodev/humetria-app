import type { Day } from "../../lib/day";
import { dayTimeline } from "../../lib/timeline";

const STRONG = { qr: true, zone: true, key: true };
const day = (marks: Day["marks"], next: Day["next"]): Day => ({ center: "Oficinas", timezone: "America/Mexico_City", schedule: { start: "09:00", minutes: 480 }, marks, next });
const entry = { type: "start" as const, time: "09:02", at: "2026-12-07T15:02:00Z", evidence: STRONG };

describe("dayTimeline", () => {
  it("lists the marks made, the next step and what is left, in the order of the day", () => {
    expect(dayTimeline(day([entry], ["break_start", "end"]), [])).toEqual([
      { type: "start", label: "Entrada", time: "9:02", state: "done", evidence: STRONG, offline: false },
      { type: "break_start", label: "Comida", time: null, state: "next", evidence: null, offline: false },
      { type: "break_end", label: "Regreso", time: null, state: "later", evidence: null, offline: false },
      { type: "end", label: "Salida", time: null, state: "later", evidence: null, offline: false },
    ]);
  });

  it("goes straight to the exit after the lunch, and puts the ring on the return while at lunch", () => {
    const lunch = { type: "break_start" as const, time: "14:00", at: "2026-12-07T20:00:00Z", evidence: null };
    const rows = dayTimeline(day([entry, lunch], ["break_end", "end"]), []);
    expect(rows.map((row) => [row.label, row.state])).toEqual([["Entrada", "done"], ["Comida", "done"], ["Regreso", "next"], ["Salida", "later"]]);
  });

  it("only has the exit left after coming back from lunch", () => {
    const lunch = { type: "break_start" as const, time: "14:00", at: "2026-12-07T20:00:00Z" };
    const back = { type: "break_end" as const, time: "15:00", at: "2026-12-07T21:00:00Z" };
    expect(dayTimeline(day([entry, lunch, back], ["break_start", "end"]), []).map((row) => [row.label, row.state])).toEqual([
      ["Entrada", "done"], ["Comida", "done"], ["Regreso", "done"], ["Salida", "next"],
    ]);
  });

  it("has nothing left once the day is over", () => {
    const end = { type: "end" as const, time: "18:04", at: "2026-12-08T00:04:00Z" };
    expect(dayTimeline(day([entry, end], ["start"]), []).map((row) => row.state)).toEqual(["done", "done"]);
  });

  it("starts with the entry as the next step", () => {
    expect(dayTimeline(day([], ["start"]), []).map((row) => [row.label, row.state])).toEqual([
      ["Entrada", "next"], ["Comida", "later"], ["Regreso", "later"], ["Salida", "later"],
    ]);
  });

  it("adds the marks kept in the phone without signal, marked to be sent, with the center's time", () => {
    const rows = dayTimeline(day([], ["start"]), [{ type: "start", at: Date.parse("2026-12-07T15:02:00Z") }]);
    expect(rows[0]).toEqual({ type: "start", label: "Entrada", time: "9:02", state: "done", evidence: null, offline: true });
    expect(rows[1]?.state).toBe("next");
  });
});
