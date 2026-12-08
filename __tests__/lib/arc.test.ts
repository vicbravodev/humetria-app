import { arcFill } from "../../lib/arc";
import type { Day } from "../../lib/day";

const at = (time: string) => `2026-12-07T${time}:00Z`;
const day = (marks: Day["marks"], minutes = 480): Day => ({ center: "Oficinas", timezone: "UTC", schedule: { start: "09:00", minutes }, marks, next: [] });

describe("arcFill", () => {
  it("fills the share of the agreed day worked, and no pause while working", () => {
    const fill = arcFill(day([{ type: "start", time: "09:00", at: at("09:00") }]), new Date(at("13:00")));
    expect(fill).toEqual({ worked: 0.5, pause: null });
  });

  it("shows the lunch as a pause after the hours worked, growing while it lasts", () => {
    const marks: Day["marks"] = [
      { type: "start", time: "09:00", at: at("09:00") },
      { type: "break_start", time: "13:00", at: at("13:00") },
    ];
    expect(arcFill(day(marks), new Date(at("13:48")))).toEqual({ worked: 0.5, pause: { from: 0.5, to: 0.6 } });
  });

  it("never lets the pause pass the end of the arch", () => {
    const marks: Day["marks"] = [
      { type: "start", time: "09:00", at: at("09:00") },
      { type: "break_start", time: "16:00", at: at("16:00") },
    ];
    expect(arcFill(day(marks), new Date(at("18:00"))).pause).toEqual({ from: 0.875, to: 1 });
  });

  it("is full past the agreed day, and empty without a schedule", () => {
    expect(arcFill(day([{ type: "start", time: "08:00", at: at("08:00") }]), new Date(at("19:00")))).toEqual({ worked: 1, pause: null });
    expect(arcFill({ ...day([]), schedule: null }, new Date(at("10:00")))).toEqual({ worked: 0, pause: null });
  });
});
