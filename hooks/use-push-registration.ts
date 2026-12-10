import { useEffect } from "react";

import { registerPush } from "../lib/push";
import type { WorkerSession } from "../types/worker";

/**
 * Hands the phone's token to the server once per session, after Hoy loaded (`ready`): the system's question about notices never
 * covers the entrance, and a token the system renewed reaches the server at the next entrance.
 */
export function usePushRegistration(session: WorkerSession | null, ready: boolean): void {
  const slug = session?.slug ?? null;
  const token = session?.token ?? null;
  useEffect(() => {
    if (slug === null || token === null || !ready) return;
    void registerPush({ slug, token });
  }, [slug, token, ready]);
}
