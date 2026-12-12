import type { ExpenseDetail, ExpenseLine } from "./expenses";

/*
 * Where a reimbursement goes (GV2Detalle): three boxes, Su jefe · Contabilidad · Pagado, out of the state the server already
 * sends. The next one carries the frame; rejected and cancelled trade the boxes for a note.
 */

export type StepState = "done" | "next" | "todo";

export interface StepBox {
  label: string;
  /** The manager's first name; «✓» once done; «—» while it waits. */
  value: string;
  state: StepState;
}

export type Steps =
  | { kind: "steps"; boxes: StepBox[]; /** The box with the frame; null once paid. */ next: number | null }
  /** The request carries no reason of its own (do not make one up): only what its lines say. */
  | { kind: "note"; text: string; reasons: string[] };

/** «Jorge» of «Jorge Treviño». */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

/** The box with the frame by state: Su jefe, then Contabilidad (also in review), then Pagado (approved to pay); paid, none. */
const NEXT: Partial<Record<string, number | null>> = {
  awaiting_manager: 0,
  awaiting_accounting: 1,
  in_review: 1,
  approved: 2,
  settled: null,
};

const NOTES: Partial<Record<string, string>> = {
  rejected: "Se rechazó este reembolso.",
  cancelled: "Se canceló este reembolso.",
};

export function reimbursementSteps(request: Pick<ExpenseDetail["request"], "status" | "statusLabel" | "approver">, lines: readonly Pick<ExpenseLine, "rejectionReason">[]): Steps {
  const next = NEXT[request.status];
  if (next === undefined) {
    const reasons = lines.flatMap((line) => (line.rejectionReason === null ? [] : [line.rejectionReason]));
    return { kind: "note", text: NOTES[request.status] ?? request.statusLabel, reasons };
  }
  const reached = next ?? 3;
  const state = (index: number): StepState => (index < reached ? "done" : index === reached ? "next" : "todo");
  const manager = request.approver === null ? (reached > 0 ? "✓" : "—") : firstName(request.approver);
  const boxes = ["Su jefe", "Contabilidad", "Pagado"].map((label, index): StepBox => {
    const value = index === 0 ? manager : index < reached ? "✓" : "—";
    return { label, value, state: state(index) };
  });
  return { kind: "steps", boxes, next };
}
