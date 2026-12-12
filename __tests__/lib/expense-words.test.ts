import {
  advanceTask,
  attentionLine,
  draftLine,
  EXPENSE_STATUS_TONE,
  missingTask,
  money,
  overrunLine,
  pendingFooter,
  QUEUE_WORDS,
  receiptBadge,
  receiptsWords,
  rowSubtitle,
  sentLine,
  shortDay,
  shortSpan,
  statusWords,
} from "../../lib/expense-words";
import { DRAFTS, EXPENSES } from "../support/expenses";

describe("money", () => {
  it.each([
    ["1500.50", "$1,500.50"],
    ["3350.00", "$3,350.00"],
    ["350", "$350.00"],
    ["0.5", "$0.50"],
    ["1234567.89", "$1,234,567.89"],
  ])("says %s as %s, as in Mexico", (amount, said) => {
    expect(money(amount)).toBe(said);
  });

  it("leaves what is not an amount as it came", () => {
    expect(money("—")).toBe("—");
  });
});

describe("a request in the list", () => {
  it("says its kind, its amount and its days", () => {
    const [first, second] = EXPENSES.requests.data;
    if (first === undefined || second === undefined) throw new Error("no rows");

    expect(rowSubtitle(first)).toBe("Reembolso · $3,350.00 · 28 al 29 de octubre de 2026");
    expect(rowSubtitle(second)).toBe("Anticipo · $1,500.50 · 10 de septiembre de 2026");
  });

  it("colors its state by what it means", () => {
    expect(EXPENSE_STATUS_TONE["awaiting_manager"]).toBe("warning");
    expect(EXPENSE_STATUS_TONE["approved"]).toBe("success");
    expect(EXPENSE_STATUS_TONE["rejected"]).toBe("danger");
    expect(EXPENSE_STATUS_TONE["cancelled"]).toBe("muted");
  });
});

describe("what waits for the person", () => {
  const BASE = { id: "r-1", reason: "Visita a Monterrey", startsOn: "2026-10-28", endsOn: "2026-10-29", released: "3000.00", proven: "1000.00", proofDueOn: "2026-11-10", rejected: 0, owed: null };

  it.each([
    [{ ...BASE, kind: "overdue" }, "Anticipo vencido sin comprobar: Visita a Monterrey"],
    [{ ...BASE, kind: "prove" }, "Anticipo por comprobar: Visita a Monterrey"],
    [{ ...BASE, kind: "fix", rejected: 1 }, "1 comprobante rechazado en «Visita a Monterrey»"],
    [{ ...BASE, kind: "fix", rejected: 2 }, "2 comprobantes rechazados en «Visita a Monterrey»"],
    [{ ...BASE, kind: "return", owed: "500.00" }, "Por devolver $500.00 de «Visita a Monterrey»"],
  ])("is said in a line", (item, said) => {
    expect(attentionLine(item)).toBe(said);
  });
});

describe("the receipts of a line", () => {
  it.each([
    [["xml", "pdf"], "Factura (XML y PDF)"],
    [["xml"], "Factura (XML)"],
    [["pdf"], "PDF"],
    [["photo"], "Foto"],
    [[], "Sin comprobante"],
  ])("%j are said as «%s»", (receipts, said) => {
    expect(receiptsWords(receipts)).toBe(said);
  });
});

describe("a state, as the person reads it (D15)", () => {
  it.each([
    ["awaiting_manager", "reimbursement", "Con su jefe"],
    ["awaiting_accounting", "reimbursement", "Con contabilidad"],
    ["in_review", "reimbursement", "En revisión"],
    ["approved", "reimbursement", "Por pagar"],
    ["settled", "reimbursement", "Pagado"],
    ["rejected", "reimbursement", "Rechazado"],
    ["cancelled", "reimbursement", "Cancelado"],
    ["released", "advance", "Entregado"],
    ["approved", "advance", "Por devolver"],
    ["settled", "advance", "Comprobado"],
    ["cancelled", "advance", "Cancelado"],
  ])("%s of a %s is «%s»", (status, kind, said) => {
    expect(statusWords({ status, kind, statusLabel: "—" })).toBe(said);
  });

  it("keeps the server's «Vencido», and its words for a state it does not know", () => {
    expect(statusWords({ status: "released", kind: "advance", statusLabel: "Vencido" })).toBe("Vencido");
    expect(statusWords({ status: "on_hold", kind: "reimbursement", statusLabel: "En pausa" })).toBe("En pausa");
  });
});

