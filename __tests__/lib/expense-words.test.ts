import { attentionLine, EXPENSE_STATUS_TONE, money, receiptsWords, rowSubtitle } from "../../lib/expense-words";
import { EXPENSES } from "../support/expenses";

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
