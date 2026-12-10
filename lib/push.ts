import {
  AndroidImportance,
  getDevicePushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import type { Href } from "expo-router";
import { Platform } from "react-native";

import type { WorkerSession } from "../types/worker";
import { apiFetch } from "./api";

/*
 * The notices of the server (docs/api/avisos.md in the backend): Apple or Google deliver them to the phone with a fixed text that
 * says only what kind of notice it is. The app hands the server the phone's token after the person entered, and gives it up
 * before leaving.
 */

/** The Android channel the server names in each notice. */
export const NOTICES_CHANNEL = "notices";

/** What reaching the server takes: the company and the session. */
type PushSession = Pick<WorkerSession, "slug" | "token">;

function pushPath(session: PushSession): string {
  return `/companies/${encodeURIComponent(session.slug)}/push`;
}

async function allowed(): Promise<boolean> {
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await requestPermissionsAsync()).granted;
}

/** Asks for the notices once and hands the phone's token to the server; whether it did. A refusal never fails the screen. */
export async function registerPush(session: PushSession): Promise<boolean> {
  const platform = Platform.OS;
  if (platform !== "ios" && platform !== "android") return false;
  try {
    if (!(await allowed())) return false;
    if (platform === "android") await setNotificationChannelAsync(NOTICES_CHANNEL, { name: "Avisos", importance: AndroidImportance.HIGH });
    const token = await getDevicePushTokenAsync();
    if (typeof token.data !== "string") return false;
    await apiFetch(pushPath(session), { method: "PUT", body: { platform, token: token.data }, sessionToken: session.token });
    return true;
  } catch {
    // Without notices the app still shows everything when opened.
    return false;
  }
}

/** Gives the phone's token up before «Salir» or «Quitar este teléfono»; leaving works even without a connection. */
export async function forgetPush(session: PushSession): Promise<void> {
  try {
    await apiFetch(pushPath(session), { method: "DELETE", sessionToken: session.token });
  } catch {
    // The server forgets it when Apple or Google say it is gone, or when the key is revoked.
  }
}

const WEEK_KINDS: readonly string[] = ["mark_reviewed", "correction_resolved", "overtime_reviewed"];

/** Where a notice of the server opens: Semana for what RH answered about the week, Hoy for anything else it sent. */
export function noticeLinkOf(kind: unknown): Href | null {
  if (typeof kind !== "string") return null;
  return WEEK_KINDS.includes(kind) ? "/week" : "/";
}

/**
 * A notice of the server that arrives with the app open shows on top of it, as it would with the app closed; the app's own
 * reminders and its ongoing notification stay as before (not shown while it is open: the screen already says it).
 */
export function showNoticesWhileOpen(): void {
  setNotificationHandler({
    handleNotification: (notification) => {
      const server = typeof notification.request.content.data?.["kind"] === "string";
      return Promise.resolve({ shouldShowBanner: server, shouldShowList: server, shouldPlaySound: false, shouldSetBadge: false });
    },
  });
}
