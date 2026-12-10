import type { WorkerSession } from "../types/worker";
import { apiFetch } from "./api";
import { withProof } from "./proof";
import { forgetPush } from "./push";

function companyPath(session: WorkerSession, rest: string): string {
  return `/companies/${encodeURIComponent(session.slug)}/${rest}`;
}

/** «Salir» (registro-e-inicio §3): gives the notices up and closes the session, never the key. Leaving works even without a connection. */
export async function signOut(session: WorkerSession): Promise<void> {
  await forgetPush(session);
  try {
    await apiFetch(companyPath(session, "session"), { method: "DELETE", sessionToken: session.token });
  } catch {
    // The session ends on its own after 30 minutes without use.
  }
}

/** «Quitar este teléfono»: gives the notices up and revokes the key and its sessions, with recent proof. */
export async function removePhone(
  session: WorkerSession,
  onRenewed: (session: WorkerSession) => Promise<void>,
): Promise<void> {
  await forgetPush(session);
  await withProof(session, (token) => apiFetch(companyPath(session, "device"), { method: "DELETE", sessionToken: token }), onRenewed);
}