describe("days, short", () => {
  it("says a day with its month, and the year only when it is not this one", () => {
    expect(shortDay("2026-10-30", "2026-11-02")).toBe("30 oct");
    expect(shortDay("2025-12-08", "2026-11-02")).toBe("8 dic 2025");
  });

  it("says the days of a request once when they share their month", () => {
    expect(shortSpan("2026-12-08", "2026-12-08", "2026-12-12")).toBe("8 dic");
    expect(shortSpan("2026-12-08", "2026-12-09", "2026-12-12")).toBe("del 8 al 9 dic");
    expect(shortSpan("2026-10-30", "2026-11-02", "2026-12-12")).toBe("del 30 oct al 2 nov");
    expect(shortSpan("2025-12-30", "2026-01-02", "2026-12-12")).toBe("del 30 dic 2025 al 2 ene");
  });
});

describe("an expense in «Por enviar»", () => {
  const [hotel, food] = DRAFTS;

  it("says its category and its day", () => {
    if (hotel === undefined) throw new Error("no draft");
    expect(draftLine(hotel, "2026-11-02")).toBe("Hospedaje · 30 oct");
  });

  it("says what proves it in a badge, and nothing without receipt", () => {
    expect(receiptBadge("xml")).toBe("XML");
    expect(receiptBadge("pdf")).toBe("PDF");
    expect(receiptBadge("photo")).toBe("Foto");
    expect(receiptBadge(food?.receipt ?? null)).toBeNull();
  });

  it("counts them and those without receipt under the list", () => {
    expect(pendingFooter(2, 1)).toBe("2 gastos · 1 sin comprobante");
    expect(pendingFooter(1, 0)).toBe("1 gasto");
    expect(pendingFooter(3, 3)).toBe("3 gastos · 3 sin comprobante");
  });

  it("says how much it goes past the policy", () => {
    expect(overrunLine("500.00")).toBe("Pasa de su política por $500.00");
  });

  it("says where it stands on the phone", () => {
    expect(QUEUE_WORDS).toEqual({
      queued: "Por subir · Se sube solo al volver la señal",
      uploading: "Subiendo…",
      kept: "No se pudo subir",
      frozen: "Gastos está apagado en su centro",
      offline: "Sin señal: lo que agregue se sube al volver",
      noCopy: "Abra Mis gastos una vez con señal para poder guardar gastos sin ella",
    });
  });
});

describe("a request in «Enviados»", () => {
  it("says its amount and its days", () => {
    const [first] = EXPENSES.requests.data;
    if (first === undefined) throw new Error("no rows");
    expect(sentLine(first, "2026-11-02")).toBe("$3,350.00 · del 28 al 29 oct");
  });
});

describe("«Pendientes»", () => {
  it("says the one expense without its receipt by its category and amount", () => {
    expect(missingTask({ missingReceipts: 1, missingTotal: "250.00", missingFirst: { category: "Casetas", amount: "250.00" } })).toEqual({
      title: "A 1 gasto le falta el comprobante",
      line: "Casetas · $250.00",
      action: "Ver mis gastos",
    });
  });

  it("says several by their count and their total", () => {
    expect(missingTask({ missingReceipts: 3, missingTotal: "1250.50", missingFirst: { category: "Casetas", amount: "250.00" } })).toEqual({
      title: "A 3 gastos les falta el comprobante",
      line: "$1,250.50",
      action: "Ver mis gastos",
    });
  });

  it("says nothing when nothing is missing", () => {
    expect(missingTask({ missingReceipts: 0, missingTotal: "0.00", missingFirst: null })).toBeNull();
  });

  it("asks to prove an advance with what is left", () => {
    expect(advanceTask({ reason: "Visita a la planta de Monterrey", left: "1650.00" })).toEqual({
      title: "Compruebe su anticipo",
      line: "Visita a la planta de Monterrey · faltan $1,650.00 por comprobar",
      action: "Comprobar anticipo",
    });
  });
});
