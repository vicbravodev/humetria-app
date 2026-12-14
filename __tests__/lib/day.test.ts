import { bandDate, bandLine, dayPlan, dayWorked, durationLabel, fullDate, greeting, longDate, offlineToday, shortStamp, stampParts, workedMinutes, type DayMark } from "../../lib/day";

function mark(type: DayMark["type"], at: string, time: string): DayMark {
  return { type, at, time };
}

const start = mark("start", "2026-12-07T15:02:00Z", "9:02");
const lunch = mark("break_start", "2026-12-07T20:00:00Z", "14:00");
const back = mark("break_end", "2026-12-07T21:00:00Z", "15:00");
const out = mark("end", "2026-12-08T00:04:00Z", "18:04");
const schedule = { start: "09:00", minutes: 480 };

function day(marks: DayMark[], next: DayMark["type"][], withSchedule = true) {
  return { center: "Oficinas Querétaro", timezone: "America/Mexico_City", schedule: withSchedule ? schedule : null, marks, next };
}

describe("workedMinutes", () => {
  it("counts the open stretch up to now", () => {
    expect(workedMinutes([start], new Date("2026-12-07T18:12:00Z"))).toBe(190);
  });

  it("leaves the lunch out", () => {
    expect(workedMinutes([start, lunch], new Date("2026-12-07T20:58:00Z"))).toBe(298);
    expect(workedMinutes([start, lunch, back], new Date("2026-12-07T23:20:00Z"))).toBe(438);
  });

  it("stops at the exit", () => {
    expect(workedMinutes([start, lunch, back, out], new Date("2026-12-08T05:00:00Z"))).toBe(482);
  });

  it("is zero before the entry", () => {
    expect(workedMinutes([], new Date("2026-12-07T18:00:00Z"))).toBe(0);
  });
});

describe("dayWorked: the lunch counts as the law says, once it ends", () => {
  type Rule = "continuous" | "on_site" | "discontinuous" | null;
  const withLunch = (rule: Rule, counted: number | null, marks: DayMark[]) => ({ ...day(marks, ["end"]), schedule: { ...schedule, lunchMinutes: 60, lunchCountedMinutes: counted, lunchRule: rule } });

  it("a continuous day adds the paid half hour of the lunch taken (art. 63)", () => {
    expect(dayWorked(withLunch("continuous", 30, [start, lunch, back]), new Date("2026-12-07T23:20:00Z"))).toBe(468);
  });

  it("adds only the lunch taken, when it was shorter than the counted part", () => {
    const short = mark("break_end", "2026-12-07T20:20:00Z", "14:20");
    expect(dayWorked(withLunch("continuous", 30, [start, lunch, short]), new Date("2026-12-07T21:00:00Z"))).toBe(358);
  });

  it("counts a pause only once it ends, as the server does", () => {
    expect(dayWorked(withLunch("continuous", 30, [start, lunch]), new Date("2026-12-07T20:58:00Z"))).toBe(298);
  });

  it("adds every real pause when the person cannot leave, even past the agreed lunch (art. 64)", () => {
    const late = mark("break_end", "2026-12-07T21:30:00Z", "15:30");
    expect(dayWorked(withLunch("on_site", 60, [start, lunch, back]), new Date("2026-12-07T23:20:00Z"))).toBe(498);
    expect(dayWorked(withLunch("on_site", 60, [start, lunch, late]), new Date("2026-12-07T23:20:00Z"))).toBe(498);
  });

  it("adds nothing in a discontinuous day or without a rule", () => {
    expect(dayWorked(withLunch("discontinuous", 0, [start, lunch, back]), new Date("2026-12-07T23:20:00Z"))).toBe(438);
    expect(dayWorked(withLunch(null, null, [start, lunch, back]), new Date("2026-12-07T23:20:00Z"))).toBe(438);
    expect(dayWorked(day([start, lunch, back], ["end"]), new Date("2026-12-07T23:20:00Z"))).toBe(438);
  });
});

