import { useQuery } from "@tanstack/react-query";

import { ApiError } from "../lib/api";
import { fetchHome } from "../lib/home";
import type { WorkerSession } from "../types/worker";

// Retrying a 4xx cannot succeed.
function isClientError(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

export function useHome(session: WorkerSession | null) {
  return useQuery({
    queryKey: ["home", session?.slug, session?.token],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchHome(session.slug, session.token);
    },
    enabled: session !== null,
    // The hours move on: the server's clock is read again each minute.
    refetchInterval: 60_000,
    retry: (failures, error) => failures < 2 && !isClientError(error),
  });
}
