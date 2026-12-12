import {
  type LineDraft,
  captureProblems,
  draftProblems,
  fileProblem,
  lineProblems,
  overrunBy,
  overrunCap,
  plainAmount,
  receiptKindOf,
  refusalsById,
  refusalsFrom,
  seemsSent,
  sendable,
  spanOf,
  toCents,
} from "../../lib/expense-form";
import type { PickedReceipt } from "../../lib/expenses";
import { DRAFTS, EXPENSES } from "../support/expenses";

const LIMITS = EXPENSES.limits;
const CONTEXT = { today: "2026-11-02", caps: EXPENSES.caps, limits: LIMITS };

const PHOTO: PickedReceipt = { uri: "file:///ticket.jpg", name: "ticket.jpg", kind: "photo", size: 2_000_000, pixels: 12_000_000, mimeType: "image/jpeg" };

function line(change: Partial<LineDraft> = {}): LineDraft {
  return { key: "a", categoryId: "c-food", amount: "350", spentOn: "2026-10-29", description: "", overrunReason: "", receipt: PHOTO, invoice: null, ...change };
}

describe("the amount", () => {
  it.each([
    ["1500.50", 150050],
    ["1,500.50", 150050],
    ["$ 1 500", 150000],
    ["12,345,678.9", 1234567890],
    ["0.5", 50],
    ["15000", 1500000],
  ])("reads «%s» as whole cents", (typed, cents) => {
    expect(toCents(typed)).toBe(cents);
  });

  it.each(["", "abc", "1.505", "-3", "1500,50", "12345678901"])("refuses «%s»", (typed) => {
    expect(toCents(typed)).toBeNull();
  });

  it("is sent in pesos with two decimals, without separators", () => {
    expect(plainAmount("1,500.5")).toBe("1500.50");
    expect(plainAmount("350")).toBe("350.00");
    expect(plainAmount("nada")).toBeNull();
  });
});

describe("what a picked file is", () => {
  it.each([
    ["factura.xml", "xml"],
    ["FACTURA.XML", "xml"],
    ["factura.pdf", "pdf"],
    ["Ticket.PDF", "pdf"],
    ["ticket.jpg", "photo"],
    ["ticket.JPEG", "photo"],
    ["ticket.png", "photo"],
    ["ticket.heic", null],
    ["notas.docx", null],
    ["sin-extension", null],
  ])("«%s» is %s", (name, kind) => {
    expect(receiptKindOf(name)).toBe(kind);
  });
});

describe("a file against the limits", () => {
  it("takes a photo, a PDF and an XML within their weights", () => {
    expect(fileProblem(PHOTO, LIMITS)).toBeNull();
    expect(fileProblem({ ...PHOTO, kind: "pdf", size: 19 * 1024 * 1024 }, LIMITS)).toBeNull();
    expect(fileProblem({ ...PHOTO, kind: "xml", size: 900 * 1024 }, LIMITS)).toBeNull();
  });

  it("refuses a photo of more than 25 megapixels, suggesting the camera", () => {
    expect(fileProblem({ ...PHOTO, pixels: 8064 * 6048 }, LIMITS)).toBe("Esta foto es demasiado grande (más de 25 megapíxeles). Tome la foto con la cámara de la app.");
  });

  it("refuses what weighs more than the limits, in megabytes", () => {
    expect(fileProblem({ ...PHOTO, size: 9 * 1024 * 1024 }, LIMITS)).toBe("La foto debe pesar menos de 8 MB. Tome la foto con la cámara de la app.");
    expect(fileProblem({ ...PHOTO, kind: "pdf", size: 21 * 1024 * 1024 }, LIMITS)).toBe("El PDF debe pesar menos de 20 MB.");
    expect(fileProblem({ ...PHOTO, kind: "xml", size: 2 * 1024 * 1024 }, LIMITS)).toBe("El archivo pasa de 1 MB.");
  });

  it("refuses a photo that is not JPG or PNG", () => {
    expect(fileProblem({ ...PHOTO, mimeType: "image/heic" }, LIMITS)).toBe("El comprobante debe ser una foto JPG o PNG, o un PDF.");
  });

  it("leaves to the server what the phone did not say", () => {
    expect(fileProblem({ ...PHOTO, size: null, pixels: null, mimeType: null }, LIMITS)).toBeNull();
  });
});

