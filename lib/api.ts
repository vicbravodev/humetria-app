export const DEFAULT_API_BASE_URL = "http://localhost";

export function resolveApiBaseUrl(configured: string | undefined): string {
  if (configured === undefined || configured === "") return DEFAULT_API_BASE_URL;
  return configured.replace(/\/+$/, "");
}

// Configurable per environment with EXPO_PUBLIC_API_URL (Expo inlines it at build time).
export const API_BASE_URL = resolveApiBaseUrl(process.env.EXPO_PUBLIC_API_URL);

export function apiUrl(path: string, baseUrl: string = API_BASE_URL): string {
  return `${baseUrl}${path}`;
}

export const API_BASE = apiUrl("/api/worker/v1");
export const APP_VERSION = "1.1.1";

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
