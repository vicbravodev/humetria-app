import { Platform } from "react-native";

export type SignaturePrefix = "register:" | "session:";

export interface DeviceKey {
  deviceKeyId: string;
  /** SPKI DER, base64url. */
  publicKey: string;
  /** PKCS8 DER, base64url. Only ever stored in SecureStore. */
  privateKey: string;
}

export class CryptoUnavailableError extends Error {
  constructor() {
    super("WebCrypto is not available on this platform");
    this.name = "CryptoUnavailableError";
  }
}

// Web is only a development target: fixed values that no backend will accept.
const WEB_STUB_KEY: DeviceKey = {
  deviceKeyId: "00000000-0000-4000-8000-000000000000",
  publicKey: "web-stub-public-key",
  privateKey: "web-stub-private-key",
};
const WEB_STUB_SIGNATURE = "A".repeat(86);

const CURVE = { name: "ECDSA", namedCurve: "P-256" };

function webCryptoProvider(): Partial<Pick<Crypto, "subtle" | "randomUUID">> | undefined {
  return globalThis.crypto;
}

// Hermes ships no WebCrypto, so native needs a provider installed (see PR notes).
function requireWebCrypto(): Pick<Crypto, "subtle" | "randomUUID"> {
  const provider = webCryptoProvider();
  const subtle = provider?.subtle;
  const randomUUID = provider?.randomUUID?.bind(provider);
  if (subtle === undefined || randomUUID === undefined) throw new CryptoUnavailableError();
  return { subtle, randomUUID };
}

function toBase64Url(buffer: ArrayBuffer): string {
  const binary = String.fromCharCode(...new Uint8Array(buffer));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export async function generateDeviceKey(): Promise<DeviceKey> {
  if (Platform.OS === "web") return WEB_STUB_KEY;

  const { subtle, randomUUID } = requireWebCrypto();
  const pair = await subtle.generateKey(CURVE, true, ["sign", "verify"]);
  return {
    deviceKeyId: randomUUID(),
    publicKey: toBase64Url(await subtle.exportKey("spki", pair.publicKey)),
    privateKey: toBase64Url(await subtle.exportKey("pkcs8", pair.privateKey)),
  };
}

/** ECDSA SHA-256 over ASCII `prefix` + raw challenge bytes, as r‖s in base64url. */
export async function signChallenge(
  privateKey: string,
  challengeBase64url: string,
  prefix: SignaturePrefix,
): Promise<string> {
  if (Platform.OS === "web") return WEB_STUB_SIGNATURE;

  const { subtle } = requireWebCrypto();
  const key = await subtle.importKey("pkcs8", fromBase64Url(privateKey), CURVE, false, ["sign"]);
  const message = Uint8Array.from([
    ...Array.from(prefix, (char) => char.charCodeAt(0)),
    ...fromBase64Url(challengeBase64url),
  ]);
  return toBase64Url(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, message));
}
