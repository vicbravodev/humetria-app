import { createMMKV } from "react-native-mmkv";
import { create } from "zustand";

import type { WorkerSession } from "../types/worker";

export const SESSION_STORAGE_KEY = "worker-session";

export const storage = createMMKV({ id: "humetria-session" });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isWorkerSession(value: unknown): value is WorkerSession {
  return (
    isRecord(value) &&
    typeof value["workerId"] === "string" &&
    typeof value["slug"] === "string" &&
    typeof value["name"] === "string" &&
    typeof value["token"] === "string"
  );
}

export function readStoredSession(): WorkerSession | null {
  const raw = storage.getString(SESSION_STORAGE_KEY);
  if (raw === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isWorkerSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

interface SessionState {
  session: WorkerSession | null;
  setSession: (session: WorkerSession) => void;
  clearSession: () => void;
  loadFromStorage: () => void;
}

export const useSession = create<SessionState>((set) => ({
  session: null,
  setSession: (session) => {
    storage.set(SESSION_STORAGE_KEY, JSON.stringify(session));
    set({ session });
  },
  clearSession: () => {
    storage.remove(SESSION_STORAGE_KEY);
    set({ session: null });
  },
  loadFromStorage: () => {
    set({ session: readStoredSession() });
  },
}));