describe("dayPlan: the big button is the probable next step", () => {
  it("offers only the entry before the day starts, with the agreed day", () => {
    expect(dayPlan(day([], ["start"]), new Date("2026-12-07T14:50:00Z"))).toEqual({
      state: "not_started",
      title: "Listo para su entrada",
      detail: "Su jornada: 8 h desde las 9:00",
      primary: { type: "start", label: "Marcar entrada" },
      secondary: null,
      worked: 0,
      planned: 480,
    });
  });

  it("says the agreed hours without a start time when RH set none", () => {
    expect(dayPlan({ ...day([], ["start"]), schedule: { start: null, minutes: 450 } }, new Date("2026-12-07T14:50:00Z")).detail).toBe(
      "Su jornada: 7 h 30 min",
    );
  });

  it("with more than an hour to go, the lunch is big and the exit small", () => {
    const plan = dayPlan(day([start], ["break_start", "end"]), new Date("2026-12-07T18:12:00Z"));

    expect(plan).toMatchObject({
      state: "working",
      title: "Está trabajando",
      detail: "Entró a las 9:02",
      primary: { type: "break_start", label: "Salir a comer" },
      secondary: { type: "end", label: "Marcar salida" },
      worked: 190,
    });
  });

  it("on lunch, coming back is big and ending the day small", () => {
    expect(dayPlan(day([start, lunch], ["break_end", "end"]), new Date("2026-12-07T20:58:00Z"))).toMatchObject({
      state: "on_break",
      title: "En la comida",
      detail: "Desde las 14:00",
      primary: { type: "break_end", label: "Regresar de comer" },
      secondary: { type: "end", label: "Terminar mi jornada" },
    });
  });

  it("with an hour or less to go, the exit is big and another pause small", () => {
    expect(dayPlan(day([start, lunch, back], ["break_start", "end"]), new Date("2026-12-07T23:20:00Z"))).toMatchObject({
      state: "working",
      detail: "Regresó a las 15:00",
      primary: { type: "end", label: "Marcar salida" },
      secondary: { type: "break_start", label: "Otra pausa" },
    });
  });

  it("after the lunch, the exit is big even with time to go", () => {
    expect(dayPlan(day([start, lunch, back], ["break_start", "end"]), new Date("2026-12-07T21:30:00Z")).primary).toEqual({
      type: "end",
      label: "Marcar salida",
    });
  });

  it("at exactly one hour to go the exit is already big", () => {
    expect(dayPlan(day([start], ["break_start", "end"]), new Date("2026-12-07T22:02:00Z")).primary?.type).toBe("end");
    expect(dayPlan(day([start], ["break_start", "end"]), new Date("2026-12-07T22:01:00Z")).primary?.type).toBe("break_start");
  });

  it("without a schedule, the lunch stays big until it is taken", () => {
    expect(dayPlan(day([start], ["break_start", "end"], false), new Date("2026-12-08T01:00:00Z")).primary?.type).toBe("break_start");
  });

  it("when the day is over there is no big button: going back is a second entry", () => {
    expect(dayPlan(day([start, lunch, back, out], ["start"]), new Date("2026-12-08T01:00:00Z"))).toEqual({
      state: "finished",
      title: "Jornada terminada",
      detail: "9:02 a 18:04",
      primary: null,
      secondary: { type: "start", label: "Regresé a trabajar" },
      worked: 482,
      planned: 480,
    });
  });

  it("offers only what the server allows next", () => {
    const plan = dayPlan(day([start], ["end"]), new Date("2026-12-07T18:12:00Z"));

    expect(plan.primary).toEqual({ type: "end", label: "Marcar salida" });
    expect(plan.secondary).toBeNull();
  });

  it("has nothing to mark on a day without marks nor next steps", () => {
    expect(dayPlan(day([], []), new Date("2026-12-07T18:12:00Z"))).toMatchObject({
      state: "none",
      title: "Hoy no tiene marcas por hacer",
      detail: null,
      primary: null,
      secondary: null,
    });
  });
});

