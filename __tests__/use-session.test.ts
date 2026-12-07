import { createMMKV } from "react-native-mmkv";

import {
  SESSION_STORAGE_KEY,
  isWorkerSession,
  readStoredSession,
  storage,
  useSession,
} from "../hooks/use-session";
import type { WorkerSession } from "../types/worker";

const session: WorkerSession = {
  workerId: "w-1",
  slug: "acme",
  name: "María López",
  token: "tok-123",
};

beforeEach(() => {
  storage.clearAll();
  useSession.setState({ session: null });
});

describe("isWorkerSession", () => {
  it("accepts a complete session", () => {
    expect(isWorkerSession(session)).toBe(true);
  });

  it.each([null, undefined, "x", 3, [], {}, { ...session, token: 5 }])(
    "rejects %p",
    (value) => {
      expect(isWorkerSession(value)).toBe(false);
    },
  );
});

describe("readStoredSession", () => {
  it("returns null when nothing is stored", () => {
    expect(readStoredSession()).toBeNull();
  });

  it("returns null for corrupt JSON", () => {
    storage.set(SESSION_STORAGE_KEY, "{not json");
    expect(readStoredSession()).toBeNull();
  });

  it("returns null for JSON that is not a session", () => {
    storage.set(SESSION_STORAGE_KEY, JSON.stringify({ foo: "bar" }));
    expect(readStoredSession()).toBeNull();
  });

  it("returns the stored session", () => {
    storage.set(SESSION_STORAGE_KEY, JSON.stringify(session));
    expect(readStoredSession()).toEqual(session);
  });
});

describe("useSession", () => {
  it("setSession stores the session in state and MMKV", () => {
    useSession.getState().setSession(session);

    expect(useSession.getState().session).toEqual(session);
    expect(readStoredSession()).toEqual(session);
  });

  it("clearSession clears state and MMKV", () => {
    useSession.getState().setSession(session);
    useSession.getState().clearSession();

    expect(useSession.getState().session).toBeNull();
    expect(readStoredSession()).toBeNull();
  });

  it("loadFromStorage hydrates state from MMKV", () => {
    storage.set(SESSION_STORAGE_KEY, JSON.stringify(session));
    useSession.getState().loadFromStorage();

    expect(useSession.getState().session).toEqual(session);
  });

  it("loadFromStorage leaves null when stored data is invalid", () => {
    storage.set(SESSION_STORAGE_KEY, JSON.stringify({ foo: "bar" }));
    useSession.getState().loadFromStorage();

    expect(useSession.getState().session).toBeNull();
  });

  it("uses an MMKV instance", () => {
    expect(storage).toBeDefined();
    expect(typeof createMMKV).toBe("function");
  });
});
