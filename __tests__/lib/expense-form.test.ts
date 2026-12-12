import {
  type LineDraft,
  draftProblems,
  fileProblem,
  lineProblems,
  overrunCap,
  plainAmount,
  receiptKindOf,
  refusalsFrom,
  seemsSent,
  spanOf,
  toCents,
} from "../../lib/expense-form";
import type { PickedReceipt } from "../../lib/expenses";
import { EXPENSES } from "../support/expenses";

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
