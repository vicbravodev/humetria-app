import type { Sent } from "../api";
import { plainAmount } from "../expense-form";
import { append, expensesPath, type ExpenseDetail, type Expenses } from "../expenses";
import { retriedLater, type QueuedExpense } from "./entry";
import type { ExpenseStore } from "./store";

/*
 * «Por subir» goes up (plan-app §4): one upload at a time, one entry at a time, in the order they were kept. GET / first
 * (what the server already has, and whether Gastos is off in the person's center), then each entry with the id the sheet gave
 * it: the server answers the same id with 200 or 409 when it already has it, so a cut upload is simply sent again.
 */

/** A read of the server: what it gave, nothing (no signal), or the status it refused with. */
export type Read<T> = { kind: "ok"; value: T } | { kind: "none" } | { kind: "refused"; status: number };

export interface UploadDeps {
  /** The phone's key now: only its entries go up. */
  owner: string;
  slug: string;
  /** The session of this moment: read before each request (Face ID may have opened another one meanwhile). */
  token: () => string | null;
  fetchIndex: (token: string) => Promise<Read<Expenses>>;
  fetchRequest: (token: string, requestId: string) => Promise<Read<ExpenseDetail>>;
  /** A multipart POST that never throws (`apiSend`, with a long timeout). */
  send: (path: string, build: () => Promise<FormData>, token: string) => Promise<Sent>;
  now: () => number;
  /** The entry being sent («Subiendo…»), then null. */
  sending?: (id: string | null) => void;
}

export interface Uploaded {
  /** The ids the server has now: their entries are gone. */
  uploaded: string[];
  /** When an entry waits to be tried again (now, if one is already due); null when none waits. */
  nextAt: number | null;
}

let running: Promise<Uploaded> | null = null;

/** One upload at a time: a call while one goes gets that one. */
export function runExpenseUpload(store: ExpenseStore, deps: UploadDeps): Promise<Uploaded> {
  if (running !== null) return running;
  const started = upload(store, deps).finally(() => {
    running = null;
  });
  running = started;
  return started;
}

function pathOf(slug: string, entry: QueuedExpense): string {
  return entry.target.kind === "pending"
    ? expensesPath(slug, "pending")
    : expensesPath(slug, `requests/${encodeURIComponent(entry.target.requestId)}/lines`);
}

/** The entry as the server takes it (docs/api/gastos.md §3.1 and «Agregar un gasto»). */
async function formOf(entry: QueuedExpense): Promise<FormData> {
  const form = new FormData();
  const { fields, files, target } = entry;
  form.append("id", entry.id);
  form.append("amount", plainAmount(fields.amount) ?? fields.amount);
  if (fields.categoryId !== null) form.append("category_id", fields.categoryId);
  form.append("spent_on", fields.spentOn);
  if (fields.description.trim() !== "") form.append("description", fields.description.trim());
  if (fields.overrunReason.trim() !== "") form.append("overrun_reason", fields.overrunReason.trim());
  if (target.kind === "advance" && target.paidWith !== null) form.append("paid_with", target.paidWith);
  if (target.kind === "pending" && entry.attempts > 0) form.append("from_queue", "1");
  if (files.invoice !== null) await append(form, "invoice", { uri: files.invoice.path, name: files.invoice.name });
  if (files.receipt !== null) await append(form, "receipt", { uri: files.receipt.path, name: files.receipt.name });
  return form;
}

/** What one answer does: the next entry goes, or this upload ends (no signal, no session, wait). */
type Step = "next" | "stop";

async function settle(store: ExpenseStore, deps: UploadDeps, entry: QueuedExpense, sent: Sent, uploaded: string[]): Promise<Step> {
  const { status } = sent;
  if (status === 200 || status === 201 || status === 409) {
    await store.remove(entry);
    uploaded.push(entry.id);
    return "next";
  }
  if (status === null) {
    await store.put(retriedLater(entry, deps.now(), null));
    return "stop";
  }
  if (status === 429) {
    await store.put(retriedLater(entry, deps.now(), sent.retryAfter));
    return "stop";
  }
  if (status === 401) return "stop";
  if (status >= 500) await store.put(retriedLater(entry, deps.now(), null));
  return "next";
}

async function nextAt(store: ExpenseStore, deps: UploadDeps): Promise<number | null> {
  const times = (await store.entriesOf(deps.owner)).flatMap((entry) => (entry.state === "queued" ? [Math.max(entry.nextAttemptAt, deps.now())] : []));
  return times.length === 0 ? null : Math.min(...times);
}

async function upload(store: ExpenseStore, deps: UploadDeps): Promise<Uploaded> {
  const uploaded: string[] = await send(store, deps);
  return { uploaded, nextAt: await nextAt(store, deps) };
}

async function send(store: ExpenseStore, deps: UploadDeps): Promise<string[]> {
  const uploaded: string[] = [];
  await store.dropOthers(deps.owner);

  const indexToken = deps.token();
  if (indexToken === null) return uploaded;
  const index = await deps.fetchIndex(indexToken);
  if (index.kind !== "ok") return uploaded;

  const listed = new Set(index.value.pending.data.map((draft) => draft.id.toLowerCase()));
  for (const entry of await store.entriesOf(deps.owner)) {
    if (entry.target.kind === "pending" && listed.has(entry.id)) {
      await store.remove(entry);
      uploaded.push(entry.id);
    }
  }

  const advances = new Set((await store.entriesOf(deps.owner)).flatMap((entry) => (entry.target.kind === "advance" && entry.state === "queued" ? [entry.target.requestId] : [])));
  for (const requestId of advances) {
    const token = deps.token();
    if (token === null) return uploaded;
    const read = await deps.fetchRequest(token, requestId);
    if (read.kind !== "ok") continue;
    const lines = new Set(read.value.lines.map((line) => line.id.toLowerCase()));
    for (const entry of await store.entriesOf(deps.owner)) {
      if (entry.target.kind === "advance" && entry.target.requestId === requestId && lines.has(entry.id)) {
        await store.remove(entry);
        uploaded.push(entry.id);
      }
    }
  }

  for (const entry of await store.entriesOf(deps.owner)) {
    if (entry.state !== "queued" || entry.nextAttemptAt > deps.now()) continue;
    const token = deps.token();
    if (token === null) break;

    deps.sending?.(entry.id);
    const sent = await deps.send(pathOf(deps.slug, entry), () => formOf(entry), token);
    deps.sending?.(null);

    if ((await settle(store, deps, entry, sent, uploaded)) === "stop") break;
  }

  return uploaded;
}
