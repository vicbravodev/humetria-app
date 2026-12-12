import type { PaidWith } from "../expense-drafts";
import { isRecord } from "../guards";
import { delayFor } from "../offline/delivery";

/*
 * An expense kept on the phone until it goes up («Por subir», plan-app §4): pure, the storage is `store.ts`. There is no
 * «uploading» state: an upload under way is a flag in memory, and one that was cut is still `queued` (the server answers the
 * same id with 200 or 409 the second time).
 */

export const EXPENSE_QUEUE_SCHEMA = 1;

/** The most an entry waits for signal before the person is told (`kept`). */
const OLDEST_MS = 30 * 86_400_000;

/** Where it goes: «Por enviar», or what was spent of an advance whose money was given. */
export type Target = { kind: "pending" } | { kind: "advance"; requestId: string; paidWith: PaidWith | null };

export interface EntryFields {
  amount: string;
  categoryId: string | null;
  spentOn: string;
  description: string;
  overrunReason: string;
}

/** A file copied into the app's storage: its path there and the name it was picked with. */
export interface StoredFile {
  path: string;
  name: string;
}

export interface EntryFiles {
  invoice: StoredFile | null;
  receipt: (StoredFile & { kind: "photo" | "pdf" }) | null;
}

export interface QueuedExpense {
  schema: number;
  /** The id the capture sheet gave it, the same on every try, in lower case. */
  id: string;
  /** The phone's key (`deviceKeyId`): one key is one person on this phone (D1). */
  owner: string;
  /** The phone's clock, in milliseconds. */
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  target: Target;
  fields: EntryFields;
  files: EntryFiles;
  /** `queued` waits for signal; `kept` is one the server did not take, with its reason, until the person acts. */
  state: "queued" | "kept";
  reason: string | null;
  /**
   * `frozen`: Gastos is off in the person's center while it waits (one to «Por enviar» waits). `closed`: kept because its
   * advance no longer takes expenses; the row also offers «Mandarlo a Por enviar» (`toPending`).
   */
  note: "frozen" | "closed" | null;
}

export function newEntry(entry: Pick<QueuedExpense, "id" | "owner" | "createdAt" | "target" | "fields" | "files">): QueuedExpense {
  return {
    schema: EXPENSE_QUEUE_SCHEMA,
    id: entry.id.toLowerCase(),
    owner: entry.owner,
    createdAt: entry.createdAt,
    attempts: 0,
    nextAttemptAt: 0,
    target: entry.target,
    fields: entry.fields,
    files: entry.files,
    state: "queued",
    reason: null,
    note: null,
  };
}

/** Its key in the store: the order it was kept in, then its id. */
export function entryKey(entry: Pick<QueuedExpense, "createdAt" | "id">): string {
  return `entry/${String(entry.createdAt).padStart(13, "0")}-${entry.id}`;
}

const PAID_WITH: readonly PaidWith[] = ["own", "company_card", "company_wallet"];

function isTarget(value: unknown): value is Target {
  if (!isRecord(value)) return false;
  if (value["kind"] === "pending") return true;
  const paidWith = value["paidWith"];
  return value["kind"] === "advance" && typeof value["requestId"] === "string" && (paidWith === null || PAID_WITH.some((known) => known === paidWith));
}

function isFields(value: unknown): value is EntryFields {
  return isRecord(value) && typeof value["amount"] === "string" && (value["categoryId"] === null || typeof value["categoryId"] === "string")
    && typeof value["spentOn"] === "string" && typeof value["description"] === "string" && typeof value["overrunReason"] === "string";
}

function isStoredFile(value: unknown): value is StoredFile {
  return isRecord(value) && typeof value["path"] === "string" && typeof value["name"] === "string";
}

function isReceiptFile(value: unknown): value is StoredFile & { kind: "photo" | "pdf" } {
  return isRecord(value) && (value["kind"] === "photo" || value["kind"] === "pdf") && isStoredFile(value);
}

function isFiles(value: unknown): value is EntryFiles {
  if (!isRecord(value)) return false;
  const { invoice, receipt } = value;
  return (invoice === null || isStoredFile(invoice)) && (receipt === null || isReceiptFile(receipt));
}

function isEntry(value: Record<string, unknown>): value is Record<string, unknown> & QueuedExpense {
  return typeof value["schema"] === "number" && typeof value["id"] === "string" && typeof value["owner"] === "string" && typeof value["createdAt"] === "number"
    && typeof value["attempts"] === "number" && typeof value["nextAttemptAt"] === "number" && isTarget(value["target"]) && isFields(value["fields"])
    && isFiles(value["files"]) && (value["state"] === "queued" || value["state"] === "kept") && (value["reason"] === null || typeof value["reason"] === "string")
    && (value["note"] === null || value["note"] === "frozen" || value["note"] === "closed");
}

/**
 * An entry as it was stored: `"newer"` when a newer app wrote it (left alone, never forced), null when it is damaged. An OTA
 * that changes the format reads this one too.
 */
export function readEntry(value: unknown): QueuedExpense | "newer" | null {
  if (!isRecord(value) || typeof value["schema"] !== "number") return null;
  if (value["schema"] > EXPENSE_QUEUE_SCHEMA) return "newer";
  if (!isEntry(value)) return null;
  const { schema, id, owner, createdAt, attempts, nextAttemptAt, target, fields, files, state, reason, note } = value;
  return { schema, id, owner, createdAt, attempts, nextAttemptAt, target, fields, files, state, reason, note };
}

/** No answer, or the server asked to wait: one more try, later (5 s, 10 s, 20 s… up to 15 minutes, or `Retry-After`). */
export function retriedLater(entry: QueuedExpense, now: number, retryAfterSeconds: number | null): QueuedExpense {
  const attempts = entry.attempts + 1;
  return { ...entry, attempts, nextAttemptAt: now + delayFor(attempts, retryAfterSeconds) };
}

/** The server did not take it: it stays on the phone with why, until the person corrects it or drops it. */
export function keptAs(entry: QueuedExpense, reason: string, note: "closed" | null = null): QueuedExpense {
  return { ...entry, state: "kept", reason, note };
}

export function noted(entry: QueuedExpense, note: QueuedExpense["note"]): QueuedExpense {
  return { ...entry, note };
}

/** «Corregir»: what the person saved again (after the face) waits again, under the same id, from its first try. */
export function requeued(entry: QueuedExpense, fields: EntryFields, files: EntryFiles): QueuedExpense {
  return { ...entry, fields, files, state: "queued", reason: null, note: null, attempts: 0, nextAttemptAt: 0 };
}

/** «Mandarlo a Por enviar»: its advance no longer takes expenses; the same id goes to «Por enviar». */
export function toPending(entry: QueuedExpense): QueuedExpense {
  return { ...entry, target: { kind: "pending" }, state: "queued", reason: null, note: null, attempts: 0, nextAttemptAt: 0 };
}

export function isTooOld(entry: QueuedExpense, now: number): boolean {
  return now - entry.createdAt > OLDEST_MS;
}