describe("the cap of a line", () => {
  it("is said only when the amount passes the cap of its category", () => {
    expect(overrunCap(line({ categoryId: "c-hotel", amount: "2500" }), EXPENSES.caps)).toBeNull();
    expect(overrunCap(line({ categoryId: "c-hotel", amount: "2500.01" }), EXPENSES.caps)).toBe("2500.00");
    expect(overrunCap(line({ categoryId: "c-food", amount: "99999" }), EXPENSES.caps)).toBeNull();
  });
});

describe("a line before sending", () => {
  it("is ready with its category, amount, day and receipt", () => {
    expect(lineProblems(line(), CONTEXT)).toEqual({});
  });

  it("says each missing piece in the portal's words", () => {
    expect(lineProblems(line({ categoryId: null, amount: "0", spentOn: "2026-11-03", receipt: null }), CONTEXT)).toEqual({
      category: "Elija la categoría de este concepto.",
      amount: "Escriba un monto mayor a cero, en pesos, como 1500.50.",
      spentOn: "El día del gasto no puede ser después de hoy.",
      receipt: "Cada gasto necesita su comprobante.",
    });
  });

  it("with an invoice, needs no category nor any other receipt", () => {
    expect(lineProblems(line({ categoryId: null, receipt: null, invoice: { ...PHOTO, kind: "xml", name: "f.xml", size: 40_000, mimeType: null } }), CONTEXT)).toEqual({});
  });

  it("asks why it passes the policy", () => {
    expect(lineProblems(line({ categoryId: "c-hotel", amount: "3000" }), CONTEXT)).toEqual({ overrunReason: "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó." });
    expect(lineProblems(line({ categoryId: "c-hotel", amount: "3000", overrunReason: "No había otro" }), CONTEXT)).toEqual({});
  });

  it("refuses a file past the limits, under the receipt or the invoice", () => {
    expect(lineProblems(line({ receipt: { ...PHOTO, size: 9 * 1024 * 1024 } }), CONTEXT)).toEqual({ receipt: "La foto debe pesar menos de 8 MB. Tome la foto con la cámara de la app." });
    expect(lineProblems(line({ invoice: { ...PHOTO, kind: "xml", size: 2 * 1024 * 1024 } }), CONTEXT)).toEqual({ invoice: "El archivo pasa de 1 MB." });
  });
});

describe("a request before sending", () => {
  it("is ready with its reason and lines", () => {
    expect(draftProblems({ reason: "Visita a la planta", projectId: null, lines: [line()] }, CONTEXT)).toEqual({ fields: {}, lines: [{}] });
  });

  it("asks for the reason and at least one line", () => {
    expect(draftProblems({ reason: " ", projectId: null, lines: [] }, CONTEXT).fields).toEqual({
      reason: "El campo motivo es obligatorio.",
      lines: "Agregue al menos un gasto con su comprobante.",
    });
    expect(draftProblems({ reason: "Ida", projectId: null, lines: [line()] }, CONTEXT).fields).toEqual({ reason: "El campo motivo debe tener al menos 5 caracteres." });
  });

  it("takes at most the lines of the limits", () => {
    const lines = Array.from({ length: 11 }, (_, index) => line({ key: String(index) }));

    expect(draftProblems({ reason: "Visita a la planta", projectId: null, lines }, CONTEXT).fields).toEqual({ lines: "Una solicitud lleva a lo más 10 conceptos." });
  });
});

describe("the days of a request", () => {
  it("go from the first day spent to the last", () => {
    expect(spanOf([line({ spentOn: "2026-10-29" }), line({ spentOn: "2026-10-20" }), line({ spentOn: "2026-10-25" })])).toEqual({ startsOn: "2026-10-20", endsOn: "2026-10-29" });
  });
});

