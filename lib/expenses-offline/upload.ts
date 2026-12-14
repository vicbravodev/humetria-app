import type { Sent } from "../api";
import { plainAmount } from "../expense-form";
import { append, expensesPath, type ExpenseDetail, type Expenses } from "../expenses";
import { isRecord } from "../guards";
import { isTooOld, keptAs, noted, retriedLater, type QueuedExpense } from "./entry";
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

/**
 * More than this between keeping an expense and sending it, and it waited on the phone for signal: it says `from_queue`.
 * A save with signal goes up in seconds.
 */
const WAITED_MS = 60_000;

/** It went to «Por enviar» from the queue: it was tried before, or it waited more than a minute since it was kept. */
function fromQueue(entry: QueuedExpense, now: number): boolean {
  return entry.target.kind === "pending" && (entry.attempts > 0 || now - entry.createdAt > WAITED_MS);
}

/** The entry as the server takes it (docs/api/gastos.md §3.1 and «Agregar un gasto»); an advance's line never says `from_queue`. */
async function formOf(entry: QueuedExpense, now: number): Promise<FormData> {
  const form = new FormData();
  const { fields, files, target } = entry;
  form.append("id", entry.id);
  form.append("amount", plainAmount(fields.amount) ?? fields.amount);
  if (fields.categoryId !== null) form.append("category_id", fields.categoryId);
  form.append("spent_on", fields.spentOn);
  if (fields.description.trim() !== "") form.append("description", fields.description.trim());
  if (fields.overrunReason.trim() !== "") form.append("overrun_reason", fields.overrunReason.trim());
  if (target.kind === "advance" && target.paidWith !== null) form.append("paid_with", target.paidWith);
  if (fromQueue(entry, now)) form.append("from_queue", "1");
  if (files.invoice !== null) await append(form, "invoice", { uri: files.invoice.path, name: files.invoice.name });
  if (files.receipt !== null) await append(form, "receipt", { uri: files.receipt.path, name: files.receipt.name });
  return form;
}

/** What one answer does: the next entry goes, or this upload ends (no signal, no session, wait). */
type Step = "next" | "stop";

const NOT_TAKEN = "No se pudo subir este gasto.";
const FILE_GONE = "El archivo ya no está en el teléfono.";
const TOO_OLD = "Lleva 30 días sin subirse.";

/** The fields of a refusal, in the order the server gave them. */
function fieldsOf(json: unknown): [string, string][] {
  if (!isRecord(json) || !isRecord(json["fields"])) return [];
  return Object.entries(json["fields"]).flatMap(([key, value]): [string, string][] => (typeof value === "string" ? [[key, value]] : []));
}

function codeOf(json: unknown): string | null {
  return isRecord(json) && typeof json["code"] === "string" ? json["code"] : null;
}

async function nextAt(store: ExpenseStore, deps: UploadDeps): Promise<number | null> {
  const times = (await store.entriesOf(deps.owner)).flatMap((entry) => (entry.state === "queued" ? [Math.max(entry.nextAttemptAt, deps.now())] : []));
  return times.length === 0 ? null : Math.min(...times);
}

async function upload(store: ExpenseStore, deps: UploadDeps): Promise<Uploaded> {
  const uploaded = await new Upload(store, deps).run();
  return { uploaded, nextAt: await nextAt(store, deps) };
}

class Upload {
  private readonly uploaded: string[] = [];
  private frozen = false;

  constructor(private readonly store: ExpenseStore, private readonly deps: UploadDeps) {}

  async run(): Promise<string[]> {
    const { store, deps } = this;
    await store.dropOthers(deps.owner);

    const indexToken = deps.token();
    if (indexToken === null) return this.uploaded;
    const index = await deps.fetchIndex(indexToken);
    if (index.kind !== "ok") return this.uploaded;

    const listed = new Set(index.value.pending.data.map((draft) => draft.id.toLowerCase()));
    for (const entry of await this.entries()) {
      if (entry.target.kind === "pending" && listed.has(entry.id)) await this.arrived(entry);
    }
    await this.freeze(index.value.frozen);

    const advances = new Set((await this.entries()).flatMap((entry) => (entry.target.kind === "advance" && entry.state === "queued" ? [entry.target.requestId] : [])));
    for (const requestId of advances) {
      if ((await this.dropLines(requestId)) === "stop") return this.uploaded;
    }

    for (const entry of await this.entries()) {
      if (entry.state !== "queued") continue;
      if (isTooOld(entry, deps.now())) {
        await store.put(keptAs(entry, TOO_OLD));
        continue;
      }
      if (entry.nextAttemptAt > deps.now() || (this.frozen && entry.target.kind === "pending")) continue;
      if (!(await this.hasFiles(entry))) {
        await store.put(keptAs(entry, FILE_GONE));
        continue;
      }
      const token = deps.token();
      if (token === null) break;

      deps.sending?.(entry.id);
      const at = deps.now();
      const sent = await deps.send(pathOf(deps.slug, entry), () => formOf(entry, at), token);
      deps.sending?.(null);

      if ((await this.settle(entry, sent)) === "stop") break;
    }

    return this.uploaded;
  }

