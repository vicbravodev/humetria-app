import { AppState } from "react-native";
import { create } from "zustand";

import { isRecord } from "../lib/guards";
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
  markVerified: () => void;
  setSession: (session: WorkerSession) => Promise<void>;
  clearSession: () => Promise<void>;
  loadFromStorage: () => Promise<void>;
}

export const useSession = create<SessionState>((set) => ({
  session: null,
  verifiedAt: null,
  markVerified: () => {
    set({ verifiedAt: Date.now() });
  },
  // A session only opens by signing after the finger or the face: setting one is a verification.
  setSession: async (session) => {
    await setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    set({ session, verifiedAt: Date.now() });
  },
  clearSession: async () => {
    await removeItem(SESSION_STORAGE_KEY);
    set({ session: null, verifiedAt: null });
    await useBrand.getState().forget();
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
