import { API_BASE, APP_VERSION, apiFetch } from "../api";
import { signChallenge } from "../crypto";
import { unlockKey } from "../unlock";
import { absorb } from "./absorb";
import { retryAfterOf } from "./delivery";
import type { OfflineStore } from "./offline-store";
import { runDelivery, type Answer, type Delivered } from "./run-delivery";

function path(slug: string, rest: string): string {
  return `/companies/${encodeURIComponent(slug)}/${rest}`;
}

/** A batch of tickets and the context to mark without a connection (docs/api/jornada.md §4.1), asked with the session. */
export async function fetchTickets(store: OfflineStore, slug: string, token: string): Promise<void> {
  await absorb(store, await apiFetch(path(slug, "punch/offline/tickets"), { method: "POST", sessionToken: token }));
}

async function post(slug: string, payload: unknown): Promise<Answer> {
  try {
    const response = await fetch(`${API_BASE}${path(slug, "punch/offline")}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-App-Version": APP_VERSION },
      credentials: "omit",
      body: JSON.stringify(payload),
    });
    const json: unknown = await response.json().catch(() => null);
    return { status: response.status, json, retryAfter: retryAfterOf(response.headers.get("Retry-After")) };
  } catch {
    return { status: null, json: null, retryAfter: null };
  }
}

/** Delivers the marks that wait, without a session (§4.3): each mark carries its own signature and ticket. */
export function deliverQueue(store: OfflineStore, slug: string, now: () => number): Promise<Delivered> {
  return runDelivery(store, { post: (payload) => post(slug, payload), now });
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The phone's signature of a mark without a connection: the face or the finger, then `offline:` + the 32 bytes. */
export async function signOffline(hash: Uint8Array): Promise<string | null> {
  let privateKey: string;
  try {
    privateKey = await unlockKey("Confirme que es usted para marcar sin conexión");
  } catch {
    return null;
  }
  return signChallenge(privateKey, base64Url(hash), "offline:");
}
