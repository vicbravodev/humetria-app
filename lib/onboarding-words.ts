import type { BadgeTone } from "./components/Badge";
import type { Onboarding, OnboardingDocument } from "./onboarding";

export const DOCUMENT_STATUS: Record<OnboardingDocument["status"], { label: string; tone: BadgeTone }> = {
  accepted: { label: "Aprobado", tone: "success" },
  uploaded: { label: "En revisión", tone: "warning" },
  rejected: { label: "Rechazado", tone: "danger" },
  pending: { label: "Falta", tone: "muted" },
};

/** What RH said of a rejected document, or whether it is optional. */
export function documentLine(document: OnboardingDocument): string | undefined {
  if (document.rejection !== null) return document.rejection.note === null ? `${document.rejection.reason}.` : `${document.rejection.reason}. ${document.rejection.note}`;
  return document.required ? undefined : "Opcional";
}

/** The data of the first day still missing: CURP, RFC, NSS, the sex of the CURP, marital status, nationality and address. */
export function missingData(onboarding: Onboarding): number {
  const { identity, contract } = onboarding;
  return [identity.curp, identity.rfc, identity.nss, contract.genderConfirmed, contract.maritalStatus, contract.nationality, contract.address].filter((value) => value === null).length;
}
