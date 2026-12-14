import type { WorkerSession } from "../types/worker";
import { ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";
import { withFreshProof } from "./proof";

/* «Mis gastos» (docs/api/gastos.md in the backend): the person's own requests, one of them, and a cancel. */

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

/** What a request from the app takes: lines, expenses kept to ask for later, and the weight of each file in KB. */
export interface ExpenseLimits {
  maxLines: number;
  maxPending: number;
  photoKb: number;
  documentKb: number;
  xmlKb: number;
}

/** What proves an expense kept to ask for later; null is «Falta comprobante». */
export type DraftReceipt = "xml" | "pdf" | "photo";

/** An expense kept to ask for later («Por enviar», docs/api/gastos.md §1): its own id, the one the phone gave it. */
export interface Draft {
  id: string;
  /** Its name, even when the category was archived. */
  category: string;
  categoryId: string | null;
  amount: string;
  spentOn: string;
  description: string | null;
  exceedsPolicy: boolean;
  overrunReason: string | null;
  receipt: DraftReceipt | null;
  /** With an invoice: who issued it (its name or its RFC) and its total. */
  invoice: { issuer: string | null; total: string } | null;
}

/** All of «Por enviar», unpaged: `total` adds all of it, `missingReceipts` counts those without receipt. */
export interface PendingList {
  data: Draft[];
  total: string;
  missingReceipts: number;
}

/** An advance whose money was given and is being proven: where what was spent may go (P11). */
export interface OpenAdvance {
  id: string;
  reason: string;
  released: string;
  left: string;
  proofDueOn: string | null;
}

export interface Expenses {
  today: string;
  canAsk: boolean;
  /** Gastos off in the person's center: everything is seen and nothing changes. */
  frozen: boolean;
  canAskAdvance: boolean;
  /** The team's requests waiting for the person as a manager: answered on the web portal. */
  teamPending: number;
  attention: ExpenseAttention[];
  openAdvances: OpenAdvance[];
  pending: PendingList;
  requests: { data: ExpenseRow[]; page: number; lastPage: number; total: number };
  categories: Named[];
  projects: Named[];
  /** The business days after an advance's last day to prove it. */
  proofBusinessDays: number;
  /** The most the policy takes per line of each category, by category id, in pesos. */
  caps: Record<string, string>;
  noInvoice: NoInvoice | null;
  limits: ExpenseLimits;
}

/** The caps without invoice: of each receipt, of the request, and what is left of the request's. */
export interface NoInvoice {
  perExpense: string | null;
  perRequest: string | null;
  left: string | null;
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
  /** Of an advance whose money was given; null for a reimbursement or an advance not given yet. */
  balance: Balance | null;
  canAddProof: boolean;
  canSubmitProof: boolean;
  missingReceipts: number;
  canDeclareNothing: boolean;
  canCancel: boolean;
  today: string;
  categories: Named[];
  noInvoice: NoInvoice | null;
  caps: Record<string, string>;
}

/** How an advance closed: what was left over to return, what was paid back, or exact; null while it is open. */
export type AdvanceOutcome = "return" | "pay" | "exact";

/** The money of an advance: given, proven, left, and how it ended (§2). */
export interface Balance {
  released: string;
  proven: string;
  left: string;
  outcome: AdvanceOutcome | null;
  outcomeAmount: string | null;
  shortfallId: string | null;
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

type Renewed = (session: WorkerSession) => Promise<void>;

function path(slug: string, rest: string): string {
  return `/companies/${encodeURIComponent(slug)}/${rest}`;
}

/** A route of «Gastos» in the app: `/companies/{slug}/expenses/{rest}`. */
export function expensesPath(slug: string, rest: string): string {
  return path(slug, rest === "" ? "expenses" : `expenses/${rest}`);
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
  return isRecord(value) && typeof value["maxLines"] === "number" && typeof value["maxPending"] === "number" && typeof value["photoKb"] === "number" && typeof value["documentKb"] === "number"
    && typeof value["xmlKb"] === "number";
}

function isCaps(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((cap) => typeof cap === "string");
}

function isText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

const DRAFT_RECEIPTS: readonly DraftReceipt[] = ["xml", "pdf", "photo"];

function isDraftReceipt(value: unknown): value is DraftReceipt | null {
  return value === null || DRAFT_RECEIPTS.some((receipt) => receipt === value);
}

export function isDraft(value: unknown): value is Draft {
  if (!isRecord(value)) return false;
  const { invoice } = value;
  return typeof value["id"] === "string" && typeof value["category"] === "string" && isText(value["categoryId"]) && typeof value["amount"] === "string"
    && typeof value["spentOn"] === "string" && isText(value["description"]) && typeof value["exceedsPolicy"] === "boolean" && isText(value["overrunReason"])
    && isDraftReceipt(value["receipt"]) && (invoice === null || (isRecord(invoice) && isText(invoice["issuer"]) && typeof invoice["total"] === "string"));
}

function isPendingList(value: unknown): value is PendingList {
  return isRecord(value) && Array.isArray(value["data"]) && value["data"].every(isDraft) && typeof value["total"] === "string" && typeof value["missingReceipts"] === "number";
}

function isOpenAdvance(value: unknown): value is OpenAdvance {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["reason"] === "string" && typeof value["released"] === "string"
    && typeof value["left"] === "string" && isText(value["proofDueOn"]);
}

function isNoInvoice(value: unknown): value is NoInvoice | null {
  return value === null || (isRecord(value) && isText(value["perExpense"]) && isText(value["perRequest"]) && isText(value["left"]));
}

export function isExpenses(value: unknown): value is Expenses {
  if (!isRecord(value)) return false;
  const { requests, openAdvances } = value;
  return typeof value["today"] === "string" && typeof value["canAsk"] === "boolean" && typeof value["frozen"] === "boolean" && typeof value["canAskAdvance"] === "boolean"
    && typeof value["teamPending"] === "number" && Array.isArray(value["attention"]) && Array.isArray(openAdvances) && openAdvances.every(isOpenAdvance)
    && isPendingList(value["pending"]) && isRecord(requests) && Array.isArray(requests["data"]) && requests["data"].every(isRow) && typeof requests["page"] === "number"
    && typeof requests["lastPage"] === "number" && isNamedList(value["categories"]) && isNamedList(value["projects"]) && typeof value["proofBusinessDays"] === "number"
    && isCaps(value["caps"]) && isNoInvoice(value["noInvoice"]) && isLimits(value["limits"]);
}

export function isLine(value: unknown): value is ExpenseLine {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["status"] === "string" && typeof value["category"] === "string"
    && typeof value["amount"] === "string" && Array.isArray(value["receipts"]) && typeof value["exceedsPolicy"] === "boolean";
}

const OUTCOMES: readonly AdvanceOutcome[] = ["return", "pay", "exact"];

function isBalance(value: unknown): value is Balance | null {
  if (value === null) return true;
  if (!isRecord(value)) return false;
  const { outcome } = value;
  return typeof value["released"] === "string" && typeof value["proven"] === "string" && typeof value["left"] === "string"
    && (outcome === null || OUTCOMES.some((known) => known === outcome)) && isText(value["outcomeAmount"]) && isText(value["shortfallId"]);
}

function isDetail(value: unknown): value is ExpenseDetail {
  if (!isRecord(value)) return false;
  const { request } = value;
  return isRecord(request) && typeof request["id"] === "string" && typeof request["statusLabel"] === "string" && typeof request["reason"] === "string"
    && typeof request["amount"] === "string" && typeof request["startsOn"] === "string" && typeof request["endsOn"] === "string"
    && Array.isArray(value["lines"]) && value["lines"].every(isLine) && isBalance(value["balance"]) && typeof value["canAddProof"] === "boolean"
    && typeof value["canSubmitProof"] === "boolean" && typeof value["missingReceipts"] === "number" && typeof value["canDeclareNothing"] === "boolean"
    && typeof value["canCancel"] === "boolean" && typeof value["today"] === "string" && isNamedList(value["categories"]) && isNoInvoice(value["noInvoice"]) && isCaps(value["caps"]);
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
export async function append(form: FormData, field: string, file: Pick<PickedReceipt, "uri" | "name">): Promise<void> {
  const blob = await (await fetch(file.uri)).blob();
  form.append(field, blob, file.name);
}

/**
 * What the server refused, by field: `expense_refused`, or `center_disabled` (Gastos off in the person's center, said on
 * `request`); null for any other failure.
 */
export function refusedFields(error: unknown): Record<string, string> | null {
  if (!(error instanceof ApiError) || (error.code !== "expense_refused" && error.code !== "center_disabled") || !isRecord(error.body) || !isRecord(error.body["fields"])) return null;
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(error.body["fields"])) if (typeof value === "string") fields[key] = value;
  return fields;
}

/**
 * What can be done to a line already sent (§4): change its receipt and take it off, of an advance being proven (while it takes
 * expenses), or of a
 * rejected line while the request is in review. The only expense is never taken off: the server says to cancel instead.
 */
export function lineActions(detail: ExpenseDetail, line: ExpenseLine): { replace: boolean; remove: boolean } {
  const { kind, status } = detail.request;
  const open = line.phase === "actual" && ((kind === "advance" && status === "released" && detail.canAddProof) || (status === "in_review" && line.status === "rejected"));
  const actual = detail.lines.filter((each) => each.phase === "actual").length;
  return { replace: open, remove: open && actual > 1 };
}

export type ExpenseCancelResult ={ kind: "cancelled" } | { kind: "refused"; reason: string };

/** Cancels one of the person's requests after the face or the finger; the screen reads it again to show its new state. */
export async function cancelExpense(session: WorkerSession, id: string, onRenewed: Renewed): Promise<ExpenseCancelResult> {
  try {
    await withFreshProof(
      session,
      (token) => apiFetch(path(session.slug, `expenses/requests/${encodeURIComponent(id)}/cancel`), { method: "POST", sessionToken: token }),
      onRenewed,
      "Confirme que es usted para cancelar",
    );
    return { kind: "cancelled" };
  } catch (error) {
    const fields = refusedFields(error);
    if (fields === null) throw error;
    return { kind: "refused", reason: fields["request"] ?? Object.values(fields)[0] ?? "Esta solicitud ya no se puede cancelar." };
  }
}
