import * as SecureStore from "expo-secure-store";

import { apiFetch, ApiError } from "../../lib/api";
import {
  forgetDevice,
  previewInvitation,
  readDevice,
  registerDevice,
  signIn,
} from "../../lib/auth";
import { generateDeviceKey, signChallenge } from "../../lib/crypto";
import { HardwareKey } from "../../modules/hardware-key";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    setItemAsync: jest.fn((key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((key: string) => {
      store.delete(key);
      return Promise.resolve();
    }),
  };
});
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../lib/crypto");
jest.mock("../../modules/hardware-key", () => ({ HardwareKey: { isSupported: jest.fn(() => false), createKey: jest.fn(), sign: jest.fn(), deleteKey: jest.fn(() => Promise.resolve()) } }));

const mockedFetch = jest.mocked(apiFetch);
const mockedGenerate = jest.mocked(generateDeviceKey);
const mockedSign = jest.mocked(signChallenge);

const company = { slug: "acme", name: "Constructora Acme", logo: null };
const person = { firstName: "María", fullName: "María López" };
const session = { token: "s-1", idleMinutes: 30, expiresAt: "2026-12-07T20:00:00Z" };
const preview = { company, person: { firstName: "María" }, center: "Planta Norte", challenge: "chal", challengeExpiresAt: "2026-12-07T18:00:00Z" };
const registration = { company, person, deviceKeyId: "id-1", session };

function key(n: number) {
  return { deviceKeyId: `id-${String(n)}`, publicKey: "pub", privateKey: "priv" };
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockedFetch.mockReset();
  mockedGenerate.mockReset().mockResolvedValueOnce(key(1)).mockResolvedValueOnce(key(2));
  mockedSign.mockResolvedValue("sig");
  await forgetDevice();
  await SecureStore.deleteItemAsync("worker_pending_registration");
});

describe("forgetDevice", () => {
  it("deletes the key from the phone's hardware too", async () => {
    await SecureStore.setItemAsync("worker_device", JSON.stringify({ deviceKeyId: "id-9", publicKey: "pub", privateKey: "", hardware: true, slug: "acme" }));

    await forgetDevice();

    expect(HardwareKey?.deleteKey).toHaveBeenCalledWith("id-9");
    await expect(readDevice()).resolves.toBeNull();
  });

  it("forgets a key in software without touching the hardware", async () => {
    jest.mocked(HardwareKey?.deleteKey ?? jest.fn()).mockClear();
    await SecureStore.setItemAsync("worker_device", JSON.stringify({ deviceKeyId: "id-8", publicKey: "pub", privateKey: "priv", slug: "acme" }));

    await forgetDevice();

    expect(HardwareKey?.deleteKey).not.toHaveBeenCalled();
    await expect(readDevice()).resolves.toBeNull();
  });
});

