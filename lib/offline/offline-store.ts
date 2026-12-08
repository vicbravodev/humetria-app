import type { Schedule } from "./delivery";
import { readMark } from "./queue";
import type { Applied, QueuedMark } from "./queue";
import { contextIn, ticketsIn } from "./tickets";
import type { OfflineContext, Ticket } from "./tickets";

/*
 * What the phone keeps to mark without a connection, over a key-value store (AsyncStorage in the app: lib/offline/async-store.ts; a Map in
 * the tests). Everything read goes through a guard: a damaged value is ignored, never forced. One store per
 * company.
 */

/** The three operations the repository needs; `transact` applies all of its writes or none. */
export type KeyValueStore = {
  get(key: string): Promise<unknown>;
  entries(prefix: string): Promise<[string, unknown][]>;
  transact(puts: [string, unknown][], deletes: string[]): Promise<void>;
};

const CALM: Schedule = {
  nextAttemptAt: 0,
  attempts: 0,
  isolating: 0,
};

/** What belongs to the person who was on the phone, and goes when they say «¿No es usted?» or «Salir». */
const THEIRS = ["tickets", "tickets-at", "context"];

function isJson(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function scheduleOf(value: unknown): Schedule {
  return isJson(value) &&
    typeof value["nextAttemptAt"] === "number" &&
    typeof value["attempts"] === "number" &&
    typeof value["isolating"] === "number"
    ? {
        nextAttemptAt: value["nextAttemptAt"],
        attempts: value["attempts"],
        isolating: value["isolating"],
      }
    : CALM;
}

const markKey = (seq: number) => `mark/${String(seq)}`;

export function offlineStore(kv: KeyValueStore) {
  return {
    /** The marks that can be read; a record of a newer schema or a damaged one is not here, and nothing touches it. */
    async marks(): Promise<QueuedMark[]> {
      const entries = await kv.entries("mark/");

      return entries.flatMap(([, value]) => {
        const mark = readMark(value);

        return mark === null || mark === "newer" ? [] : [mark];
      });
    },
    /** A new mark with the tickets that are left and the next `seq`, in one write: either all happen or none. */
    commitMark: (mark: QueuedMark, tickets: Ticket[]) =>
      kv.transact(
        [
          [markKey(mark.seq), mark],
          ["tickets", tickets],
          ["seq", mark.seq + 1],
        ],
        [],
      ),
    /** What a delivery decided: the marks that leave and those that stay refused, in one write. */
    settle: ({ puts, removed }: Applied) =>
      kv.transact(
        puts.map((mark) => [markKey(mark.seq), mark]),
        removed.map(markKey),
      ),
    discard: (seq: number) => kv.transact([], [markKey(seq)]),
    async tickets(): Promise<Ticket[]> {
      return ticketsIn({ tickets: await kv.get("tickets") });
    },
    saveTickets: (tickets: Ticket[]) => kv.transact([["tickets", tickets]], []),
    async context(): Promise<OfflineContext | null> {
      return contextIn({ context: await kv.get("context") });
    },
    saveContext: (context: OfflineContext) => kv.transact([["context", context]], []),
    /** The number the next mark takes: the phone's own, only to tell the marks apart and to sign. */
    async nextSeq(): Promise<number> {
      const seq = await kv.get("seq");

      return typeof seq === "number" && Number.isInteger(seq) && seq >= 1 ? seq : 1;
    },
    async schedule(): Promise<Schedule> {
      return scheduleOf(await kv.get("schedule"));
    },
    saveSchedule: (schedule: Schedule) => kv.transact([["schedule", schedule]], []),
    /**
     * When tickets were last asked for (the phone's clock): its own record, so the delivery, which saves its schedule as
     * it goes, never overwrites it, and the other way round.
     */
    async ticketsAt(): Promise<number | null> {
      const at = await kv.get("tickets-at");

      return typeof at === "number" ? at : null;
    },
    saveTicketsAt: (at: number) => kv.transact([["tickets-at", at]], []),
    /**
     * «¿No es usted?» and «Salir»: out of the phone go the tickets and the context;
     * the marks that wait stay (they are signed already and need no session). Nothing is revoked at the server.
     */
    forgetPerson: () => kv.transact([], THEIRS),
  };
}

export type OfflineStore = ReturnType<typeof offlineStore>;
