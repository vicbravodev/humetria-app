import { webcrypto } from "node:crypto";
import { Platform } from "react-native";

// The native module does not exist in Jest: back it with Node's CSPRNG.
jest.mock("expo-crypto", () => {
  const node = jest.requireActual<typeof import("node:crypto")>("node:crypto");
  return {
    randomUUID: () => node.randomUUID(),
    // Only getRandomValues: getRandomBytes falls back to Math.random in dev builds.
    getRandomValues: (array: Uint8Array) => node.randomFillSync(array),
  };
});

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const originalOS = Platform.OS;

// Hermes has no WebCrypto. noble probes for it while loading, so it has to be
// gone before the module under test is required.
Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
const { generateDeviceKey, signChallenge } =
  jest.requireActual<typeof import("../../lib/crypto")>("../../lib/crypto");

afterEach(() => {
  Platform.OS = originalOS;
});

describe("crypto on web (stubs)", () => {
  beforeEach(() => {
    Platform.OS = "web";
  });

  it("returns a uuid v4 and a non-empty public key", async () => {
    const key = await generateDeviceKey();

    expect(key.deviceKeyId).toMatch(UUID_V4);
    expect(key.publicKey.length).toBeGreaterThan(0);
    expect(key.privateKey.length).toBeGreaterThan(0);
  });

  it("returns a fixed 64-byte signature", async () => {
    const signature = await signChallenge("stub", "AAAA", "session:");

    expect(Buffer.from(signature, "base64url")).toHaveLength(64);
  });
});

describe.each(["ios", "android"] as const)("crypto on %s", (os) => {
  beforeEach(() => {
    Platform.OS = os;
  });

  it("generates a uuid v4 and a P-256 SPKI DER public key in base64url", async () => {
    const key = await generateDeviceKey();

    expect(key.deviceKeyId).toMatch(UUID_V4);
    expect(key.publicKey).toMatch(/^[A-Za-z0-9_-]+$/);
    // SPKI DER for an uncompressed P-256 point is always 91 bytes.
    expect(Buffer.from(key.publicKey, "base64url")).toHaveLength(91);
    expect(Buffer.from(key.privateKey, "base64url")).toHaveLength(32);
  });

  it("generates a different key every time", async () => {
    const first = await generateDeviceKey();
    const second = await generateDeviceKey();

    expect(second.privateKey).not.toBe(first.privateKey);
    expect(second.deviceKeyId).not.toBe(first.deviceKeyId);
  });

  // Node's WebCrypto acts as an independent verifier, like the backend.
  it.each(["register:", "session:", "mark:", "sign:", "correction:", "offline:"] as const)(
    "signs '%s' followed by the raw challenge bytes as r‖s",
    async (prefix) => {
      const key = await generateDeviceKey();
      const challenge = Buffer.alloc(32, 0xfb);

      const signature = await signChallenge(
        key.privateKey,
        challenge.toString("base64url"),
        prefix,
      );

      const signatureBytes = Buffer.from(signature, "base64url");
      expect(signatureBytes).toHaveLength(64);

      const publicKey = await webcrypto.subtle.importKey(
        "spki",
        Buffer.from(key.publicKey, "base64url"),
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"],
      );
      const verified = await webcrypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        publicKey,
        signatureBytes,
        Buffer.concat([Buffer.from(prefix, "ascii"), challenge]),
      );
      expect(verified).toBe(true);
    },
  );
});
