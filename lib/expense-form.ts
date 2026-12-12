import type { PaidWith } from "./expense-drafts";
import type { Draft, ExpenseLimits, LineDraft, NoInvoice, PickedReceipt, ReimbursementDraft } from "./expenses";

export type { LineDraft } from "./expenses";

/* A reimbursement before it is sent: the same checks as the server's (PortalExpenseRequest), in its words. */

/** The most pixels the server takes in a photo (ReceiptFiles): a 48 MP photo from the library is refused. */
const MAX_PIXELS = 25_000_000;

/** An amount typed in pesos («1,500.50», «$350») as whole cents, never through a float; null when it is not one. */
export function toCents(typed: string): number | null {
  const bare = typed.replace(/[\s$]/g, "");
  // A comma only separates thousands («1,500.50»): «1500,50» could be a decimal comma, and is refused rather than misread.
  if (bare.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(bare)) return null;
  const parts = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(bare.replace(/,/g, ""));
  if (parts === null) return null;
  return Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0"));
}

/** The amount as the server reads it: «1500.50», without separators. */
export function plainAmount(typed: string): string | null {
  const cents = toCents(typed);
  if (cents === null) return null;
  return `${String(Math.floor(cents / 100))}.${String(cents % 100).padStart(2, "0")}`;
}

/** What a picked file is, by its extension in any case: the XML of an invoice, a PDF or a photo; null for anything else. */
export function receiptKindOf(name: string): PickedReceipt["kind"] | null {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  if (extension === "xml") return "xml";
  if (extension === "pdf") return "pdf";
  if (extension === "jpg" || extension === "jpeg" || extension === "png") return "photo";
  return null;
}

function megabytes(kb: number): string {
  return String(Math.round(kb / 1024));
}

const NOT_A_RECEIPT = "El comprobante debe ser una foto JPG o PNG, o un PDF.";

/** Why a file cannot go, when the phone said its weight, its pixels or its type; null when it can (or the server decides). */
export function fileProblem(file: PickedReceipt, limits: ExpenseLimits): string | null {
  const over = (kb: number) => file.size !== null && file.size > kb * 1024;
  if (file.kind === "xml") return over(limits.xmlKb) ? `El archivo pasa de ${megabytes(limits.xmlKb)} MB.` : null;
  if (file.kind === "pdf") return over(limits.documentKb) ? `El PDF debe pesar menos de ${megabytes(limits.documentKb)} MB.` : null;
  if (file.mimeType !== null && file.mimeType !== "image/jpeg" && file.mimeType !== "image/png") return NOT_A_RECEIPT;
  if (file.pixels !== null && file.pixels > MAX_PIXELS) return "Esta foto es demasiado grande (más de 25 megapíxeles). Tome la foto con la cámara de la app.";
  if (over(limits.photoKb)) return `La foto debe pesar menos de ${megabytes(limits.photoKb)} MB. Tome la foto con la cámara de la app.`;
  return null;
}

/** The cap of the line's category when the amount passes it (then the line needs why), or null. */
export function overrunCap(line: LineDraft, caps: Record<string, string>): string | null {
  const cap = line.categoryId === null ? undefined : caps[line.categoryId];
  if (cap === undefined) return null;
  const amount = toCents(line.amount);
  const limit = toCents(cap);
  return amount !== null && limit !== null && amount > limit ? cap : null;
}

export type LineField = "category" | "amount" | "spentOn" | "description" | "overrunReason" | "receipt" | "invoice";
export type LineErrors = Partial<Record<LineField, string>>;

export interface FormContext {
  today: string;
  caps: Record<string, string>;
  limits: ExpenseLimits;
}

