import { addDays, addMonths, dayName, dayOf, mondayOf, monthGrid, monthTitle, pickDay, shortDate, utcDayOf, type DateRange } from "../../lib/calendar";
import { MEXICO, phoneDate, TOKYO } from "../support/phone-date";

describe("monthGrid", () => {
  it("lays the month in weeks from Monday, with blanks before the first day", () => {
    const weeks = monthGrid("2026-12");

    expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weeks.at(-1)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
    expect(weeks).toHaveLength(5);
  });

  it("starts on the first cell when the month begins on Monday", () => {
    expect(monthGrid("2026-06")[0]?.[0]).toBe("2026-06-01");
  });
});

describe("monthTitle and addMonths", () => {
  it("names the month and moves across years", () => {
    expect(monthTitle("2026-12")).toBe("Diciembre 2026");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
  });
});

describe("pickDay", () => {
  const empty: DateRange = { start: null, end: null };

  it("takes the first day, then the last", () => {
    const first = pickDay(empty, "2026-12-22");
    expect(first).toEqual({ start: "2026-12-22", end: null });
    expect(pickDay(first, "2026-12-24")).toEqual({ start: "2026-12-22", end: "2026-12-24" });
  });

  it("takes a single day when the same day is tapped twice", () => {
    expect(pickDay({ start: "2026-12-22", end: null }, "2026-12-22")).toEqual({ start: "2026-12-22", end: "2026-12-22" });
  });

  it("starts again when the last day is before the first, or the range was complete", () => {
    expect(pickDay({ start: "2026-12-22", end: null }, "2026-12-20")).toEqual({ start: "2026-12-20", end: null });
    expect(pickDay({ start: "2026-12-22", end: "2026-12-24" }, "2026-12-28")).toEqual({ start: "2026-12-28", end: null });
  });
});

describe("dayName and shortDate", () => {
  it("names the day in full for the reader, and short for the cell", () => {
    expect(dayName("2026-12-22")).toBe("martes 22 de diciembre");
    expect(shortDate("2026-12-26")).toBe("sáb 26 dic");
  });
});

describe("mondayOf", () => {
  it("takes the Monday that opens the week of a day", () => {
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(mondayOf("2026-12-13")).toBe("2026-12-07");
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
  });
});

describe("addDays", () => {
  it("moves a day back or ahead, across months and years", () => {
    expect(addDays("2026-11-02", -1)).toBe("2026-11-01");
    expect(addDays("2026-11-01", -1)).toBe("2026-10-31");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("the day a date picker gave", () => {
  it("reads SwiftUI's on the phone's own clock: midnight in Tokyo is already that day", () => {
    expect(dayOf(phoneDate(TOKYO, Date.UTC(2026, 9, 26, 15)))).toBe("2026-10-27");
  });

  it("reads Material's at midnight UTC, the day it means, though a phone in México reads the evening before", () => {
    expect(utcDayOf(phoneDate(MEXICO, Date.UTC(2026, 9, 26)))).toBe("2026-10-26");
    expect(utcDayOf(phoneDate(MEXICO, Date.UTC(2027, 0, 1)))).toBe("2027-01-01");
  });
});
