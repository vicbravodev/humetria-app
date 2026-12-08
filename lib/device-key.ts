import { authenticateAsync } from "expo-local-authentication";

import { HardwareKey } from "../modules/hardware-key";
import { ApiError } from "./api";
import { type DeviceKey, generateDeviceKey, type SignaturePrefix, signChallenge } from "./crypto";
import { isRecord } from "./guards";
import { derSignatureToRaw, spkiOfPoint } from "./key-format";

/*
 * The key of the phone (criterio 5.1): in the Secure Enclave or the Android Keystore when the phone has them, created there and
 * never out of it; in software (SecureStore) only where the hardware cannot hold it. Each signature needs the face, the finger or
 * the screen lock: the hardware asks for it itself; the software key asks first.
 */

export interface PhoneKey extends DeviceKey {
  /** Absent in keys saved before the hardware: those are in software. */
  hardware?: boolean;
}

/** What signing needs of a key: never its public half. */
export type SigningKey = Pick<PhoneKey, "deviceKeyId" | "privateKey" | "hardware">;

const GENERAL_PROMPT = "Confirme que es usted";

function base64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
}

function base64Url(bytes: Uint8Array): string {
  return base64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function software(): Promise<PhoneKey> {
  return { ...(await generateDeviceKey()), hardware: false };
}

/** A new key: in the hardware when it can, else in software; its id names the key in the hardware. */
export async function newDeviceKey(): Promise<PhoneKey> {
  if (HardwareKey === null || !HardwareKey.isSupported()) return software();
  const { deviceKeyId } = await generateDeviceKey();
  try {
    const point = fromBase64(await HardwareKey.createKey(deviceKeyId));
    return { deviceKeyId, publicKey: base64Url(spkiOfPoint(point)), privateKey: "", hardware: true };
  } catch {
    return software();
  }
}

function nativeCode(error: unknown): unknown {
  return isRecord(error) ? error["code"] : undefined;
}

async function signInHardware(alias: string, message: Uint8Array, prompt: string): Promise<string> {
  if (HardwareKey === null) throw new ApiError("key_unusable", 401);
  try {
    return base64Url(derSignatureToRaw(fromBase64(await HardwareKey.sign(alias, base64(message), prompt))));
  } catch (error) {
    const code = nativeCode(error);
    if (code === "cancelled") throw new ApiError("cancelled", 0);
    if (code === "key_missing") throw new ApiError("key_unusable", 401);
    throw error;
  }
}

/**
 * The phone's signature of `prefix` + the challenge, r‖s in base64url. `prompt` says why the face or the finger is asked; null
 * where the step already asked (a software key then signs without asking again; the hardware always asks).
 */
export async function signAsPhone(key: SigningKey, challenge: string, prefix: SignaturePrefix, prompt: string | null): Promise<string> {
  if (key.hardware === true) {
    const message = Uint8Array.from([...Array.from(prefix, (char) => char.charCodeAt(0)), ...fromBase64(challenge)]);
    return signInHardware(key.deviceKeyId, message, prompt ?? GENERAL_PROMPT);
  }
  if (prompt !== null) {
    const confirmed = await authenticateAsync({ promptMessage: prompt });
    if (!confirmed.success) throw new ApiError("cancelled", 0);
  }
  return signChallenge(key.privateKey, challenge, prefix);
}
