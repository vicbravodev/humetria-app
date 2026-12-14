import { advanceResult, advanceSteps, firstName, reimbursementSteps } from "../../lib/expense-steps";
import { DETAIL } from "../support/expenses";

const request = { ...DETAIL.request, approver: "Jorge Treviño" };

function at(status: string) {
  return reimbursementSteps({ ...request, status }, DETAIL.lines);
}

describe("the steps of a reimbursement", () => {
  it("calls the manager by the first name", () => {
    expect(firstName("Jorge Treviño")).toBe("Jorge");
    expect(firstName("  Ana ")).toBe("Ana");
  });

  it("frames «Su jefe» while the manager has it, with the manager's first name and nothing after", () => {
    expect(at("awaiting_manager")).toEqual({
      kind: "steps",
      next: 0,
      boxes: [
        { label: "Su jefe", value: "Jorge", state: "next" },
        { label: "Contabilidad", value: "—", state: "todo" },
        { label: "Pagado", value: "—", state: "todo" },
      ],
    });
  });

  it("frames «Contabilidad» with accounting or in review, the manager's done", () => {
    for (const status of ["awaiting_accounting", "in_review"]) {
      const steps = at(status);
      expect(steps).toMatchObject({ kind: "steps", next: 1 });
      if (steps.kind !== "steps") throw new Error("no steps");
      expect(steps.boxes.map((box) => box.state)).toEqual(["done", "next", "todo"]);
      expect(steps.boxes.map((box) => box.value)).toEqual(["Jorge", "—", "—"]);
    }
  });

  it("frames «Pagado» once approved to pay, and fills the three once paid", () => {
    const approved = at("approved");
    if (approved.kind !== "steps") throw new Error("no steps");
    expect(approved.next).toBe(2);
    expect(approved.boxes.map((box) => box.state)).toEqual(["done", "done", "next"]);
    expect(approved.boxes.map((box) => box.value)).toEqual(["Jorge", "✓", "—"]);

    const paid = at("settled");
    if (paid.kind !== "steps") throw new Error("no steps");
    expect(paid.next).toBeNull();
    expect(paid.boxes.map((box) => box.state)).toEqual(["done", "done", "done"]);
    expect(paid.boxes.map((box) => box.value)).toEqual(["Jorge", "✓", "✓"]);
  });

  it("says «—» for the manager when the server names none", () => {
    const steps = reimbursementSteps({ ...request, approver: null, status: "awaiting_manager" }, DETAIL.lines);
    if (steps.kind !== "steps") throw new Error("no steps");
    expect(steps.boxes[0]).toEqual({ label: "Su jefe", value: "—", state: "next" });
  });

  it("puts a note instead of the steps once rejected or cancelled, with the reasons its lines have and none made up", () => {
    const lines = DETAIL.lines.map((line, index) => (index === 0 ? { ...line, status: "rejected", rejectionReason: "La factura no es legible" } : line));
    expect(reimbursementSteps({ ...request, status: "rejected" }, lines)).toEqual({ kind: "note", text: "Se rechazó este reembolso.", reasons: ["La factura no es legible"] });
    expect(reimbursementSteps({ ...request, status: "rejected" }, DETAIL.lines)).toEqual({ kind: "note", text: "Se rechazó este reembolso.", reasons: [] });
    expect(reimbursementSteps({ ...request, status: "cancelled" }, DETAIL.lines)).toEqual({ kind: "note", text: "Se canceló este reembolso.", reasons: [] });
  });

  it("says the server's words for a state it does not know", () => {
    expect(reimbursementSteps({ ...request, status: "archived", statusLabel: "Archivada" }, DETAIL.lines)).toEqual({ kind: "note", text: "Archivada", reasons: [] });
  });
});

