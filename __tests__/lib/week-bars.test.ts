import { dayDetail, dayGaps, dayShortfall, daySegments, weekAxis, weekPlanned } from "../../lib/week-bars";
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
  it("spans the whole hours the week was worked, with the lunch in between as a mark", () => {
    expect(weekAxis([FULL, day([mark("start", "08:40"), mark("end", "17:10")], { workedMinutes: 510 })])).toEqual({ from: 480, to: 1140, ticks: [480, 840, 1140] });
  });

  it("is a working day from 9 to 18 when nothing was marked", () => {
    expect(weekAxis([day([])])).toEqual({ from: 540, to: 1080, ticks: [540, 840, 1080] });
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
    const short = day([mark("start", "09:00"), mark("end", "16:00")], { workedMinutes: 420, scheduledMinutes: 540 });
    expect(weekAxis([short]).to).toBe(1080);
  });
});

describe("weekAxis on a short week", () => {
  it("spans at least eight hours, so the hours do not crowd on a small screen", () => {
    const axis = weekAxis([day([mark("start", "11:49")])]);
    expect(axis.to - axis.from).toBeGreaterThanOrEqual(480);
    expect(axis.from).toBe(660);
  });
});
