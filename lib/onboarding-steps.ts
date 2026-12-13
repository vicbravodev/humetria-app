import type { Onboarding, OnboardingDocument } from "./onboarding";
import { missingData } from "./onboarding-words";

/** ok: done; todo: the person's to do; warn: RH sent it back; wait: in RH's hands. */
export type StepState = "ok" | "todo" | "warn" | "wait";

export type StepRoute =
  | { pathname: "/onboarding/data" }
  | { pathname: "/onboarding/contract" }
  | { pathname: "/onboarding/document"; params: { id: string } };

export interface OnboardingStep {
  key: string;
  title: string;
  line: string;
  state: StepState;
  opens: StepRoute | null;
}

/** «Comprobante» → «comprobante» inside a sentence; an acronym (CURP, RFC) stays as it is. */
function lowerFirst(text: string): string {
  return /^\p{Lu}\p{Ll}/u.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

function dataStep(onboarding: Onboarding): OnboardingStep {
  const missing = missingData(onboarding);
  const line = missing === 0 ? "Listo" : missing === 1 ? "Falta 1 dato" : `Faltan ${String(missing)} datos`;
  return { key: "data", title: "Datos personales", line, state: missing === 0 ? "ok" : "todo", opens: { pathname: "/onboarding/data" } };
}

function documentStep(document: OnboardingDocument): OnboardingStep {
  const opens: StepRoute = { pathname: "/onboarding/document", params: { id: document.id } };
  const base = { key: document.id, title: document.name };
  switch (document.status) {
    case "accepted":
      return { ...base, line: "Aprobado por RH", state: "ok", opens: null };
    case "uploaded":
      return { ...base, line: "En revisión de RH", state: "wait", opens: null };
    case "rejected": {
      const why = document.rejection === null ? "" : `: ${lowerFirst(document.rejection.reason)}${document.rejection.note === null ? "" : `. ${document.rejection.note}`}`;
      return { ...base, line: `Rechazado${why}`, state: "warn", opens };
    }
    case "pending":
      return { ...base, line: document.required ? "Falta subirlo" : "Opcional: falta subirlo", state: "todo", opens };
  }
}

function contractStep(sheet: NonNullable<Onboarding["contractSheet"]>): OnboardingStep {
  const base = { key: "contract", title: "Contrato" };
  if (sheet.acknowledged) return { ...base, line: "Firmado", state: "ok", opens: { pathname: "/onboarding/contract" } };
  if (sheet.sign !== null) return { ...base, line: "Por firmar", state: "todo", opens: { pathname: "/onboarding/contract" } };
  return { ...base, line: "Lo firma cuando RH lo publique", state: "wait", opens: null };
}

/** With no first day yet, the file still opens: the person sees what is missing and that it is RH's to set. */
const STARTS_ON_MISSING: OnboardingStep = { key: "starts-on", title: "Fecha de ingreso", line: "Falta que Recursos Humanos la registre", state: "wait", opens: null };

/** «Mi ingreso» as one list: the first day if RH still owes it, the data, each document, then the contract (left out where the company has none for the person). */
export function onboardingSteps(onboarding: Onboarding): OnboardingStep[] {
  const first = onboarding.startsOn === null ? [STARTS_ON_MISSING] : [];
  const steps = [...first, dataStep(onboarding), ...onboarding.documents.map(documentStep)];
  return onboarding.contractSheet === null ? steps : [...steps, contractStep(onboarding.contractSheet)];
}

/** The button at the bottom: the first thing in the list that is the person's to do; optional documents never push. */
export function onboardingNext(steps: readonly OnboardingStep[]): { label: string; opens: StepRoute } | null {
  for (const step of steps) {
    if ((step.state !== "todo" && step.state !== "warn") || step.opens === null || step.line.startsWith("Opcional")) continue;
    const label = step.key === "data" ? "Completar mis datos" : step.key === "contract" ? "Firmar el contrato" : `Subir ${lowerFirst(step.title)}`;
    return { label, opens: step.opens };
  }
  return null;
}