describe("the steps of an advance asked", () => {
  function asked(status: string) {
    return advanceSteps({ ...request, status }, DETAIL.lines);
  }

  it("frames «Su jefe» while the manager has it, and ends in «Entregado»", () => {
    expect(asked("awaiting_manager")).toEqual({
      kind: "steps",
      next: 0,
      boxes: [
        { label: "Su jefe", value: "Jorge", state: "next" },
        { label: "Contabilidad", value: "—", state: "todo" },
        { label: "Entregado", value: "—", state: "todo" },
      ],
    });
  });

  it("frames «Contabilidad» while accounting has it", () => {
    const steps = asked("awaiting_accounting");
    if (steps.kind !== "steps") throw new Error("no steps");
    expect(steps.next).toBe(1);
    expect(steps.boxes.map((box) => box.state)).toEqual(["done", "next", "todo"]);
  });

  it("puts a note instead of the steps once rejected or cancelled", () => {
    expect(asked("rejected")).toEqual({ kind: "note", text: "Se rechazó este anticipo.", reasons: [] });
    expect(asked("cancelled")).toEqual({ kind: "note", text: "Se canceló este anticipo.", reasons: [] });
  });
});

describe("how an advance ended", () => {
  const balance = { released: "5000.00", proven: "4350.00", left: "650.00", outcome: "return" as const, outcomeAmount: "650.00", shortfallId: null };

  it("asks to return what was left over, until accounting confirms it", () => {
    expect(advanceResult(balance, "approved", null)).toEqual({
      title: "Devolver",
      amount: "650.00",
      badge: "Por devolver",
      line: "Le entregaron $5,000.00 y contabilidad aceptó $4,350.00.",
      steps: {
        kind: "steps",
        next: 2,
        boxes: [
          { label: "Entregado", value: "$5,000", state: "done" },
          { label: "Aceptado", value: "$4,350", state: "done" },
          { label: "Devuelto", value: "—", state: "next" },
        ],
      },
      note: "Devuelva lo que sobró como le indique contabilidad. Ella confirma aquí cuando lo reciba.",
    });
  });

  it("fills «Devuelto» once returned, with no note", () => {
    const returned = advanceResult(balance, "settled", null);
    expect(returned).toMatchObject({ badge: "Devuelto", note: null, steps: { kind: "steps", next: null } });
    if (returned.steps.kind !== "steps") throw new Error("no steps");
    expect(returned.steps.boxes[2]).toEqual({ label: "Devuelto", value: "✓", state: "done" });
  });

  it("pays what was missing as a reimbursement, and says when it was paid", () => {
    const pay = { ...balance, proven: "5450.00", left: "0.00", outcome: "pay" as const, outcomeAmount: "450.00", shortfallId: "r-9" };
    expect(advanceResult(pay, "settled", "awaiting_manager")).toEqual({
      title: "Le pagamos",
      amount: "450.00",
      badge: "Le debemos",
      line: "Gastó $5,450.00 de un anticipo de $5,000.00.",
      steps: {
        kind: "steps",
        next: 2,
        boxes: [
          { label: "Entregado", value: "$5,000", state: "done" },
          { label: "Aceptado", value: "$5,450", state: "done" },
          { label: "Pagado", value: "—", state: "next" },
        ],
      },
      note: "Lo que faltó va como reembolso: primero lo ve su jefe. Le avisamos cuando se lo paguen.",
    });
    const paid = advanceResult(pay, "settled", "settled");
    expect(paid).toMatchObject({ badge: "Pagado", note: null, steps: { next: null } });
  });

  it("closes it when it was exact", () => {
    const exact = { ...balance, proven: "5000.00", left: "0.00", outcome: "exact" as const, outcomeAmount: null };
    expect(advanceResult(exact, "settled", null)).toEqual({
      title: "Comprobado completo",
      amount: "5000.00",
      badge: "Cerrado",
      line: "Gastó lo mismo que le entregaron.",
      steps: {
        kind: "steps",
        next: null,
        boxes: [
          { label: "Entregado", value: "$5,000", state: "done" },
          { label: "Aceptado", value: "$5,000", state: "done" },
          { label: "Cerrado", value: "Listo", state: "done" },
        ],
      },
      note: "No debe nada y no le debemos. El anticipo queda cerrado.",
    });
  });
});
