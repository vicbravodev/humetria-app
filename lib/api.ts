export const DEFAULT_API_BASE_URL = "http://localhost";

export function resolveApiBaseUrl(configured: string | undefined): string {
  if (configured === undefined || configured === "") return DEFAULT_API_BASE_URL;
  return configured.replace(/\/+$/, "");
}

// Configurable per environment with EXPO_PUBLIC_API_URL (Expo inlines it at build time).
export const API_BASE_URL = resolveApiBaseUrl(process.env["EXPO_PUBLIC_API_URL"]);

export function apiUrl(path: string, baseUrl: string = API_BASE_URL): string {
  return `${baseUrl}${path}`;
}
