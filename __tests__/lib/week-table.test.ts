import type { Week, WeekDay, WeekMark } from "../../lib/week";
import { tableScale, weekAction, weekHead, weekRows } from "../../lib/week-table";

function mark(type: WeekMark["type"], time: string): WeekMark {
  return { id: `${type}-${time}`, type, time, clock: null, nextDay: false, corrected: false, offline: false, review: null, reviewNote: null };
}

function day(date: string, marks: WeekMark[], extra: Partial<WeekDay> = {}): WeekDay {
  return { date, marks, workedMinutes: 0, scheduledMinutes: 480, restDay: false, missingEnd: false, absence: null, required: true, uncovered: false, ...extra };
}

const DAYS: WeekDay[] = [
  day("2026-11-30", [mark("start", "09:00"), mark("break_start", "14:00"), mark("break_end", "15:00"), mark("end", "18:02")], { workedMinutes: 482 }),
  day("2026-12-01", [mark("start", "09:14"), mark("break_start", "14:00"), mark("break_end", "15:00"), mark("end", "18:00")], { workedMinutes: 466 }),
  day("2026-12-02", [mark("start", "08:58"), mark("break_start", "13:45"), mark("break_end", "15:00"), mark("end", "19:01")], { workedMinutes: 528 }),
  day("2026-12-03", [mark("start", "09:00"), mark("end", "16:30")], { workedMinutes: 450 }),
  day("2026-12-04", [mark("start", "09:05")], { workedMinutes: 295, missingEnd: true }),
  day("2026-12-05", [], { restDay: true, required: false, scheduledMinutes: 0 }),
  day("2026-12-06", [], { restDay: true, required: false, scheduledMinutes: 0 }),
];

const WEEK: Week = {
  week: { start: "2026-11-30", end: "2026-12-06" },
  status: "pending",
  answeredAt: null,
  disputeReason: null,
  resolution: null,
  digest: "d",
  blocked: "day_open",
  days: DAYS,
  requests: [],
  summary: { ordinaryMinutes: 2111, overtimeMinutes: 50 },
  mayConfirm: false,
  mayDispute: true,
  previous: "2026-11-23",
  next: "2026-12-07",
};

const MONDAY_AFTER = { date: "2026-12-07", minutes: 600 };

describe("weekRows: the week as a time card, one row a day, each mark in its column", () => {
  it("puts entry, lunch, return and exit in their columns with the day's total", () => {
    expect(weekRows(WEEK, MONDAY_AFTER)[0]).toMatchObject({ label: "lun 30", cells: ["9:00", "14:00", "15:00", "18:02"], total: "8:02", tone: "ok", share: 1, missing: false, extra: 2 });
  });

  it("dashes the part missing of a short day, in amber", () => {
    expect(weekRows(WEEK, MONDAY_AFTER)[1]).toMatchObject({ total: "7:46", tone: "miss", missing: true, extra: 0 });
  });

  it("shows a lunch not taken as a dash, and a missing exit as «falta»", () => {
    const rows = weekRows(WEEK, MONDAY_AFTER);
    expect(rows[3]).toMatchObject({ cells: ["9:00", "—", "—", "16:30"] });
    expect(rows[4]).toMatchObject({ cells: ["9:05", "—", "—", "falta"], tone: "open", missing: true });
  });

  it("shows a holiday without marks as its own row, never joined with the rest days around it", () => {
    const days = [...DAYS.slice(0, 4), day("2026-12-04", [], { holiday: true, required: false }), day("2026-12-05", [], { holiday: true, restDay: true, required: false, scheduledMinutes: 0 }), DAYS[6]].filter((value) => value !== undefined);
    const rows = weekRows({ ...WEEK, days }, MONDAY_AFTER);
    expect(rows.slice(4)).toEqual([
      { kind: "rest", date: "2026-12-04", label: "vie 4", rest: "Festivo" },
      { kind: "rest", date: "2026-12-05", label: "sáb 5", rest: "Festivo" },
      { kind: "rest", date: "2026-12-06", label: "dom 6", rest: "Descanso" },
    ]);
  });

  it("joins the rest days that follow each other in one row", () => {
    const rows = weekRows(WEEK, MONDAY_AFTER);
    expect(rows).toHaveLength(6);
    expect(rows[5]).toMatchObject({ label: "sáb–dom", rest: "Descanso" });
  });

  it("says which day has a correction waiting for RH", () => {
    const request = { id: "r", markId: null, type: "end" as const, day: "2026-12-04", date: "2026-12-04", time: "18:00", previous: null, status: "pending", superseded: false, note: null };
    expect(weekRows({ ...WEEK, requests: [request] }, MONDAY_AFTER)[4]).toMatchObject({ asked: true });
    expect(weekRows(WEEK, MONDAY_AFTER)[4]).toMatchObject({ asked: false });
  });

  it("names an absence instead of the hours", () => {
    const week = { ...WEEK, days: [day("2026-11-30", [], { absence: "vacation" })] };
    expect(weekRows(week, MONDAY_AFTER)[0]).toMatchObject({ label: "lun 30", rest: "Vacaciones" });
  });

  it("counts today's open stretch up to now, and leaves its exit blank", () => {
    const week = { ...WEEK, days: [day("2026-12-07", [mark("start", "09:00")])] };
    expect(weekRows(week, MONDAY_AFTER)[0]).toMatchObject({ cells: ["9:00", "", "", ""], total: "1:00", tone: "today", more: null });
  });

  it("keeps a second entry of the day: the exit cell waits for the last exit and the marks in between are said under the row", () => {
    const back = { ...WEEK, days: [day("2026-12-07", [mark("start", "09:00"), mark("end", "12:00"), mark("start", "14:06")])] };
    const closed = { ...WEEK, days: [day("2026-12-03", [mark("start", "09:00"), mark("end", "12:00"), mark("start", "14:06"), mark("end", "18:00")])] };

    expect(weekRows(back, MONDAY_AFTER)[0]).toMatchObject({ cells: ["9:00", "", "", ""], more: "Salió 12:00 · volvió 14:06" });
    expect(weekRows(closed, MONDAY_AFTER)[0]).toMatchObject({ cells: ["9:00", "—", "—", "18:00"], more: "Salió 12:00 · volvió 14:06" });
  });
});

