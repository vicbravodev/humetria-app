import { create } from "zustand";

import { isRecord } from "../lib/guards";
import { getItem, removeItem, setItem } from "../lib/storage";
import type { WorkerSession } from "../types/worker";

export const SESSION_STORAGE_KEY = "worker_session";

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
  setSession: (session: WorkerSession) => Promise<void>;
  clearSession: () => Promise<void>;
  loadFromStorage: () => Promise<void>;
}

export const useSession = create<SessionState>((set) => ({
  session: null,
  setSession: async (session) => {
    await setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    set({ session });
  },
  clearSession: async () => {
    await removeItem(SESSION_STORAGE_KEY);
    set({ session: null });
  },
  loadFromStorage: async () => {
    set({ session: await readStoredSession() });
  },
}));
