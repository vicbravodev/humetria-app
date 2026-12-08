import { p256 } from "@noble/curves/nist.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { getRandomValues, randomUUID } from "expo-crypto";
import { Platform } from "react-native";

// Each purpose its own prefix: a signature to mark never enters, and none is an acta but `sign:` (contract of the backend).
export type SignaturePrefix = "register:" | "session:" | "mark:" | "sign:" | "correction:" | "offline:";

export interface DeviceKey {
  deviceKeyId: string;
  /** SPKI DER, base64url. */
  publicKey: string;
  /** Raw 32-byte P-256 scalar, base64url. Only ever stored in SecureStore. */
  privateKey: string;
}

// Web is only a development target: fixed values that no backend will accept.
const WEB_STUB_KEY: DeviceKey = {
  deviceKeyId: "00000000-0000-4000-8000-000000000000",
  publicKey: "web-stub-public-key",
  privateKey: "web-stub-private-key",
};
const WEB_STUB_SIGNATURE = "A".repeat(86);

// DER header of a SubjectPublicKeyInfo for an uncompressed P-256 point.
const SPKI_HEADER = [
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a,
  0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
];

// Bytes noble needs to derive an unbiased P-256 secret key.
const SEED_LENGTH = 48;

function toBase64Url(bytes: Uint8Array): string {
  const binary = String.fromCharCode(...bytes);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function createKey(): DeviceKey {
  // Hermes has no WebCrypto, so the entropy has to come from the native module.
  const secretKey = p256.utils.randomSecretKey(getRandomValues(new Uint8Array(SEED_LENGTH)));
  const point = p256.getPublicKey(secretKey, false);
  return {
    deviceKeyId: randomUUID(),
    publicKey: toBase64Url(Uint8Array.from([...SPKI_HEADER, ...point])),
    privateKey: toBase64Url(secretKey),
  };
}

function sign(privateKey: string, challengeBase64url: string, prefix: SignaturePrefix): string {
  const message = Uint8Array.from([
    ...Array.from(prefix, (char) => char.charCodeAt(0)),
    ...fromBase64Url(challengeBase64url),
  ]);
  const signature = p256.sign(sha256(message), fromBase64Url(privateKey), { prehash: false });
  return toBase64Url(signature);
}

// Both are async so a native failure reaches the caller as a rejection.
export function generateDeviceKey(): Promise<DeviceKey> {
  if (Platform.OS === "web") return Promise.resolve(WEB_STUB_KEY);
  return Promise.resolve().then(createKey);
}

/** ECDSA SHA-256 over ASCII `prefix` + raw challenge bytes, as r‖s in base64url. */
export function signChallenge(
  privateKey: string,
  challengeBase64url: string,
  prefix: SignaturePrefix,
): Promise<string> {
  if (Platform.OS === "web") return Promise.resolve(WEB_STUB_SIGNATURE);
  return Promise.resolve().then(() => sign(privateKey, challengeBase64url, prefix));
}
