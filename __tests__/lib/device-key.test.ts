import { p256 } from "@noble/curves/nist.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { authenticateAsync } from "expo-local-authentication";

import { HardwareKey } from "../../modules/hardware-key";
import { newDeviceKey, signAsPhone } from "../../lib/device-key";
import { generateDeviceKey, signChallenge } from "../../lib/crypto";

jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn(() => Promise.resolve({ success: true })) }));
jest.mock("../../lib/crypto", () => ({
  generateDeviceKey: jest.fn(() => Promise.resolve({ deviceKeyId: "k-soft", publicKey: "pub", privateKey: "priv" })),
  signChallenge: jest.fn(() => Promise.resolve("soft-sig")),
}));
jest.mock("../../modules/hardware-key", () => ({
  HardwareKey: { isSupported: jest.fn(() => true), createKey: jest.fn(), sign: jest.fn(), deleteKey: jest.fn() },
}));

const SECRET = Uint8Array.from({ length: 32 }, (_, index) => index + 7);
const POINT = p256.getPublicKey(SECRET, false);

function hardware() {
  if (HardwareKey === null) throw new Error("mocked");
  return HardwareKey;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(hardware().isSupported).mockReturnValue(true);
  jest.mocked(hardware().createKey).mockResolvedValue(Buffer.from(POINT).toString("base64"));
  jest.mocked(hardware().sign).mockImplementation((_alias, message) =>
    Promise.resolve(Buffer.from(p256.sign(sha256(Buffer.from(message, "base64")), SECRET, { prehash: false, format: "der" })).toString("base64")),
  );
});

describe("newDeviceKey", () => {
  it("creates the key in the phone's hardware when it has it, keeping nothing secret in the app", async () => {
    const key = await newDeviceKey();

    expect(key.hardware).toBe(true);
    expect(key.privateKey).toBe("");
    expect(hardware().createKey).toHaveBeenCalledWith(key.deviceKeyId);
    expect(Buffer.from(key.publicKey, "base64url").subarray(-65)).toEqual(Buffer.from(POINT));
    expect(Buffer.from(key.publicKey, "base64url")).toHaveLength(91);
  });

  it("keeps the key in software where the hardware cannot hold it", async () => {
    jest.mocked(hardware().isSupported).mockReturnValue(false);

    await expect(newDeviceKey()).resolves.toEqual({ deviceKeyId: "k-soft", publicKey: "pub", privateKey: "priv", hardware: false });
    expect(generateDeviceKey).toHaveBeenCalled();
  });

  it("falls back to software when the hardware refuses to create it", async () => {
    jest.mocked(hardware().createKey).mockRejectedValue(new Error("key_unavailable"));

    await expect(newDeviceKey()).resolves.toMatchObject({ hardware: false });
  });
});

describe("signAsPhone", () => {
  it("signs in the hardware, which asks for the face or the finger itself, as r‖s over prefix and challenge", async () => {
    const challenge = Buffer.alloc(32, 0xab);

    const signature = await signAsPhone({ deviceKeyId: "k-1", privateKey: "", hardware: true }, challenge.toString("base64url"), "mark:", "Confirme que es usted para marcar");

    expect(hardware().sign).toHaveBeenCalledWith("k-1", Buffer.concat([Buffer.from("mark:"), challenge]).toString("base64"), "Confirme que es usted para marcar");
    expect(authenticateAsync).not.toHaveBeenCalled();
    const raw = Buffer.from(signature, "base64url");
    expect(raw).toHaveLength(64);
    expect(p256.verify(raw, sha256(Buffer.concat([Buffer.from("mark:"), challenge])), p256.getPublicKey(SECRET), { prehash: false })).toBe(true);
  });

  it("asks the hardware with a general prompt when the step names none", async () => {
    await signAsPhone({ deviceKeyId: "k-1", privateKey: "", hardware: true }, "AAAA", "register:", null);

    expect(hardware().sign).toHaveBeenCalledWith("k-1", expect.any(String), "Confirme que es usted");
  });

  it.each([
    ["cancelled", "cancelled"],
    ["key_missing", "key_unusable"],
  ])("says %s of the hardware as %s", async (native, code) => {
    jest.mocked(hardware().sign).mockRejectedValue(Object.assign(new Error("no"), { code: native }));

    await expect(signAsPhone({ deviceKeyId: "k-1", privateKey: "", hardware: true }, "AAAA", "mark:", "x")).rejects.toMatchObject({ code });
  });

  it("asks for the face or the finger before signing with a key in software", async () => {
    await expect(signAsPhone({ deviceKeyId: "k-1", privateKey: "priv" }, "AAAA", "mark:", "Confirme que es usted para marcar")).resolves.toBe("soft-sig");

    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted para marcar" });
    expect(signChallenge).toHaveBeenCalledWith("priv", "AAAA", "mark:");
  });

  it("signs in software without asking when the step already asked or needs no proof", async () => {
    await signAsPhone({ deviceKeyId: "k-1", privateKey: "priv", hardware: false }, "AAAA", "register:", null);

    expect(authenticateAsync).not.toHaveBeenCalled();
  });

  it("stops when the person cancels the face or the finger", async () => {
    jest.mocked(authenticateAsync).mockResolvedValueOnce({ success: false, error: "user_cancel" });

    await expect(signAsPhone({ deviceKeyId: "k-1", privateKey: "priv" }, "AAAA", "mark:", "x")).rejects.toMatchObject({ code: "cancelled" });
    expect(signChallenge).not.toHaveBeenCalled();
  });
});
