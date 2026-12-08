import type { WorkerSession } from "../types/worker";
import { apiFetch } from "./api";
import { withProof } from "./proof";

function companyPath(session: WorkerSession, rest: string): string {
  return `/companies/${encodeURIComponent(session.slug)}/${rest}`;
}

/** «Salir» (registro-e-inicio §3): closes the session, never the key. Leaving works even without a connection. */
export async function signOut(session: WorkerSession): Promise<void> {
  try {
    await apiFetch(companyPath(session, "session"), { method: "DELETE", sessionToken: session.token });
  } catch {
    // The session ends on its own after 30 minutes without use.
  }
}

/** «Quitar este teléfono»: revokes the key and its sessions, with recent proof. */
export async function removePhone(
  session: WorkerSession,
  onRenewed: (session: WorkerSession) => Promise<void>,
): Promise<void> {
  await withProof(session, (token) => apiFetch(companyPath(session, "device"), { method: "DELETE", sessionToken: token }), onRenewed);
}
