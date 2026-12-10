import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ApiError } from "../lib/api";
import { fetchVacations } from "../lib/vacations";
import type { WorkerSession } from "../types/worker";

/** «Mis vacaciones»: the balance, one page of the requests and the holidays for the calendar. */
export function useVacations(session: WorkerSession | null, page: number) {
  return useQuery({
    queryKey: ["vacations", session?.slug, session?.token, page],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchVacations(session.slug, session.token, page);
    },
    enabled: session !== null,
    retry: false,
    // A renewed session (Face ID on sending) changes the token in the key: keep showing what was there, so an open
    // «Pedir días» is not torn down mid-send and can show «Solicitud enviada».
    placeholderData: keepPreviousData,
  });
}
