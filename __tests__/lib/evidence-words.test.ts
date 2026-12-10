import { AuthenticationType } from "expo-local-authentication";

import { biometricKind, biometricName, evidenceChips, unlockLabel } from "../../lib/evidence-words";

jest.mock("expo-local-authentication", () => ({ AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 } }));

describe("unlockLabel", () => {
  it("names what each platform asks for to open the key (canvas: Face ID on iPhone, huella o PIN on Android)", () => {
    expect(unlockLabel("ios", "Face ID")).toBe("Usar Face ID");
    expect(unlockLabel("ios", "Touch ID")).toBe("Usar Touch ID");
    expect(unlockLabel("ios", "Código")).toBe("Usar su código");
    expect(unlockLabel("android", "Huella")).toBe("Usar su huella o su PIN");
    expect(unlockLabel("android", "Rostro")).toBe("Usar su rostro o su PIN");
    expect(unlockLabel("android", "PIN")).toBe("Usar su PIN");
    expect(unlockLabel("android", "Código")).toBe("Usar su PIN");
  });
});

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

  it("says PIN on Android, and the code on iPhone, when the sensor is there but nothing is enrolled in it", () => {
    expect(biometricName("android", [AuthenticationType.FINGERPRINT], false)).toBe("PIN");
    expect(biometricName("ios", [AuthenticationType.FACIAL_RECOGNITION], false)).toBe("Código");
  });
});

describe("biometricKind", () => {
  it("picks the icon of the way the phone confirms: face, finger or code", () => {
    expect(biometricKind("Face ID")).toBe("face");
    expect(biometricKind("Rostro")).toBe("face");
    expect(biometricKind("Huella")).toBe("finger");
    expect(biometricKind("Touch ID")).toBe("finger");
    expect(biometricKind("PIN")).toBe("code");
    expect(biometricKind("Código")).toBe("code");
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