describe("previewInvitation", () => {
  it("posts the token and returns the preview, with the first name and the center, and that token", async () => {
    mockedFetch.mockResolvedValue(preview);

    await expect(previewInvitation({ token: "tok" })).resolves.toEqual({ ...preview, token: "tok" });
    expect(mockedFetch).toHaveBeenCalledWith("/invitations/preview", {
      method: "POST",
      body: { token: "tok" },
    });
  });

  it("posts the code and goes on with the token the server hands for it", async () => {
    mockedFetch.mockResolvedValue({ ...preview, token: "from-code" });

    await expect(previewInvitation({ code: "K7Q4-MP2X" })).resolves.toEqual({
      ...preview,
      token: "from-code",
    });
    expect(mockedFetch).toHaveBeenCalledWith("/invitations/preview", {
      method: "POST",
      body: { code: "K7Q4-MP2X" },
    });
  });

  it("rejects an answer to a code that brings no token", async () => {
    mockedFetch.mockResolvedValue(preview);

    await expect(previewInvitation({ code: "K7Q4-MP2X" })).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("takes a person without a center in use", async () => {
    mockedFetch.mockResolvedValue({ ...preview, center: null });

    await expect(previewInvitation({ token: "tok" })).resolves.toMatchObject({ center: null, person: { firstName: "María" } });
  });

  it("rejects a preview without the person to greet", async () => {
    mockedFetch.mockResolvedValue({ company, challenge: "chal", challengeExpiresAt: "2026-12-07T18:00:00Z" });

    await expect(previewInvitation({ token: "tok" })).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("rejects a response with an unexpected shape", async () => {
    mockedFetch.mockResolvedValue({ nope: true });

    await expect(previewInvitation({ token: "tok" })).rejects.toMatchObject({
      code: "invalid_response",
    });
  });
});

describe("registerDevice", () => {
  it("signs with 'register:' and posts the registration", async () => {
    mockedFetch.mockResolvedValue(registration);

    await expect(registerDevice("tok", "chal")).resolves.toEqual(registration);

    expect(mockedSign).toHaveBeenCalledWith("priv", "chal", "register:");
    expect(mockedFetch).toHaveBeenCalledWith("/registrations", {
      method: "POST",
      body: {
        token: "tok",
        challenge: "chal",
        deviceKeyId: "id-1",
        publicKey: "pub",
        signature: "sig",
        device: { platform: "ios", label: "iPhone" },
      },
    });
  });

  it("keeps the keys, where the private one lives and the company slug in SecureStore", async () => {
    mockedFetch.mockResolvedValue(registration);

    await registerDevice("tok", "chal");

    await expect(readDevice()).resolves.toEqual({ ...key(1), hardware: false, slug: "acme" });
    await expect(SecureStore.getItemAsync("worker_pending_registration")).resolves.toBeNull();
  });

  it("reuses the same deviceKeyId when the response was lost", async () => {
    mockedFetch
      .mockRejectedValueOnce(new ApiError("network_error", 0))
      .mockResolvedValueOnce(registration);

    await expect(registerDevice("tok", "chal")).rejects.toThrow(ApiError);
    await expect(readDevice()).resolves.toBeNull();
    await registerDevice("tok", "chal");

    expect(mockedGenerate).toHaveBeenCalledTimes(1);
  });

  it("generates a new key for a different invitation", async () => {
    mockedFetch.mockRejectedValue(new ApiError("network_error", 0));

    await expect(registerDevice("tok", "chal")).rejects.toThrow(ApiError);
    await expect(registerDevice("other", "chal")).rejects.toThrow(ApiError);

    expect(mockedGenerate).toHaveBeenCalledTimes(2);
  });
});

describe("signIn", () => {
  beforeEach(async () => {
    mockedFetch.mockResolvedValueOnce(registration);
    await registerDevice("tok", "chal");
    mockedFetch.mockReset();
    mockedSign.mockClear();
  });

  it("asks for a challenge, signs it with 'session:' and opens a session", async () => {
    mockedFetch
      .mockResolvedValueOnce({ challenge: "c2", challengeExpiresAt: "2026-12-07T18:00:00Z" })
      .mockResolvedValueOnce({ session, person });

    await expect(signIn("acme", "id-1")).resolves.toEqual({ session, person });

    expect(mockedFetch).toHaveBeenNthCalledWith(1, "/companies/acme/sessions/challenge", {
      method: "POST",
      body: { deviceKeyId: "id-1" },
    });
    expect(mockedSign).toHaveBeenCalledWith("priv", "c2", "session:");
    expect(mockedFetch).toHaveBeenNthCalledWith(2, "/companies/acme/sessions", {
      method: "POST",
      body: { deviceKeyId: "id-1", challenge: "c2", signature: "sig" },
    });
  });

  it("fails with key_unusable when this phone does not hold that key", async () => {
    await expect(signIn("acme", "unknown")).rejects.toMatchObject({ code: "key_unusable" });
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
