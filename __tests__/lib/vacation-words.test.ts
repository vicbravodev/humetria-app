import type { LeavePreview, Vacations } from "../../lib/vacations";
import { availableDays, balanceNote, dayChips, sentWords, dateSpan, holidaysIn, previewWords, requestSubtitle, LEAVE_REFUSALS } from "../../lib/vacation-words";

const BASE: Vacations = {
  today: "2026-12-07",
  periods: [{ year: 2026, granted: 14, available: 9, enjoyBy: "2027-06-15", mayPrescribe: false }],
  advanced: 0,
  waiting: 0,
  requests: { data: [], page: 1, lastPage: 1, total: 0 },
  types: [],
  holidays: ["2026-12-25", "2027-01-01"],
};

describe("dateSpan", () => {
  it("says the month and the year once when the days share them", () => {
    expect(dateSpan("2026-12-22", "2026-12-24")).toBe("22 al 24 de diciembre de 2026");
    expect(dateSpan("2026-11-30", "2026-12-02")).toBe("30 de noviembre al 2 de diciembre de 2026");
    expect(dateSpan("2026-12-30", "2027-01-02")).toBe("30 de diciembre de 2026 al 2 de enero de 2027");
    expect(dateSpan("2026-08-15", "2026-08-15")).toBe("15 de agosto de 2026");
  });
});

describe("the balance", () => {
  it("adds the periods and says the one there is", () => {
    expect(availableDays(BASE)).toBe(9);
    expect(balanceNote(BASE)).toBe("Periodo 2026, de 14 días otorgados. Disfrútelos antes del 15 de junio de 2027.");
  });

  it("says the order of use with several periods; the days waiting go in the chips", () => {
    const two = { ...BASE, periods: [...BASE.periods, { year: 2027, granted: 16, available: 16, enjoyBy: "2028-06-15", mayPrescribe: false }], waiting: 3 };

    expect(availableDays(two)).toBe(25);
    expect(balanceNote(two)).toBe("Se usan primero los del periodo más antiguo.");
  });

  it("splits the days into free and waiting, one chip each", () => {
    expect(dayChips({ ...BASE, waiting: 3 })).toEqual({ total: 9, free: 6, waiting: 3, label: "9 días: 6 libres y 3 en espera" });
    expect(dayChips(BASE)).toEqual({ total: 9, free: 9, waiting: 0, label: "9 días libres" });
    expect(dayChips({ ...BASE, periods: [{ year: 2026, granted: 14, available: 1, enjoyBy: "2027-06-15", mayPrescribe: false }] }).label).toBe("1 día libre");
  });

  it("never counts more waiting than there are days", () => {
    expect(dayChips({ ...BASE, waiting: 12 })).toMatchObject({ total: 9, free: 0, waiting: 9 });
  });
});

describe("requestSubtitle", () => {
  it("names vacations or the leave, with the working days", () => {
    const request = { id: "r", type: null, startsOn: "2026-12-22", endsOn: "2026-12-24", workingDays: 3, status: "requested", statusLabel: "Pendiente", hadBalance: true, rejectionReason: null, canCancel: true };

    expect(requestSubtitle(request)).toBe("Vacaciones · 3 días");
    expect(requestSubtitle({ ...request, type: "Permiso con goce", workingDays: 1 })).toBe("Permiso con goce · 1 día");
  });
});

