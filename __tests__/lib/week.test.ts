import { ApiError, apiFetch } from "../../lib/api";
import { signWithPhone } from "../../lib/unlock";
import { answerWeek, dayLine, fetchWeek, openingWeek, rangeLabel, requestCorrection, type Week, type WeekDay, type WeekMark, type CorrectionChange } from "../../lib/week";
import type { NextMark } from "../../types/worker";

jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../lib/unlock", () => ({ signWithPhone: jest.fn(() => Promise.resolve("sig")) }));

const mockedFetch = jest.mocked(apiFetch);

function mark(id: string, type: NextMark, time: string): WeekMark {
  return { id, type, time, clock: null, nextDay: false, corrected: false, offline: false, review: null, reviewNote: null };
}

function day(date: string, marks: WeekMark[], extra: Partial<WeekDay> = {}): WeekDay {
  return { date, marks, workedMinutes: 480, scheduledMinutes: 480, restDay: false, missingEnd: false, absence: null, required: true, uncovered: false, ...extra };
}

const WEEK: Week = {
  week: { start: "2026-11-30", end: "2026-12-06" },
  status: "pending",
  answeredAt: null,
  disputeReason: null,
  resolution: null,
  digest: "d".repeat(64),
  blocked: null,
  days: [],
  requests: [],
  summary: { ordinaryMinutes: 2451, overtimeMinutes: 0 },
  mayConfirm: true,
  mayDispute: true,
  previous: "2026-11-23",
  next: null,
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("fetchWeek", () => {
  it("reads the week of a date, or the last one that ended", async () => {
    mockedFetch.mockResolvedValue({ name: "Ximena", ...WEEK });

    await expect(fetchWeek("alba", "s-1", "2026-12-02")).resolves.toMatchObject({ digest: WEEK.digest });
    expect(mockedFetch).toHaveBeenCalledWith("/companies/alba/week?start=2026-12-02", { sessionToken: "s-1" });

    await fetchWeek("alba", "s-1", null);
    expect(mockedFetch).toHaveBeenLastCalledWith("/companies/alba/week", { sessionToken: "s-1" });
  });

  it("refuses an answer without the shape of a week", async () => {
    mockedFetch.mockResolvedValue({ week: {} });

    await expect(fetchWeek("alba", "s-1", null)).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("answerWeek", () => {
  it("signs the acta of the answer with sign: after the finger or the face", async () => {
    mockedFetch.mockResolvedValueOnce({ pending: "p-1", challenge: "hash", challengeExpiresAt: "x" }).mockResolvedValueOnce({ week: { ...WEEK, status: "confirmed" } });

    await expect(answerWeek("alba", "s-1", WEEK, { answer: "confirm" })).resolves.toEqual({ kind: "answered", week: { ...WEEK, status: "confirmed" } });

    expect(mockedFetch).toHaveBeenNthCalledWith(1, "/companies/alba/week/2026-11-30/answer/challenge", {
      method: "POST",
      sessionToken: "s-1",
      body: { answer: "confirm", digest: WEEK.digest },
    });
    expect(signWithPhone).toHaveBeenCalledWith("Confirme que es usted para confirmar su semana", "hash", "sign:");
    expect(mockedFetch).toHaveBeenNthCalledWith(2, "/companies/alba/week/2026-11-30/answer", { method: "POST", sessionToken: "s-1", body: { pending: "p-1", signature: "sig" } });
  });

  it("sends the reason with a dispute", async () => {
    mockedFetch.mockResolvedValueOnce({ pending: "p-1", challenge: "hash" }).mockResolvedValueOnce({ week: { ...WEEK, status: "disputed" } });

    await answerWeek("alba", "s-1", WEEK, { answer: "dispute", reason: "El martes salí a las 19:00." });

    expect(mockedFetch).toHaveBeenNthCalledWith(1, expect.any(String), expect.objectContaining({ body: { answer: "dispute", digest: WEEK.digest, reason: "El martes salí a las 19:00." } }));
    expect(signWithPhone).toHaveBeenCalledWith("Confirme que es usted para enviar su respuesta", expect.any(String), "sign:");
  });

  it("asks for nothing when the week was already confirmed", async () => {
    mockedFetch.mockResolvedValueOnce({ week: { ...WEEK, status: "confirmed" } });

    await expect(answerWeek("alba", "s-1", WEEK, { answer: "confirm" })).resolves.toEqual({ kind: "answered", week: { ...WEEK, status: "confirmed" } });
    expect(signWithPhone).not.toHaveBeenCalled();
  });

  it("gives the week as it is now when it changed while the person read it", async () => {
    const now = { ...WEEK, digest: "e".repeat(64) };
    mockedFetch.mockRejectedValueOnce(new ApiError("week_rejected", 422, { code: "week_rejected", reason: "week_changed", week: now }));

    await expect(answerWeek("alba", "s-1", WEEK, { answer: "confirm" })).resolves.toEqual({ kind: "refused", reason: "week_changed", week: now });
  });

  it("says why it was refused when the server gives no week", async () => {
    mockedFetch.mockRejectedValueOnce(new ApiError("week_rejected", 422, { code: "week_rejected", reason: "day_open" }));

    await expect(answerWeek("alba", "s-1", WEEK, { answer: "confirm" })).resolves.toEqual({ kind: "refused", reason: "day_open", week: null });
  });

  it("passes on any other failure", async () => {
    mockedFetch.mockRejectedValueOnce(new ApiError("network_error", 0));

    await expect(answerWeek("alba", "s-1", WEEK, { answer: "confirm" })).rejects.toMatchObject({ code: "network_error" });
  });
});

describe("requestCorrection", () => {
  it("signs a fresh challenge with correction: and sends the changes with the reason", async () => {
    mockedFetch.mockResolvedValueOnce({ challenge: "c-1", challengeExpiresAt: "x" }).mockResolvedValueOnce({ week: WEEK });
    const changes: CorrectionChange[] = [{ markId: "m-1", type: "start", proposedAt: "2026-12-01 09:00" }];

    await expect(requestCorrection("alba", "s-1", { changes, reason: "El lector no respondía.", start: "2026-11-30" })).resolves.toEqual({ kind: "sent", week: WEEK });

    expect(mockedFetch).toHaveBeenNthCalledWith(1, "/companies/alba/corrections/challenge", { method: "POST", sessionToken: "s-1" });
    expect(signWithPhone).toHaveBeenCalledWith("Confirme que es usted para pedir la corrección", "c-1", "correction:");
    expect(mockedFetch).toHaveBeenNthCalledWith(2, "/companies/alba/corrections", {
      method: "POST",
      sessionToken: "s-1",
      body: { challenge: "c-1", signature: "sig", changes, reason: "El lector no respondía.", start: "2026-11-30" },
    });
  });

  it("says why RH's rules refused it", async () => {
    mockedFetch.mockResolvedValueOnce({ challenge: "c-1" }).mockRejectedValueOnce(new ApiError("correction_rejected", 422, { code: "correction_rejected", reason: "too_old" }));

    await expect(requestCorrection("alba", "s-1", { changes: [], reason: "Olvidé marcar.", start: "2026-11-30" })).resolves.toEqual({ kind: "refused", reason: "too_old" });
  });
});

describe("words of the week", () => {
  it("reads the range as «30 nov a 6 dic»", () => {
    expect(rangeLabel(WEEK.week)).toBe("30 nov a 6 dic");
    expect(rangeLabel({ start: "2026-11-02", end: "2026-11-08" })).toBe("2 a 8 nov");
  });

  it.each([
    [day("2026-12-01", [mark("a", "start", "09:14"), mark("b", "end", "18:00")]), "9:14 a 18:00"],
    [day("2026-12-01", [mark("a", "start", "09:00")], { missingEnd: true }), "Falta la salida"],
    [day("2026-12-01", [mark("a", "start", "09:00")]), "Desde las 9:00"],
    [day("2026-12-05", [], { restDay: true, required: false }), "Descanso"],
    [day("2026-12-25", [], { holiday: true, required: false }), "Festivo"],
    [day("2026-12-26", [], { holiday: true, restDay: true, required: false }), "Festivo"],
    [day("2026-12-25", [], { holiday: true, absence: "vacation", required: false }), "Festivo"],
    [day("2026-12-25", [mark("a", "start", "09:00"), mark("b", "end", "13:00")], { holiday: true }), "9:00 a 13:00"],
    [day("2026-12-02", [], { absence: "vacation" }), "Vacaciones"],
    [day("2026-12-02", [], { absence: "leave" }), "Permiso"],
    [day("2026-12-02", [], { uncovered: true }), "Sin marcas"],
    [day("2026-12-02", [], { required: false }), "—"],
  ])("a day reads «%#»", (value, line) => {
    expect(dayLine(value)).toBe(line);
  });
});

describe("openingWeek", () => {
  const empty: Week = { ...WEEK, days: [day("2026-11-30", [])], mayConfirm: false, mayDispute: false, next: "2026-12-07" };

  it("moves on to this week when the one that ended has nothing to see or answer", () => {
    expect(openingWeek(empty)).toBe("2026-12-07");
  });

  it("moves on even when the empty week asks to be confirmed: there is nothing in it to agree with", () => {
    expect(openingWeek({ ...empty, mayConfirm: true, mayDispute: true })).toBe("2026-12-07");
  });

  it("stays on the week that ended when it has marks", () => {
    expect(openingWeek({ ...empty, days: [day("2026-11-30", [mark("m1", "start", "09:00")])], mayConfirm: true })).toBeNull();
  });

  it("stays where it is when there is no newer week", () => {
    expect(openingWeek({ ...empty, next: null })).toBeNull();
  });
});
