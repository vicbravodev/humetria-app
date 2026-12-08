import type { Onboarding, OnboardingData } from "./onboarding";

/* «Sus datos» (art. 25 fr. I and art. 501 LFT), as the person types them: every field is text until it is sent. */

export interface BeneficiaryRow {
  name: string;
  relationship: string;
  percent: string;
}

export interface DataDraft {
  curp: string;
  rfc: string;
  nss: string;
  gender: "yes" | "no" | null;
  maritalStatus: string | null;
  nationality: string;
  address: string;
  beneficiaries: BeneficiaryRow[];
}

function genderOf(confirmed: boolean | null): DataDraft["gender"] {
  if (confirmed === null) return null;
  return confirmed ? "yes" : "no";
}

/** What the file already has, blank where it has nothing. */
export function draftOf(onboarding: Onboarding): DataDraft {
  const { identity, contract } = onboarding;
  return {
    curp: identity.curp ?? "",
    rfc: identity.rfc ?? "",
    nss: identity.nss ?? "",
    gender: genderOf(contract.genderConfirmed),
    maritalStatus: contract.maritalStatus,
    nationality: contract.nationality ?? "",
    address: contract.address ?? "",
    beneficiaries: contract.beneficiaries.map((row) => ({ name: row.name, relationship: row.relationship, percent: String(row.percent) })),
  };
}

const GENDERS: Partial<Record<string, string>> = { H: "hombre", M: "mujer", X: "no binario" };

/** What a whole CURP says of the sex (its 11th letter), for the person to confirm. */
export function curpGender(curp: string): string | null {
  const whole = curp.trim();
  if (whole.length !== 18) return null;
  return GENDERS[whole.charAt(10).toUpperCase()] ?? null;
}

function share(percent: string): number {
  const value = Number.parseInt(percent, 10);
  return Number.isNaN(value) ? 0 : value;
}

/** What the shares add up to: they must reach 100. */
export function beneficiariesTotal(rows: BeneficiaryRow[]): number {
  return rows.reduce((sum, row) => sum + share(row.percent), 0);
}

/** The body of `PUT onboarding/data`: identifiers in capitals, everything trimmed, shares as numbers. */
export function dataOf(draft: DataDraft): OnboardingData {
  return {
    curp: draft.curp.trim().toUpperCase(),
    rfc: draft.rfc.trim().toUpperCase(),
    nss: draft.nss.trim(),
    gender_confirmed: draft.gender,
    marital_status: draft.maritalStatus,
    nationality: draft.nationality.trim(),
    address: draft.address.trim(),
    beneficiaries: draft.beneficiaries.map((row) => ({ name: row.name.trim(), relationship: row.relationship.trim(), percent: share(row.percent) })),
  };
}