describe("previewWords", () => {
  const preview: LeavePreview = { workingDays: 3, hadBalance: true, shortBy: 0, continuousNotice: false };

  it("leaves out of what would be left the days already waiting for an answer, as Vacaciones counts them", () => {
    expect(previewWords(preview, { start: "2026-12-28", end: "2026-12-30" }, { ...BASE, waiting: 3 }).body).toBe("Le quedarían 3.");
  });

  it("says the working days, the holidays that do not count and what would be left", () => {
    expect(holidaysIn(BASE.holidays, "2026-12-22", "2026-12-26")).toEqual(["2026-12-25"]);
    expect(previewWords(preview, { start: "2026-12-22", end: "2026-12-26" }, BASE)).toEqual({
      title: "Son 3 días laborables",
      body: "El 25 de diciembre es festivo y no cuenta. Le quedarían 6.",
    });
  });

  it("says when the balance does not cover the days", () => {
    expect(previewWords({ ...preview, workingDays: 1, hadBalance: false, shortBy: 1 }, { start: "2026-12-28", end: "2026-12-28" }, { ...BASE, periods: [] })).toEqual({
      title: "Es 1 día laborable",
      body: "No tiene días disponibles para estas fechas. Puede enviar la solicitud; quien la apruebe lo verá.",
    });
  });

  it("never speaks of the balance for a leave", () => {
    expect(previewWords(preview, { start: "2026-12-22", end: "2026-12-24" }, BASE, "t-1")).toEqual({ title: "Son 3 días laborables", body: "" });
  });

  it("reminds of the twelve days in a row", () => {
    expect(previewWords({ ...preview, continuousNotice: true }, { start: "2026-12-22", end: "2026-12-24" }, BASE).body).toBe(
      "Le quedarían 6. La ley le da derecho a 12 días seguidos de vacaciones. Dividirlos es decisión suya.",
    );
  });
});

describe("LEAVE_REFUSALS", () => {
  it("says the portal's words", () => {
    expect(LEAVE_REFUSALS["in_the_past"]).toBe("La fecha de inicio ya pasó. Elija una fecha de hoy en adelante.");
    expect(LEAVE_REFUSALS["overlaps"]).toBe("Ya tiene una solicitud en esas fechas. Cancélela o elija otras fechas.");
  });
});

describe("sentWords", () => {
  const sent = { id: "r", type: null, startsOn: "2026-12-28", endsOn: "2026-12-31", workingDays: 4, status: "requested", statusLabel: "Pendiente", hadBalance: true, rejectionReason: null, canCancel: true };

  it("stamps the vacation days asked, and says what is left while they wait", () => {
    expect(sentWords(sent, { ...BASE, periods: [{ year: 2026, granted: 23, available: 23, enjoyBy: "2027-04-28", mayPrescribe: false }], waiting: 5 })).toEqual({
      time: "4 días",
      top: "VACACIONES · SOLICITADAS",
      bottom: "28 AL 31 DIC 2026",
      label: "Sello: vacaciones solicitadas, 4 días, del 28 al 31 de diciembre de 2026",
      body: "Le avisamos cuando responda. Mientras, esos 4 días cuentan como «en espera» y le quedan 14 libres.",
    });
  });

  it("says the free days as Vacaciones will show them, once the balance after sending has been read", () => {
    const before = { ...BASE, periods: [{ year: 2026, granted: 23, available: 23, enjoyBy: "2027-04-28", mayPrescribe: false }], waiting: 0 };
    const after = { ...before, waiting: 3 };

    expect(sentWords({ ...sent, workingDays: 3 }, before, after).body).toBe("Le avisamos cuando responda. Mientras, esos 3 días cuentan como «en espera» y le quedan 20 libres.");
  });

  it("stamps a leave by its name, without the balance", () => {
    const words = sentWords({ ...sent, type: "Permiso con goce", startsOn: "2026-12-30", endsOn: "2027-01-04", workingDays: 1 }, BASE);

    expect(words).toMatchObject({ time: "1 día", top: "PERMISO · SOLICITADO", bottom: "30 DIC AL 4 ENE 2027", body: "Le avisamos cuando responda." });
    expect(words.label).toBe("Sello: permiso con goce solicitado, 1 día, del 30 de diciembre de 2026 al 4 de enero de 2027");
  });

  it("says one day once", () => {
    expect(sentWords({ ...sent, startsOn: "2026-12-28", endsOn: "2026-12-28", workingDays: 1 }, BASE).bottom).toBe("28 DIC 2026");
  });
});
