import { authenticateAsync } from "expo-local-authentication";

import type { WorkerSession } from "../types/worker";
import { ApiError } from "./api";
import { readDevice, signIn } from "./auth";

function wantsProof(error: unknown): boolean {
  return error instanceof ApiError && error.code === "proof_required";
}

/**
 * Runs a request that needs recent proof (registro-e-inicio §3): when the server asks for it, the person confirms with the
 * finger or the face, the phone opens a fresh session by signing, and the request goes again with the new token.
 */
export async function withProof<T>(
  session: WorkerSession,
  run: (token: string) => Promise<T>,
  onRenewed: (session: WorkerSession) => Promise<void>,
): Promise<T> {
  try {
    return await run(session.token);
  } catch (error) {
    if (!wantsProof(error)) throw error;
  }

  const confirmed = await authenticateAsync({ promptMessage: "Confirme que es usted" });
  if (!confirmed.success) throw new ApiError("cancelled", 0);
  const device = await readDevice();
  if (device === null) throw new ApiError("key_unusable", 401);

  const { session: opened } = await signIn(session.slug, device.deviceKeyId);
  const renewed = { ...session, token: opened.token };
  await onRenewed(renewed);
  return run(renewed.token);
}
