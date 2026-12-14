import { API_BASE, ApiError, apiFetch, apiUpload } from "../../lib/api";
import { askAdvance, lineFileUri, nothingSpent, removeLine, replaceLineReceipt, submitProof } from "../../lib/expense-advances";
import type { PickedReceipt } from "../../lib/expenses";
import { confirmLocally, withFreshProof } from "../../lib/proof";

jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
  apiUpload: jest.fn(),
}));
jest.mock("../../lib/proof", () => ({
  withFreshProof: jest.fn((session: { token: string }, run: (token: string) => Promise<unknown>) => run(`${session.token}-fresh`)),
  confirmLocally: jest.fn(() => Promise.resolve(true)),
}));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };
const RENEWED = jest.fn(() => Promise.resolve());
const ADVANCE_ID = "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const LINE_ID = "0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f";
const PHOTO: PickedReceipt = { uri: "file:///docs/ticket.jpg", name: "ticket.jpg", kind: "photo", size: 900, pixels: null, mimeType: "image/jpeg" };
const REFUSED = (fields: Record<string, unknown>) => new ApiError("expense_refused", 422, { code: "expense_refused", fields });
const LINE = {
  id: LINE_ID, phase: "actual", status: "pending", rejectionReason: null, category: "Alimentos", amount: "350.00", accepted: null, exceedsPolicy: false,
  spentOn: "2026-10-29", description: null, overrunReason: null, receipts: ["photo"], deductible: false, paidWith: "own", sat: null, invoiceTotal: null, invoice: null,
};

const fetchSpy = jest.spyOn(global, "fetch");

beforeEach(() => {
  jest.clearAllMocks();
  fetchSpy.mockImplementation(() => Promise.resolve(new Response(new Blob(["file"]))));
});

describe("askAdvance", () => {
  const ASK = {
    reason: " Visita a la planta de Monterrey ",
    projectId: "p-1",
    startsOn: "2026-12-14",
    endsOn: "2026-12-16",
    lines: [
      { categoryId: "c-hotel", amount: "3,000", overrunReason: " Solo había ese hotel " },
      { categoryId: "c-food", amount: "1200.5", overrunReason: "" },
    ],
  };

  it("asks for it after the face, with the portal's fields and each concept", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ id: ADVANCE_ID });

    await expect(askAdvance(SESSION, ASK, RENEWED)).resolves.toEqual({ kind: "asked", id: ADVANCE_ID });

    expect(withFreshProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED, "Confirme que es usted para pedir el anticipo");
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/expenses/advances", {
      method: "POST",
      sessionToken: "s-1-fresh",
      body: {
        reason: "Visita a la planta de Monterrey",
        project_id: "p-1",
        starts_on: "2026-12-14",
        ends_on: "2026-12-16",
        lines: [
          { category_id: "c-hotel", amount: "3000.00", overrun_reason: "Solo había ese hotel" },
          { category_id: "c-food", amount: "1200.50" },
        ],
      },
    });
  });

  it("says what is wrong by the index of each concept, and an advance still open on the request", async () => {
    const fields = {
      "lines.1.overrun_reason": "Este concepto pasa de lo que permite su política. Cuéntenos por qué se pasó.",
      request: "Tiene un anticipo abierto: en aprobación, sin comprobar o por devolver. Resuélvalo antes de pedir otro.",
    };
    jest.mocked(apiFetch).mockRejectedValue(REFUSED(fields));

    await expect(askAdvance(SESSION, { ...ASK, projectId: null }, RENEWED)).resolves.toEqual({ kind: "refused", fields });
    expect(jest.mocked(apiFetch).mock.calls.at(-1)?.[1]?.body).toMatchObject({ project_id: null });
  });
});

describe("replaceLineReceipt", () => {
  it("sends the new receipt after the face, with why it went past the policy when there is one", async () => {
    jest.mocked(apiUpload).mockResolvedValue({ line: LINE });

    await expect(replaceLineReceipt(SESSION, ADVANCE_ID, LINE_ID, { invoice: null, receipt: PHOTO, overrunReason: "Era de noche" }, RENEWED)).resolves.toEqual({ kind: "saved", line: LINE });

    expect(withFreshProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED, "Confirme que es usted para cambiar el comprobante");
    expect(apiUpload).toHaveBeenCalledWith(`/companies/alba/expenses/requests/${ADVANCE_ID}/lines/${LINE_ID}/receipt`, expect.any(Function), "s-1-fresh");
    const build = jest.mocked(apiUpload).mock.calls.at(-1)?.[1];
    const form = await build?.();
    expect(form?.get("overrun_reason")).toBe("Era de noche");
    expect(form?.has("receipt")).toBe(true);
    expect(form?.has("invoice")).toBe(false);
    expect(confirmLocally).not.toHaveBeenCalled();
  });

  it("says why it cannot be changed", async () => {
    jest.mocked(apiUpload).mockRejectedValue(REFUSED({ request: "Esta solicitud ya no admite cambios." }));

    await expect(replaceLineReceipt(SESSION, ADVANCE_ID, LINE_ID, { invoice: null, receipt: PHOTO }, RENEWED)).resolves.toEqual({ kind: "refused", fields: { request: "Esta solicitud ya no admite cambios." } });
  });
});

