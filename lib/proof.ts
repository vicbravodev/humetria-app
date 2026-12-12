import { authenticateAsync } from "expo-local-authentication";

import type { WorkerSession } from "../types/worker";
import { ApiError } from "./api";
import { readDevice, signIn } from "./auth";

const GENERAL_PROMPT = "Confirme que es usted";

type Renewed = (session: WorkerSession) => Promise<void>;

/**
 * No signal while the session was renewed, before the request itself: nothing went, so it can be asked again. It reads as any
 * `network_error`; a failure of the request itself stays a plain one, since it may have gone.
 */
export class NotSentError extends ApiError {
  constructor() {
    super("network_error", 0);
    this.name = "NotSentError";
  }
}

function wantsProof(error: unknown): boolean {
  return error instanceof ApiError && error.code === "proof_required";
}

/**
 * The person confirms with the finger or the face, the phone opens a fresh session by signing, and the app keeps it. A key
 * in the hardware asks for the face or the finger itself, when it signs; one in software asks first, so a cancel asks
 * nothing of the server.
 */
async function renew(session: WorkerSession, onRenewed: Renewed, prompt: string): Promise<WorkerSession> {
  const device = await readDevice();
  if (device === null) throw new ApiError("key_unusable", 401);
  if (device.hardware !== true) {
    const confirmed = await authenticateAsync({ promptMessage: prompt });
    if (!confirmed.success) throw new ApiError("cancelled", 0);
  }

  const { session: opened } = device.hardware === true ? await signIn(session.slug, device.deviceKeyId, prompt) : await signIn(session.slug, device.deviceKeyId);
  const renewed = { ...session, token: opened.token };
  await onRenewed(renewed);
  return renewed;
}

/**
 * Runs a request that needs recent proof (registro-e-inicio §3): when the server asks for it, the person confirms with the
 * finger or the face, the phone opens a fresh session by signing, and the request goes again with the new token.
 */
export async function withProof<T>(session: WorkerSession, run: (token: string) => Promise<T>, onRenewed: Renewed): Promise<T> {
  try {
    return await run(session.token);
  } catch (error) {
    if (!wantsProof(error)) throw error;
  }

  return run((await renew(session, onRenewed, GENERAL_PROMPT)).token);
}

/**
 * What asks for money or moves it (docs/api/gastos.md, «Prueba reciente y Face ID»): the face or the finger every time, then
 * the request once, with the fresh session. `prompt` says why it is asked.
 */
export async function withFreshProof<T>(session: WorkerSession, run: (token: string) => Promise<T>, onRenewed: Renewed, prompt: string = GENERAL_PROMPT): Promise<T> {
  let renewed: WorkerSession;
  try {
    renewed = await renew(session, onRenewed, prompt);
  } catch (error) {
    if (error instanceof ApiError && error.code === "network_error") throw new NotSentError();
    throw error;
  }
  return run(renewed.token);
}

/** The face or the finger on the phone alone, before keeping an expense that may go up later without signal: nothing is asked of the server. */
export async function confirmLocally(prompt: string): Promise<boolean> {
  return (await authenticateAsync({ promptMessage: prompt })).success;
}
