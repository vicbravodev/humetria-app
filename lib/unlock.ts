import { authenticateAsync } from "expo-local-authentication";

import { ApiError } from "./api";
import { readDevice } from "./auth";
import type { SignaturePrefix } from "./crypto";
import { signAsPhone } from "./device-key";

/**
 * Each signature needs the finger, the face or the screen lock first (criterio 5.1): the session alone never marks nor signs.
 * `prompt` says why it is asked.
 */
export async function signWithPhone(prompt: string, challenge: string, prefix: SignaturePrefix): Promise<string> {
  const device = await readDevice();
  if (device === null) throw new ApiError("key_unusable", 401);
  return signAsPhone(device, challenge, prefix, prompt);
}

/**
 * For a challenge that lives seconds (a mark): with a key in software the person confirms before the challenge is asked, so
 * nothing is asked of the server if they cancel; the hardware asks when it signs, right after.
 */
export async function signFresh(prompt: string, fresh: () => Promise<string>, prefix: SignaturePrefix): Promise<{ challenge: string; signature: string }> {
  const device = await readDevice();
  if (device === null) throw new ApiError("key_unusable", 401);
  if (device.hardware === true) {
    const challenge = await fresh();
    return { challenge, signature: await signAsPhone(device, challenge, prefix, prompt) };
  }
  const confirmed = await authenticateAsync({ promptMessage: prompt });
  if (!confirmed.success) throw new ApiError("cancelled", 0);
  const challenge = await fresh();
  return { challenge, signature: await signAsPhone(device, challenge, prefix, null) };
}
