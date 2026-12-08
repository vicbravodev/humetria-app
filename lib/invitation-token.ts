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

/** What the person typed or pasted: the short code of their invitation, or its link (or bare token). */
export type InvitationInput = { code: string } | { token: string };

/**
 * A code is 8 letters and digits, with spaces or a dash as the person typed it (the server reads it); anything
 * else is a link, or its bare token.
 */
export function readInvitation(input: string): InvitationInput {
  const value = input.trim();
  if (/^[A-Za-z0-9]{8}$/.test(value.replace(/[\s-]+/g, ""))) return { code: value };
  return { token: extractInvitationToken(value) };
}