describe("weekHead: a holiday", () => {
  it("leaves the hours agreed on a holiday out of the week's total and of what is missing", () => {
    const days = DAYS.map((value) => (value.date === "2026-12-04" ? day("2026-12-04", [], { holiday: true, required: false }) : value));
    expect(weekHead({ ...WEEK, days }, MONDAY_AFTER)).toMatchObject({ planned: "de 32 h", missing: null });
  });
});

describe("weekHead: the total, what it waits for and what is missing or extra", () => {
  it("says the week that ended waits for an answer, the hours, what is missing and the extra", () => {
    expect(weekHead(WEEK, MONDAY_AFTER)).toEqual({ range: "30 nov al 6 dic", status: "Semana pasada · por confirmar", warn: true, worked: "36:01", planned: "de 40 h", missing: "faltan 3:59", extra: "y +0:50 extra" });
  });

  it("calls the current week this one", () => {
    const week = { ...WEEK, status: "open" as const, week: { start: "2026-12-07", end: "2026-12-13" }, days: [], summary: { ordinaryMinutes: 0, overtimeMinutes: 0 } };
    expect(weekHead(week, MONDAY_AFTER)).toMatchObject({ status: "Esta semana · en curso", warn: false, missing: null, extra: null });
  });
});

describe("weekAction: the right step, fixed over the tabs", () => {
  it("asks to correct the day without an exit before confirming, by its name", () => {
    expect(weekAction(WEEK)).toEqual({
      note: "El viernes 4 no tiene salida: corríjalo para poder confirmar.",
      primary: { kind: "correct", label: "Corregir viernes 4", date: "2026-12-04" },
      dispute: true,
    });
  });

  it("confirms when everything adds up", () => {
    expect(weekAction({ ...WEEK, blocked: null, mayConfirm: true })).toEqual({ note: null, primary: { kind: "confirm", label: "Confirmar semana" }, dispute: true });
  });

  it("offers nothing for a week already answered", () => {
    expect(weekAction({ ...WEEK, status: "confirmed", blocked: null, mayConfirm: false, mayDispute: false })).toBeNull();
  });
});

describe("tableScale (one size for the whole table with large text)", () => {
  it("follows the person's text up to the table's limit when the columns hold it", () => {
    expect(tableScale(1.2, 600, 48)).toBe(1.2);
    expect(tableScale(2, 900, 48)).toBe(1.3);
  });

  it("stops growing where the widest heading or hour no longer fits its column, the same for every text", () => {
    // 4 columns of (48 s + 2), day and total 106 s, 20 of gaps, 28 of padding: 361 = 56 + (4·48 + 106) s → s ≈ 1.02.
    expect(tableScale(1.3, 361, 48)).toBeCloseTo(1.02, 2);
  });

  it("never goes under the phone's normal size, and is 1 until the table is measured", () => {
    expect(tableScale(1.3, 200, 48)).toBe(1);
    expect(tableScale(1.3, 0, 0)).toBe(1);
    expect(tableScale(0.85, 600, 48)).toBe(1);
  });
});
