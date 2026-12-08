import { clockAt, dayDetail, dayGaps, dayShortfall, daySegments, openMinutes, weekAxis, weekPlanned } from "../../lib/week-bars";
import type { WeekDay, WeekMark } from "../../lib/week";

function mark(type: WeekMark["type"], time: string, nextDay = false): WeekMark {
  return { id: time, type, time, clock: null, nextDay, corrected: false, offline: false, review: null, reviewNote: null };
}

function day(marks: WeekMark[], extra: Partial<WeekDay> = {}): WeekDay {
  return { date: "2026-12-01", marks, workedMinutes: 0, scheduledMinutes: 480, restDay: false, missingEnd: false, absence: null, required: true, uncovered: false, ...extra };
}

const FULL = day([mark("start", "09:02"), mark("break_start", "14:00"), mark("break_end", "15:00"), mark("end", "18:04")], { workedMinutes: 482 });

describe("daySegments", () => {
  it("draws the stretches worked, from each entry or return to the next lunch or exit, in minutes of the day", () => {
    expect(daySegments(FULL)).toEqual([{ from: 542, to: 840 }, { from: 900, to: 1084 }]);
  });

  it("leaves open a stretch without its end, and carries an exit past midnight", () => {
    expect(daySegments(day([mark("start", "09:00")]))).toEqual([{ from: 540, to: null }]);
    expect(daySegments(day([mark("start", "22:00"), mark("end", "06:00", true)]))).toEqual([{ from: 1320, to: 1800 }]);
  });
});

describe("weekAxis", () => {
  it("is the same every week, 8 to 20, with a number every four hours: the scale does not move from one week to the next", () => {
    const fixed = { from: 480, to: 1200, ticks: [480, 720, 960, 1200] };
    expect(weekAxis([FULL, day([mark("start", "08:40"), mark("end", "17:10")], { workedMinutes: 510 })])).toEqual(fixed);
    expect(weekAxis([day([])])).toEqual(fixed);
    expect(weekAxis([day([mark("start", "11:49")])])).toEqual(fixed);
  });

  it("widens to whole hours only when a mark falls outside it, early or late", () => {
    expect(weekAxis([day([mark("start", "07:01"), mark("end", "15:01")], { workedMinutes: 480 })])).toEqual({ from: 420, to: 1200, ticks: [480, 720, 960, 1200] });
    expect(weekAxis([day([mark("start", "14:00"), mark("end", "22:30")], { workedMinutes: 510 })])).toEqual({ from: 480, to: 1380, ticks: [480, 720, 960, 1200] });
  });
});

describe("weekPlanned", () => {
  it("adds the minutes agreed for the days that count", () => {
    expect(weekPlanned([FULL, day([], { restDay: true, required: false, scheduledMinutes: 0 }), FULL])).toBe(960);
  });
});

describe("dayGaps", () => {
  it("is the lunch: the time between one stretch and the next", () => {
    expect(dayGaps(FULL)).toEqual([{ from: 840, to: 900 }]);
    expect(dayGaps(day([mark("start", "09:00"), mark("end", "18:00")]))).toEqual([]);
  });
});

describe("dayShortfall", () => {
  it("is what a closed day lacks to its agreed hours", () => {
    expect(dayShortfall(day([mark("start", "09:00"), mark("end", "16:00")], { workedMinutes: 420 }))).toBe(60);
    expect(dayShortfall(day([mark("start", "09:00"), mark("end", "18:30")], { workedMinutes: 570 }))).toBe(0);
  });

  it("counts nothing while the day is open, without its exit, or with nothing agreed", () => {
    expect(dayShortfall(day([mark("start", "09:00")], { workedMinutes: 60 }))).toBe(0);
    expect(dayShortfall(day([mark("start", "09:00"), mark("end", "12:00")], { workedMinutes: 180, missingEnd: true }))).toBe(0);
    expect(dayShortfall(day([mark("start", "09:00"), mark("end", "12:00")], { workedMinutes: 180, scheduledMinutes: 0 }))).toBe(0);
    expect(dayShortfall(day([], { workedMinutes: 0 }))).toBe(0);
  });
});

describe("dayDetail", () => {
  it("says the entry, the exit and the lunch, in that order", () => {
    expect(dayDetail(FULL)).toBe("9:02 a 18:04 · comida 1:00");
    expect(dayDetail(day([mark("start", "09:00"), mark("end", "17:00")], { workedMinutes: 480 }))).toBe("9:00 a 17:00");
  });

  it("says what is missing: the exit, or the time to the agreed hours", () => {
    expect(dayDetail(day([mark("start", "09:00"), mark("end", "16:00")], { workedMinutes: 420 }))).toBe("9:00 a 16:00 · faltan 1:00");
    expect(dayDetail(day([mark("start", "09:00"), mark("break_start", "14:00")], { missingEnd: true }))).toBe("Desde las 9:00 · falta la salida");
  });

  it("says since when, while the day is going", () => {
    expect(dayDetail(day([mark("start", "11:49")]))).toBe("Desde las 11:49");
  });
});

describe("weekAxis with what is missing", () => {
  it("reaches the end of the missing time after the last exit", () => {
    const short = day([mark("start", "12:00"), mark("end", "19:00")], { workedMinutes: 420, scheduledMinutes: 540 });
    expect(weekAxis([short]).to).toBe(1260);
  });
});

describe("the day still going", () => {
  const today = day([mark("start", "12:07")], { date: "2026-12-08" });
  const now = { date: "2026-12-08", minutes: 13 * 60 + 12 };

  it("reads the date and the minute of the day where the company is", () => {
    expect(clockAt(new Date("2026-12-08T19:12:00Z"), "America/Mexico_City")).toEqual(now);
    expect(clockAt(new Date("2026-12-09T05:30:00Z"), "America/Mexico_City")).toEqual({ date: "2026-12-08", minutes: 23 * 60 + 30 });
  });

  it("counts the open stretch up to now, only today", () => {
    expect(openMinutes(today, now)).toBe(65);
    expect(openMinutes(today, { date: "2026-12-09", minutes: 600 })).toBe(0);
    expect(openMinutes(FULL, now)).toBe(0);
  });

  it("says since when and how much so far", () => {
    expect(dayDetail(today, now)).toBe("Hoy, desde las 12:07 · van 1:05");
  });
});
