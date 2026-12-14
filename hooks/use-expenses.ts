import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { ApiError } from "../lib/api";
import { readDevice } from "../lib/auth";
import { fetchExpenseRequest, fetchExpenses, type Expenses } from "../lib/expenses";
import { expenseSnapshots, type HomeCopy } from "../lib/expenses-offline/snapshot";
import { EXPENSES_ROOT } from "../lib/expenses-offline/store";
import { asyncStore } from "../lib/offline/async-store";
import type { HomeData, WorkerSession } from "../types/worker";

/** The person on this phone, as «Por subir» and its copies know them: the phone's key. Null with no key. */
export async function phoneOwner(): Promise<string | null> {
  return (await readDevice().catch(() => null))?.deviceKeyId ?? null;
}

export function expenseCopies(slug: string) {
  return expenseSnapshots(asyncStore(slug, EXPENSES_ROOT));
}

/** A copy that could not be kept is only a copy: «Mis gastos» goes on. */
export async function keepExpensesCopy(slug: string, index: Expenses): Promise<void> {
  const owner = await phoneOwner();
  if (owner !== null) await expenseCopies(slug).saveIndex(owner, index).catch(() => undefined);
}

async function readCopy(slug: string): Promise<Expenses | null> {
  const owner = await phoneOwner();
  return owner === null ? null : expenseCopies(slug).readIndex(owner).catch(() => null);
}

/**
 * «Mis gastos»: one page of the person's requests, and what a new one needs (categories, caps, limits). With no signal, the
 * first page is the last copy read (`offline: true`), so an expense can still be kept («Por subir»).
 */
export function useExpenses(session: WorkerSession | null, page: number) {
  return useQuery({
    queryKey: ["expenses", session?.slug, session?.token, page],
    queryFn: async (): Promise<Expenses & { offline: boolean }> => {
      if (session === null) throw new ApiError("session_expired", 401);
      try {
        const read = await fetchExpenses(session.slug, session.token, page);
        if (page === 1) await keepExpensesCopy(session.slug, read);
        return { ...read, offline: false };
      } catch (error) {
        const copy = page === 1 && error instanceof ApiError && error.code === "network_error" ? await readCopy(session.slug) : null;
        if (copy === null) throw error;
        return { ...copy, offline: true };
      }
    },
    enabled: session !== null,
    retry: false,
    // A renewed session (Face ID on sending) changes the token in the key: an open form is not torn down mid-send.
    placeholderData: keepPreviousData,
  });
}

/** One request of the person, with its lines. */
/** One request; `enabled` false reads nothing (an advance with no reimbursement of what was missing). */
export function useExpenseRequest(session: WorkerSession | null, id: string, enabled = true) {
  return useQuery({
    queryKey: ["expenses", "request", session?.slug, session?.token, id],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchExpenseRequest(session.slug, session.token, id);
    },
    enabled: session !== null && enabled,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

/**
 * What Cuenta draws of the start with no signal: the last copy, kept each time the start is read. Null while there is
 * signal, or when there is no copy of this key.
 */
export function useHomeCopy(session: WorkerSession | null, home: HomeData | undefined, failure: unknown): HomeCopy | null {
  const slug = session?.slug ?? null;

  useEffect(() => {
    if (slug === null || home === undefined) return;
    void phoneOwner().then(async (owner) => {
      if (owner !== null) await expenseCopies(slug).saveHome(owner, home).catch(() => undefined);
    });
  }, [slug, home]);

  const offline = home === undefined && failure instanceof ApiError && failure.code === "network_error";
  const { data } = useQuery({
    queryKey: ["expenses", "home-copy", slug],
    queryFn: async () => {
      const owner = await phoneOwner();
      return slug === null || owner === null ? null : expenseCopies(slug).readHome(owner);
    },
    enabled: offline && slug !== null,
  });
  return offline ? (data ?? null) : null;
}
