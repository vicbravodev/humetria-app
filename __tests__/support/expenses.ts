import type { Draft, ExpenseDetail, ExpenseLine, Expenses, OpenAdvance } from "../../lib/expenses";

/** An advance whose money was given and is being proven, as `openAdvances` names it (§1). */
export const OPEN_ADVANCE: OpenAdvance = { id: "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b", reason: "Visita a la planta de Monterrey", released: "5000.00", left: "3500.00", proofDueOn: "2026-12-01" };

/** Two expenses kept to ask for later («Por enviar»), as `GET /expenses` answers them (docs/api/gastos.md §1). */
export const DRAFTS: Draft[] = [
  {
    id: "0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f", category: "Hospedaje", categoryId: "c-hotel", amount: "3000.00", spentOn: "2026-10-30", description: null,
    exceedsPolicy: false, overrunReason: null, receipt: "xml", invoice: { issuer: "HOTEL DE PRUEBA", total: "3000.00" },
  },
  {
    id: "1c7a0d3f-8e2b-4d4c-af90-2b3c4d5e6f70", category: "Alimentos", categoryId: "c-food", amount: "350.00", spentOn: "2026-10-29", description: "Al aeropuerto",
    exceedsPolicy: true, overrunReason: "Era de noche", receipt: null, invoice: null,
  },
];

/** «Mis gastos» as `GET /expenses` answers it (docs/api/gastos.md §1 in the backend). */
export const EXPENSES: Expenses = {
  today: "2026-11-02",
  canAsk: true,
  frozen: false,
  canAskAdvance: true,
  teamPending: 0,
  attention: [],
  openAdvances: [],
  pending: { data: DRAFTS, total: "3350.00", missingReceipts: 1 },
  requests: {
    data: [
      { id: "r-1", kind: "reimbursement", kindLabel: "Reembolso", startsOn: "2026-10-28", endsOn: "2026-10-29", reason: "Visita a la planta de Monterrey", amount: "3350.00", status: "in_review", statusLabel: "En revisión" },
      { id: "r-2", kind: "advance", kindLabel: "Anticipo", startsOn: "2026-09-10", endsOn: "2026-09-10", reason: "Curso en Saltillo", amount: "1500.50", status: "settled", statusLabel: "Liquidada" },
    ],
    page: 1,
    lastPage: 1,
    total: 2,
  },
  categories: [
    { id: "c-food", name: "Alimentos" },
    { id: "c-hotel", name: "Hospedaje" },
  ],
  projects: [{ id: "p-1", name: "Planta norte" }],
  proofBusinessDays: 10,
  caps: { "c-hotel": "2500.00" },
  noInvoice: { perExpense: "500.00", perRequest: null, left: null },
  limits: { maxLines: 10, maxPending: 50, photoKb: 8192, documentKb: 20480, xmlKb: 1024 },
};

/** One request, as `GET /expenses/requests/{id}` answers it (§2). */
export const DETAIL: ExpenseDetail = {
  request: {
    id: "r-1", kind: "reimbursement", kindLabel: "Reembolso", status: "awaiting_manager", statusLabel: "Con su jefe", reason: "Visita a la planta de Monterrey",
    project: "Planta norte", startsOn: "2026-10-28", endsOn: "2026-10-29", amount: "3350.00", approver: "Beto Ruiz", returned: null, released: null,
    proofDueOn: null, overdue: false, askedOn: "2026-11-02", escalationDays: 3,
  },
  lines: [
    {
      id: "l-1", phase: "actual", status: "pending", rejectionReason: null, category: "Hospedaje", amount: "3000.00", accepted: null, exceedsPolicy: true,
      spentOn: "2026-10-28", description: "Dos noches", overrunReason: "No había otro hotel cerca", receipts: ["xml", "pdf"], deductible: true, paidWith: "own",
      sat: "valid", invoiceTotal: null, invoice: { issuer: "Hotel del Norte", rfc: "HNO010101AAA", uuid: "5F8E2A1C-3B4D-4E6F-9A7B-1C2D3E4F5A6B", total: "3000.00" },
    },
    {
      id: "l-2", phase: "actual", status: "pending", rejectionReason: null, category: "Alimentos", amount: "350.00", accepted: null, exceedsPolicy: false,
      spentOn: "2026-10-29", description: null, overrunReason: null, receipts: ["photo"], deductible: false, paidWith: "own", sat: null, invoiceTotal: null, invoice: null,
    },
  ],
  balance: null,
  canAddProof: false,
  canSubmitProof: false,
  missingReceipts: 0,
  canDeclareNothing: false,
  canCancel: true,
  today: "2026-11-02",
  categories: [],
  noInvoice: null,
  caps: {},
};

/** An advance whose money was given and is being proven (§2, §4b). */
export const ADVANCE_DETAIL: ExpenseDetail = {
  ...DETAIL,
  request: {
    ...DETAIL.request, id: "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b", kind: "advance", kindLabel: "Anticipo", status: "released", statusLabel: "Entregado",
    amount: "5000.00", released: "5000.00", proofDueOn: "2026-12-01", escalationDays: null,
  },
  lines: DETAIL.lines.map((line) => ({ ...line, paidWith: "own" })),
  balance: { released: "5000.00", proven: "3350.00", left: "1650.00", outcome: null, outcomeAmount: null, shortfallId: null },
  canAddProof: true,
  canSubmitProof: true,
  canCancel: false,
  categories: [{ id: "c-food", name: "Alimentos" }],
  noInvoice: { perExpense: "500.00", perRequest: null, left: null },
  caps: { "c-hotel": "2500.00" },
};

/** A concept estimated when an advance is asked: no day, no receipt. */
const ESTIMATE: ExpenseLine = {
  id: "e-0", phase: "estimate", status: "pending", rejectionReason: null, category: "Alimentos", amount: "0.00", accepted: null, exceedsPolicy: false,
  spentOn: null, description: null, overrunReason: null, receipts: [], deductible: false, paidWith: "own", sat: null, invoiceTotal: null, invoice: null,
};

/** An advance just asked, with the manager: what was estimated by concept (§2, §4). */
export const ADVANCE_ASKED: ExpenseDetail = {
  ...ADVANCE_DETAIL,
  request: {
    ...ADVANCE_DETAIL.request, status: "awaiting_manager", statusLabel: "Con su jefe", reason: "Feria industrial en León", project: null, startsOn: "2026-11-14", endsOn: "2026-11-16",
    approver: "Jorge Treviño", released: null, proofDueOn: null, escalationDays: 3,
  },
  lines: [
    { ...ESTIMATE, id: "e-1", category: "Hospedaje", amount: "3000.00" },
    { ...ESTIMATE, id: "e-2", category: "Comidas con cliente", amount: "2000.00" },
  ],
  balance: null,
  canAddProof: false,
  canSubmitProof: false,
  canCancel: true,
};
