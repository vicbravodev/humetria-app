import { useEffect } from "react";
import { AppState } from "react-native";
import { create } from "zustand";

import { stepFeel } from "../lib/feel";
import { keepDeliveryScheduled } from "../lib/offline/background";
import { asyncStore } from "../lib/offline/async-store";
import { offlineStore, type OfflineStore } from "../lib/offline/offline-store";
import { forPerson, type QueuedMark } from "../lib/offline/queue";
import { deliverQueue, fetchTickets } from "../lib/offline/remote";
import type { OfflineContext } from "../lib/offline/tickets";
import type { WorkerSession } from "../types/worker";

interface OfflineState {
  slug: string | null;
  /** The person's marks that wait (`queued`) or that the server did not accept (`kept`). */
  marks: QueuedMark[];
  context: OfflineContext | null;
  tickets: number;
}

/** What Inicio shows of the marks without a connection; the phone's store is the truth, this is its last reading. */
export const useOffline = create<OfflineState>(() => ({ slug: null, marks: [], context: null, tickets: 0 }));

export function offlineFor(slug: string): OfflineStore {
  return offlineStore(asyncStore(slug));
}

export async function refreshOffline(slug: string): Promise<void> {
  const store = offlineFor(slug);
  const context = await store.context();
  const marks = await store.marks();
  void keepDeliveryScheduled(marks.some((mark) => mark.state === "queued"));
  useOffline.setState({ slug, context, tickets: (await store.tickets()).length, marks: context === null ? marks : forPerson(marks, context.employeeId) });
}

/** Tickets for the next marks, the delivery of the ones that wait, and the queue read again. */
export async function syncOffline(session: WorkerSession): Promise<void> {
  const store = offlineFor(session.slug);
  try {
    await fetchTickets(store, session.slug, session.token);
  } catch {
    // Without a connection or a session there are no new tickets; the delivery needs neither.
  }
  const waiting = (await store.marks()).filter((mark) => mark.state === "queued").length;
  await deliverQueue(store, session.slug, () => Date.now());
  await refreshOffline(session.slug);
  // The signal came back and a mark went: a light tap, only if the person has the app in front.
  const left = useOffline.getState().marks.filter((mark) => mark.state === "queued").length;
  if (left < waiting && AppState.currentState === "active") stepFeel();
}

export async function discardMark(slug: string, seq: number): Promise<void> {
  await offlineFor(slug).discard(seq);
  await refreshOffline(slug);
}

const EVERY_MINUTE = 60_000;

/** Syncs when the app opens, each time it comes back to the front and each minute while it is open. */
export function useOfflineSync(session: WorkerSession | null): void {
  useEffect(() => {
    if (session === null) return undefined;
    const run = () => void syncOffline(session).catch(() => undefined);
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    const timer = setInterval(run, EVERY_MINUTE);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [session]);
}
