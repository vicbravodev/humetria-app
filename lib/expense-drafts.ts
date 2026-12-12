import type { WorkerSession } from "../types/worker";
import { API_BASE, ApiError, apiFetch, apiUpload } from "./api";
import { plainAmount } from "./expense-form";
import { append, expensesPath, isDraft, isLine, refusedFields, type Draft, type ExpenseLine, type PickedReceipt } from "./expenses";
import { isRecord } from "./guards";
import { confirmLocally, withFreshProof } from "./proof";

/*
 * «Por enviar» (docs/api/gastos.md §3): what the person keeps to ask for later, on the server. Reading an invoice, changing
 * or dropping an expense go with the session alone; putting its receipt asks for the face on the phone first; asking for the
 * reimbursement and moving one to an advance take the face every time (`withFreshProof`), as the server takes a recent proof.
 */

type Renewed = (session: WorkerSession) => Promise<void>;

export type Refused = { kind: "refused"; fields: Record<string, string> };

/** How an expense of an advance was paid (C-27); the server takes `own` when nothing is said. */
export type PaidWith = "own" | "company_card" | "company_wallet";

/** What the server read of an invoice before it is kept (§3.2). */
export interface ReadInvoice {
  issuer: string;
  issuedOn: string;
  total: string;
  categoryId: string | null;
  forCompany: boolean;
}

function isReadInvoice(value: unknown): value is ReadInvoice {
  return isRecord(value) && typeof value["issuer"] === "string" && typeof value["issuedOn"] === "string" && typeof value["total"] === "string"
    && (value["categoryId"] === null || typeof value["categoryId"] === "string") && typeof value["forCompany"] === "boolean";
}

/** Runs a call and turns the server's refusal by field into a result; any other failure goes through. */
export async function orRefused<T>(call: () => Promise<T>): Promise<T | Refused> {
  try {
    return await call();
  } catch (error) {
    const fields = refusedFields(error);
    if (fields === null) throw error;
    return { kind: "refused", fields };
  }
}

function pendingOf(answer: unknown, status: number): { kind: "saved"; pending: Draft } {
  if (!isRecord(answer) || !isDraft(answer["pending"])) throw new ApiError("invalid_response", status);
  return { kind: "saved", pending: answer["pending"] };
}

function draftPath(slug: string, id: string, rest = ""): string {
  return expensesPath(slug, `pending/${encodeURIComponent(id)}${rest}`);
}

/** Reads an invoice (its XML) before the expense is kept: who issued it, when, its total and the category it falls in. */
export function readInvoice(session: WorkerSession, invoice: PickedReceipt): Promise<{ kind: "read"; invoice: ReadInvoice } | Refused> {
  return orRefused(async () => {
    const read = await apiUpload(expensesPath(session.slug, "invoices/read"), async () => {
      const form = new FormData();
      await append(form, "invoice", invoice);
      return form;
    }, session.token);
    if (!isReadInvoice(read)) throw new ApiError("invalid_response", 200);
    return { kind: "read", invoice: read };
  });
}

/** What the person changes of an expense they keep; a blank description or why it went past the policy takes it off. */
export interface PendingChanges {
  amount?: string;
  categoryId?: string;
  spentOn?: string;
  description?: string;
  overrunReason?: string;
}

/** Changes an expense kept to ask for later: only what changed goes (§3.3). */
export function updatePending(session: WorkerSession, id: string, changes: PendingChanges): Promise<{ kind: "saved"; pending: Draft } | Refused> {
  const body: Record<string, string> = {};
  if (changes.amount !== undefined) body["amount"] = plainAmount(changes.amount) ?? changes.amount;
  if (changes.categoryId !== undefined) body["category_id"] = changes.categoryId;
  if (changes.spentOn !== undefined) body["spent_on"] = changes.spentOn;
  if (changes.description !== undefined) body["description"] = changes.description.trim();
  if (changes.overrunReason !== undefined) body["overrun_reason"] = changes.overrunReason.trim();
  return orRefused(async () => pendingOf(await apiFetch(draftPath(session.slug, id), { method: "POST", sessionToken: session.token, body }), 200));
}

/** The XML of an invoice, the photo or the PDF of the receipt: at least one. */
export interface ReceiptFiles {
  invoice: PickedReceipt | null;
  receipt: PickedReceipt | null;
}

/**
 * Puts the receipt an expense waited for, or another instead (§3.4): the face on the phone first, then the files with the
 * session alone. A cancel asks nothing of the server (`cancelled`).
 */
