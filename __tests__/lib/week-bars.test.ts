import { daySegments, weekAxis, weekPlanned } from "../../lib/week-bars";
import type { WeekDay, WeekMark } from "../../lib/week";

function mark(type: WeekMark["type"], time: string, nextDay = false): WeekMark {
  return { id: time, type, time, clock: null, nextDay, corrected: false, offline: false, review: null, reviewNote: null };
}

function day(marks: WeekMark[], extra: Partial<WeekDay> = {}): WeekDay {
  return { date: "2026-12-01", marks, workedMinutes: 0, scheduledMinutes: 480, restDay: false, missingEnd: false, absence: null, required: true, uncovered: false, ...extra };
}

const FULL = day([mark("start", "09:02"), mark("break_start", "14:00"), mark("break_end", "15:00"), mark("end", "18:04")]);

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
    expect(weekAxis([FULL, day([mark("start", "08:40"), mark("end", "17:10")])])).toEqual({ from: 480, to: 1140, ticks: [480, 840, 1140] });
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
