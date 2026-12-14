import type { WorkerSession } from "../types/worker";
import { API_BASE, ApiError, apiFetch, apiUpload } from "./api";
import { orRefused, type FileSource, type ReceiptFiles, type Refused } from "./expense-drafts";
import { plainAmount } from "./expense-form";
import { append, expensesPath, isLine, type ExpenseLine } from "./expenses";
import { isRecord } from "./guards";
import { withFreshProof } from "./proof";

/*
 * Advances and what was asked for already (docs/api/gastos.md §4, §4b): every step here asks for money or moves it, so each
 * takes the face every time (`withFreshProof`). What was spent of an advance is added through the queue («Por subir»), like
 * an expense kept.
 */

type Renewed = (session: WorkerSession) => Promise<void>;

function requestPath(slug: string, id: string, rest = ""): string {
  return expensesPath(slug, `requests/${encodeURIComponent(id)}${rest}`);
}

function linePath(slug: string, requestId: string, lineId: string, rest: string): string {
  return requestPath(slug, requestId, `/lines/${encodeURIComponent(lineId)}${rest}`);
}

function idOf(answer: unknown, status: number): string {
  if (!isRecord(answer) || typeof answer["id"] !== "string") throw new ApiError("invalid_response", status);
  return answer["id"];
}

/** A concept of what the person estimates: a category, an amount, and why it goes past the policy. */
export interface AdvanceConcept {
  categoryId: string;
  amount: string;
  overrunReason: string;
}

export interface AdvanceAsk {
  reason: string;
  projectId: string | null;
  startsOn: string;
  endsOn: string;
  lines: AdvanceConcept[];
}

/** Asks for an advance with the portal's fields, after the face; what is wrong comes by the index of each concept (`lines.{i}.*`). */
export function askAdvance(session: WorkerSession, ask: AdvanceAsk, onRenewed: Renewed): Promise<{ kind: "asked"; id: string } | Refused> {
  const body = {
    reason: ask.reason.trim(),
    project_id: ask.projectId,
    starts_on: ask.startsOn,
    ends_on: ask.endsOn,
    lines: ask.lines.map((line) => {
      const concept: Record<string, string> = { category_id: line.categoryId, amount: plainAmount(line.amount) ?? line.amount };
      if (line.overrunReason.trim() !== "") concept["overrun_reason"] = line.overrunReason.trim();
      return concept;
    }),
  };
  return orRefused(async (): Promise<{ kind: "asked"; id: string }> => {
    const asked = await withFreshProof(session, (token) => apiFetch(expensesPath(session.slug, "advances"), { method: "POST", sessionToken: token, body }), onRenewed, "Confirme que es usted para pedir el anticipo");
    return { kind: "asked", id: idOf(asked, 201) };
  });
}

/** Another receipt for a line (of an advance being proven, or rejected in review), and why it went past the policy. */
export interface LineReceipt extends ReceiptFiles {
  overrunReason?: string;
}

/** Changes the receipt of a line, after the face. */
export function replaceLineReceipt(session: WorkerSession, requestId: string, lineId: string, files: LineReceipt, onRenewed: Renewed): Promise<{ kind: "saved"; line: ExpenseLine } | Refused> {
  return orRefused(async (): Promise<{ kind: "saved"; line: ExpenseLine }> => {
    const saved = await withFreshProof(session, (token) => apiUpload(linePath(session.slug, requestId, lineId, "/receipt"), async () => {
      const form = new FormData();
      if (files.invoice !== null) await append(form, "invoice", files.invoice);
      if (files.receipt !== null) await append(form, "receipt", files.receipt);
      const why = files.overrunReason?.trim() ?? "";
      if (why !== "") form.append("overrun_reason", why);
      return form;
    }, token), onRenewed, "Confirme que es usted para cambiar el comprobante");
    if (!isRecord(saved) || !isLine(saved["line"])) throw new ApiError("invalid_response", 200);
    return { kind: "saved", line: saved["line"] };
  });
}

/** Takes a line off, after the face: it may close the request. */
export function removeLine(session: WorkerSession, requestId: string, lineId: string, onRenewed: Renewed): Promise<{ kind: "removed" } | Refused> {
  return orRefused(async (): Promise<{ kind: "removed" }> => {
    await withFreshProof(session, (token) => apiFetch(linePath(session.slug, requestId, lineId, "/remove"), { method: "POST", sessionToken: token }), onRenewed, "Confirme que es usted para quitar el gasto");
    return { kind: "removed" };
  });
}

/** A file of the receipt of a line, with the session. */
export function lineFileUri(session: WorkerSession, requestId: string, lineId: string, kind: "xml" | "pdf" | "photo"): FileSource {
  return { uri: `${API_BASE}${linePath(session.slug, requestId, lineId, "/file")}?kind=${kind}`, headers: { Authorization: `Bearer ${session.token}` } };
}

/** Sends the proof of an advance after the face, with why each line went past the policy, by its id (`lines.{id}.*` when refused). */
export function submitProof(session: WorkerSession, requestId: string, overrunReasons: Record<string, string>, onRenewed: Renewed): Promise<{ kind: "sent"; id: string } | Refused> {
  const reasons: Record<string, string> = {};
  for (const [id, why] of Object.entries(overrunReasons)) if (why.trim() !== "") reasons[id] = why.trim();
  return orRefused(async (): Promise<{ kind: "sent"; id: string }> => {
    const sent = await withFreshProof(session, (token) => apiFetch(requestPath(session.slug, requestId, "/proof"), { method: "POST", sessionToken: token, body: { overrun_reasons: reasons } }), onRenewed, "Confirme que es usted para enviar la comprobación");
    return { kind: "sent", id: idOf(sent, 200) };
  });
}

/** «No gasté nada», after the face: the whole advance is to be returned. */
export function nothingSpent(session: WorkerSession, requestId: string, onRenewed: Renewed): Promise<{ kind: "sent"; id: string } | Refused> {
  return orRefused(async (): Promise<{ kind: "sent"; id: string }> => {
    const sent = await withFreshProof(session, (token) => apiFetch(requestPath(session.slug, requestId, "/nothing-spent"), { method: "POST", sessionToken: token }), onRenewed, "Confirme que es usted para decir que no gastó nada");
    return { kind: "sent", id: idOf(sent, 200) };
  });
}