describe("what the server refused", () => {
  it("goes under each line, or on the request", () => {
    expect(
      refusalsFrom({
        reason: "El campo motivo debe tener al menos 5 caracteres.",
        "lines.1.amount": "Escriba un monto mayor a cero, en pesos, como 1500.50.",
        "lines.1.overrun_reason": "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.",
        "lines.0.category_id": "No encontramos la categoría en la factura. Elíjala.",
        "lines.0.spent_on": "Escriba el día del gasto.",
        "lines.0.description": "Muy larga.",
        receipt_1: "Cada gasto necesita su comprobante.",
        invoice_0: "Esta factura ya se usó.",
        starts_on: "Fecha inválida.",
      }),
    ).toEqual({
      fields: { reason: "El campo motivo debe tener al menos 5 caracteres.", starts_on: "Fecha inválida." },
      lines: {
        0: { category: "No encontramos la categoría en la factura. Elíjala.", spentOn: "Escriba el día del gasto.", description: "Muy larga.", invoice: "Esta factura ya se usó." },
        1: { amount: "Escriba un monto mayor a cero, en pesos, como 1500.50.", overrunReason: "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.", receipt: "Cada gasto necesita su comprobante." },
      },
    });
  });

  it("says it may have been sent already when a receipt or an invoice was used", () => {
    expect(seemsSent({ receipt_0: "Este comprobante ya se presentó en otro gasto." })).toBe(true);
    expect(seemsSent({ invoice_2: "Esta factura ya se usó." })).toBe(true);
    expect(seemsSent({ receipt_0: "Cada gasto necesita su comprobante." })).toBe(false);
  });
});

describe("how much an expense goes past the policy", () => {
  const CAPS = { "c-hotel": "2500.00" };
  const NO_INVOICE = { perExpense: "500.00", perRequest: null, left: null };

  it("passes the cap of its category, whatever proves it", () => {
    expect(overrunBy({ amount: "3,000", categoryId: "c-hotel", proof: "invoice" }, CAPS, NO_INVOICE)).toBe("500.00");
    expect(overrunBy({ amount: "3000", categoryId: "c-hotel", proof: "none" }, CAPS, NO_INVOICE)).toBe("500.00");
    expect(overrunBy({ amount: "2500", categoryId: "c-hotel", proof: "invoice" }, CAPS, NO_INVOICE)).toBeNull();
    expect(overrunBy({ amount: "3000", categoryId: null, proof: "invoice" }, CAPS, NO_INVOICE)).toBeNull();
  });

  it("passes the cap of a receipt without invoice only with a ticket: one still without receipt is held to its category alone", () => {
    expect(overrunBy({ amount: "650.50", categoryId: "c-food", proof: "ticket" }, CAPS, NO_INVOICE)).toBe("150.50");
    expect(overrunBy({ amount: "650.50", categoryId: "c-food", proof: "invoice" }, CAPS, NO_INVOICE)).toBeNull();
    expect(overrunBy({ amount: "650.50", categoryId: "c-food", proof: "none" }, CAPS, NO_INVOICE)).toBeNull();
    expect(overrunBy({ amount: "650.50", categoryId: "c-food", proof: "ticket" }, CAPS, null)).toBeNull();
  });

  it("says the larger of the two when a ticket passes both", () => {
    expect(overrunBy({ amount: "2800", categoryId: "c-hotel", proof: "ticket" }, CAPS, NO_INVOICE)).toBe("2300.00");
  });

  it("holds a ticket to what is left of the request without invoice, when there is a cap of the request", () => {
    expect(overrunBy({ amount: "400", categoryId: "c-food", proof: "ticket" }, CAPS, { perExpense: null, perRequest: "1000.00", left: "300.00" })).toBe("100.00");
  });

  it("never holds what the company wallet paid to the caps without invoice", () => {
    expect(overrunBy({ amount: "650.50", categoryId: "c-food", proof: "ticket", paidWith: "company_wallet" }, CAPS, NO_INVOICE)).toBeNull();
    expect(overrunBy({ amount: "3000", categoryId: "c-hotel", proof: "ticket", paidWith: "company_wallet" }, CAPS, NO_INVOICE)).toBe("500.00");
  });

  it("says nothing of an amount that is not one", () => {
    expect(overrunBy({ amount: "mil", categoryId: "c-hotel", proof: "invoice" }, CAPS, NO_INVOICE)).toBeNull();
  });
});

