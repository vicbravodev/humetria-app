/**
 * Accepts a bare token or the whole invitation link: `?token=`, otherwise the
 * `#fragment`, otherwise the last path segment.
 */
export function extractInvitationToken(input: string): string {
  const value = input.trim();
  const fromQuery = /[?&]token=([^&#]+)/.exec(value)?.[1];
  if (fromQuery !== undefined) return decodeURIComponent(fromQuery);
  if (!value.includes("/")) return value;

  const [location = "", fragment] = value.split("#");
  if (fragment !== undefined && fragment !== "") return fragment;

  const [path = ""] = location.split("?");
  return path.split("/").filter(Boolean).pop() ?? "";
}
