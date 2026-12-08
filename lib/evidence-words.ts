import { AuthenticationType } from "expo-local-authentication";

import type { MarkEvidence } from "./day";

export interface EvidenceChip {
  kind: "qr" | "key" | "zone";
  label: string;
}

/** How this phone confirms it is the person, as its own system names it. */
export function biometricName(platform: string, types: readonly AuthenticationType[]): string {
  const face = types.includes(AuthenticationType.FACIAL_RECOGNITION);
  const finger = types.includes(AuthenticationType.FINGERPRINT);
  if (platform === "ios") return face ? "Face ID" : finger ? "Touch ID" : "Código";
  return finger ? "Huella" : face ? "Rostro" : "Código";
}

/** With what a mark was proved, in the order of the canvas: the QR, the face or the finger, the zone. */
export function evidenceChips(evidence: MarkEvidence | null, biometric: string): EvidenceChip[] {
  if (evidence === null) return [];
  const chips: EvidenceChip[] = [];
  if (evidence.qr) chips.push({ kind: "qr", label: "QR" });
  if (evidence.key) chips.push({ kind: "key", label: biometric });
  if (evidence.zone) chips.push({ kind: "zone", label: "en zona" });
  return chips;
}
