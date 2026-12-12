import { ApiError, apiFetch, apiUpload } from "../../lib/api";
import { cancelExpense, fetchExpenseRequest, fetchExpenses, reimbursementForm, submitReimbursement, type ReimbursementDraft } from "../../lib/expenses";
import { withFreshProof, withProof } from "../../lib/proof";
import { ADVANCE_DETAIL, DETAIL, EXPENSES, OPEN_ADVANCE } from "../support/expenses";

jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
  apiUpload: jest.fn(),
}));
jest.mock("../../lib/proof", () => ({
  withProof: jest.fn((session: { token: string }, run: (token: string) => Promise<unknown>) => run(session.token)),
  withFreshProof: jest.fn((session: { token: string }, run: (token: string) => Promise<unknown>) => run(session.token)),
}));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };
const RENEWED = jest.fn(() => Promise.resolve());

const DRAFT: ReimbursementDraft = {
  reason: "Visita a la planta de Monterrey",
  projectId: "p-1",
  lines: [
    {
      key: "a", categoryId: "c-hotel", amount: "3,000.00", spentOn: "2026-10-28", description: "Dos noches", overrunReason: "No había otro hotel cerca",
      receipt: { uri: "file:///cache/factura.pdf", name: "factura.pdf", kind: "pdf", size: 1000, pixels: null, mimeType: "application/pdf" },
      invoice: { uri: "file:///cache/factura.XML", name: "factura.XML", kind: "xml", size: 500, pixels: null, mimeType: null },
    },
    {
      key: "b", categoryId: "c-food", amount: "350", spentOn: "2026-10-29", description: " ", overrunReason: "",
      receipt: { uri: "file:///cache/ticket.jpg", name: "ticket.jpg", kind: "photo", size: null, pixels: null, mimeType: "image/jpeg" },
      invoice: null,
    },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("fetchExpenses", () => {
  it("reads one page of the person's requests and what they need to ask for one", async () => {
    jest.mocked(apiFetch).mockResolvedValue(EXPENSES);

    await expect(fetchExpenses("alba", "s-1", 2)).resolves.toEqual(EXPENSES);
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/expenses?page=2", { sessionToken: "s-1" });
  });

  it("reads what waits to be asked for, the advances being proven and whether Gastos is frozen", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ ...EXPENSES, frozen: true, canAsk: false, canAskAdvance: false, openAdvances: [OPEN_ADVANCE] });

    const read = await fetchExpenses("alba", "s-1", 1);

    expect(read.frozen).toBe(true);
    expect(read.pending.data.map((draft) => draft.receipt)).toEqual(["xml", null]);
    expect(read.pending.missingReceipts).toBe(1);
    expect(read.openAdvances[0]?.left).toBe("3500.00");
    expect(read.limits.maxPending).toBe(50);
    expect(read.proofBusinessDays).toBe(10);
  });

  it.each([
    ["its limits", { ...EXPENSES, limits: null }],
    ["the most it keeps to ask for later", { ...EXPENSES, limits: { ...EXPENSES.limits, maxPending: "50" } }],
    ["whether it is frozen", { ...EXPENSES, frozen: undefined }],
    ["whether it can ask for an advance", { ...EXPENSES, canAskAdvance: null }],
    ["what waits to be asked for", { ...EXPENSES, pending: { data: [], total: 0, missingReceipts: 0 } }],
    ["an expense kept as the contract says it", { ...EXPENSES, pending: { ...EXPENSES.pending, data: [{ ...EXPENSES.pending.data[0], receipt: "jpg" }] } }],
    ["an expense's amount as text", { ...EXPENSES, pending: { ...EXPENSES.pending, data: [{ ...EXPENSES.pending.data[0], amount: 3000 }] } }],
    ["its advances being proven", { ...EXPENSES, openAdvances: [{ id: "a-1", reason: "Viaje", released: "5000.00" }] }],
    ["the business days to prove an advance", { ...EXPENSES, proofBusinessDays: "10" }],
    ["its requests", { ...EXPENSES, requests: { data: null } }],
    ["caps by category", { ...EXPENSES, caps: { "c-hotel": 2500 } }],
  ])("refuses an answer without %s", async (_what, answer) => {
    jest.mocked(apiFetch).mockResolvedValue(answer);

    await expect(fetchExpenses("alba", "s-1", 1)).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("fetchExpenseRequest", () => {
  it("reads one request with its lines", async () => {
    jest.mocked(apiFetch).mockResolvedValue(DETAIL);

    await expect(fetchExpenseRequest("alba", "s-1", "r-1")).resolves.toEqual(DETAIL);
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/expenses/requests/r-1", { sessionToken: "s-1" });
  });

  it("reads an advance being proven with its money, what was proven and what is left", async () => {
    jest.mocked(apiFetch).mockResolvedValue(ADVANCE_DETAIL);

    await expect(fetchExpenseRequest("alba", "s-1", ADVANCE_DETAIL.request.id)).resolves.toEqual(ADVANCE_DETAIL);
  });

  it.each([
    ["its lines", { ...DETAIL, lines: null }],
    ["its balance", { ...DETAIL, balance: undefined }],
    ["a balance as the contract says it", { ...ADVANCE_DETAIL, balance: { ...ADVANCE_DETAIL.balance, outcome: "refund" } }],
    ["how many receipts are missing", { ...DETAIL, missingReceipts: null }],
    ["whether it can say nothing was spent", { ...DETAIL, canDeclareNothing: undefined }],
    ["its day", { ...DETAIL, today: null }],
    ["its categories", { ...DETAIL, categories: null }],
    ["its caps", { ...DETAIL, caps: [] }],
  ])("refuses an answer without %s", async (_what, answer) => {
    jest.mocked(apiFetch).mockResolvedValue(answer);

    await expect(fetchExpenseRequest("alba", "s-1", "r-1")).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("reimbursementForm", () => {
  const fetchSpy = jest.spyOn(global, "fetch");

  afterEach(() => {
    fetchSpy.mockReset();
  });

  it("names every field as the portal does, each file beside its line, and nothing else inside a line", async () => {
    fetchSpy.mockImplementation(() => Promise.resolve(new Response(new Blob(["file"]))));

    const form = await reimbursementForm(DRAFT);

    const sent = Object.fromEntries([...form.entries()].map(([key, value]) => [key, typeof value === "string" ? value : "<file>"]));
    expect(sent).toEqual({
      reason: "Visita a la planta de Monterrey",
      project_id: "p-1",
      starts_on: "2026-10-28",
      ends_on: "2026-10-29",
      "lines[0][category_id]": "c-hotel",
      "lines[0][amount]": "3000.00",
      "lines[0][spent_on]": "2026-10-28",
      "lines[0][description]": "Dos noches",
      "lines[0][overrun_reason]": "No había otro hotel cerca",
      invoice_0: "<file>",
      receipt_0: "<file>",
      "lines[1][category_id]": "c-food",
      "lines[1][amount]": "350.00",
      "lines[1][spent_on]": "2026-10-29",
      receipt_1: "<file>",
    });
    expect(fetchSpy.mock.calls.map(([uri]) => uri)).toEqual(["file:///cache/factura.XML", "file:///cache/factura.pdf", "file:///cache/ticket.jpg"]);
  });

  it("sends no project when there is none, and a line with an invoice may leave its category to the invoice", async () => {
    fetchSpy.mockImplementation(() => Promise.resolve(new Response(new Blob(["file"]))));
    const [first] = DRAFT.lines;
    if (first === undefined) throw new Error("no line");

    const form = await reimbursementForm({ ...DRAFT, projectId: null, lines: [{ ...first, categoryId: null, receipt: null }] });

    expect(form.has("project_id")).toBe(false);
    expect(form.has("lines[0][category_id]")).toBe(false);
    expect(form.has("receipt_0")).toBe(false);
    expect(form.has("invoice_0")).toBe(true);
  });
});

describe("submitReimbursement", () => {
  it("sends the form with recent proof, building it inside the call so a retry reads the files again", async () => {
    jest.mocked(apiUpload).mockResolvedValue({ id: "r-9" });

    await expect(submitReimbursement(SESSION, DRAFT, RENEWED)).resolves.toEqual({ kind: "sent", id: "r-9" });
    expect(withProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED);
    expect(apiUpload).toHaveBeenCalledWith("/companies/alba/expenses/requests", expect.any(Function), "s-1");
  });

  it("returns what was refused by field, in the portal's words", async () => {
    jest.mocked(apiUpload).mockRejectedValue(
      new ApiError("expense_refused", 422, { code: "expense_refused", fields: { "lines.1.amount": "Escriba un monto mayor a cero, en pesos, como 1500.50.", receipt_1: "Cada gasto necesita su comprobante.", other: 3 } }),
    );

    await expect(submitReimbursement(SESSION, DRAFT, RENEWED)).resolves.toEqual({
      kind: "refused",
      fields: { "lines.1.amount": "Escriba un monto mayor a cero, en pesos, como 1500.50.", receipt_1: "Cada gasto necesita su comprobante." },
    });
  });

  it("lets any other failure through, so the form stays as it was", async () => {
    jest.mocked(apiUpload).mockRejectedValue(new ApiError("network_error", 0));

    await expect(submitReimbursement(SESSION, DRAFT, RENEWED)).rejects.toMatchObject({ code: "network_error" });
  });

  it("refuses an answer without the new request's id", async () => {
    jest.mocked(apiUpload).mockResolvedValue({});

    await expect(submitReimbursement(SESSION, DRAFT, RENEWED)).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("cancelExpense", () => {
  it("cancels after the face or the finger, always", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ id: "r-1" });

    await expect(cancelExpense(SESSION, "r-1", RENEWED)).resolves.toEqual({ kind: "cancelled" });
    expect(withFreshProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED, "Confirme que es usted para cancelar");
    expect(withProof).not.toHaveBeenCalled();
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/expenses/requests/r-1/cancel", { method: "POST", sessionToken: "s-1" });
  });

  it("says why it can no longer be cancelled", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("expense_refused", 422, { code: "expense_refused", fields: { request: "Esta solicitud ya no se puede cancelar." } }));

    await expect(cancelExpense(SESSION, "r-1", RENEWED)).resolves.toEqual({ kind: "refused", reason: "Esta solicitud ya no se puede cancelar." });
  });

  it("lets any other failure through", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("not_found", 404));

    await expect(cancelExpense(SESSION, "r-1", RENEWED)).rejects.toMatchObject({ status: 404 });
  });
});