/** What is missing or wrong in a line, by field, in the portal's words. */
export function lineProblems(line: LineDraft, context: FormContext): LineErrors {
  const problems: LineErrors = {};
  if (line.categoryId === null && line.invoice === null) problems.category = "Elija la categoría de este concepto.";
  const cents = toCents(line.amount);
  if (cents === null || cents <= 0) problems.amount = "Escriba un monto mayor a cero, en pesos, como 1500.50.";
  if (line.spentOn === "") problems.spentOn = "Escriba el día del gasto.";
  else if (line.spentOn > context.today) problems.spentOn = "El día del gasto no puede ser después de hoy.";
  if (overrunCap(line, context.caps) !== null && line.overrunReason.trim() === "") {
    problems.overrunReason = "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.";
  }
  if (line.receipt === null && line.invoice === null) problems.receipt = "Cada gasto necesita su comprobante.";
  const receipt = line.receipt === null ? null : fileProblem(line.receipt, context.limits);
  if (receipt !== null) problems.receipt = receipt;
  const invoice = line.invoice === null ? null : fileProblem(line.invoice, context.limits);
  if (invoice !== null) problems.invoice = invoice;
  return problems;
}

/** What is wrong with the request as a whole (`fields`, by the server's names) and with each line. */
export function draftProblems(draft: ReimbursementDraft, context: FormContext): { fields: Record<string, string>; lines: LineErrors[] } {
  const fields: Record<string, string> = {};
  const reason = draft.reason.trim();
  if (reason === "") fields["reason"] = "El campo motivo es obligatorio.";
  else if (reason.length < 5) fields["reason"] = "El campo motivo debe tener al menos 5 caracteres.";
  if (draft.lines.length === 0) fields["lines"] = "Agregue al menos un gasto con su comprobante.";
  if (draft.lines.length > context.limits.maxLines) fields["lines"] = `Una solicitud lleva a lo más ${String(context.limits.maxLines)} conceptos.`;
  return { fields, lines: draft.lines.map((line) => lineProblems(line, context)) };
}

export function hasProblems(problems: { fields: Record<string, string>; lines: LineErrors[] }): boolean {
  return Object.keys(problems.fields).length > 0 || problems.lines.some((line) => Object.keys(line).length > 0);
}

/** The first and the last day spent: the days the request covers. */
export function spanOf(lines: readonly LineDraft[]): { startsOn: string; endsOn: string } {
  const days = lines.map((line) => line.spentOn).filter((day) => day !== "").sort();
  return { startsOn: days[0] ?? "", endsOn: days.at(-1) ?? "" };
}

const LINE_FIELDS: Partial<Record<string, LineField>> = {
  category_id: "category",
  amount: "amount",
  spent_on: "spentOn",
  description: "description",
  overrun_reason: "overrunReason",
};

/** The server's refusals (`lines.1.amount`, `receipt_1`, `reason`…) under each line, and the rest on the request. */
export function refusalsFrom(refused: Record<string, string>): { fields: Record<string, string>; lines: Record<number, LineErrors> } {
  const fields: Record<string, string> = {};
  const lines: Record<number, LineErrors> = {};
  for (const [key, message] of Object.entries(refused)) {
    const ofLine = /^lines\.(\d+)\.([a-z_]+)$/.exec(key);
    const file = /^(receipt|invoice)_(\d+)$/.exec(key);
    const index = ofLine?.[1] ?? file?.[2];
    const field = ofLine === null ? (file?.[1] === "invoice" ? "invoice" : file === null ? undefined : "receipt") : LINE_FIELDS[ofLine[2] ?? ""];
    if (index === undefined || field === undefined) {
      fields[key] = message;
      continue;
    }
    lines[Number(index)] = { ...lines[Number(index)], [field]: message };
  }
  return { fields, lines };
}

const USED = ["Este comprobante ya se presentó en otro gasto.", "Esta factura ya se usó."];

/** A receipt or an invoice the server says was used: this request may have gone already (a send that seemed to fail). */
export function seemsSent(refused: Record<string, string>): boolean {
  return Object.entries(refused).some(([key, message]) => /^(receipt|invoice)_\d+$/.test(key) && USED.includes(message));
}

/* Gastos v2: an expense kept to ask for later («Por enviar») and what it takes to ask for it. */

export function pesos(cents: number): string {
  return `${String(Math.floor(cents / 100))}.${String(cents % 100).padStart(2, "0")}`;
}

/** What an expense is, to hold it to the policy: an invoice, a ticket (a receipt that is no invoice) or nothing yet. */
export interface PolicyFacts {
  amount: string;
  categoryId: string | null;
  proof: "invoice" | "ticket" | "none";
  paidWith?: PaidWith;
}

