import { onboardingNext, onboardingSteps } from "../../lib/onboarding-steps";
import { ONBOARDING } from "../support/onboarding";

describe("onboardingSteps", () => {
  it("lists the data, each document and the contract, each with its state in words", () => {
    expect(onboardingSteps(ONBOARDING)).toEqual([
      { key: "data", title: "Datos personales", line: "Faltan 2 datos", state: "todo", opens: { pathname: "/onboarding/data" } },
      { key: "d-1", title: "Identificación oficial", line: "Aprobado por RH", state: "ok", opens: null },
      { key: "d-2", title: "Comprobante de domicilio", line: "Rechazado: no se lee. La foto salió borrosa.", state: "warn", opens: { pathname: "/onboarding/document", params: { id: "d-2" } } },
      { key: "d-3", title: "Acta de nacimiento", line: "Opcional: falta subirlo", state: "todo", opens: { pathname: "/onboarding/document", params: { id: "d-3" } } },
      { key: "d-4", title: "Constancia de situación fiscal", line: "En revisión de RH", state: "wait", opens: null },
      { key: "contract", title: "Contrato", line: "Por firmar", state: "todo", opens: { pathname: "/onboarding/contract" } },
    ]);
  });

  it("says the data are complete, one missing, and a rejection without a note", () => {
    const steps = onboardingSteps({ ...ONBOARDING, identity: { ...ONBOARDING.identity, rfc: "X", nss: "Y" }, documents: [{ id: "d", name: "CURP", required: true, status: "rejected", rejection: { reason: "Está borroso", note: null } }] });
    const one = onboardingSteps({ ...ONBOARDING, identity: { ...ONBOARDING.identity, rfc: "X" } });

    expect(steps[0]).toMatchObject({ line: "Listo", state: "ok", opens: { pathname: "/onboarding/data" } });
    expect(steps[1]?.line).toBe("Rechazado: está borroso");
    expect(one[0]?.line).toBe("Falta 1 dato");
  });

  it("waits for RH to publish the contract, keeps the signed one open and leaves it out where there is none", () => {
    const waiting = onboardingSteps({ ...ONBOARDING, contractSheet: { printable: false, kind: "indefinite", acknowledged: false, sign: null } }).at(-1);
    const signed = onboardingSteps({ ...ONBOARDING, contractSheet: { printable: true, kind: "indefinite", acknowledged: true, sign: null } }).at(-1);

    expect(waiting).toEqual({ key: "contract", title: "Contrato", line: "Lo firma cuando RH lo publique", state: "wait", opens: null });
    expect(signed).toMatchObject({ line: "Firmado", state: "ok", opens: { pathname: "/onboarding/contract" } });
    expect(onboardingSteps({ ...ONBOARDING, contractSheet: null }).map((step) => step.key)).not.toContain("contract");
  });
});

describe("onboardingSteps without a first day", () => {
  it("says first that RH still has to set the first day, and only then", () => {
    const steps = onboardingSteps({ ...ONBOARDING, startsOn: null });

    expect(steps[0]).toEqual({ key: "starts-on", title: "Fecha de ingreso", line: "Falta que Recursos Humanos la registre", state: "wait", opens: null });
    expect(steps.slice(1)).toEqual(onboardingSteps(ONBOARDING));
    expect(onboardingSteps(ONBOARDING).map((step) => step.key)).not.toContain("starts-on");
  });

  it("never offers the first day as the person's next thing to do", () => {
    const done = { ...ONBOARDING, startsOn: null, identity: { curp: "A", rfc: "B", nss: "C" }, documents: [], contractSheet: null };

    expect(onboardingNext(onboardingSteps(done))).toBeNull();
    expect(onboardingNext(onboardingSteps({ ...ONBOARDING, startsOn: null }))?.label).toBe("Completar mis datos");
  });
});

describe("onboardingNext", () => {
  it("offers the first thing to do in the list, never an optional document", () => {
    expect(onboardingNext(onboardingSteps(ONBOARDING))).toEqual({ label: "Completar mis datos", opens: { pathname: "/onboarding/data" } });

    const dataDone = { ...ONBOARDING, identity: { curp: "A", rfc: "B", nss: "C" } };
    expect(onboardingNext(onboardingSteps(dataDone))).toEqual({ label: "Subir comprobante de domicilio", opens: { pathname: "/onboarding/document", params: { id: "d-2" } } });

    const docsDone = { ...dataDone, documents: ONBOARDING.documents.filter((document) => document.id !== "d-2") };
    expect(onboardingNext(onboardingSteps(docsDone))).toEqual({ label: "Firmar el contrato", opens: { pathname: "/onboarding/contract" } });
  });

  it("keeps an acronym as it is written", () => {
    const curp = { ...ONBOARDING, identity: { curp: "A", rfc: "B", nss: "C" }, documents: [{ id: "c", name: "CURP", required: true, status: "pending" as const, rejection: null }] };

    expect(onboardingNext(onboardingSteps(curp))?.label).toBe("Subir CURP");
  });

  it("offers nothing once all waits on RH", () => {
    const done = { ...ONBOARDING, identity: { curp: "A", rfc: "B", nss: "C" }, documents: [], contractSheet: null };

    expect(onboardingNext(onboardingSteps(done))).toBeNull();
  });
});
