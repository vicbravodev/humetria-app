import type { NextMark } from "../../types/worker";
import { canonicalText, challengeHash, type ChallengePosition } from "./challenge";
import type { OfflineStore } from "./offline-store";
import { QUEUE_SCHEMA, type QueuedMark } from "./queue";
import { newest, without, type OfflineContext, type Ticket } from "./tickets";

/*
 * A mark made without a connection (docs/api/jornada.md §4.2 in the backend): the ticket it spends, the challenge v1 it signs
 * with the phone's key after `offline:`, and the one write that keeps the mark, spends the ticket and takes the number.
 * Nothing here touches the network.
 */

export interface MarkInput {
  type: NextMark;
  qr: string | null;
  position: ChallengePosition | null;
  /** Unix seconds: the phone's hour at the tap. */
  declaredAt: number;
}

/** Why the phone cannot mark without a connection yet. */
export type NotReady = "no-context" | "disabled" | "agreement" | "tickets";

export type PreparedMark = { kind: "saved"; mark: QueuedMark } | { kind: "not-ready"; why: NotReady } | { kind: "cancelled" } | { kind: "failed" };

export interface MarkDeps {
  store: OfflineStore;
  deviceKeyId: string;
  /** Signs the 32 bytes after `offline:` once the person confirms with the face or the finger; null when they cancel. */
  sign: (hash: Uint8Array) => Promise<string | null>;
  /** The phone's clock, in milliseconds. */
  now: () => number;
}

interface Ready {
  context: OfflineContext;
  ticket: Ticket;
  agreement: number;
}

function readiness(context: OfflineContext | null, ticket: Ticket | null): Ready | NotReady {
  if (context === null) return "no-context";
  if (!context.offline) return "disabled";
  if (context.agreementVersion === null) return "agreement";
  return ticket === null ? "tickets" : { context, ticket, agreement: context.agreementVersion };
}

/** Makes a mark without a connection; nothing is spent or numbered unless the signature and the write both go through. */
export async function prepareMark(input: MarkInput, deps: MarkDeps): Promise<PreparedMark> {
  const { store, now } = deps;
  const tickets = await store.tickets();
  const ready = readiness(await store.context(), newest(tickets));
  if (typeof ready === "string") return { kind: "not-ready", why: ready };

  const seq = await store.nextSeq();
  const { context, ticket, agreement } = ready;
  const text = canonicalText({
    tenantId: context.tenantId,
    employeeId: context.employeeId,
    centerId: context.centerId,
    type: input.type,
    qr: input.qr,
    declaredAt: input.declaredAt,
    position: input.position,
    agreementVersion: agreement,
    seq,
    passId: null,
    ticket: ticket.ticket,
  });
  if (text === null) return { kind: "failed" };

  const signature = await deps.sign(challengeHash(text));
  if (signature === null) return { kind: "cancelled" };

  const { position } = input;
  const mark: QueuedMark = {
    schema: QUEUE_SCHEMA,
    seq,
    employeeId: context.employeeId,
    createdAt: now(),
    item: {
      seq,
      type: input.type,
      ticket: ticket.ticket,
      center_id: context.centerId,
      ...(input.qr === null ? {} : { qr: input.qr }),
      declared_at: input.declaredAt,
      ...(position === null ? {} : { lat_e5: position.latE5, lng_e5: position.lngE5, accuracy_m: position.accuracyM }),
      device_clock_at: Math.floor(now() / 1000),
      agreement_version: agreement,
      signer: "app_key",
      device_key_id: deps.deviceKeyId,
      signature,
    },
    state: "queued",
    reason: null,
  };

  try {
    await store.commitMark(mark, without(tickets, ticket.ticket));
  } catch {
    return { kind: "failed" };
  }
  return { kind: "saved", mark };
}
