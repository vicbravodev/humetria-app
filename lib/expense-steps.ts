import { money, wholeMoney } from "./expense-words";
import type { Balance, ExpenseDetail, ExpenseLine } from "./expenses";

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

type Request = Pick<ExpenseDetail["request"], "status" | "statusLabel" | "approver">;

function stepsOf(request: Request, lines: readonly Pick<ExpenseLine, "rejectionReason">[], words: { last: string; next: Partial<Record<string, number | null>>; notes: Partial<Record<string, string>> }): Steps {
  const next = words.next[request.status];
  if (next === undefined) {
    const reasons = lines.flatMap((line) => (line.rejectionReason === null ? [] : [line.rejectionReason]));
    return { kind: "note", text: words.notes[request.status] ?? request.statusLabel, reasons };
  }
  const reached = next ?? 3;
  const state = (index: number): StepState => (index < reached ? "done" : index === reached ? "next" : "todo");
  const manager = request.approver === null ? (reached > 0 ? "✓" : "—") : firstName(request.approver);
  const boxes = ["Su jefe", "Contabilidad", words.last].map((label, index): StepBox => {
    const value = index === 0 ? manager : index < reached ? "✓" : "—";
    return { label, value, state: state(index) };
  });
  return { kind: "steps", boxes, next };
}

export function reimbursementSteps(request: Request, lines: readonly Pick<ExpenseLine, "rejectionReason">[]): Steps {
  return stepsOf(request, lines, { last: "Pagado", next: NEXT, notes: NOTES });
}

/** While an advance is asked (GV2Anticipo «En espera»): Su jefe · Contabilidad · Entregado; once given, all three done. */
export function advanceSteps(request: Request, lines: readonly Pick<ExpenseLine, "rejectionReason">[]): Steps {
  return stepsOf(request, lines, {
    last: "Entregado",
    next: { awaiting_manager: 0, awaiting_accounting: 1, released: null },
    notes: { rejected: "Se rechazó este anticipo.", cancelled: "Se canceló este anticipo." },
  });
}

/** How an advance ended (GV2Anticipo «El resultado»): its title, the amount, its badge, a line, the three boxes and a note. */
export interface AdvanceResult {
  title: string;
  amount: string;
  badge: string;
  line: string;
  steps: Steps;
  note: string | null;
}

function closing(balance: Balance, last: { label: string; value: string; done: boolean }): Steps {
  const boxes: StepBox[] = [
    { label: "Entregado", value: wholeMoney(balance.released), state: "done" },
    { label: "Aceptado", value: wholeMoney(balance.proven), state: "done" },
    { label: last.label, value: last.value, state: last.done ? "done" : "next" },
  ];
  return { kind: "steps", boxes, next: last.done ? null : 2 };
}

/**
 * By the advance's `balance.outcome`: what was left over to return (done once the request is settled), what was missing and
 * is paid as a reimbursement of its own (done once that one, `child`, is settled), or exact.
 */
export function advanceResult(balance: Balance & { outcome: NonNullable<Balance["outcome"]> }, status: string, child: string | null): AdvanceResult {
  if (balance.outcome === "return") {
    const returned = status === "settled";
    return {
      title: "Devolver",
      amount: balance.outcomeAmount ?? balance.left,
      badge: returned ? "Devuelto" : "Por devolver",
      line: `Le entregaron ${money(balance.released)} y contabilidad aceptó ${money(balance.proven)}.`,
      steps: closing(balance, { label: "Devuelto", value: returned ? "✓" : "—", done: returned }),
      note: returned ? null : "Devuelva lo que sobró como le indique contabilidad. Ella confirma aquí cuando lo reciba.",
    };
  }
  if (balance.outcome === "pay") {
    const paid = child === "settled";
    return {
      title: "Le pagamos",
      amount: balance.outcomeAmount ?? "0.00",
      badge: paid ? "Pagado" : "Le debemos",
      line: `Gastó ${money(balance.proven)} de un anticipo de ${money(balance.released)}.`,
      steps: closing(balance, { label: "Pagado", value: paid ? "✓" : "—", done: paid }),
      note: paid ? null : "Lo que faltó va como reembolso: primero lo ve su jefe. Le avisamos cuando se lo paguen.",
    };
  }
  return {
    title: "Comprobado completo",
    amount: balance.released,
    badge: "Cerrado",
    line: "Gastó lo mismo que le entregaron.",
    steps: closing(balance, { label: "Cerrado", value: "Listo", done: true }),
    note: "No debe nada y no le debemos. El anticipo queda cerrado.",
  };
}
