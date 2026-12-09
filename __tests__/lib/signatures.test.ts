import { ApiError, apiFetch } from "../../lib/api";
import {
  actaHow,
  actaTitle,
  actaLine,
  correctionLine,
  correctionTitle,
  documentSections,
  fetchActas,
  fetchCorrections,
  fetchSignedMarks,
  markHow,
  markSections,
  type Acta,
  type SignedCorrection,
  type SignedMark,
} from "../../lib/signatures";
import type { WorkerSession } from "../../types/worker";

jest.mock("../../lib/api", () => ({ ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"), apiFetch: jest.fn() }));

const SESSION: WorkerSession = { slug: "alba", name: "Ximena", token: "t-1" };

const ACTA: Acta = {
  id: "a-1",
  kind: "attendance.agreement",
  kindLabel: "Acuerdo de registro de jornada",
  title: "Acuerdo para marcar",
  folio: "ACT-2026-7F3K92QD",
  signedAt: "2026-12-07T15:01:00Z",
  method: "app_key",
  traced: true,
  verificationCode: "K7Q2-M9XD",
};

const MARK: SignedMark = { id: "m-1", type: "break_end", day: "2026-12-05", time: "15:02", at: "2026-12-05T21:02:00Z", method: "offline_qr", review: "verified" };

const CORRECTION: SignedCorrection = { id: "c-1", type: "end", day: "2026-11-30", status: "pending", requestedAt: "2026-12-07T20:00:00Z" };

beforeEach(() => {
  jest.mocked(apiFetch).mockReset();
});

describe("the lists of Mis firmas", () => {
  it("reads a page of actas", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ actas: [ACTA], nextPage: 2 });

    await expect(fetchActas(SESSION, 1)).resolves.toEqual({ items: [ACTA], nextPage: 2 });
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/signatures?page=1", { sessionToken: "t-1" });
  });

  it("reads a page of signed marks and of corrections", async () => {
    jest.mocked(apiFetch).mockResolvedValueOnce({ marks: [MARK], nextPage: null }).mockResolvedValueOnce({ corrections: [CORRECTION], nextPage: null });

    await expect(fetchSignedMarks(SESSION, 2)).resolves.toEqual({ items: [MARK], nextPage: null });
    await expect(fetchCorrections(SESSION, 1)).resolves.toEqual({ items: [CORRECTION], nextPage: null });
    expect(apiFetch).toHaveBeenNthCalledWith(1, "/companies/alba/marks/signed?page=2", { sessionToken: "t-1" });
    expect(apiFetch).toHaveBeenNthCalledWith(2, "/companies/alba/corrections?page=1", { sessionToken: "t-1" });
  });

  it("refuses a list it does not understand", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ actas: [{ id: 1 }], nextPage: null });

    await expect(fetchActas(SESSION, 1)).rejects.toEqual(new ApiError("invalid_response", 200));
  });
});

describe("the words of Mis firmas", () => {
  it("says of each acta what kind it is and its day, as the canvas lists them", () => {
    expect(actaLine({ ...ACTA, kind: "attendance.agreement" })).toEqual({ icon: "signature", line: "Acuerdo · 7 dic" });
    expect(actaLine({ ...ACTA, kind: "attendance.week" })).toEqual({ icon: "calendar", line: "Semana · firmada el 7 dic" });
    expect(actaLine({ ...ACTA, kind: "onboarding.contract" })).toEqual({ icon: "document", line: "Contrato · acuse del 7 dic" });
    expect(actaLine({ ...ACTA, kind: "disclosure.policy", kindLabel: "Política" })).toEqual({ icon: "document", line: "Política · 7 dic" });
  });

  it("says when a correction was asked", () => {
    expect(correctionLine(CORRECTION)).toBe("Corrección · pedida el 7 dic");
  });

  it("names the week of a week's answer as a person reads it, not as a date of the database", () => {
    const week = { ...ACTA, kind: "attendance.week" };

    expect(actaTitle({ ...week, title: "Confirmación de la semana del 2026-11-30" })).toBe("Confirmación de la semana del 30 nov al 6 dic");
    expect(actaTitle({ ...week, title: "Objeción de la semana del 2026-11-02" })).toBe("Objeción de la semana del 2 al 8 nov");
    expect(actaTitle(ACTA)).toBe("Acuerdo para marcar");
  });

  it("says how an acta was signed", () => {
    expect(actaHow(ACTA)).toBe("Trazo y su llave");
    expect(actaHow({ ...ACTA, traced: false })).toBe("Su llave");
    expect(actaHow({ ...ACTA, method: "worker_key", traced: false })).toBe("Su llave de acceso");
    expect(actaHow({ ...ACTA, method: "badge", traced: false })).toBe("Su gafete");
  });

  it("names a correction by the day it corrects", () => {
    expect(correctionTitle(CORRECTION)).toBe("Corrección del lunes 30");
  });

  it("says how a mark was taken and what RH decided of one without internet", () => {
    expect(markHow({ ...MARK, method: "qr_and_geofence", review: null })).toBe("Con el código del centro");
    expect(markHow({ ...MARK, method: "geofence", review: null })).toBe("Con su ubicación");
    expect(markHow(MARK)).toBe("Sin internet · Verificada");
    expect(markHow({ ...MARK, review: "incorrect" })).toBe("Sin internet · No coincidió");
    expect(markHow({ ...MARK, method: "offline_declared", review: null })).toBe("Sin internet · Por revisar");
  });

  it("puts actas and corrections together by month, the newest first", () => {
    const contract = { ...ACTA, id: "a-2", title: "Acuse de su contrato", signedAt: "2026-12-08T16:24:00Z" };
    const week = { ...ACTA, id: "a-3", signedAt: "2026-11-30T15:00:00Z" };

    expect(documentSections([contract, ACTA, week], [CORRECTION])).toEqual([
      { title: "Diciembre", items: [{ kind: "acta", acta: contract }, { kind: "correction", correction: CORRECTION }, { kind: "acta", acta: ACTA }] },
      { title: "Noviembre", items: [{ kind: "acta", acta: week }] },
    ]);
  });

  it("puts marks together by day, today first", () => {
    const today = { ...MARK, id: "m-2", type: "start" as const, day: "2026-12-08", time: "09:01", method: "qr", review: null };
    const old = { ...MARK, id: "m-3", day: "2026-11-28" };

    expect(markSections([today, MARK, old], "2026-12-08")).toEqual([
      { title: "Hoy, martes 8", items: [today] },
      { title: "Sábado 5", items: [MARK] },
      { title: "Sábado 28 de noviembre", items: [old] },
    ]);
  });
});