  private async hasFiles(entry: QueuedExpense): Promise<boolean> {
    for (const file of [entry.files.invoice, entry.files.receipt]) {
      if (file !== null && !(await this.store.exists(file.path))) return false;
    }
    return true;
  }

  private entries(): Promise<QueuedExpense[]> {
    return this.store.entriesOf(this.deps.owner);
  }

  private async arrived(entry: QueuedExpense): Promise<void> {
    await this.store.remove(entry);
    this.uploaded.push(entry.id);
  }

  /** Gastos off in the center (GET / `frozen`, or `center_disabled`): what goes to «Por enviar» waits, with the note. */
  private async freeze(frozen: boolean): Promise<void> {
    this.frozen = frozen;
    const note = frozen ? "frozen" : null;
    for (const entry of await this.entries()) {
      if (entry.target.kind === "pending" && entry.state === "queued" && entry.note !== note) await this.store.put(noted(entry, note));
    }
  }

  /** What the advance already has among its lines went up before (GET / does not list lines, D2). */
  private async dropLines(requestId: string): Promise<Step> {
    const token = this.deps.token();
    if (token === null) return "stop";
    const read = await this.deps.fetchRequest(token, requestId);
    if (read.kind === "refused" && read.status === 401) return "stop";
    if (read.kind !== "ok") return "next";
    const lines = new Set(read.value.lines.map((line) => line.id.toLowerCase()));
    for (const entry of await this.entries()) {
      if (entry.target.kind === "advance" && entry.target.requestId === requestId && lines.has(entry.id)) await this.arrived(entry);
    }
    return "next";
  }

  private async settle(entry: QueuedExpense, sent: Sent): Promise<Step> {
    const { store, deps } = this;
    const { status, json } = sent;
    if (status === 200 || status === 201 || (status === 409 && codeOf(json) === "already_sent")) {
      await this.arrived(entry);
      return "next";
    }
    if (status === null || status === 429) {
      await store.put(retriedLater(entry, deps.now(), status === 429 ? sent.retryAfter : null));
      return "stop";
    }
    if (status === 401) return "stop";
    if (status >= 500) {
      await store.put(retriedLater(entry, deps.now(), null));
      return "next";
    }
    if (status === 422) return this.refused(entry, json);
    if (status === 404) return this.notFound(entry);
    await store.put(keptAs(entry, NOT_TAKEN));
    return "next";
  }

  /**
   * The same 404 (`not_found`) says «this id is someone else's» and «Gastos is off in the company» (D4): GET / tells them
   * apart. Off, everything waits; on, this one is kept.
   */
  private async notFound(entry: QueuedExpense): Promise<Step> {
    const token = this.deps.token();
    if (token === null) return "stop";
    const index = await this.deps.fetchIndex(token);
    if (index.kind !== "ok") return "stop";
    await this.store.put(keptAs(entry, NOT_TAKEN));
    return "next";
  }

  private async refused(entry: QueuedExpense, json: unknown): Promise<Step> {
    if (codeOf(json) === "center_disabled" && entry.target.kind === "pending") {
      await this.freeze(true);
      return "next";
    }
    if (entry.target.kind === "advance") {
      // The server checks a line before its id (D3): a retry of one it already has can be refused for its own receipt.
      await this.dropLines(entry.target.requestId);
      if (!(await this.entries()).some((known) => known.id === entry.id)) return "next";
    }
    const [first] = fieldsOf(json);
    const closed = entry.target.kind === "advance" && first?.[0] === "request" ? "closed" : null;
    await this.store.put(keptAs(entry, first?.[1] ?? NOT_TAKEN, closed));
    return "next";
  }
}
