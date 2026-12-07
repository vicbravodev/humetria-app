import { useQuery } from "@tanstack/react-query";

import { ApiError } from "../lib/api";
import { fetchPunch } from "../lib/punch";
import type { WorkerSession } from "../types/worker";

// Retrying a 4xx cannot succeed.
function isClientError(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

/** The screen of Marcar of the person of the session: their center, their day, what comes next and the agreement pending. */
export function usePunch(session: WorkerSession | null) {
  return useQuery({
    queryKey: ["punch", session?.slug, session?.token],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchPunch(session.slug, session.token);
    },
    enabled: session !== null,
    retry: (failures, error) => failures < 2 && !isClientError(error),
  });
}
