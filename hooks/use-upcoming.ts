import { useQuery } from "@tanstack/react-query";

import { ApiError } from "../lib/api";
import { fetchUpcoming } from "../lib/upcoming";
import type { WorkerSession } from "../types/worker";

// Retrying a 4xx cannot succeed.
function isClientError(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

/**
 * The person's next days, for the reminders to mark. Read again when the day changes (`today` is in the key) and after half an
 * hour, when Hoy next reads the day: a schedule RH changes reaches the reminders then.
 */
export function useUpcoming(session: WorkerSession | null, today: string | null) {
  return useQuery({
    queryKey: ["upcoming", session?.slug, session?.token, today],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchUpcoming(session.slug, session.token);
    },
    enabled: session !== null && today !== null,
    // At midnight the days already read stay while the new ones come (the planner leaves the past ones out), for the same
    // session only.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === session?.token ? previous : undefined),
    staleTime: 30 * 60_000,
    retry: (failures, error) => failures < 2 && !isClientError(error),
  });
}
