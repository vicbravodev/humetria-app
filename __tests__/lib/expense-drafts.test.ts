import { API_BASE, ApiError, apiFetch, apiUpload } from "../../lib/api";
import {
  attachPendingReceipt,
  deletePending,
  movePending,
  pendingFileUri,
  readInvoice,
  sendReimbursement,
  updatePending,
} from "../../lib/expense-drafts";
import type { PickedReceipt } from "../../lib/expenses";
import { confirmLocally, withFreshProof } from "../../lib/proof";
import { DRAFTS } from "../support/expenses";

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
const DRAFT_ID = "0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f";
const ADVANCE_ID = "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const XML: PickedReceipt = { uri: "file:///docs/factura.xml", name: "factura.xml", kind: "xml", size: 500, pixels: null, mimeType: null };
const PDF: PickedReceipt = { uri: "file:///docs/factura.pdf", name: "factura.pdf", kind: "pdf", size: 900, pixels: null, mimeType: "application/pdf" };
const REFUSED = (fields: Record<string, unknown>, code = "expense_refused") => new ApiError(code, 422, { code, fields });
const LINE = {
  id: DRAFT_ID, phase: "actual", status: "pending", rejectionReason: null, category: "Hospedaje", amount: "3000.00", accepted: null, exceedsPolicy: false,
  spentOn: "2026-10-30", description: null, overrunReason: null, receipts: ["xml"], deductible: true, paidWith: "own", sat: null, invoiceTotal: null, invoice: null,
};

const fetchSpy = jest.spyOn(global, "fetch");

beforeEach(() => {
  jest.clearAllMocks();
  fetchSpy.mockImplementation(() => Promise.resolve(new Response(new Blob(["file"]))));
});

/** What the form that `apiUpload` was handed holds, with each file as «<file name>». */
async function sentForm(): Promise<Record<string, string>> {
  const build = jest.mocked(apiUpload).mock.calls.at(-1)?.[1];
  if (build === undefined) throw new Error("nothing was uploaded");
  const form = await build();
  return Object.fromEntries([...form.entries()].map(([key, value]) => [key, typeof value === "string" ? value : `<${value instanceof File ? value.name : "file"}>`]));
}

describe("readInvoice", () => {
  it("sends the XML alone, with the session, and reads what the invoice says", async () => {
    const read = { issuer: "HOTEL DE PRUEBA", issuedOn: "2026-11-20", total: "10403.20", categoryId: "c-hotel", forCompany: true };
    jest.mocked(apiUpload).mockResolvedValue(read);

    await expect(readInvoice(SESSION, XML)).resolves.toEqual({ kind: "read", invoice: read });

    expect(apiUpload).toHaveBeenCalledWith("/companies/alba/expenses/invoices/read", expect.any(Function), "s-1");
    expect(await sentForm()).toEqual({ invoice: "<factura.xml>" });
    expect(confirmLocally).not.toHaveBeenCalled();
  });

  it("says why the invoice cannot go", async () => {
    jest.mocked(apiUpload).mockRejectedValue(REFUSED({ invoice: "La factura no está a nombre de la empresa." }));

    await expect(readInvoice(SESSION, XML)).resolves.toEqual({ kind: "refused", fields: { invoice: "La factura no está a nombre de la empresa." } });
  });

  it("refuses an answer that is not what the contract says", async () => {
    jest.mocked(apiUpload).mockResolvedValue({ issuer: "HOTEL", total: 10403.2 });

    await expect(readInvoice(SESSION, XML)).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("updatePending", () => {
  it("sends only what changed, as JSON, the amount as the server reads it, and a blank text to take it off", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ pending: DRAFTS[0] });

    await expect(updatePending(SESSION, DRAFT_ID, { amount: "2,800.5", description: "", overrunReason: " " })).resolves.toEqual({ kind: "saved", pending: DRAFTS[0] });

    expect(apiFetch).toHaveBeenCalledWith(`/companies/alba/expenses/pending/${DRAFT_ID}`, {
      method: "POST",
      sessionToken: "s-1",
      body: { amount: "2800.50", description: "", overrun_reason: "" },
    });
  });

  it("names the category and the day as the server does", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ pending: DRAFTS[0] });

    await updatePending(SESSION, DRAFT_ID, { categoryId: "c-food", spentOn: "2026-10-31", description: " Taxi " });

    expect(apiFetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ body: { category_id: "c-food", spent_on: "2026-10-31", description: "Taxi" } }));
  });

  it("says what was refused by field, and when Gastos is off in the center", async () => {
    jest.mocked(apiFetch).mockRejectedValueOnce(REFUSED({ spent_on: "El día del gasto no puede ser después de hoy." }));
    await expect(updatePending(SESSION, DRAFT_ID, { spentOn: "2026-12-31" })).resolves.toEqual({ kind: "refused", fields: { spent_on: "El día del gasto no puede ser después de hoy." } });

    const frozen = "Gastos está apagado en su centro. Sus gastos se guardan sin cambios hasta que lo vuelvan a prender.";
    jest.mocked(apiFetch).mockRejectedValueOnce(REFUSED({ request: frozen }, "center_disabled"));
    await expect(updatePending(SESSION, DRAFT_ID, { spentOn: "2026-10-31" })).resolves.toEqual({ kind: "refused", fields: { request: frozen } });
  });

  it("lets any other failure through", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("not_found", 404));

    await expect(updatePending(SESSION, DRAFT_ID, { spentOn: "2026-10-31" })).rejects.toMatchObject({ status: 404 });
  });
});

