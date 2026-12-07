import { extractInvitationToken } from "../../lib/invitation-token";

describe("extractInvitationToken", () => {
  it.each([
    ["  abc123  ", "abc123"],
    ["https://humetria.mx/invitacion/abc123", "abc123"],
    ["https://humetria.mx/invitacion/abc123/", "abc123"],
    ["https://humetria.mx/invitacion/abc123?utm=correo", "abc123"],
    ["https://humetria.mx/invitacion?token=abc123&x=1", "abc123"],
    ["humetria://link-entry?token=abc123", "abc123"],
    ["https://humetria.mx/invitacion#abc123", "abc123"],
    ["", ""],
  ])("reads %j as %j", (input, token) => {
    expect(extractInvitationToken(input)).toBe(token);
  });
});
