import { ApiError, apiFetch } from "../../lib/api";
import { cancelExpense, fetchExpenseRequest, fetchExpenses, lineActions, type ExpenseDetail } from "../../lib/expenses";
import { withFreshProof, withProof } from "../../lib/proof";
import { ADVANCE_DETAIL, DETAIL, EXPENSES, OPEN_ADVANCE } from "../support/expenses";

jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../lib/proof", () => ({
  withProof: jest.fn((session: { token: string }, run: (token: string) => Promise<unknown>) => run(session.token)),
  withFreshProof: jest.fn((session: { token: string }, run: (token: string) => Promise<unknown>) => run(session.token)),
}));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };
const RENEWED = jest.fn(() => Promise.resolve());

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

describe("lineActions", () => {
  const [HOTEL, FOOD] = ADVANCE_DETAIL.lines;
  if (HOTEL === undefined || FOOD === undefined) throw new Error("no lines");
  const IN_REVIEW: ExpenseDetail = { ...DETAIL, request: { ...DETAIL.request, status: "in_review", statusLabel: "En revisión" } };

  it("changes the receipt of and takes off any expense of an advance being proven", () => {
    expect(lineActions(ADVANCE_DETAIL, HOTEL)).toEqual({ replace: true, remove: true });
  });

  it("changes the receipt of and takes off only a rejected expense of a request in review", () => {
    const rejected = { ...FOOD, status: "rejected", rejectionReason: "El ticket no se lee." };
    const detail = { ...IN_REVIEW, lines: [HOTEL, rejected] };

    expect(lineActions(detail, rejected)).toEqual({ replace: true, remove: true });
    expect(lineActions(detail, HOTEL)).toEqual({ replace: false, remove: false });
  });

  it("offers nothing while the request is with the manager or accounting, nor once it closed", () => {
    const rejected = { ...FOOD, status: "rejected" };
    for (const status of ["awaiting_manager", "awaiting_accounting", "approved", "settled", "cancelled"]) {
      expect(lineActions({ ...DETAIL, request: { ...DETAIL.request, status }, lines: [HOTEL, rejected] }, rejected)).toEqual({ replace: false, remove: false });
    }
  });

  it("offers nothing on what an advance estimated", () => {
    const estimate = { ...HOTEL, phase: "estimate" };

    expect(lineActions({ ...ADVANCE_DETAIL, lines: [estimate, HOTEL] }, estimate)).toEqual({ replace: false, remove: false });
  });

  it("does not take off the only expense: the server answers that the request is cancelled instead", () => {
    const estimate = { ...FOOD, id: "e-1", phase: "estimate" };
    const rejected = { ...FOOD, status: "rejected" };

    expect(lineActions({ ...ADVANCE_DETAIL, lines: [estimate, HOTEL] }, HOTEL)).toEqual({ replace: true, remove: false });
    expect(lineActions({ ...IN_REVIEW, lines: [rejected] }, rejected)).toEqual({ replace: true, remove: false });
  });

  it("offers nothing on an advance that no longer takes expenses", () => {
    expect(lineActions({ ...ADVANCE_DETAIL, canAddProof: false }, HOTEL)).toEqual({ replace: false, remove: false });
  });

  it("takes «released» as an advance's alone", () => {
    expect(lineActions({ ...DETAIL, request: { ...DETAIL.request, status: "released" } }, HOTEL)).toEqual({ replace: false, remove: false });
  });
});
