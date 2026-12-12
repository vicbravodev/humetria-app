import type { WorkerSession } from "../types/worker";
import { ApiError, apiFetch, apiUpload } from "./api";
import { plainAmount, spanOf } from "./expense-form";
import { isRecord } from "./guards";
import { withProof } from "./proof";

/* «Mis gastos» (docs/api/gastos.md in the backend): the person's own requests, one of them, a reimbursement and a cancel. */

export interface Named {
  id: string;
  name: string;
}

/** A request in the list; `statusLabel` comes in words and is shown as it is. */
export interface ExpenseRow {
  id: string;
  kind: string;
  kindLabel: string;
  startsOn: string;
  endsOn: string;
  reason: string;
  amount: string;
  status: string;
  statusLabel: string;
}

/** Something that waits for the person and is resolved on the web portal (an advance to prove, a receipt to replace…). */
export interface ExpenseAttention {
  id: string;
  kind: string;
  reason: string;
  startsOn: string;
  endsOn: string;
  released: string | null;
  proven: string | null;
  proofDueOn: string | null;
  rejected: number;
  owed: string | null;
}

/** What a request from the app takes: lines, and the weight of each file in KB. */
export interface ExpenseLimits {
  maxLines: number;
  photoKb: number;
  documentKb: number;
  xmlKb: number;
}

export interface Expenses {
  today: string;
  canAsk: boolean;
  /** The team's requests waiting for the person as a manager: answered on the web portal. */
  teamPending: number;
  attention: ExpenseAttention[];
  requests: { data: ExpenseRow[]; page: number; lastPage: number; total: number };
  categories: Named[];
  projects: Named[];
  /** The most the policy takes per line of each category, by category id, in pesos. */
  caps: Record<string, string>;
  noInvoice: { perExpense: string | null; perRequest: string | null; left: string | null } | null;
  limits: ExpenseLimits;
}

export interface ExpenseLine {
  id: string;
  phase: string;
  status: string;
  rejectionReason: string | null;
  category: string;
  amount: string;
  accepted: string | null;
  exceedsPolicy: boolean;
  spentOn: string | null;
  description: string | null;
  overrunReason: string | null;
  receipts: string[];
  deductible: boolean;
  paidWith: string;
  sat: string | null;
  invoiceTotal: string | null;
  invoice: { issuer: string | null; rfc: string; uuid: string; total: string } | null;
}

export interface ExpenseDetail {
  request: {
    id: string;
    kind: string;
    kindLabel: string;
    status: string;
    statusLabel: string;
    reason: string;
    project: string | null;
    startsOn: string;
    endsOn: string;
    amount: string;
    approver: string | null;
    returned: string | null;
    released: string | null;
    proofDueOn: string | null;
    overdue: boolean;
    askedOn: string;
    escalationDays: number | null;
  };
  lines: ExpenseLine[];
  canAddProof: boolean;
  canSubmitProof: boolean;
  canCancel: boolean;
}

/** A file the phone has on disk for a line: what it is decides the field it goes in. */
export interface PickedReceipt {
  uri: string;
  name: string;
  kind: "photo" | "pdf" | "xml";
  /** Bytes, when the phone said it. */
  size: number | null;
  /** Width × height of a photo, when the phone said it. */
  pixels: number | null;
  mimeType: string | null;
}

/** A line as the person writes it: the amount as typed, the receipt (photo or PDF) and the invoice (XML). */
export interface LineDraft {
  /** Only for the screen's list. */
  key: string;
  categoryId: string | null;
  amount: string;
  spentOn: string;
  description: string;
  overrunReason: string;
  receipt: PickedReceipt | null;
  invoice: PickedReceipt | null;
}

export interface ReimbursementDraft {
  reason: string;
  projectId: string | null;
  lines: LineDraft[];
}

type Renewed = (session: WorkerSession) => Promise<void>;

function path(slug: string, rest: string): string {
  return `/companies/${encodeURIComponent(slug)}/${rest}`;
}

function isNamedList(value: unknown): value is Named[] {
  return Array.isArray(value) && value.every((item) => isRecord(item) && typeof item["id"] === "string" && typeof item["name"] === "string");
}

function isRow(value: unknown): value is ExpenseRow {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["kindLabel"] === "string" && typeof value["startsOn"] === "string"
    && typeof value["endsOn"] === "string" && typeof value["reason"] === "string" && typeof value["amount"] === "string" && typeof value["status"] === "string"
    && typeof value["statusLabel"] === "string";
}

function isLimits(value: unknown): value is ExpenseLimits {
  return isRecord(value) && typeof value["maxLines"] === "number" && typeof value["photoKb"] === "number" && typeof value["documentKb"] === "number"
    && typeof value["xmlKb"] === "number";
}

function isCaps(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((cap) => typeof cap === "string");
}

function isExpenses(value: unknown): value is Expenses {
  if (!isRecord(value)) return false;
  const { requests } = value;
  return typeof value["today"] === "string" && typeof value["canAsk"] === "boolean" && typeof value["teamPending"] === "number" && Array.isArray(value["attention"])
    && isRecord(requests) && Array.isArray(requests["data"]) && requests["data"].every(isRow) && typeof requests["page"] === "number"
    && typeof requests["lastPage"] === "number" && isNamedList(value["categories"]) && isNamedList(value["projects"]) && isCaps(value["caps"]) && isLimits(value["limits"]);
}