describe("bandLine: the one line under the hours, on the band of Hoy", () => {
  const now = new Date("2026-12-07T18:12:00Z");

  it("says since when the person works, is at lunch, or when the day ended", () => {
    expect(bandLine(day([start], ["break_start", "end"]), now)).toBe("Trabajando desde las 9:02");
    expect(bandLine(day([start, lunch], ["break_end", "end"]), now)).toBe("En la comida desde las 14:00");
    expect(bandLine(day([start, lunch, back], ["break_start", "end"]), now)).toBe("Trabajando desde las 15:00");
    expect(bandLine(day([start, lunch, back, out], ["start"]), now)).toBe("Jornada terminada a las 18:04");
  });

  it("before the entry, says the day agreed, or that it is ready", () => {
    expect(bandLine(day([], ["start"]), now)).toBe("Su jornada: 8 h desde las 9:00");
    expect(bandLine(day([], ["start"], false), now)).toBe("Listo para su entrada");
    expect(bandLine(day([], []), now)).toBe("Hoy no tiene marcas por hacer");
  });
});

describe("durationLabel", () => {
  it.each([
    [0, "0 min"],
    [45, "45 min"],
    [60, "1 h"],
    [190, "3 h 10 min"],
    [480, "8 h"],
  ])("%d minutes read «%s»", (minutes, label) => {
    expect(durationLabel(minutes)).toBe(label);
  });
});

describe("greeting and date, in the center's time", () => {
  it.each([
    ["2026-12-07T15:00:00Z", "Buenos días, Ximena"],
    ["2026-12-07T18:00:00Z", "Buenas tardes, Ximena"],
    ["2026-12-08T01:00:00Z", "Buenas noches, Ximena"],
    ["2026-12-07T11:00:00Z", "Buenos días, Ximena"],
  ])("at %s says «%s»", (at, text) => {
    expect(greeting("Ximena", new Date(at), "America/Mexico_City")).toBe(text);
  });

  it("reads the day as «Lunes 7 de diciembre»", () => {
    expect(longDate(new Date("2026-12-07T15:00:00Z"), "America/Mexico_City")).toBe("Lunes 7 de diciembre");
    expect(longDate(new Date("2026-12-08T03:00:00Z"), "America/Mexico_City")).toBe("Lunes 7 de diciembre");
  });
});

describe("bandDate", () => {
  it("says the day short, on the band of Hoy, in the center's time", () => {
    expect(bandDate(new Date("2026-12-08T03:00:00Z"), "America/Mexico_City")).toBe("Lunes 7 dic");
  });
});

describe("fullDate", () => {
  it("says the day under the signature, in the center's zone", () => {
    expect(fullDate(new Date("2026-12-07T15:00:00Z"), "America/Mexico_City")).toBe("7 de diciembre de 2026");
    expect(fullDate(new Date("2027-01-01T03:00:00Z"), "America/Mexico_City")).toBe("31 de diciembre de 2026");
  });
});

describe("shortStamp", () => {
  it("says the day and the minute of a signature, short", () => {
    expect(shortStamp(new Date("2026-12-07T15:01:00Z"), "America/Mexico_City")).toBe("7 dic · 9:01");
    expect(shortStamp(new Date("2026-09-30T23:45:00Z"), "America/Mexico_City")).toBe("30 sep · 17:45");
  });
});

describe("stampParts", () => {
  it("gives the hour and the date of a stamp in the center's zone", () => {
    expect(stampParts(new Date("2026-12-09T14:58:00Z"), "America/Mexico_City")).toEqual({ time: "8:58", date: "9 dic 2026" });
    expect(stampParts(new Date("2026-12-10T05:30:00Z"), "America/Mexico_City")).toEqual({ time: "23:30", date: "9 dic 2026" });
  });
});

describe("offlineToday: «Hoy» of a copy read days ago", () => {
  it("is the phone's day in the company's time zone when the copy is older", () => {
    expect(offlineToday("2026-11-02", new Date("2026-11-05T18:00:00Z"), "America/Mexico_City")).toBe("2026-11-05");
  });

  it("counts the day where the company is, not in UTC: 11 p.m. in México is still that day", () => {
    expect(offlineToday("2026-11-02", new Date("2026-11-06T05:00:00Z"), "America/Mexico_City")).toBe("2026-11-05");
  });

  it("keeps the copy's day when the phone's clock is behind it", () => {
    expect(offlineToday("2026-11-05", new Date("2026-11-02T18:00:00Z"), "America/Mexico_City")).toBe("2026-11-05");
  });
});
