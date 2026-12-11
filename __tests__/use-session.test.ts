import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { AppState, type AppStateStatus, Platform } from "react-native";

import {
  SESSION_STORAGE_KEY,
  isWorkerSession,
  readStoredSession,
  useSession,
} from "../hooks/use-session";
import { useBrand } from "../hooks/use-brand";
import { ApiError, apiFetch } from "../lib/api";
import { cancelAllReminders } from "../lib/reminders";
import type { WorkerSession } from "../types/worker";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK: 0,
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

jest.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
      setItem: jest.fn((key: string, value: string) => {
        store.set(key, value);
        return Promise.resolve();
      }),
      removeItem: jest.fn((key: string) => {
        store.delete(key);
        return Promise.resolve();
      }),
    },
  };
});

jest.mock("../lib/reminders", () => ({ cancelAllReminders: jest.fn(() => Promise.resolve()) }));

const session: WorkerSession = {
  slug: "acme",
  name: "María López",
  token: "tok-123",
};

beforeEach(async () => {
  await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
  jest.clearAllMocks();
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
  it("uses the worker_session key", () => {
    expect(SESSION_STORAGE_KEY).toBe("worker_session");
  });

  it("returns null when nothing is stored", async () => {
    expect(await readStoredSession()).toBeNull();
  });

  it("returns null for corrupt JSON", async () => {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, "{not json");
    expect(await readStoredSession()).toBeNull();
  });

  it("returns null for JSON that is not a session", async () => {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify({ foo: "bar" }));
    expect(await readStoredSession()).toBeNull();
  });

  it("returns the stored session", async () => {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify(session));
    expect(await readStoredSession()).toEqual(session);
  });
});

describe("useSession", () => {
  it("setSession stores the session in state and SecureStore", async () => {
    await useSession.getState().setSession(session);

    expect(useSession.getState().session).toEqual(session);
    // Readable with the phone locked once it was unlocked after starting (Victor, 2026-12-08: the app opened locked from a
    // notification or the Live Activity could not read it and asked for the invitation again).
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("worker_session", JSON.stringify(session), {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    });
  });

  it("clearSession clears state and SecureStore", async () => {
    await useSession.getState().setSession(session);
    await useSession.getState().clearSession();

    expect(useSession.getState().session).toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("worker_session");
    expect(await readStoredSession()).toBeNull();
  });

  it("clearSession takes the reminders to mark off the phone: the next person is someone else", async () => {
    await useSession.getState().setSession(session);
    await useSession.getState().clearSession();

    expect(cancelAllReminders).toHaveBeenCalled();
  });

  it("clearSession leaves the company's look: the next person may be of another company", async () => {
    useBrand.setState({ company: { name: "Alba", initials: "A", logo: null, logoDark: null, colors: null }, colors: null });
    await useSession.getState().setSession(session);
    await useSession.getState().clearSession();

    expect(useBrand.getState().company).toBeNull();
  });

  it("loadFromStorage hydrates state from SecureStore", async () => {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify(session));
    await useSession.getState().loadFromStorage();

    expect(useSession.getState().session).toEqual(session);
  });

  it("loadFromStorage opens without a session when the keychain cannot be read, instead of a blank screen forever", async () => {
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error("keychain locked"));
    useSession.setState({ session });

    await useSession.getState().loadFromStorage();

    expect(useSession.getState().session).toBeNull();
  });

  it("loadFromStorage reads the keychain again when the phone is unlocked, and gets the session back", async () => {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify(session));
    const listeners: ((state: AppStateStatus) => void)[] = [];
    const remove = jest.fn();
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove };
    });
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error("keychain locked"));

    await useSession.getState().loadFromStorage();
    expect(useSession.getState().session).toBeNull();

    listeners.forEach((listener) => {
      listener("active");
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(useSession.getState().session).toEqual(session);
    expect(remove).toHaveBeenCalled();
  });

  it("loadFromStorage leaves null when stored data is invalid", async () => {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify({ foo: "bar" }));
    await useSession.getState().loadFromStorage();

    expect(useSession.getState().session).toBeNull();
  });
});

describe("a session the server ended", () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch");
    useSession.setState({ expired: false });
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  // Victor (2026-12-09): with the app open, the hours froze and it let him move around without a session until he closed it.
  it("ends at once when any call gets the 401, keeping the company's look and saying why", async () => {
    useBrand.setState({ company: { name: "Alba", initials: "A", logo: null, logoDark: null, colors: null }, colors: null });
    await useSession.getState().setSession(session);
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "session_expired" }), { status: 401 }));

    await expect(apiFetch("/home", { sessionToken: "tok-123" })).rejects.toBeInstanceOf(ApiError);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(useSession.getState().session).toBeNull();
    expect(useSession.getState().expired).toBe(true);
    expect(await readStoredSession()).toBeNull();
    expect(useBrand.getState().company?.name).toBe("Alba");
    expect(cancelAllReminders).toHaveBeenCalled();
  });

  it("keeps a newer session when an old call comes back late", async () => {
    await useSession.getState().setSession({ ...session, token: "tok-new" });

    await useSession.getState().expire("tok-123");

    expect(useSession.getState().session?.token).toBe("tok-new");
    expect(useSession.getState().expired).toBe(false);
    expect(cancelAllReminders).not.toHaveBeenCalled();
  });

  it("forgets why once the person enters again", async () => {
    useSession.setState({ expired: true });

    await useSession.getState().setSession(session);

    expect(useSession.getState().expired).toBe(false);
  });
});

describe("useSession on web", () => {
  const originalOS = Platform.OS;

  beforeEach(async () => {
    Platform.OS = "web";
    await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
    jest.clearAllMocks();
  });

  afterEach(() => {
    Platform.OS = originalOS;
  });

  it("setSession stores in AsyncStorage and not in SecureStore", async () => {
    await useSession.getState().setSession(session);

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      "worker_session",
      JSON.stringify(session),
    );
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it("loadFromStorage hydrates from AsyncStorage", async () => {
    await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    await useSession.getState().loadFromStorage();

    expect(useSession.getState().session).toEqual(session);
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
  });

  it("clearSession removes from AsyncStorage", async () => {
    await useSession.getState().setSession(session);
    await useSession.getState().clearSession();

    expect(AsyncStorage.removeItem).toHaveBeenCalledWith("worker_session");
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(await readStoredSession()).toBeNull();
  });

  it("remembers when the person last proved it is them, only in memory", async () => {
    jest.spyOn(Date, "now").mockReturnValue(1_000);
    await useSession.getState().setSession(session);

    expect(useSession.getState().verifiedAt).toBe(1_000);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith("worker_session", JSON.stringify(session));
  });

  it("starts unverified when the session comes back from storage", async () => {
    await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    useSession.setState({ verifiedAt: 5 });
    await useSession.getState().loadFromStorage();

    expect(useSession.getState().verifiedAt).toBeNull();
  });

  it("can be verified again without a new session, and forgets it on leaving", async () => {
    jest.spyOn(Date, "now").mockReturnValue(2_000);
    useSession.getState().markVerified();
    expect(useSession.getState().verifiedAt).toBe(2_000);

    await useSession.getState().clearSession();
    expect(useSession.getState().verifiedAt).toBeNull();
  });
});