describe("an expense before it is kept", () => {
  const XML: PickedReceipt = { uri: "file:///factura.xml", name: "factura.xml", kind: "xml", size: 500, pixels: null, mimeType: null };
  const CAPTURE = { amount: "350", categoryId: "c-food", spentOn: "2026-10-29", receipt: PHOTO, invoice: null, invoiceTotal: null };
  const KEEPING = { today: "2026-11-02", limits: LIMITS };

  it("has nothing wrong when it has an amount, a category and a day, with or without receipt", () => {
    expect(captureProblems(CAPTURE, KEEPING)).toEqual({});
    expect(captureProblems({ ...CAPTURE, receipt: null }, KEEPING)).toEqual({});
  });

  it("says what is missing, in the server's words", () => {
    expect(captureProblems({ ...CAPTURE, amount: "0", categoryId: null, spentOn: "" }, KEEPING)).toEqual({
      amount: "Escriba un monto mayor a cero, en pesos, como 1500.50.",
      category: "Elija la categoría de este gasto.",
      spentOn: "Escriba el día del gasto.",
    });
    expect(captureProblems({ ...CAPTURE, spentOn: "2026-11-03" }, KEEPING)).toEqual({ spentOn: "El día del gasto no puede ser después de hoy." });
  });

  it("leaves the category to the invoice, and never asks for more than its total", () => {
    expect(captureProblems({ ...CAPTURE, categoryId: null, receipt: null, invoice: XML, invoiceTotal: "300.00" }, KEEPING)).toEqual({
      amount: "El monto de este gasto pasa del total de la factura.",
    });
    expect(captureProblems({ ...CAPTURE, categoryId: null, receipt: null, invoice: XML, invoiceTotal: null }, KEEPING)).toEqual({});
  });

  it("says a file that cannot go before keeping it", () => {
    expect(captureProblems({ ...CAPTURE, receipt: { ...PHOTO, size: 9 * 1024 * 1024 } }, KEEPING)).toEqual({
      receipt: "La foto debe pesar menos de 8 MB. Tome la foto con la cámara de la app.",
    });
    expect(captureProblems({ ...CAPTURE, invoice: { ...XML, size: 2 * 1024 * 1024 } }, KEEPING)).toEqual({ invoice: "El archivo pasa de 1 MB." });
  });
});

describe("what the server refused, by the id of each expense", () => {
  const [first, second] = DRAFTS.map((draft) => draft.id);

  it("puts each refusal under its expense and the rest on the whole", () => {
    expect(
      refusalsById(
        {
          [`pending.${first ?? ""}.receipt`]: "Este gasto aún no tiene comprobante. Agréguelo para pedirlo.",
          [`pending.${second ?? ""}.overrun_reason`]: "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.",
          [`overrun_reasons.${first ?? ""}`]: "Escriba por qué se pasó en a lo más 500 caracteres.",
          reason: "Cuéntenos para qué fueron estos gastos.",
          "pending_ids.1": "Uno de los gastos ya no está en sus gastos por enviar. Recargue la lista.",
        },
        "pending",
      ),
    ).toEqual({
      general: { reason: "Cuéntenos para qué fueron estos gastos.", "pending_ids.1": "Uno de los gastos ya no está en sus gastos por enviar. Recargue la lista." },
      byId: {
        [first ?? ""]: { receipt: "Este gasto aún no tiene comprobante. Agréguelo para pedirlo.", overrun_reason: "Escriba por qué se pasó en a lo más 500 caracteres." },
        [second ?? ""]: { overrun_reason: "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó." },
      },
    });
  });

  it("reads the lines of a proof by their prefix, and never a key of the other", () => {
    expect(refusalsById({ "lines.l-1.receipt": "Falta", "pending.d-1.receipt": "Otro", request: "Cerrado" }, "lines")).toEqual({
      general: { "pending.d-1.receipt": "Otro", request: "Cerrado" },
      byId: { "l-1": { receipt: "Falta" } },
    });
  });
});

describe("what can be asked for", () => {
  it("is every expense with its receipt", () => {
    expect(sendable(DRAFTS).map((draft) => draft.id)).toEqual([DRAFTS[0]?.id]);
    expect(sendable([])).toEqual([]);
  });
});
