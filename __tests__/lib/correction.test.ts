import { clockDate, correctionChanges, dayDraft, draftLine, draftProblem, missingMarks, nextDate, proposedDraft, timeOfClock, withMark, type DraftEntry } from "../../lib/correction";
import type { WeekDay, WeekMark } from "../../lib/week";
import type { NextMark } from "../../types/worker";

function mark(id: string, type: NextMark, time: string, nextDay = false): WeekMark {
  return { id, type, time, clock: null, nextDay, corrected: false, offline: false, review: null, reviewNote: null };
}

const DAY: WeekDay = {
  date: "2026-12-01",
  marks: [mark("a", "start", "09:14"), mark("b", "break_start", "14:00"), mark("c", "break_end", "15:00"), mark("d", "end", "18:00")],
  workedMinutes: 466,
  scheduledMinutes: 480,
  restDay: false,
  missingEnd: false,
  absence: null,
  required: true,
  uncovered: false,
};

describe("dayDraft", () => {
  it("starts from the day's marks as they were taken", () => {
    expect(dayDraft(DAY)).toEqual([
      { markId: "a", type: "start", was: "09:14", time: "09:14", nextDay: false },
      { markId: "b", type: "break_start", was: "14:00", time: "14:00", nextDay: false },
      { markId: "c", type: "break_end", was: "15:00", time: "15:00", nextDay: false },
      { markId: "d", type: "end", was: "18:00", time: "18:00", nextDay: false },
    ]);
  });
});

describe("draftProblem", () => {
  it("is null when the hours follow the day's order", () => {
    expect(draftProblem(dayDraft(DAY))).toBeNull();
  });

  it("says which two marks do not follow each other", () => {
    const draft = dayDraft(DAY).map((entry) => (entry.type === "break_start" ? { ...entry, time: "15:20" } : entry));

    expect(draftProblem(draft)).toBe("La salida a comer (15:20) queda después del regreso (15:00). Cambie una de las dos para poder enviar.");
  });

  it("reads a mark of the next day as later, for a night shift", () => {
    const night: DraftEntry[] = [
      { markId: "a", type: "start", was: "22:00", time: "22:00", nextDay: false },
      { markId: "b", type: "end", was: "06:00", time: "06:00", nextDay: true },
    ];

    expect(draftProblem(night)).toBeNull();
  });

  it("asks for an hour in every mark added", () => {
    expect(draftProblem([{ markId: null, type: "end", was: null, time: "", nextDay: false }])).toBe("Escriba la hora de la salida.");
  });
});

describe("correctionChanges", () => {
  it("sends only what changed or was added, at the hour of its day", () => {
    const draft: DraftEntry[] = [
      { markId: "a", type: "start", was: "09:14", time: "09:00", nextDay: false },
      { markId: "d", type: "end", was: "18:00", time: "18:00", nextDay: false },
      { markId: null, type: "end", was: null, time: "06:10", nextDay: true },
    ];

    expect(correctionChanges("2026-12-01", draft)).toEqual([
      { markId: "a", type: "start", proposedAt: "2026-12-01 09:00" },
      { markId: null, type: "end", proposedAt: "2026-12-02 06:10" },
    ]);
  });
});

describe("nextDate", () => {
  it("crosses the end of a month and of a year", () => {
    expect(nextDate("2026-11-30")).toBe("2026-12-01");
    expect(nextDate("2026-12-31")).toBe("2027-01-01");
  });
});

describe("missingMarks and withMark", () => {
  const only = (types: NextMark[]): DraftEntry[] => types.map((type, index) => ({ markId: String(index), type, was: "10:00", time: "10:00", nextDay: false }));

  it("offers what the day lacks: the entry, the lunch and the exit", () => {
    expect(missingMarks([])).toEqual(["start", "lunch", "end"]);
    expect(missingMarks(only(["start"]))).toEqual(["lunch", "end"]);
    expect(missingMarks(only(["start", "end"]))).toEqual(["lunch"]);
    expect(missingMarks(only(["start", "break_start", "break_end", "end"]))).toEqual([]);
  });

  it("does not offer a second lunch when the day already has one half of it", () => {
    expect(missingMarks(only(["start", "break_start"]))).toEqual(["end"]);
  });

  it("adds the missing marks in the order of the day, at a proposed hour", () => {
    const draft = withMark(withMark(only(["end"]), "start", 480), "lunch", 480);

    expect(draft.map((entry) => entry.type)).toEqual(["start", "break_start", "break_end", "end"]);
    expect(draft[0]).toEqual({ markId: null, type: "start", was: null, time: "02:00", nextDay: false });
    expect(draft[1]).toEqual({ markId: null, type: "break_start", was: null, time: "14:00", nextDay: false });
    expect(draft[2]).toEqual({ markId: null, type: "break_end", was: null, time: "15:00", nextDay: false });
  });

  it("proposes the exit as the entry plus the day's hours and its lunch", () => {
    const day = only(["start", "break_start", "break_end"]).map((entry, index) => ({ ...entry, time: ["09:14", "14:00", "14:45"][index] ?? "" }));

    expect(withMark(day, "end", 480).at(-1)?.time).toBe("17:59");
    expect(withMark(only(["start"]), "end", 0).at(-1)?.time).toBe("18:00");
    expect(withMark(only(["start"]).map((entry) => ({ ...entry, time: "20:00" })), "end", 480).at(-1)?.time).toBe("18:00");
  });

  it("proposes the entry as the exit less the day's hours, or the usual one", () => {
    expect(withMark(only(["end"]).map((entry) => ({ ...entry, time: "18:30" })), "start", 480)[0]?.time).toBe("10:30");
    expect(withMark(only(["end"]).map((entry) => ({ ...entry, time: "06:00" })), "start", 480)[0]?.time).toBe("09:00");
  });
});

describe("proposedDraft", () => {
  it("brings the exit the day forgot, already proposed", () => {
    const forgot: WeekDay = { ...DAY, marks: [mark("a", "start", "09:14")], missingEnd: true };

    expect(proposedDraft(forgot)).toEqual([
      { markId: "a", type: "start", was: "09:14", time: "09:14", nextDay: false },
      { markId: null, type: "end", was: null, time: "17:14", nextDay: false },
    ]);
  });

  it("leaves a whole day as it was taken", () => {
    expect(proposedDraft(DAY)).toEqual(dayDraft(DAY));
  });
});

describe("clockDate and timeOfClock", () => {
  it("goes from the hour written to the picker's date and back", () => {
    const date = clockDate("07:05", "09:00");

    expect(date.getHours()).toBe(7);
    expect(date.getMinutes()).toBe(5);
    expect(timeOfClock(date)).toBe("07:05");
  });

  it("starts a blank hour at its usual one", () => {
    expect(timeOfClock(clockDate("", "14:00"))).toBe("14:00");
  });
});

describe("draftLine", () => {
  const entry = (type: NextMark, time: string): DraftEntry => ({ markId: null, type, was: null, time, nextDay: false });

  it("tells the day as it would stay, with its lunch", () => {
    expect(draftLine([entry("start", "09:00"), entry("break_start", "14:00"), entry("break_end", "15:00"), entry("end", "18:00")])).toBe(
      "9:00 a 18:00, comida de 14:00 a 15:00",
    );
    expect(draftLine([entry("start", "09:00"), entry("end", "18:30")])).toBe("9:00 a 18:30");
  });

  it("says when the day still lacks its exit", () => {
    expect(draftLine([entry("start", "08:05")])).toBe("Desde las 8:05, sin salida");
  });
});
