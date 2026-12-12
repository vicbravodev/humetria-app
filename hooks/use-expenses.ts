import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ApiError } from "../lib/api";
import { fetchExpenseRequest, fetchExpenses } from "../lib/expenses";
import type { WorkerSession } from "../types/worker";

/** «Mis gastos»: one page of the person's requests, and what a new one needs (categories, caps, limits). */
export function useExpenses(session: WorkerSession | null, page: number) {
  return useQuery({
    queryKey: ["expenses", session?.slug, session?.token, page],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchExpenses(session.slug, session.token, page);
    },
    enabled: session !== null,
    retry: false,
    // A renewed session (Face ID on sending) changes the token in the key: an open form is not torn down mid-send.
    placeholderData: keepPreviousData,
  });
}

/** One request of the person, with its lines. */
export function useExpenseRequest(session: WorkerSession | null, id: string) {
  return useQuery({
    queryKey: ["expenses", "request", session?.slug, session?.token, id],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchExpenseRequest(session.slug, session.token, id);
    },
    enabled: session !== null,
    retry: false,
    placeholderData: keepPreviousData,
  });
}
