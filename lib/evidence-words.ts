import { AuthenticationType } from "expo-local-authentication";

import type { MarkEvidence } from "./day";

export interface EvidenceChip {
  kind: "qr" | "key" | "zone";
  label: string;
}

/** How this phone confirms it is the person, as its own system names it. */
export function biometricName(platform: string, types: readonly AuthenticationType[], enrolled = true): string {
  if (!enrolled) return platform === "ios" ? "Código" : "PIN";
  const face = types.includes(AuthenticationType.FACIAL_RECOGNITION);
  const finger = types.includes(AuthenticationType.FINGERPRINT);
  if (platform === "ios") return face ? "Face ID" : finger ? "Touch ID" : "Código";
  return finger ? "Huella" : face ? "Rostro" : "Código";
}

/** The button that opens the key: «Usar Face ID» on iPhone, «Usar su huella o su PIN» on Android. */
export function unlockLabel(platform: string, name: string): string {
  if (platform === "ios") return name === "Código" ? "Usar su código" : `Usar ${name}`;
  if (name === "Huella" || name === "Rostro") return `Usar su ${name.toLowerCase()} o su PIN`;
  return "Usar su PIN";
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

export type BiometricKind = "face" | "finger" | "code";

/** The icon that goes with the name: the face, the fingerprint, or the lock of the phone's code. */
export function biometricKind(name: string): BiometricKind {
  if (name === "Face ID" || name === "Rostro") return "face";
  if (name === "Huella" || name === "Touch ID") return "finger";
  return "code";
}
