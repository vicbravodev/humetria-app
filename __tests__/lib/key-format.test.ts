import { p256 } from "@noble/curves/nist.js";
import { sha256 } from "@noble/hashes/sha2.js";

import { derSignatureToRaw, spkiOfPoint } from "../../lib/key-format";

const SECRET = Uint8Array.from({ length: 32 }, (_, index) => index + 1);

describe("derSignatureToRaw", () => {
  it("turns the DER signature of the Secure Enclave or the Keystore into r‖s, as the server reads it", () => {
    const message = sha256(Uint8Array.from([1, 2, 3]));
    const signature = p256.sign(message, SECRET, { prehash: false, format: "der" });

    const raw = derSignatureToRaw(signature);

    expect(raw).toHaveLength(64);
    expect(p256.verify(raw, message, p256.getPublicKey(SECRET), { prehash: false })).toBe(true);
  });

  it("pads a short r and drops the sign byte of a long s", () => {
    const der = Uint8Array.from([0x30, 0x44, 0x02, 0x1f, ...Array.from({ length: 31 }, () => 0x11), 0x02, 0x21, 0x00, 0x80, ...Array.from({ length: 31 }, () => 0x22)]);

    expect(Array.from(derSignatureToRaw(der))).toEqual([0x00, ...Array.from({ length: 31 }, () => 0x11), 0x80, ...Array.from({ length: 31 }, () => 0x22)]);
  });

  it("refuses what is not a DER signature", () => {
    expect(() => derSignatureToRaw(Uint8Array.from([0x31, 0x00]))).toThrow("invalid_signature");
    expect(() => derSignatureToRaw(Uint8Array.from([0x30, 0x06, 0x02, 0x01, 0x01, 0x03, 0x01, 0x01]))).toThrow("invalid_signature");
  });
});

describe("spkiOfPoint", () => {
  it("wraps the uncompressed point the hardware gives in the SPKI the server registers", () => {
    const point = p256.getPublicKey(SECRET, false);

    const spki = spkiOfPoint(point);

    expect(spki).toHaveLength(91);
    expect(Array.from(spki.slice(-65))).toEqual(Array.from(point));
    expect(spki[0]).toBe(0x30);
  });

  it("refuses a point that is not uncompressed P-256", () => {
    expect(() => spkiOfPoint(Uint8Array.from([0x02, 1, 2]))).toThrow("invalid_public_key");
  });
});
