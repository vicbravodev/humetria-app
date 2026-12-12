import { firstName, reimbursementSteps } from "../../lib/expense-steps";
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
