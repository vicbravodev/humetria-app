import { AppState } from "react-native";
import { create } from "zustand";

import { onSessionRejected } from "../lib/api";
import { isRecord } from "../lib/guards";
import { cancelAllReminders } from "../lib/reminders";
import { useBrand } from "./use-brand";
import { getItem, removeItem, setItem } from "../lib/storage";
import type { WorkerSession } from "../types/worker";

export const SESSION_STORAGE_KEY = "worker_session";

export function isWorkerSession(value: unknown): value is WorkerSession {
  return (
    isRecord(value) &&
    typeof value["slug"] === "string" &&
    typeof value["name"] === "string" &&
    typeof value["token"] === "string"
  );
}

export async function readStoredSession(): Promise<WorkerSession | null> {
  const raw = await getItem(SESSION_STORAGE_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isWorkerSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

interface SessionState {
  session: WorkerSession | null;
  /** When the person last confirmed with the finger or the face; kept only in memory, so a relaunch asks again. */
  verifiedAt: number | null;
  /** The server ended the session while the app was open: the entry says so and asks for the key at once, once. */
  expired: boolean;
  markVerified: () => void;
  /** Ends the session the server rejected, if it is still this one; the company's look and the marks kept stay. */
  expire: (token: string) => Promise<void>;
  forgetExpired: () => void;
  setSession: (session: WorkerSession) => Promise<void>;
  clearSession: () => Promise<void>;
  loadFromStorage: () => Promise<void>;
}

export const useSession = create<SessionState>((set) => ({
  session: null,
  verifiedAt: null,
  expired: false,
  markVerified: () => {
    set({ verifiedAt: Date.now() });
  },
  // A session only opens by signing after the finger or the face: setting one is a verification.
  setSession: async (session) => {
    await setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    set({ session, verifiedAt: Date.now(), expired: false });
  },
  expire: async (token) => {
    if (useSession.getState().session?.token !== token) return;
    set({ session: null, verifiedAt: null, expired: true });
    await removeItem(SESSION_STORAGE_KEY);
    // Without a session the reminders to mark would speak of a day the app can no longer show.
    await cancelAllReminders();
  },
  forgetExpired: () => {
    set({ expired: false });
  },
  clearSession: async () => {
    await removeItem(SESSION_STORAGE_KEY);
    set({ session: null, verifiedAt: null });
    await useBrand.getState().forget();
    await cancelAllReminders();
  },
  // A keychain that cannot be read opens the app without a session (the person enters again), never a blank screen.
  // A read that fails (the keychain is locked) tries again when the person unlocks the phone and the app comes forward.
  loadFromStorage: async () => {
    try {
      set({ session: await readStoredSession(), verifiedAt: null });
    } catch {
      set({ session: null, verifiedAt: null });
      const subscription = AppState.addEventListener("change", (state) => {
        if (state !== "active") return;
        subscription.remove();
        void useSession.getState().loadFromStorage();
      });
    }
  },
}));

// Any call that finds its session over ends it here, so the app never keeps showing a day it can no longer read.
onSessionRejected((token) => {
  void useSession.getState().expire(token);
});
