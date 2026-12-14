import type { KeyValueStore } from "../offline/offline-store";
import { entryKey, newEntry, readEntry, requeued, type EntryFields, type EntryFiles, type QueuedExpense, type Target } from "./entry";

/*
 * «Por subir» on the phone (plan-app §4): the entries over a key-value store (AsyncStorage in the app, a Map in the tests),
 * one per company, and their files through `FileStore` (the app's storage in the app, memory in the tests). Everything read
 * goes through `readEntry`: a damaged entry is ignored and a newer one is left alone.
 */

/** The phone's store of Gastos, apart from the marks' (`asyncStore(slug, EXPENSES_ROOT)`). */
export const EXPENSES_ROOT = "humetria-expenses";

/** Where the files of the entries live: copied in under the entry's id, so they go with it. */
export interface FileStore {
  /** Copies a picked file into the entry's folder under `name` and gives its path; a file already there stays as it is. */
  copyIn(id: string, uri: string, name: string): Promise<string>;
  /** Drops the entry's folder with its files. */
  remove(id: string): Promise<void>;
  exists(path: string): Promise<boolean>;
}

/** A file as the capture gives it: where it is now (picked, or already in the app's storage) and its name. */
export interface PickedFile {
  uri: string;
  name: string;
}

/** What «Guardar gasto» keeps: the id the sheet gave it, whose it is, when, where it goes and its files. */
export interface CaptureInput {
  id: string;
  owner: string;
  now: number;
  target: Target;
  fields: EntryFields;
  invoice: PickedFile | null;
  receipt: (PickedFile & { kind: "photo" | "pdf" }) | null;
}

/** The limit of «Por enviar» (§3.1): what the server has and what waits on the phone for it, together. */
export function pendingLimit(serverPending: number, entries: readonly QueuedExpense[], maxPending: number): string | null {
  const waiting = entries.filter((entry) => entry.target.kind === "pending").length;
  return serverPending + waiting >= maxPending
    ? `Ya tiene ${String(maxPending)} gastos por enviar. Pida el reembolso de algunos o borre los que ya no apliquen.`
    : null;
}

export function expenseStore(kv: KeyValueStore, files: FileStore) {
  async function all(): Promise<QueuedExpense[]> {
    return (await kv.entries("entry/")).flatMap(([, value]) => {
      const entry = readEntry(value);
      return entry === null || entry === "newer" ? [] : [entry];
    });
  }

  async function remove(entry: QueuedExpense): Promise<void> {
    await kv.transact([], [entryKey(entry)]);
    await files.remove(entry.id);
  }

  async function copied(id: string, input: Pick<CaptureInput, "invoice" | "receipt">): Promise<EntryFiles> {
    const invoice = input.invoice === null ? null : { path: await files.copyIn(id, input.invoice.uri, `invoice-${input.invoice.name}`), name: input.invoice.name };
    const receipt = input.receipt === null
      ? null
      : { path: await files.copyIn(id, input.receipt.uri, `receipt-${input.receipt.name}`), name: input.receipt.name, kind: input.receipt.kind };
    return { invoice, receipt };
  }

  return {
    /** The entries of the person on this phone (their key), in the order they were kept. */
    async entriesOf(owner: string): Promise<QueuedExpense[]> {
      return (await all()).filter((entry) => entry.owner === owner);
    },
    async count(owner: string): Promise<number> {
      return (await all()).filter((entry) => entry.owner === owner).length;
    },
    /**
     * «Guardar gasto»: its files copied first, then the entry written to wait; nothing is written when a copy fails. An entry
     * of the same id («Corregir») keeps its place in line and waits again with what was saved.
     */
    async capture(input: CaptureInput): Promise<QueuedExpense> {
      const id = input.id.toLowerCase();
      const known = (await all()).find((entry) => entry.id === id && entry.owner === input.owner);
      const stored = await copied(id, input);
      const entry = known === undefined
        ? newEntry({ id, owner: input.owner, createdAt: input.now, target: input.target, fields: input.fields, files: stored })
        : { ...requeued(known, input.fields, stored), target: input.target };
      await kv.transact([[entryKey(entry), entry]], []);
      return entry;
    },
    /** What became of an entry. */
    put: (entry: QueuedExpense) => kv.transact([[entryKey(entry), entry]], []),
    remove,
    /** The entries of another key can never go up (D1): they go, with their files. */
    async dropOthers(owner: string): Promise<void> {
      for (const entry of await all()) if (entry.owner !== owner) await remove(entry);
    },
    /** «Quitar este teléfono»: everything of the person goes, with the files. */
    async forget(owner: string): Promise<void> {
      for (const entry of await all()) if (entry.owner === owner) await remove(entry);
    },
    exists: (path: string) => files.exists(path),
  };
}

export type ExpenseStore = ReturnType<typeof expenseStore>;