function isLine(value: unknown): value is ExpenseLine {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["status"] === "string" && typeof value["category"] === "string"
    && typeof value["amount"] === "string" && Array.isArray(value["receipts"]) && typeof value["exceedsPolicy"] === "boolean";
}

function isDetail(value: unknown): value is ExpenseDetail {
  if (!isRecord(value)) return false;
  const { request } = value;
  return isRecord(request) && typeof request["id"] === "string" && typeof request["statusLabel"] === "string" && typeof request["reason"] === "string"
    && typeof request["amount"] === "string" && typeof request["startsOn"] === "string" && typeof request["endsOn"] === "string"
    && Array.isArray(value["lines"]) && value["lines"].every(isLine) && typeof value["canCancel"] === "boolean";
}

export async function fetchExpenses(slug: string, token: string, page: number): Promise<Expenses> {
  const read = await apiFetch(path(slug, `expenses?page=${String(page)}`), { sessionToken: token });
  if (!isExpenses(read)) throw new ApiError("invalid_response", 200);
  return read;
}

export async function fetchExpenseRequest(slug: string, token: string, id: string): Promise<ExpenseDetail> {
  const read = await apiFetch(path(slug, `expenses/requests/${encodeURIComponent(id)}`), { sessionToken: token });
  if (!isDetail(read)) throw new ApiError("invalid_response", 200);
  return read;
}

/** The file on disk as a Blob, under the name it was picked with: the server reads what it is from its content. */
async function append(form: FormData, field: string, file: PickedReceipt): Promise<void> {
  const blob = await (await fetch(file.uri)).blob();
  form.append(field, blob, file.name);
}

/**
 * The request as the portal sends it (snake_case, contract §3): each line's fields under `lines[n]`, nothing more inside a
 * line, and its files beside it as `invoice_n` (the XML) and `receipt_n` (a photo or a PDF). The days of the request are the
 * first and the last day spent.
 */
export async function reimbursementForm(draft: ReimbursementDraft): Promise<FormData> {
  const form = new FormData();
  const { startsOn, endsOn } = spanOf(draft.lines);
  form.append("reason", draft.reason.trim());
  if (draft.projectId !== null) form.append("project_id", draft.projectId);
  form.append("starts_on", startsOn);
  form.append("ends_on", endsOn);
  for (const [index, line] of draft.lines.entries()) {
    const field = (name: string) => `lines[${String(index)}][${name}]`;
    if (line.categoryId !== null) form.append(field("category_id"), line.categoryId);
    form.append(field("amount"), plainAmount(line.amount) ?? line.amount);
    form.append(field("spent_on"), line.spentOn);
    if (line.description.trim() !== "") form.append(field("description"), line.description.trim());
    if (line.overrunReason.trim() !== "") form.append(field("overrun_reason"), line.overrunReason.trim());
    if (line.invoice !== null) await append(form, `invoice_${String(index)}`, line.invoice);
    if (line.receipt !== null) await append(form, `receipt_${String(index)}`, line.receipt);
  }
  return form;
}

/** What the server refused (`expense_refused`), by field, or null for any other failure. */
function refusedFields(error: unknown): Record<string, string> | null {
  if (!(error instanceof ApiError) || error.code !== "expense_refused" || !isRecord(error.body) || !isRecord(error.body["fields"])) return null;
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(error.body["fields"])) if (typeof value === "string") fields[key] = value;
  return fields;
}

export type SubmitResult = { kind: "sent"; id: string } | { kind: "refused"; fields: Record<string, string> };

/**
 * Asks for a reimbursement, with recent proof. The form is built inside the call: when the server asks for proof, the
 * second try reads the files again.
 */
export async function submitReimbursement(session: WorkerSession, draft: ReimbursementDraft, onRenewed: Renewed): Promise<SubmitResult> {
  let sent: unknown;
  try {
    sent = await withProof(session, (token) => apiUpload(path(session.slug, "expenses/requests"), () => reimbursementForm(draft), token), onRenewed);
  } catch (error) {
    const fields = refusedFields(error);
    if (fields === null) throw error;
    return { kind: "refused", fields };
  }
  if (!isRecord(sent) || typeof sent["id"] !== "string") throw new ApiError("invalid_response", 201);
  return { kind: "sent", id: sent["id"] };
}

export type ExpenseCancelResult = { kind: "cancelled" } | { kind: "refused"; reason: string };

/** Cancels one of the person's requests, with recent proof; the screen reads it again to show its new state. */
export async function cancelExpense(session: WorkerSession, id: string, onRenewed: Renewed): Promise<ExpenseCancelResult> {
  try {
    await withProof(session, (token) => apiFetch(path(session.slug, `expenses/requests/${encodeURIComponent(id)}/cancel`), { method: "POST", sessionToken: token }), onRenewed);
    return { kind: "cancelled" };
  } catch (error) {
    const fields = refusedFields(error);
    if (fields === null) throw error;
    return { kind: "refused", reason: fields["request"] ?? Object.values(fields)[0] ?? "Esta solicitud ya no se puede cancelar." };
  }
}
