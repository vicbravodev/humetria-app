import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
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

// expo-secure-store has no web implementation, so web falls back to AsyncStorage.
function getItem(key: string): Promise<string | null> {
  return Platform.OS === "web" ? AsyncStorage.getItem(key) : SecureStore.getItemAsync(key);
}

function setItem(key: string, value: string): Promise<void> {
  return Platform.OS === "web"
    ? AsyncStorage.setItem(key, value)
    : SecureStore.setItemAsync(key, value);
}

function removeItem(key: string): Promise<void> {
  return Platform.OS === "web" ? AsyncStorage.removeItem(key) : SecureStore.deleteItemAsync(key);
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
