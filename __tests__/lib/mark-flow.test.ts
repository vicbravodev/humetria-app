import { authenticateAsync } from "expo-local-authentication";
import { getLastKnownPositionAsync, PermissionStatus, requestForegroundPermissionsAsync, watchPositionAsync } from "expo-location";

import { ApiError } from "../../lib/api";
import { readDevice } from "../../lib/auth";
import { HardwareKey } from "../../modules/hardware-key";
import { signChallenge } from "../../lib/crypto";
import { currentPosition, locate, signAgreement, takeMark } from "../../lib/mark-flow";
import type { MarkResult } from "../../lib/punch";
import { acceptAgreement, beginAgreement, markChallenge, sendMark } from "../../lib/punch";
import type { Stroke } from "../../lib/stroke";

jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("expo-location", () => ({
  Accuracy: { High: 4 },
  PermissionStatus: { GRANTED: "granted", DENIED: "denied" },
  requestForegroundPermissionsAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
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
const mockedWatch = jest.mocked(watchPositionAsync);
const mockedLastKnown = jest.mocked(getLastKnownPositionAsync);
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

  // Victor, 2026-12-09: the first mark of the day went without a position because the phone gave none in time.
  it("without a position, asks the person before sending, and sends the one found on a new search", async () => {
    const found = { latitude: 19.4, longitude: -99.1, accuracy: 9 };
    const onUnlocated = jest.fn(() => Promise.resolve(found));

    await expect(takeMark({ slug: "acme", token: "s-1", type: "start", qr: null, position: null, onUnlocated })).resolves.toEqual(TAKEN);

    expect(onUnlocated).toHaveBeenCalledTimes(1);
    expect(mockedAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockedSend).toHaveBeenCalledWith("acme", "s-1", { type: "start", challenge: "chal", signature: "sig", qr: null, position: found });
  });

  it("sends without a position when the person chooses so, and asks nothing when there is one", async () => {
    const onUnlocated = jest.fn(() => Promise.resolve(null));
    await takeMark({ slug: "acme", token: "s-1", type: "start", qr: null, position: null, onUnlocated });
    expect(mockedSend).toHaveBeenLastCalledWith("acme", "s-1", expect.objectContaining({ position: null }));

    onUnlocated.mockClear();
    const position = { latitude: 19.4, longitude: -99.1, accuracy: 12 };
    await takeMark({ slug: "acme", token: "s-1", type: "start", qr: null, position, onUnlocated });
    expect(onUnlocated).not.toHaveBeenCalled();
  });

  it("signs a fresh challenge again when the person took long to answer: the first one is good for a minute", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    mockedChallenge.mockResolvedValueOnce("chal").mockResolvedValueOnce("chal-2");
    const onUnlocated = jest.fn(() => {
      now.mockReturnValue(1_000_000 + 41_000);
      return Promise.resolve(null);
    });

    await takeMark({ slug: "acme", token: "s-1", type: "start", qr: null, position: null, onUnlocated });

    expect(mockedAuthenticate).toHaveBeenCalledTimes(2);
    expect(mockedSend).toHaveBeenCalledWith("acme", "s-1", expect.objectContaining({ challenge: "chal-2", position: null }));
    now.mockRestore();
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
    mockedAccept.mockResolvedValue({ kind: "accepted", acta: null });

    await expect(signAgreement("acme", "s-1", 4, STROKE)).resolves.toEqual({ kind: "accepted", acta: null });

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
  type Reading = Parameters<Parameters<typeof watchPositionAsync>[1]>[0];
  const remove = jest.fn();
  let send: (reading: Reading) => void = () => undefined;

  function reading(accuracy: number | null, latitude = 19.4): Reading {
    return { timestamp: 0, coords: { latitude, longitude: -99.1, accuracy, altitude: null, altitudeAccuracy: null, heading: null, speed: null } };
  }

  beforeEach(() => {
    jest.useFakeTimers();
    mockedLastKnown.mockResolvedValue(null);
    mockedPermission.mockResolvedValue({ granted: true, status: PermissionStatus.GRANTED, canAskAgain: true, expires: "never" });
    mockedWatch.mockImplementation((_options, callback) => {
      send = callback;
      return Promise.resolve({ remove });
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("takes the first reading good enough for the zone, only now, and stops listening", async () => {
    const found = currentPosition();
    await jest.advanceTimersByTimeAsync(0);
    send(reading(400));
    send(reading(14, 19.41));

    await expect(found).resolves.toEqual({ latitude: 19.41, longitude: -99.1, accuracy: 14 });
    expect(mockedWatch).toHaveBeenCalledWith(expect.objectContaining({ accuracy: 4 }), expect.any(Function));
    expect(remove).toHaveBeenCalled();
  });

  it("does not wait for a perfect reading: after three seconds it keeps the best one it has", async () => {
    const found = currentPosition();
    await jest.advanceTimersByTimeAsync(0);
    send(reading(400));
    send(reading(120, 19.42));
    await jest.advanceTimersByTimeAsync(3_000);

    await expect(found).resolves.toEqual({ latitude: 19.42, longitude: -99.1, accuracy: 120 });
    expect(remove).toHaveBeenCalled();
  });

  it("with no reading at all after three seconds, takes where the phone was in the last two minutes", async () => {
    mockedLastKnown.mockResolvedValue({ timestamp: 0, coords: { latitude: 19.43, longitude: -99.1, accuracy: 30, altitude: null, altitudeAccuracy: null, heading: null, speed: null } });

    const found = currentPosition();
    await jest.advanceTimersByTimeAsync(3_000);

    await expect(found).resolves.toEqual({ latitude: 19.43, longitude: -99.1, accuracy: 30 });
    expect(mockedLastKnown).toHaveBeenCalledWith({ maxAge: 120_000 });
    expect(remove).toHaveBeenCalled();
  });

  // A cold GPS in the morning, or indoors, can take more than three seconds for its first reading.
  it("with nothing recent either, keeps listening and takes the first reading that comes", async () => {
    const found = currentPosition();
    await jest.advanceTimersByTimeAsync(9_000);
    send(reading(160, 19.44));

    await expect(found).resolves.toEqual({ latitude: 19.44, longitude: -99.1, accuracy: 160 });
    expect(remove).toHaveBeenCalled();
  });

  it("gives none without permission, without any reading in fifteen seconds, or when the phone cannot tell", async () => {
    mockedPermission.mockResolvedValueOnce({ granted: false, status: PermissionStatus.DENIED, canAskAgain: true, expires: "never" });
    await expect(currentPosition()).resolves.toBeNull();
    expect(mockedWatch).not.toHaveBeenCalled();

    const silent = currentPosition();
    let settled = false;
    void silent.then(() => {
      settled = true;
    });
    await jest.advanceTimersByTimeAsync(14_000);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1_000);
    await expect(silent).resolves.toBeNull();

    const blind = currentPosition();
    await jest.advanceTimersByTimeAsync(0);
    send(reading(null));
    await jest.advanceTimersByTimeAsync(15_000);
    await expect(blind).resolves.toBeNull();

    mockedLastKnown.mockRejectedValueOnce(new Error("Location unavailable"));
    const failing = currentPosition();
    await jest.advanceTimersByTimeAsync(15_000);
    await expect(failing).resolves.toBeNull();

    mockedWatch.mockRejectedValueOnce(new Error("Location unavailable"));
    await expect(currentPosition()).resolves.toBeNull();
  });

  it("tells a phone that cannot say where it is from a person who did not allow it", async () => {
    mockedPermission.mockResolvedValueOnce({ granted: false, status: PermissionStatus.DENIED, canAskAgain: true, expires: "never" });
    await expect(locate()).resolves.toEqual({ kind: "denied" });

    const lost = locate();
    await jest.advanceTimersByTimeAsync(15_000);
    await expect(lost).resolves.toEqual({ kind: "lost" });

    const found = locate();
    await jest.advanceTimersByTimeAsync(0);
    send(reading(14));
    await expect(found).resolves.toEqual({ kind: "found", position: { latitude: 19.4, longitude: -99.1, accuracy: 14 } });
  });
});
