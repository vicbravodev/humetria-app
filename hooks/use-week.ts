import { useQuery } from "@tanstack/react-query";

import { ApiError } from "../lib/api";
import { fetchWeek } from "../lib/week";
import type { WorkerSession } from "../types/worker";

/** A week of the person: the one of `start`, or the last that ended when null. */
export function useWeek(session: WorkerSession | null, start: string | null) {
  return useQuery({
    queryKey: ["week", session?.slug, session?.token, start],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchWeek(session.slug, session.token, start);
    },
    enabled: session !== null,
    retry: false,
  });
}
