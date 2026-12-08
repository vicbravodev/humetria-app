import { useQuery } from "@tanstack/react-query";

import { ApiError } from "../lib/api";
import { fetchOnboarding } from "../lib/onboarding";
import type { WorkerSession } from "../types/worker";
import { useSession } from "./use-session";

/** «Mi ingreso»: read with recent proof, so the first reading may ask for the face or the finger. */
export function useOnboarding(session: WorkerSession | null) {
  const setSession = useSession((state) => state.setSession);
  return useQuery({
    queryKey: ["onboarding", session?.slug],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchOnboarding(session, setSession);
    },
    enabled: session !== null,
    retry: false,
  });
}
