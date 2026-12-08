import { authenticateAsync } from "expo-local-authentication";
import { getCurrentPositionAsync, PermissionStatus, requestForegroundPermissionsAsync } from "expo-location";

import { ApiError } from "../../lib/api";
import { readDevice } from "../../lib/auth";
import { HardwareKey } from "../../modules/hardware-key";
import { signChallenge } from "../../lib/crypto";
import { currentPosition, signAgreement, takeMark } from "../../lib/mark-flow";
import type { MarkResult } from "../../lib/punch";
import { acceptAgreement, beginAgreement, markChallenge, sendMark } from "../../lib/punch";
import type { Stroke } from "../../lib/stroke";

jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("expo-location", () => ({
  Accuracy: { High: 4 },
  PermissionStatus: { GRANTED: "granted", DENIED: "denied" },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../lib/auth");
jest.mock("../../lib/crypto");
jest.mock("../../lib/punch");
jest.mock("../../modules/hardware-key", () => ({ HardwareKey: { isSupported: jest.fn(() => true), createKey: jest.fn(), sign: jest.fn(), deleteKey: jest.fn() } }));

const mockedAuthenticate = jest.mocked(authenticateAsync);
const mockedPermission = jest.mocked(requestForegroundPermissionsAsync);
const mockedPosition = jest.mocked(getCurrentPositionAsync);
const mockedRead = jest.mocked(readDevice);
const mockedSign = jest.mocked(signChallenge);
const mockedChallenge = jest.mocked(markChallenge);
const mockedSend = jest.mocked(sendMark);
const mockedBegin = jest.mocked(beginAgreement);
const mockedAccept = jest.mocked(acceptAgreement);

const device = { slug: "acme", deviceKeyId: "id-1", publicKey: "pub", privateKey: "priv" };
const TAKEN: MarkResult = { ok: true, marks: [], next: [], flag: null, evidence: "strong" };

beforeEach(() => {
  jest.clearAllMocks();
  mockedAuthenticate.mockResolvedValue({ success: true });
  mockedRead.mockResolvedValue(device);
  mockedSign.mockResolvedValue("sig");
  mockedChallenge.mockResolvedValue("chal");
  mockedSend.mockResolvedValue(TAKEN);
});

describe("takeMark", () => {
  it("asks for the finger or the face, then signs a fresh challenge with mark: and sends the mark", async () => {
    const position = { latitude: 19.4, longitude: -99.1, accuracy: 12 };

    await expect(takeMark({ slug: "acme", token: "s-1", type: "start", qr: "q", position })).resolves.toEqual(TAKEN);

    expect(mockedAuthenticate).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted para marcar" });
    expect(mockedSign).toHaveBeenCalledWith("priv", "chal", "mark:");
    expect(mockedSend).toHaveBeenCalledWith("acme", "s-1", { type: "start", challenge: "chal", signature: "sig", qr: "q", position });
  });

  it("with a key in the hardware, asks the challenge first and lets the hardware ask for the face or the finger as it signs", async () => {
    mockedRead.mockResolvedValue({ ...device, privateKey: "", hardware: true });
    jest.mocked(HardwareKey?.sign ?? jest.fn()).mockResolvedValue(Buffer.from([0x30, 0x06, 0x02, 0x01, 0x01, 0x02, 0x01, 0x02]).toString("base64"));

    await expect(takeMark({ slug: "acme", token: "s-1", type: "start", qr: null, position: null })).resolves.toEqual(TAKEN);

    expect(mockedAuthenticate).not.toHaveBeenCalled();
    expect(HardwareKey?.sign).toHaveBeenCalledWith("id-1", expect.any(String), "Confirme que es usted para marcar");
    const sent = mockedSend.mock.calls[0]?.[2];
    expect(sent?.challenge).toBe("chal");
    expect(sent?.signature).toMatch(/^[A-Za-z0-9_-]{86}$/);
  });

  it("asks for the face while the phone is still finding where it is, and sends the mark once it knows", async () => {
    const position = { latitude: 19.4, longitude: -99.1, accuracy: 12 };
    let found: (value: typeof position) => void = () => undefined;
    const locating = new Promise<typeof position>((resolve) => {
      found = resolve;
    });

    const taking = takeMark({ slug: "acme", token: "s-1", type: "start", qr: null, position: locating });
    await new Promise((resolve) => setImmediate(resolve));

    expect(mockedAuthenticate).toHaveBeenCalled();
    expect(mockedSend).not.toHaveBeenCalled();
    found(position);
    await expect(taking).resolves.toEqual(TAKEN);
    expect(mockedSend).toHaveBeenCalledWith("acme", "s-1", expect.objectContaining({ position }));
  });

  it("marks nothing when the person does not confirm", async () => {
    mockedAuthenticate.mockResolvedValue({ success: false, error: "user_cancel" });

    await expect(takeMark({ slug: "acme", token: "s-1", type: "start", qr: null, position: null })).rejects.toMatchObject({ code: "cancelled" });
    expect(mockedChallenge).not.toHaveBeenCalled();
  });

  it("marks nothing without the phone's key", async () => {
    mockedRead.mockResolvedValue(null);

    await expect(takeMark({ slug: "acme", token: "s-1", type: "start", qr: null, position: null })).rejects.toBeInstanceOf(ApiError);
    expect(mockedSend).not.toHaveBeenCalled();
  });
});

const STROKE: Stroke = { w: 1000, h: 400, strokes: [[[0, 0], [10, 10]]] };

describe("signAgreement", () => {
  it("signs the hash of the acta with sign: after the finger or the face", async () => {
    mockedBegin.mockResolvedValue({ kind: "sign", pending: "p-1", challenge: "hash" });
    mockedAccept.mockResolvedValue({ kind: "accepted" });

    await expect(signAgreement("acme", "s-1", 4, STROKE)).resolves.toEqual({ kind: "accepted" });

    expect(mockedBegin).toHaveBeenCalledWith("acme", "s-1", 4, STROKE);
    expect(mockedSign).toHaveBeenCalledWith("priv", "hash", "sign:");
    expect(mockedAccept).toHaveBeenCalledWith("acme", "s-1", "p-1", "sig");
  });

  it("asks for nothing when it was accepted or the text changed", async () => {
    mockedBegin.mockResolvedValue({ kind: "outdated", agreement: { version: 5, body: "Nuevo." } });

    await expect(signAgreement("acme", "s-1", 4, null)).resolves.toEqual({ kind: "outdated", agreement: { version: 5, body: "Nuevo." } });
    expect(mockedAuthenticate).not.toHaveBeenCalled();
  });
});

describe("currentPosition", () => {
  it("takes the position once, only now, with its accuracy", async () => {
    mockedPermission.mockResolvedValue({ granted: true, status: PermissionStatus.GRANTED, canAskAgain: true, expires: "never" });
    mockedPosition.mockResolvedValue({
      timestamp: 0,
      coords: { latitude: 19.4, longitude: -99.1, accuracy: 12, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
    });

    await expect(currentPosition()).resolves.toEqual({ latitude: 19.4, longitude: -99.1, accuracy: 12 });
    expect(mockedPosition).toHaveBeenCalledWith({ accuracy: 4 });
  });

  it("gives none without permission or when the phone cannot tell", async () => {
    mockedPermission.mockResolvedValue({ granted: false, status: PermissionStatus.DENIED, canAskAgain: true, expires: "never" });
    await expect(currentPosition()).resolves.toBeNull();
    expect(mockedPosition).not.toHaveBeenCalled();

    mockedPermission.mockResolvedValue({ granted: true, status: PermissionStatus.GRANTED, canAskAgain: true, expires: "never" });
    mockedPosition.mockRejectedValue(new Error("Location unavailable"));
    await expect(currentPosition()).resolves.toBeNull();

    mockedPosition.mockResolvedValue({
      timestamp: 0,
      coords: { latitude: 19.4, longitude: -99.1, accuracy: null, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
    });
    await expect(currentPosition()).resolves.toBeNull();
  });
});