describe("attachPendingReceipt", () => {
  it("asks for the face on the phone, then sends the files with the session alone", async () => {
    jest.mocked(apiUpload).mockResolvedValue({ pending: DRAFTS[0] });

    await expect(attachPendingReceipt(SESSION, DRAFT_ID, { invoice: XML, receipt: PDF })).resolves.toEqual({ kind: "saved", pending: DRAFTS[0] });

    expect(confirmLocally).toHaveBeenCalledWith("Confirme que es usted para guardar el comprobante");
    expect(withFreshProof).not.toHaveBeenCalled();
    expect(apiUpload).toHaveBeenCalledWith(`/companies/alba/expenses/pending/${DRAFT_ID}/receipt`, expect.any(Function), "s-1");
    expect(await sentForm()).toEqual({ invoice: "<factura.xml>", receipt: "<factura.pdf>" });
  });

  it("asks nothing of the server when the person cancels", async () => {
    jest.mocked(confirmLocally).mockResolvedValueOnce(false);

    await expect(attachPendingReceipt(SESSION, DRAFT_ID, { invoice: null, receipt: PDF })).rejects.toMatchObject({ code: "cancelled" });

    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("says an invoice that does not reach the amount on the amount", async () => {
    jest.mocked(apiUpload).mockRejectedValue(REFUSED({ amount: "El monto de este gasto pasa del total de la factura." }));

    await expect(attachPendingReceipt(SESSION, DRAFT_ID, { invoice: XML, receipt: null })).resolves.toEqual({ kind: "refused", fields: { amount: "El monto de este gasto pasa del total de la factura." } });
  });
});

describe("deletePending", () => {
  it("drops the expense with the session alone", async () => {
    jest.mocked(apiFetch).mockResolvedValue(null);

    await expect(deletePending(SESSION, DRAFT_ID)).resolves.toEqual({ kind: "deleted" });

    expect(apiFetch).toHaveBeenCalledWith(`/companies/alba/expenses/pending/${DRAFT_ID}/delete`, { method: "POST", sessionToken: "s-1" });
    expect(confirmLocally).not.toHaveBeenCalled();
    expect(withFreshProof).not.toHaveBeenCalled();
  });
});

describe("pendingFileUri", () => {
  it("opens the photo or the PDF with the session, never the XML", () => {
    expect(pendingFileUri(SESSION, DRAFT_ID, "photo")).toEqual({
      uri: `${API_BASE}/companies/alba/expenses/pending/${DRAFT_ID}/file?kind=photo`,
      headers: { Authorization: "Bearer s-1" },
    });
    expect(pendingFileUri(SESSION, DRAFT_ID, "pdf").uri).toBe(`${API_BASE}/companies/alba/expenses/pending/${DRAFT_ID}/file?kind=pdf`);
  });
});

describe("movePending", () => {
  it("moves it to the advance after the face, with how it was paid only when the person said it", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ line: LINE });

    await expect(movePending(SESSION, DRAFT_ID, { requestId: ADVANCE_ID }, RENEWED)).resolves.toEqual({ kind: "moved", line: LINE });

    expect(withFreshProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED, "Confirme que es usted para pasarlo al anticipo");
    expect(apiFetch).toHaveBeenCalledWith(`/companies/alba/expenses/pending/${DRAFT_ID}/move`, { method: "POST", sessionToken: "s-1-fresh", body: { request_id: ADVANCE_ID } });

    await movePending(SESSION, DRAFT_ID, { requestId: ADVANCE_ID, paidWith: "company_card", overrunReason: " Era de noche " }, RENEWED);

    expect(apiFetch).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ body: { request_id: ADVANCE_ID, paid_with: "company_card", overrun_reason: "Era de noche" } }));
  });

  it("says when the advance no longer takes expenses", async () => {
    jest.mocked(apiFetch).mockRejectedValue(REFUSED({ request_id: "Este anticipo ya no admite gastos: ya se envió a revisión." }));

    await expect(movePending(SESSION, DRAFT_ID, { requestId: ADVANCE_ID }, RENEWED)).resolves.toEqual({
      kind: "refused",
      fields: { request_id: "Este anticipo ya no admite gastos: ya se envió a revisión." },
    });
  });

  it("refuses an answer without its line", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ line: null });

    await expect(movePending(SESSION, DRAFT_ID, { requestId: ADVANCE_ID }, RENEWED)).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("sendReimbursement", () => {
  const IDS = DRAFTS.map((draft) => draft.id);

  it("asks for it after the face, with the expenses by id, no project and why each one went past the policy", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ id: "r-9" });

    await expect(sendReimbursement(SESSION, { pendingIds: IDS, reason: " Visita a Monterrey ", overrunReasons: { [IDS[1] ?? ""]: "Era de noche", [IDS[0] ?? ""]: " " } }, RENEWED)).resolves.toEqual({ kind: "sent", id: "r-9" });

    expect(withFreshProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED, "Confirme que es usted para pedir el reembolso");
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/expenses/requests", {
      method: "POST",
      sessionToken: "s-1-fresh",
      body: { pending_ids: IDS, reason: "Visita a Monterrey", project_id: null, overrun_reasons: { [IDS[1] ?? ""]: "Era de noche" } },
    });
  });

  it("says what is missing of each expense by its id, all at once", async () => {
    const fields = {
      [`pending.${IDS[0] ?? ""}.receipt`]: "Este gasto aún no tiene comprobante. Agréguelo para pedirlo.",
      reason: "El campo motivo debe tener al menos 5 caracteres.",
    };
    jest.mocked(apiFetch).mockRejectedValue(REFUSED(fields));

    await expect(sendReimbursement(SESSION, { pendingIds: IDS, reason: "Viaj", overrunReasons: {} }, RENEWED)).resolves.toEqual({ kind: "refused", fields });
  });

  it.each([
    ["pending_ids", "Uno de los gastos ya no está en sus gastos por enviar. Recargue la lista."],
    ["pending_ids.1", "Uno de los gastos ya no está en sus gastos por enviar. Recargue la lista."],
  ])("says the list is old when one of the expenses is gone (%s), so the screen reads it again", async (field, message) => {
    jest.mocked(apiFetch).mockRejectedValue(REFUSED({ [field]: message }));

    await expect(sendReimbursement(SESSION, { pendingIds: IDS, reason: "Visita a Monterrey", overrunReasons: {} }, RENEWED)).resolves.toEqual({ kind: "gone" });
  });

  it("keeps any other refusal of the list as a refusal", async () => {
    jest.mocked(apiFetch).mockRejectedValue(REFUSED({ pending_ids: "Una solicitud lleva a lo más 20 gastos." }));

    await expect(sendReimbursement(SESSION, { pendingIds: IDS, reason: "Visita a Monterrey", overrunReasons: {} }, RENEWED)).resolves.toEqual({
      kind: "refused",
      fields: { pending_ids: "Una solicitud lleva a lo más 20 gastos." },
    });
  });

  it("lets a failure without answer through: it may have gone", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));

    await expect(sendReimbursement(SESSION, { pendingIds: IDS, reason: "Visita a Monterrey", overrunReasons: {} }, RENEWED)).rejects.toMatchObject({ code: "network_error" });
  });
});
