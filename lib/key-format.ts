/* The formats between the phone's hardware (DER signatures, X9.63 points) and the server (r‖s, SPKI DER). */

// DER header of a SubjectPublicKeyInfo for an uncompressed P-256 point.
export const SPKI_HEADER = [
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03,
  0x42, 0x00,
];

const SCALAR = 32;

function integerAt(der: Uint8Array, offset: number): { value: Uint8Array; next: number } {
  const length = der[offset + 1];
  if (der[offset] !== 0x02 || length === undefined || length === 0 || offset + 2 + length > der.length) throw new Error("invalid_signature");
  let value = der.slice(offset + 2, offset + 2 + length);
  while (value.length > SCALAR && value[0] === 0x00) value = value.slice(1);
  if (value.length > SCALAR) throw new Error("invalid_signature");
  const padded = new Uint8Array(SCALAR);
  padded.set(value, SCALAR - value.length);
  return { value: padded, next: offset + 2 + length };
}

/** ECDSA `SEQUENCE { INTEGER r, INTEGER s }` → the 64 bytes r‖s. */
export function derSignatureToRaw(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30 || der[1] === undefined || der[1] + 2 !== der.length) throw new Error("invalid_signature");
  const r = integerAt(der, 2);
  const s = integerAt(der, r.next);
  if (s.next !== der.length) throw new Error("invalid_signature");
  return Uint8Array.from([...r.value, ...s.value]);
}

/** `04‖X‖Y` → SubjectPublicKeyInfo DER. */
export function spkiOfPoint(point: Uint8Array): Uint8Array {
  if (point.length !== 65 || point[0] !== 0x04) throw new Error("invalid_public_key");
  return Uint8Array.from([...SPKI_HEADER, ...point]);
}
