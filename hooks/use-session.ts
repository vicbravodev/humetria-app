import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import type { WorkerSession } from "../types/worker";

export const SESSION_STORAGE_KEY = "worker_session";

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

export async function readStoredSession(): Promise<WorkerSession | null> {
  const raw = await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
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
  setSession: (session: WorkerSession) => Promise<void>;
  clearSession: () => Promise<void>;
  loadFromStorage: () => Promise<void>;
}

export const useSession = create<SessionState>((set) => ({
  session: null,
  setSession: async (session) => {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify(session));
    set({ session });
  },
  clearSession: async () => {
    await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
    set({ session: null });
  },
  loadFromStorage: async () => {
    set({ session: await readStoredSession() });
  },
}));
