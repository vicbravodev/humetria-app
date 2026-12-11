import { clockAt, dayDetail, dayExtra, dayGaps, dayLength, dayPieces, dayShortfall, daySegments, openMinutes, weekLunchRoom, weekPlanned, weekScale } from "../../lib/week-bars";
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


describe("weekPlanned", () => {
  it("adds the minutes agreed for the days that count", () => {
    expect(weekPlanned([FULL, day([], { restDay: true, required: false, scheduledMinutes: 0 }), FULL])).toBe(960);
  });

  it("counts nothing agreed on a holiday, worked or not", () => {
    expect(weekPlanned([FULL, day([], { holiday: true, required: false }), day([mark("start", "09:00"), mark("end", "13:00")], { holiday: true, workedMinutes: 240 })])).toBe(480);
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

  it("asks nothing of a holiday someone worked", () => {
    expect(dayShortfall(day([mark("start", "09:00"), mark("end", "13:00")], { workedMinutes: 240, holiday: true }))).toBe(0);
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
    expect(dayDetail(FULL)).toBe("9:02 a 18:04 · comida 1:00 · extra 0:02");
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

describe("dayExtra", () => {
  it("is what a closed day worked past its agreed hours", () => {
    expect(dayExtra(day([mark("start", "08:58"), mark("end", "19:01")], { workedMinutes: 528 }))).toBe(48);
    expect(dayExtra(day([mark("start", "09:00"), mark("end", "16:00")], { workedMinutes: 420 }))).toBe(0);
  });

  it("counts no extra on a holiday someone worked, as on a rest day: it is paid apart", () => {
    expect(dayExtra(day([mark("start", "08:00"), mark("end", "18:00")], { workedMinutes: 600, holiday: true }))).toBe(0);
  });

  it("counts nothing while the day is open or with nothing agreed", () => {
    expect(dayExtra(day([mark("start", "07:00")], { workedMinutes: 600 }))).toBe(0);
    expect(dayExtra(day([mark("start", "09:00"), mark("end", "12:00")], { workedMinutes: 180, scheduledMinutes: 0 }))).toBe(0);
  });

  it("is said after the lunch", () => {
    expect(dayDetail(day([mark("start", "08:58"), mark("break_start", "13:30"), mark("break_end", "14:45"), mark("end", "19:01")], { workedMinutes: 528 }))).toBe("8:58 a 19:01 · comida 1:15 · extra 0:48");
  });
});

describe("weekScale", () => {
  const now = { date: "2026-12-08", minutes: 13 * 60 };

  it("is the agreed day plus two hours, so the line of the day stays in place from one week to the next", () => {
    expect(weekScale([day([], { workedMinutes: 0 }), day([mark("start", "08:58"), mark("end", "19:01")], { workedMinutes: 528 })], now)).toBe(600);
    expect(weekScale([day([mark("start", "08:55"), mark("end", "18:05")], { workedMinutes: 500 })], now)).toBe(600);
    expect(weekScale([day([], { scheduledMinutes: 0 })], now)).toBe(600);
  });

  it("grows only for a day longer than that, today's open stretch counted", () => {
    expect(weekScale([day([mark("start", "07:00"), mark("end", "19:30")], { workedMinutes: 690 })], now)).toBe(690);
    expect(weekScale([day([mark("start", "01:00")], { date: "2026-12-08", scheduledMinutes: 0 })], now)).toBe(720);
  });
});

describe("dayPieces", () => {
  const now = { date: "2026-12-08", minutes: 13 * 60 };

  it("lays the day in its order inside the agreed bar: work, lunch, work, up to the agreed hours", () => {
    expect(dayPieces(FULL, now)).toEqual([
      { kind: "work", at: 0, minutes: 298 },
      { kind: "lunch", at: 298, minutes: 60 },
      { kind: "work", at: 358, minutes: 182 },
    ]);
  });

  it("puts what is missing after the last stretch", () => {
    const short = day([mark("start", "09:00"), mark("break_start", "13:00"), mark("break_end", "14:00"), mark("end", "17:00")], { workedMinutes: 420 });
    expect(dayPieces(short, now)).toEqual([
      { kind: "work", at: 0, minutes: 240 },
      { kind: "lunch", at: 240, minutes: 60 },
      { kind: "work", at: 300, minutes: 180 },
      { kind: "missing", at: 480, minutes: 60 },
    ]);
  });

  it("draws today's open stretch up to now, apart from the closed ones", () => {
    const today = day([mark("start", "09:00"), mark("break_start", "12:00"), mark("break_end", "12:30")], { date: "2026-12-08", workedMinutes: 180 });
    expect(dayPieces(today, now)).toEqual([
      { kind: "work", at: 0, minutes: 180 },
      { kind: "lunch", at: 180, minutes: 30 },
      { kind: "open", at: 210, minutes: 30 },
    ]);
  });
});

describe("weekLunchRoom", () => {
  it("is the longest lunch of the week, so every agreed bar has the same length", () => {
    const long = day([mark("start", "09:00"), mark("break_start", "13:00"), mark("break_end", "14:30"), mark("end", "18:30")], { workedMinutes: 480 });
    expect(weekLunchRoom([FULL, long])).toBe(90);
    expect(weekLunchRoom([day([mark("start", "09:00"), mark("end", "17:00")], { workedMinutes: 480 })])).toBe(0);
  });
});

describe("dayLength", () => {
  it("is the agreed hours plus that day's own lunch, so a day with a short lunch still fills its bar", () => {
    expect(dayLength(FULL)).toBe(540);
    expect(dayLength(day([mark("start", "09:00"), mark("end", "17:00")], { workedMinutes: 480 }))).toBe(480);
  });
});
