import { AuthenticationType } from "expo-local-authentication";

import { biometricName, evidenceChips } from "../../lib/evidence-words";

jest.mock("expo-local-authentication", () => ({ AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 } }));

describe("biometricName", () => {
  it("names the iPhone's own way to confirm", () => {
    expect(biometricName("ios", [AuthenticationType.FACIAL_RECOGNITION])).toBe("Face ID");
    expect(biometricName("ios", [AuthenticationType.FINGERPRINT])).toBe("Touch ID");
  });

  it("says fingerprint on Android, and face where it only has that", () => {
    expect(biometricName("android", [AuthenticationType.FINGERPRINT, AuthenticationType.FACIAL_RECOGNITION])).toBe("Huella");
    expect(biometricName("android", [AuthenticationType.FACIAL_RECOGNITION])).toBe("Rostro");
  });

  it("says the phone's code where it has no biometrics", () => {
    expect(biometricName("ios", [])).toBe("Código");
  });
});

describe("evidenceChips", () => {
  it("says with what a mark was proved, in the order of the canvas", () => {
    expect(evidenceChips({ qr: true, zone: true, key: true }, "Face ID")).toEqual([
      { kind: "qr", label: "QR" },
      { kind: "key", label: "Face ID" },
      { kind: "zone", label: "en zona" },
    ]);
    expect(evidenceChips({ qr: false, zone: true, key: false }, "Huella")).toEqual([{ kind: "zone", label: "en zona" }]);
  });

  it("says nothing for a mark from a server that does not tell", () => {
    expect(evidenceChips(null, "Face ID")).toEqual([]);
  });
});