/**
 * How much an expense goes past the policy, in pesos («500.00»), or null (LineTerms in the server, C-17): past the cap of its
 * category; a ticket also past the cap of one receipt without invoice and past what is left of its request without one. One
 * still without receipt is held to its category alone, and what the company wallet paid is never held to the caps without
 * invoice (C-27). The larger excess is the one said.
 */
export function overrunBy(facts: PolicyFacts, caps: Record<string, string>, noInvoice: NoInvoice | null): string | null {
  const amount = toCents(facts.amount);
  if (amount === null) return null;
  const category = facts.categoryId === null ? undefined : caps[facts.categoryId];
  const limits = [category ?? null];
  if (facts.proof === "ticket" && facts.paidWith !== "company_wallet" && noInvoice !== null) limits.push(noInvoice.perExpense, noInvoice.left);
  const excess = Math.max(0, ...limits.map((limit) => {
    const cents = limit === null ? null : toCents(limit);
    return cents === null ? 0 : amount - cents;
  }));
  return excess > 0 ? pesos(excess) : null;
}

/** An expense as the capture sheet holds it before it is kept. */
export interface Capture {
  amount: string;
  categoryId: string | null;
  spentOn: string;
  receipt: PickedReceipt | null;
  invoice: PickedReceipt | null;
  /** The invoice's total, when the server read it (with signal); the amount may not pass it. */
  invoiceTotal: string | null;
}

export type CaptureField = "amount" | "category" | "spentOn" | "receipt" | "invoice";
export type CaptureErrors = Partial<Record<CaptureField, string>>;

/** What is missing or wrong before keeping an expense, in the server's words (§3.1): a receipt is never required. */
export function captureProblems(capture: Capture, context: { today: string; limits: ExpenseLimits }): CaptureErrors {
  const problems: CaptureErrors = {};
  const cents = toCents(capture.amount);
  const total = capture.invoiceTotal === null ? null : toCents(capture.invoiceTotal);
  if (cents === null || cents <= 0) problems.amount = "Escriba un monto mayor a cero, en pesos, como 1500.50.";
  else if (capture.invoice !== null && total !== null && cents > total) problems.amount = "El monto de este gasto pasa del total de la factura.";
  if (capture.categoryId === null && capture.invoice === null) problems.category = "Elija la categoría de este gasto.";
  if (capture.spentOn === "") problems.spentOn = "Escriba el día del gasto.";
  else if (capture.spentOn > context.today) problems.spentOn = "El día del gasto no puede ser después de hoy.";
  const receipt = capture.receipt === null ? null : fileProblem(capture.receipt, context.limits);
  if (receipt !== null) problems.receipt = receipt;
  const invoice = capture.invoice === null ? null : fileProblem(capture.invoice, context.limits);
  if (invoice !== null) problems.invoice = invoice;
  return problems;
}

/** The server's refusals split by the id they name, and the rest on the whole. */
export interface RefusalsById {
  general: Record<string, string>;
  /** By id, by the server's field (`receipt`, `overrun_reason`, `invoice`, `category_id`). */
  byId: Record<string, Record<string, string>>;
}

/**
 * The refusals of a reimbursement (`pending.{id}.{field}`) or of a proof (`lines.{id}.{field}`) under the id they name (D9),
 * why it went past the policy (`overrun_reasons.{id}`) under its id too; everything else, on the whole.
 */
export function refusalsById(fields: Record<string, string>, prefix: "pending" | "lines"): RefusalsById {
  const general: Record<string, string> = {};
  const byId: Record<string, Record<string, string>> = {};
  for (const [key, message] of Object.entries(fields)) {
    const named = new RegExp(`^${prefix}\\.([^.]+)\\.([a-z_]+)$`).exec(key);
    const why = /^overrun_reasons\.([^.]+)$/.exec(key);
    const id = named?.[1] ?? why?.[1];
    const field = named?.[2] ?? (why === null ? undefined : "overrun_reason");
    if (id === undefined || field === undefined) {
      general[key] = message;
      continue;
    }
    byId[id] = { ...byId[id], [field]: message };
  }
  return { general, byId };
}

/** The expenses that can go in a reimbursement: those with their receipt. */
export function sendable(drafts: readonly Draft[]): Draft[] {
  return drafts.filter((draft) => draft.receipt !== null);
}
