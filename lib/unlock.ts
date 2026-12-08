import { authenticateAsync } from "expo-local-authentication";

import { ApiError } from "./api";
import { readDevice } from "./auth";

/** Each signature needs the finger or the face first (criterio 5.1): the session alone never marks nor signs. */
export async function unlockKey(promptMessage: string): Promise<string> {
  const result = await authenticateAsync({ promptMessage });
  if (!result.success) throw new ApiError("cancelled", 0);
  const device = await readDevice();
  if (device === null) throw new ApiError("key_unusable", 401);
  return device.privateKey;
}
