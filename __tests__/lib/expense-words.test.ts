import {
  acceptedNote,
  toPay,
  lineVerdict,
  advanceAskedLine,
  advanceHolderLine,
  advanceTask,
  missingProofLine,
  proofDueLine,
  proofStampWords,
  teamTask,
  wholeMoney,
  attentionLine,
  dayWords,
  draftLine,
  holderLine,
  sentSummary,
  lineReceipt,
  EXPENSE_STATUS_TONE,
  missingTask,
  money,
  overrunLine,
  policyNotice,
  pendingFooter,
  QUEUE_WORDS,
  receiptBadge,
  receiptsWords,
  receiptWords,
  rowLine,
  rowSubtitle,
  sentLine,
  sentStampWords,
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

describe("the day of an expense", () => {
  it("says «Hoy» and «Ayer», and the day with its month before that", () => {
    expect(dayWords("2026-12-08", "2026-12-08")).toBe("Hoy");
    expect(dayWords("2026-12-07", "2026-12-08")).toBe("Ayer");
    expect(dayWords("2026-11-30", "2026-12-01")).toBe("Ayer");
    expect(dayWords("2026-12-06", "2026-12-08")).toBe("6 dic");
    expect(dayWords("2025-12-31", "2026-01-01")).toBe("Ayer");
    expect(dayWords("2025-12-08", "2026-12-08")).toBe("8 dic 2025");
  });
});

describe("what proves an expense, in words", () => {
  it("says it as the list says it, and shorter on sending and in a request", () => {
    expect(receiptWords("photo", "list")).toBe("Foto del ticket");
    expect(receiptWords("xml", "list")).toBe("Factura XML");
    expect(receiptWords("pdf", "list")).toBe("PDF");
    expect(receiptWords("photo", "short")).toBe("Foto");
    expect(receiptWords("xml", "short")).toBe("Factura XML");
    expect(receiptWords("pdf", "short")).toBe("PDF");
    expect(receiptWords(null, "list")).toBeNull();
  });

  it("reads what proves a line of a request: its invoice first, then its PDF, then its photo", () => {
    expect(lineReceipt(["xml", "pdf"])).toBe("xml");
    expect(lineReceipt(["pdf"])).toBe("pdf");
    expect(lineReceipt(["photo"])).toBe("photo");
    expect(lineReceipt(["pdf", "photo"])).toBe("pdf");
    expect(lineReceipt([])).toBeNull();
    expect(lineReceipt(["zip"])).toBeNull();
  });

  it("says the day and what proves it under the category, the day alone without receipt", () => {
    expect(rowLine("2026-12-08", "photo", "2026-12-08", "list")).toBe("Hoy · Foto del ticket");
    expect(rowLine("2026-12-07", "xml", "2026-12-08", "list")).toBe("Ayer · Factura XML");
    expect(rowLine("2026-12-08", "photo", "2026-12-08", "short")).toBe("Hoy · Foto");
    expect(rowLine("2026-12-08", null, "2026-12-08", "list")).toBe("Hoy");
  });
});

describe("the stamp of a reimbursement asked", () => {
  it("says how much, in how many expenses, who reviews it first and that the person hears when it is paid", () => {
    expect(sentStampWords({ amount: "2350.00", count: 2, approver: "Jorge Treviño" })).toEqual({
      top: "REEMBOLSO · PEDIDO",
      title: "Reembolso pedido",
      body: "$2,350.00 en 2 gastos. Primero lo revisa su jefe, Jorge Treviño; después, contabilidad.",
      after: "Le avisamos cuando se lo paguen.",
    });
  });

  it("says one expense in the singular, and no name when it could not be read", () => {
    expect(sentStampWords({ amount: "450.00", count: 1, approver: null }).body).toBe("$450.00 en 1 gasto. Primero lo revisa su jefe; después, contabilidad.");
  });
});

describe("who has a reimbursement", () => {
  const request = { status: "awaiting_manager", approver: "Jorge Treviño", escalationDays: 2 };

  it("says who has it and when it moves on, while the manager has it", () => {
    expect(holderLine(request)).toBe("Lo tiene Jorge Treviño. Si no responde en 2 días hábiles, pasa a quien sigue.");
    expect(holderLine({ ...request, escalationDays: 1 })).toBe("Lo tiene Jorge Treviño. Si no responde en 1 día hábil, pasa a quien sigue.");
    expect(holderLine({ ...request, escalationDays: null })).toBe("Lo tiene Jorge Treviño.");
  });

  it("says nothing once it left the manager, or without a name", () => {
    expect(holderLine({ ...request, status: "awaiting_accounting" })).toBeNull();
    expect(holderLine({ ...request, approver: null })).toBeNull();
  });
});

describe("the policy, while an expense is kept", () => {
  it("says the cap of its category and that why is asked when it is sent", () => {
    expect(policyNotice({ amount: "1250.00", excess: "450.00", categoryCap: "800.00", category: "Comidas con cliente", perExpense: "500.00" }))
      .toBe("Su política acepta hasta $800.00 por gasto de Comidas con cliente. Puede guardarlo: al pedir el reembolso le pedimos el porqué.");
  });

  it("says the cap of a ticket without invoice when that is the one it passes", () => {
    expect(policyNotice({ amount: "700.00", excess: "200.00", categoryCap: null, category: "Casetas", perExpense: "500.00" }))
      .toBe("Su política acepta hasta $500.00 por gasto sin factura. Puede guardarlo: al pedir el reembolso le pedimos el porqué.");
  });

  it("says how much it passes when the cap is none of those", () => {
    expect(policyNotice({ amount: "700.00", excess: "300.00", categoryCap: null, category: "Casetas", perExpense: null }))
      .toBe("Pasa de su política por $300.00. Puede guardarlo: al pedir el reembolso le pedimos el porqué.");
  });
});

describe("a reimbursement sent, under its amount", () => {
  const today = "2026-12-12";

  it("says how many expenses, of which days, and when it was sent", () => {
    expect(sentSummary({ days: ["2026-12-08", "2026-12-09", "2026-12-08"], askedOn: "2026-12-10" }, today)).toBe("3 gastos del 8 y 9 dic · enviado el 10 dic");
  });

  it("says one day once, a stretch by its ends, and both months when they differ", () => {
    expect(sentSummary({ days: ["2026-12-08"], askedOn: "2026-12-10" }, today)).toBe("1 gasto del 8 dic · enviado el 10 dic");
    expect(sentSummary({ days: ["2026-12-08", "2026-12-09", "2026-12-10"], askedOn: "2026-12-10" }, today)).toBe("3 gastos del 8 al 10 dic · enviado el 10 dic");
    expect(sentSummary({ days: ["2026-11-30", "2026-12-02"], askedOn: "2026-12-03" }, today)).toBe("2 gastos del 30 nov y 2 dic · enviado el 3 dic");
  });

  it("says only how many when no expense says its day", () => {
    expect(sentSummary({ days: [], askedOn: "2026-12-10" }, today)).toBe("0 gastos · enviado el 10 dic");
    expect(sentSummary({ days: [], count: 2, askedOn: "2026-12-10" }, today)).toBe("2 gastos · enviado el 10 dic");
  });
});

describe("an amount in a box", () => {
  it("says whole pesos without cents, and the cents when there are", () => {
    expect(wholeMoney("5000.00")).toBe("$5,000");
    expect(wholeMoney("4350.50")).toBe("$4,350.50");
  });
});

describe("the policy, while an expense of an advance is kept", () => {
  it("says that why is asked when the proof is sent", () => {
    expect(policyNotice({ amount: "1250.00", excess: "450.00", categoryCap: "800.00", category: "Comidas con cliente", perExpense: null }, "proof"))
      .toBe("Su política acepta hasta $800.00 por gasto de Comidas con cliente. Puede guardarlo: al enviar la comprobación le pedimos el porqué.");
  });
});

describe("an advance", () => {
  const today = "2026-12-14";

  it("says its days and when it was asked", () => {
    expect(advanceAskedLine({ startsOn: "2026-12-14", endsOn: "2026-12-16", askedOn: "2026-12-14" }, today)).toBe("Del 14 al 16 dic · pedido hoy");
    expect(advanceAskedLine({ startsOn: "2026-12-14", endsOn: "2026-12-14", askedOn: "2026-12-13" }, today)).toBe("14 dic · pedido ayer");
    expect(advanceAskedLine({ startsOn: "2026-12-14", endsOn: "2026-12-16", askedOn: "2026-12-10" }, today)).toBe("Del 14 al 16 dic · pedido el 10 dic");
  });

  it("says until when to prove it", () => {
    expect(proofDueLine("2026-12-30", today)).toBe("Compruébelo antes del 30 dic.");
  });

  it("names the expenses still without receipt", () => {
    expect(missingProofLine(["Casetas"])).toBe("Falta el comprobante de Casetas.");
    expect(missingProofLine(["Casetas", "Gasolina", "Casetas"])).toBe("Falta el comprobante de Casetas y Gasolina.");
    expect(missingProofLine(["Casetas", "Gasolina", "Hospedaje"])).toBe("Falta el comprobante de Casetas, Gasolina y Hospedaje.");
    expect(missingProofLine([])).toBeNull();
  });

  it("stamps the proof sent with how much, in how many expenses, of how much was given", () => {
    expect(proofStampWords({ amount: "5450.00", count: 4, released: "5000.00" })).toEqual({
      top: "COMPROBACIÓN · ENVIADA",
      title: "Comprobación enviada",
      body: "$5,450.00 en 4 gastos, de un anticipo de $5,000.00. Contabilidad revisa cada comprobante.",
      after: "Si acepta todo, le pagamos los $450.00 que faltaron.",
    });
  });

  it("says nothing after when nothing was missing", () => {
    expect(proofStampWords({ amount: "4350.00", count: 1, released: "5000.00" })).toMatchObject({
      body: "$4,350.00 en 1 gasto, de un anticipo de $5,000.00. Contabilidad revisa cada comprobante.",
      after: null,
    });
    expect(proofStampWords({ amount: "5000.00", count: 2, released: "5000.00" }).after).toBeNull();
  });
});

describe("the team's requests in «Pendientes»", () => {
  it("says how many wait for the person, answered on the web portal", () => {
    expect(teamTask(1)).toEqual({ title: "1 solicitud de su equipo espera su respuesta", line: "Respóndala en el portal web de Humetría.", action: "Abrir" });
    expect(teamTask(3)).toMatchObject({ title: "3 solicitudes de su equipo esperan su respuesta", line: "Respóndalas en el portal web de Humetría." });
  });
});

describe("advanceHolderLine", () => {
  it("says who has an advance asked and what comes after, while the manager has it", () => {
    expect(advanceHolderLine({ status: "awaiting_manager", approver: "Jorge Treviño" })).toBe("Lo tiene Jorge Treviño. Después, contabilidad le entrega el dinero y aquí dirá «Entregado».");
  });

  it("says nothing once the manager answered, or with no one named", () => {
    expect(advanceHolderLine({ status: "awaiting_accounting", approver: "Jorge Treviño" })).toBeNull();
    expect(advanceHolderLine({ status: "awaiting_manager", approver: null })).toBeNull();
  });
});

// Staging test of Dec 13: accounting accepted $1,500 of $1,600 «hasta el tope» and the app still said $1,600, «Aceptado».
describe("acceptedNote", () => {
  it("says how much was accepted and that the rest is the person's, when it is less than asked", () => {
    expect(acceptedNote("1600.00", "1500.00")).toBe("Se aceptaron $1,500.00 de $1,600.00. La diferencia la cubre usted.");
    expect(acceptedNote("4557.20", "2500.00")).toBe("Se aceptaron $2,500.00 de $4,557.20. La diferencia la cubre usted.");
  });

  it("says nothing while it is not accepted, or when all of it was", () => {
    expect(acceptedNote("1600.00", null)).toBeNull();
    expect(acceptedNote("1600.00", "1600.00")).toBeNull();
    expect(acceptedNote("1600.00", "1600")).toBeNull();
  });
});

describe("toPay", () => {
  const line = (amount: string, status: string, accepted: string | null) => ({ amount, status, accepted, phase: "actual" });

  it("is what was asked less what accounting did not accept, once every expense is accepted (ProofClosing::toPay)", () => {
    expect(toPay("7157.20", [line("1600.00", "accepted", "1500.00"), line("1000.00", "accepted", null), line("4557.20", "accepted", "2500.00")])).toBe("5000.00");
  });

  it("is what was asked when all of it was accepted", () => {
    expect(toPay("2600.00", [line("1600.00", "accepted", null), line("1000.00", "accepted", null)])).toBe("2600.00");
  });

  it("is nothing while an expense is still in review or was rejected", () => {
    expect(toPay("2600.00", [line("1600.00", "accepted", "1500.00"), line("1000.00", "pending", null)])).toBeNull();
    expect(toPay("2600.00", [line("1600.00", "accepted", "1500.00"), line("1000.00", "rejected", null)])).toBeNull();
  });

  it("is nothing without expenses, or when an amount does not read", () => {
    expect(toPay("2600.00", [])).toBeNull();
    expect(toPay("abc", [line("1600.00", "accepted", "1500.00")])).toBeNull();
    expect(toPay("2600.00", [line("1600.00", "accepted", "x")])).toBeNull();
  });

  it("leaves out the estimates of an advance", () => {
    expect(toPay("1600.00", [line("1600.00", "accepted", "1500.00"), { amount: "900.00", status: "pending", accepted: null, phase: "estimate" }])).toBe("1500.00");
  });
});

describe("lineVerdict", () => {
  it("says «Aceptado» in green, «Aceptado en parte» in amber when less was accepted, and «Rechazado» in red", () => {
    expect(lineVerdict({ status: "accepted", amount: "1000.00", accepted: null })).toEqual({ text: "Aceptado", tone: "ok" });
    expect(lineVerdict({ status: "accepted", amount: "1600.00", accepted: "1500.00" })).toEqual({ text: "Aceptado en parte", tone: "warn" });
    expect(lineVerdict({ status: "rejected", amount: "1600.00", accepted: null })).toEqual({ text: "Rechazado", tone: "danger" });
  });

  it("says nothing while it is in review", () => {
    expect(lineVerdict({ status: "pending", amount: "1600.00", accepted: null })).toBeNull();
  });
});