export async function attachPendingReceipt(session: WorkerSession, id: string, files: ReceiptFiles): Promise<{ kind: "saved"; pending: Draft } | Refused> {
  if (!(await confirmLocally("Confirme que es usted para guardar el comprobante"))) throw new ApiError("cancelled", 0);
  return orRefused(async () => pendingOf(await apiUpload(draftPath(session.slug, id, "/receipt"), async () => {
    const form = new FormData();
    if (files.invoice !== null) await append(form, "invoice", files.invoice);
    if (files.receipt !== null) await append(form, "receipt", files.receipt);
    return form;
  }, session.token), 200));
}

/** Drops an expense kept to ask for later, with its receipt: it cannot be undone (§3.6). */
export function deletePending(session: WorkerSession, id: string): Promise<{ kind: "deleted" } | Refused> {
  return orRefused(async () => {
    await apiFetch(draftPath(session.slug, id, "/delete"), { method: "POST", sessionToken: session.token });
    return { kind: "deleted" };
  });
}

/** Where the phone opens a file of the server's, with the session (an image source or a download). */
export interface FileSource {
  uri: string;
  headers: Record<string, string>;
}

/** The photo or the PDF of an expense kept (§3.5); never its XML. */
export function pendingFileUri(session: WorkerSession, id: string, kind: "photo" | "pdf"): FileSource {
  return { uri: `${API_BASE}${draftPath(session.slug, id, "/file")}?kind=${kind}`, headers: { Authorization: `Bearer ${session.token}` } };
}

/** The advance an expense goes to, how it was paid when the person said it (D17), and why it went past the policy. */
export interface MoveTo {
  requestId: string;
  paidWith?: PaidWith;
  overrunReason?: string;
}

/** Moves an expense kept to an advance whose money was given, after the face (§3.8): it becomes a line of what was spent. */
export function movePending(session: WorkerSession, id: string, to: MoveTo, onRenewed: Renewed): Promise<{ kind: "moved"; line: ExpenseLine } | Refused> {
  const body: Record<string, string> = { request_id: to.requestId };
  if (to.paidWith !== undefined) body["paid_with"] = to.paidWith;
  const why = to.overrunReason?.trim() ?? "";
  if (why !== "") body["overrun_reason"] = why;
  return orRefused(async () => {
    const moved = await withFreshProof(session, (token) => apiFetch(draftPath(session.slug, id, "/move"), { method: "POST", sessionToken: token, body }), onRenewed, "Confirme que es usted para pasarlo al anticipo");
    if (!isRecord(moved) || !isLine(moved["line"])) throw new ApiError("invalid_response", 201);
    return { kind: "moved", line: moved["line"] };
  });
}

/** A reimbursement of expenses kept: which ones, what for, and why each one went past the policy, by its id. */
export interface ReimbursementAsk {
  pendingIds: string[];
  reason: string;
  overrunReasons: Record<string, string>;
  /** The design asks for none (D20); the server takes one. */
  projectId?: string | null;
}

const GONE = "Uno de los gastos ya no está en sus gastos por enviar. Recargue la lista.";

/** One of the expenses is no longer in «Por enviar» (sent on a retry, or dropped): the list is old. */
function isGone(fields: Record<string, string>): boolean {
  return Object.entries(fields).some(([key, message]) => key.startsWith("pending_ids.") || (key === "pending_ids" && message === GONE));
}

/**
 * Asks to be reimbursed for expenses kept, after the face (§3.7). What is missing of each expense comes by its id, all at
 * once; an expense that is gone says the list is old (`gone`). A failure without answer goes through: it may have gone.
 */
export async function sendReimbursement(session: WorkerSession, ask: ReimbursementAsk, onRenewed: Renewed): Promise<{ kind: "sent"; id: string } | { kind: "gone" } | Refused> {
  const overrunReasons: Record<string, string> = {};
  for (const [id, why] of Object.entries(ask.overrunReasons)) if (why.trim() !== "") overrunReasons[id] = why.trim();
  const body = { pending_ids: ask.pendingIds, reason: ask.reason.trim(), project_id: ask.projectId ?? null, overrun_reasons: overrunReasons };
  const result = await orRefused(async (): Promise<{ kind: "sent"; id: string }> => {
    const sent = await withFreshProof(session, (token) => apiFetch(expensesPath(session.slug, "requests"), { method: "POST", sessionToken: token, body }), onRenewed, "Confirme que es usted para pedir el reembolso");
    if (!isRecord(sent) || typeof sent["id"] !== "string") throw new ApiError("invalid_response", 201);
    return { kind: "sent", id: sent["id"] };
  });
  return result.kind === "refused" && isGone(result.fields) ? { kind: "gone" } : result;
}