describe("removeLine", () => {
  it("takes the line off after the face", async () => {
    jest.mocked(apiFetch).mockResolvedValue(null);

    await expect(removeLine(SESSION, ADVANCE_ID, LINE_ID, RENEWED)).resolves.toEqual({ kind: "removed" });

    expect(withFreshProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED, "Confirme que es usted para quitar el gasto");
    expect(apiFetch).toHaveBeenCalledWith(`/companies/alba/expenses/requests/${ADVANCE_ID}/lines/${LINE_ID}/remove`, { method: "POST", sessionToken: "s-1-fresh" });
  });

  it("says when it is the only one", async () => {
    jest.mocked(apiFetch).mockRejectedValue(REFUSED({ request: "Es el único gasto. Si ya no aplica, cancele la solicitud." }));

    await expect(removeLine(SESSION, ADVANCE_ID, LINE_ID, RENEWED)).resolves.toEqual({ kind: "refused", fields: { request: "Es el único gasto. Si ya no aplica, cancele la solicitud." } });
  });
});

describe("lineFileUri", () => {
  it("opens a file of a line with the session", () => {
    expect(lineFileUri(SESSION, ADVANCE_ID, LINE_ID, "xml")).toEqual({
      uri: `${API_BASE}/companies/alba/expenses/requests/${ADVANCE_ID}/lines/${LINE_ID}/file?kind=xml`,
      headers: { Authorization: "Bearer s-1" },
    });
  });
});

describe("submitProof", () => {
  it("sends the proof after the face, with why each line went past the policy, by its id", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ id: ADVANCE_ID });

    await expect(submitProof(SESSION, ADVANCE_ID, { [LINE_ID]: " Era de noche ", other: " " }, RENEWED)).resolves.toEqual({ kind: "sent", id: ADVANCE_ID });

    expect(withFreshProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED, "Confirme que es usted para enviar la comprobación");
    expect(apiFetch).toHaveBeenCalledWith(`/companies/alba/expenses/requests/${ADVANCE_ID}/proof`, {
      method: "POST",
      sessionToken: "s-1-fresh",
      body: { overrun_reasons: { [LINE_ID]: "Era de noche" } },
    });
  });

  it("says what is missing of each line by its id, all at once", async () => {
    const fields = { [`lines.${LINE_ID}.receipt`]: "Este gasto aún no tiene comprobante. Agréguelo para enviar la comprobación." };
    jest.mocked(apiFetch).mockRejectedValue(REFUSED(fields));

    await expect(submitProof(SESSION, ADVANCE_ID, {}, RENEWED)).resolves.toEqual({ kind: "refused", fields });
  });
});

describe("nothingSpent", () => {
  it("says nothing was spent after the face", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ id: ADVANCE_ID });

    await expect(nothingSpent(SESSION, ADVANCE_ID, RENEWED)).resolves.toEqual({ kind: "sent", id: ADVANCE_ID });

    expect(withFreshProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED, "Confirme que es usted para decir que no gastó nada");
    expect(apiFetch).toHaveBeenCalledWith(`/companies/alba/expenses/requests/${ADVANCE_ID}/nothing-spent`, { method: "POST", sessionToken: "s-1-fresh" });
  });

  it("says when something was added already", async () => {
    jest.mocked(apiFetch).mockRejectedValue(REFUSED({ request: "Ya agregó gastos. Quítelos o envíe la comprobación." }));

    await expect(nothingSpent(SESSION, ADVANCE_ID, RENEWED)).resolves.toEqual({ kind: "refused", fields: { request: "Ya agregó gastos. Quítelos o envíe la comprobación." } });
  });

  it("refuses an answer without the request's id", async () => {
    jest.mocked(apiFetch).mockResolvedValue({});

    await expect(nothingSpent(SESSION, ADVANCE_ID, RENEWED)).rejects.toMatchObject({ code: "invalid_response" });
  });
});
