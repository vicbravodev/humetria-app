import { extractInvitationToken, readInvitation } from "../../lib/invitation-token";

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

describe("readInvitation", () => {
  it.each([
    ["K7Q4-MP2X", { code: "K7Q4-MP2X" }],
    [" k7q4 mp2x ", { code: "k7q4 mp2x" }],
    ["K7Q4MP2X", { code: "K7Q4MP2X" }],
    ["https://humetria.mx/access/abc123", { token: "abc123" }],
    ["abc123", { token: "abc123" }],
    ["K7Q4-MP2", { token: "K7Q4-MP2" }],
    ["https://h.mx/K7Q4MP2X", { token: "K7Q4MP2X" }],
  ])("reads %j as %j", (input, invitation) => {
    expect(readInvitation(input)).toEqual(invitation);
  });
});
