import { retryAfterOf } from "./offline/delivery";

export const DEFAULT_API_BASE_URL = "http://localhost";
export const PRODUCTION_API_BASE_URL = "https://humetria.com.mx";

// The phone itself, an emulator's host, the Wi-Fi of the office or a Mac on it: never a server a store build can reach.
function isLocal(url: string): boolean {
  const host = /^[a-z]+:\/\/([^/:]+)/i.exec(url)?.[1]?.toLowerCase() ?? "";
  return (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

/**
 * Without EXPO_PUBLIC_API_URL, development talks to the local Sail backend and a release build to production. A release build
 * never talks to the phone, the local network or plain http, unless it was built on purpose for the Mac (`allowLocal`):
 * iOS 1.1.1 (build 2) was archived in Xcode, which never reads eas.json, and shipped pointing at localhost («Sin conexión»).
 */
export function resolveApiBaseUrl(configured: string | undefined, developing: boolean, allowLocal = false): string {
  if (configured === undefined || configured === "") return developing ? DEFAULT_API_BASE_URL : PRODUCTION_API_BASE_URL;
  const url = configured.replace(/\/+$/, "");
  if (developing || allowLocal) return url;
  return url.startsWith("https://") && !isLocal(url) ? url : PRODUCTION_API_BASE_URL;
}

// Configurable per environment with EXPO_PUBLIC_API_URL (Expo inlines it at build time).
export const API_BASE_URL = resolveApiBaseUrl(
  process.env.EXPO_PUBLIC_API_URL,
  __DEV__,
  // Only for a release build installed by hand against the Mac (`.env.local`); never set in EAS.
  process.env.EXPO_PUBLIC_ALLOW_LOCAL_API === "1",
);

export function apiUrl(path: string, baseUrl: string = API_BASE_URL): string {
  return `${baseUrl}${path}`;
}

export const API_BASE = apiUrl("/api/worker/v1");
export const APP_VERSION = "1.2.1";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  /** The error's body as it came, for the few errors whose contract puts more in it (a mark refused). */
  readonly body: unknown;

  constructor(code: string, status: number, body: unknown = null) {
    super(`API error ${String(status)}: ${code}`);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.body = body;
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: Record<string, unknown>;
  sessionToken?: string;
}

type SessionRejectedListener = (sessionToken: string) => void;
const sessionRejectedListeners = new Set<SessionRejectedListener>();

/**
 * Hears every call whose session the server ended (a 401 with the token), wherever it was made: Hoy, a tab, a mark. The app
 * asks to enter again right then, instead of letting the person move around a frozen screen. Returns how to stop hearing.
 */
export function onSessionRejected(listener: SessionRejectedListener): () => void {
  sessionRejectedListeners.add(listener);
  return () => {
    sessionRejectedListeners.delete(listener);
  };
}

// An unusable key ends more than the session (the device is forgotten): whoever entered handles it.
function failed(code: string, status: number, payload: unknown, sessionToken: string | undefined): ApiError {
  if (status === 401 && sessionToken !== undefined && code !== "key_unusable") {
    sessionRejectedListeners.forEach((listener) => {
      listener(sessionToken);
    });
  }
  return new ApiError(code, status, payload);
}

function errorCode(body: unknown): string {
  if (typeof body === "object" && body !== null && "code" in body && typeof body.code === "string") {
    return body.code;
  }
  return "unknown";
}

// The body is `unknown` on purpose: callers validate the shape they expect.
export async function apiFetch(path: string, options: ApiRequestOptions = {}): Promise<unknown> {
  const { method = "GET", body, sessionToken } = options;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-App-Version": APP_VERSION,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (sessionToken !== undefined) headers["Authorization"] = `Bearer ${sessionToken}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      // The contract uses no cookies.
      credentials: "omit",
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError("network_error", 0);
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw failed(errorCode(payload), response.status, payload, sessionToken);
  return payload;
}

/** A page the server renders (the printed acta, firmas.md §2), as text: an error still comes as the contract's JSON. */
export async function apiFetchText(path: string, sessionToken: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: "GET",
      headers: { Accept: "text/html", "X-App-Version": APP_VERSION, Authorization: `Bearer ${sessionToken}` },
      credentials: "omit",
    });
  } catch {
    throw new ApiError("network_error", 0);
  }

  const text = await response.text();
  if (response.ok) return text;
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // A page, not the contract's error.
  }
  throw failed(errorCode(payload), response.status, payload, sessionToken);
}

/**
 * A form with files (multipart), with the session. The form is built here, inside the call, so a retry after proof reads the
 * files again (a FormData already sent cannot be sent twice) and a file that cannot be read fails as the request would.
 */
export async function apiUpload(path: string, build: () => Promise<FormData>, sessionToken: string): Promise<unknown> {
  let response: Response;
  try {
    const body = await build();
    response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "X-App-Version": APP_VERSION, Authorization: `Bearer ${sessionToken}` },
      credentials: "omit",
      body,
    });
  } catch {
    throw new ApiError("network_error", 0);
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw failed(errorCode(payload), response.status, payload, sessionToken);
  return payload;
}

/** What the server answered, as it came: `status` null when there was no answer (no network, or past its time). */
export interface Sent {
  status: number | null;
  json: unknown;
  /** `Retry-After` in seconds, when it came as seconds. */
  retryAfter: number | null;
}

const NO_ANSWER: Sent = { status: null, json: null, retryAfter: null };

/**
 * A form with files (multipart), with the session, for what the phone sends on its own («Por subir»): every answer comes
 * back as it came, never thrown, and a wait past `timeoutMs` is no answer. The form is built inside the call, as in
 * `apiUpload`; a 401 tells the listeners as any other call does.
 */
export async function apiSend(path: string, build: () => Promise<FormData>, sessionToken: string, timeoutMs: number): Promise<Sent> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    const body = await build();
    const response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "X-App-Version": APP_VERSION, Authorization: `Bearer ${sessionToken}` },
      credentials: "omit",
      body,
      signal: controller.signal,
    });
    const json: unknown = await response.json().catch(() => null);
    if (response.status === 401) failed(errorCode(json), 401, json, sessionToken);
    return { status: response.status, json, retryAfter: retryAfterOf(response.headers.get("Retry-After")) };
  } catch {
    return NO_ANSWER;
  } finally {
    clearTimeout(timer);
  }
}
