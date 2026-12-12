import type { ExpenseDetail, Expenses } from "../../lib/expenses";

/** «Mis gastos» as `GET /expenses` answers it (docs/api/gastos.md §1 in the backend). */
export const EXPENSES: Expenses = {
  today: "2026-11-02",
  canAsk: true,
  teamPending: 0,
  attention: [],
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
  caps: { "c-hotel": "2500.00" },
  noInvoice: { perExpense: "500.00", perRequest: null, left: null },
  limits: { maxLines: 10, photoKb: 8192, documentKb: 20480, xmlKb: 1024 },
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
  canAddProof: false,
  canSubmitProof: false,
  canCancel: true,
};
