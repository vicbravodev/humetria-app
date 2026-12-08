import type { Onboarding } from "../../lib/onboarding";

/** A file in progress, as `GET /onboarding` answers it: one document of each state. */
export const ONBOARDING: Onboarding = {
  startsOn: "2026-12-01",
  started: false,
  center: "CEDIS Escobedo",
  progress: { ready: 1, total: 3 },
  documents: [
    { id: "d-1", name: "Identificación oficial", required: true, status: "accepted", rejection: null },
    { id: "d-2", name: "Comprobante de domicilio", required: true, status: "rejected", rejection: { reason: "No se lee", note: "La foto salió borrosa." } },
    { id: "d-3", name: "Acta de nacimiento", required: false, status: "pending", rejection: null },
    { id: "d-4", name: "Constancia de situación fiscal", required: true, status: "uploaded", rejection: null },
  ],
  identity: { curp: "CARX920314MQTHSM09", rfc: null, nss: null },
  contract: { maritalStatus: "single", nationality: "Mexicana", address: "Av. Universidad 214", genderConfirmed: true, beneficiaries: [] },
  maritalStatuses: [{ value: "single", label: "Soltero(a)" }],
  contractSheet: { printable: true, kind: "indefinite", acknowledged: false, sign: { kind: "onboarding.contract", reference: "c-1" } },
};
