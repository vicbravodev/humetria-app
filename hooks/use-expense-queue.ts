import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { create } from "zustand";

import { ApiError, apiSend } from "../lib/api";
import { fetchExpenseRequest, fetchExpenses } from "../lib/expenses";
import { toPending, type QueuedExpense } from "../lib/expenses-offline/entry";
import { deviceFiles } from "../lib/expenses-offline/files";
import { EXPENSES_ROOT, expenseStore, type CaptureInput, type ExpenseStore } from "../lib/expenses-offline/store";
import { runExpenseUpload, type Read, type Uploaded } from "../lib/expenses-offline/upload";
import { asyncStore } from "../lib/offline/async-store";
import type { WorkerSession } from "../types/worker";
import { expenseCopies, keepExpensesCopy, phoneOwner } from "./use-expenses";
import { useSession } from "./use-session";

/*
 * «Por subir» in the app (plan-app §4): the phone's store is the truth and this is its last reading, with the one going up
 * («Subiendo…», never stored). Uploads run when the app opens, when it comes back to the front, each minute while one waits,
 * and right after an expense is kept; never in the background (the session ends after 30 minutes unused).
 */

interface ExpenseQueueState {
  slug: string | null;
  /** The person's entries that wait (`queued`) or that the server did not take (`kept`), in the order they were kept. */
  entries: QueuedExpense[];
  uploading: Set<string>;
  /** When something last went up: «Mis gastos» is read again. */
  uploadedAt: number;
}

export const useExpenseQueue = create<ExpenseQueueState>(() => ({ slug: null, entries: [], uploading: new Set(), uploadedAt: 0 }));

/** An upload may take a long time on a weak signal: two files of a few MB. */
const UPLOAD_TIMEOUT_MS = 120_000;
const EVERY_MINUTE = 60_000;

export function expenseQueueFor(slug: string): ExpenseStore {
  return expenseStore(asyncStore(slug, EXPENSES_ROOT), deviceFiles(slug));
}

export async function refreshExpenseQueue(slug: string): Promise<void> {
  const owner = await phoneOwner();
  const entries = owner === null ? [] : await expenseQueueFor(slug).entriesOf(owner);
  useExpenseQueue.setState({ slug, entries });
}

async function readOf<T>(read: Promise<T>): Promise<Read<T>> {
  try {
    return { kind: "ok", value: await read };
  } catch (error) {
    return error instanceof ApiError && error.status >= 400 ? { kind: "refused", status: error.status } : { kind: "none" };
  }
}

function sending(id: string | null): void {
  useExpenseQueue.setState({ uploading: new Set(id === null ? [] : [id]) });
}

/** One upload of what waits (one at a time: a call while one goes waits for that one), and the queue read again. */
export async function syncExpenses(session: WorkerSession): Promise<Uploaded> {
  const { slug } = session;
  const owner = await phoneOwner();
  if (owner === null) {
    await refreshExpenseQueue(slug);
    return { uploaded: [], nextAt: null };
  }
  const result = await runExpenseUpload(expenseQueueFor(slug), {
    owner,
    slug,
    token: () => {
      const current = useSession.getState().session;
      return current?.slug === slug ? current.token : null;
    },
    fetchIndex: (token) =>
      readOf(
        fetchExpenses(slug, token, 1).then(async (index) => {
          await keepExpensesCopy(slug, index);
          return index;
        }),
      ),
    fetchRequest: (token, id) => readOf(fetchExpenseRequest(slug, token, id)),
    send: (path, build, token) => apiSend(path, build, token, UPLOAD_TIMEOUT_MS),
    now: () => Date.now(),
    sending,
  }).finally(() => {
    sending(null);
  });
  await refreshExpenseQueue(slug);
  if (result.uploaded.length > 0) useExpenseQueue.setState({ uploadedAt: Date.now() });
  return result;
}

export type KeepInput = Omit<CaptureInput, "owner" | "now">;

/**
 * «Guardar gasto», after the checks and the face: its files copied into the app and the entry written to wait, then an
 * upload. With no key on the phone nothing is kept.
 */
export async function keepExpense(session: WorkerSession, input: KeepInput): Promise<QueuedExpense> {
  const owner = await phoneOwner();
  if (owner === null) throw new ApiError("key_unusable", 401);
  const kept = await expenseQueueFor(session.slug).capture({ ...input, owner, now: Date.now() });
  await refreshExpenseQueue(session.slug);
  void syncExpenses(session).catch(() => undefined);
  return kept;
}

async function entryOf(slug: string, id: string): Promise<QueuedExpense | null> {
  const owner = await phoneOwner();
  if (owner === null) return null;
  return (await expenseQueueFor(slug).entriesOf(owner)).find((entry) => entry.id === id.toLowerCase()) ?? null;
}

/** «Borrar» on one that could not go up: it goes with its files. */
export async function discardExpense(slug: string, id: string): Promise<void> {
  const entry = await entryOf(slug, id);
  if (entry !== null) await expenseQueueFor(slug).remove(entry);
  await refreshExpenseQueue(slug);
}

/** «Mandarlo a Por enviar»: its advance no longer takes expenses; the same id waits for «Por enviar» and goes up. */
export async function sendToPending(session: WorkerSession, id: string): Promise<void> {
  const entry = await entryOf(session.slug, id);
  if (entry === null) return;
  await expenseQueueFor(session.slug).put(toPending(entry));
  await refreshExpenseQueue(session.slug);
  void syncExpenses(session).catch(() => undefined);
}

/** How many of the person's expenses are still on the phone only (waiting, or not taken). */
export async function waitingCount(slug: string): Promise<number> {
  const owner = await phoneOwner();
  return owner === null ? 0 : expenseQueueFor(slug).count(owner);
}

/** «Quitar este teléfono», once the server let the key go: what waits, its files and the copies go too. */
export async function forgetExpenses(slug: string): Promise<void> {
  const owner = await phoneOwner();
  if (owner !== null) await expenseQueueFor(slug).forget(owner);
  await expenseCopies(slug).forget();
  await refreshExpenseQueue(slug);
}

/** Uploads when the app opens, each time it comes back to the front and each minute while one waits. */
export function useExpenseSync(session: WorkerSession | null): void {
  const client = useQueryClient();
  const uploadedAt = useExpenseQueue((state) => state.uploadedAt);

  useEffect(() => {
    if (uploadedAt > 0) void client.invalidateQueries({ queryKey: ["expenses"] });
  }, [client, uploadedAt]);

  useEffect(() => {
    if (session === null) return undefined;
    const run = () => void syncExpenses(session).catch(() => undefined);
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    const timer = setInterval(() => {
      if (useExpenseQueue.getState().entries.some((entry) => entry.state === "queued")) run();
    }, EVERY_MINUTE);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [session]);
}
