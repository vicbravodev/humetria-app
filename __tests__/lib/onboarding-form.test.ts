import { beneficiariesTotal, curpGender, dataOf, draftOf } from "../../lib/onboarding-form";
import { ONBOARDING } from "../support/onboarding";

describe("draftOf", () => {
  it("starts from what the file already has, blank where it has nothing", () => {
    expect(draftOf(ONBOARDING)).toEqual({
      curp: "CARX920314MQTHSM09",
      rfc: "",
      nss: "",
      gender: "yes",
      maritalStatus: "single",
      nationality: "Mexicana",
      address: "Av. Universidad 214",
      beneficiaries: [],
    });
  });

  it("reads a gender not confirmed and the beneficiaries with their share as text", () => {
    const onboarding = { ...ONBOARDING, contract: { ...ONBOARDING.contract, genderConfirmed: false, beneficiaries: [{ name: "Ana", relationship: "Madre", percent: 100 }] } };

    expect(draftOf(onboarding)).toMatchObject({ gender: "no", beneficiaries: [{ name: "Ana", relationship: "Madre", percent: "100" }] });
    expect(draftOf({ ...ONBOARDING, contract: { ...ONBOARDING.contract, genderConfirmed: null } }).gender).toBeNull();
  });
});

describe("curpGender", () => {
  it("says the sex of a whole CURP", () => {
    expect(curpGender("CARX920314MQTHSM09")).toBe("mujer");
    expect(curpGender("carx920314hqthsm09")).toBe("hombre");
    expect(curpGender(" CARX920314XQTHSM09 ")).toBe("no binario");
  });

  it("says nothing until the CURP is whole or with an unknown letter", () => {
    expect(curpGender("CARX920314MQTHSM0")).toBeNull();
    expect(curpGender("CARX920314ZQTHSM09")).toBeNull();
  });
});

describe("beneficiariesTotal", () => {
  it("adds the shares, counting what is not a number as nothing", () => {
    expect(beneficiariesTotal([{ name: "A", relationship: "", percent: "60" }, { name: "B", relationship: "", percent: "40" }])).toBe(100);
    expect(beneficiariesTotal([{ name: "A", relationship: "", percent: "" }, { name: "B", relationship: "", percent: "25" }])).toBe(25);
    expect(beneficiariesTotal([])).toBe(0);
  });
});

describe("dataOf", () => {
  it("sends the identifiers in capitals and trimmed, and each share as a number", () => {
    const draft = { ...draftOf(ONBOARDING), curp: " carx920314mqthsm09 ", rfc: "carx920314ab1", nss: " 12345678901 ", nationality: " Mexicana ", address: " Av. Universidad 214 ",
      beneficiaries: [{ name: " Ana ", relationship: " Madre ", percent: "100" }] };

    expect(dataOf(draft)).toEqual({
      curp: "CARX920314MQTHSM09",
      rfc: "CARX920314AB1",
      nss: "12345678901",
      gender_confirmed: "yes",
      marital_status: "single",
      nationality: "Mexicana",
      address: "Av. Universidad 214",
      beneficiaries: [{ name: "Ana", relationship: "Madre", percent: 100 }],
    });
  });

  it("sends a share that is not a number as zero, for the server to refuse", () => {
    const draft = { ...draftOf(ONBOARDING), beneficiaries: [{ name: "Ana", relationship: "Madre", percent: "" }] };

    expect(dataOf(draft).beneficiaries).toEqual([{ name: "Ana", relationship: "Madre", percent: 0 }]);
  });
});
