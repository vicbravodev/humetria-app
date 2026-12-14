import { extractInvitationToken, readInvitation, signupLinkUrl } from "../../lib/invitation-token";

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

describe("signupLinkUrl", () => {
  const base = "https://humetria.com.mx";
  const token = "k7Pq3mZxR2tLw9Hd4Fb8Nc6Vy1Gs5Ke0";

  it.each([
    [`${base}/alta/${token}`, `${base}/alta/${token}`],
    [`  ${base}/alta/${token}  `, `${base}/alta/${token}`],
    [`http://humetria.com.mx/alta/${token}`, null],
    [`https://otro.mx/alta/${token}`, null],
    [`https://humetria.com.mx.otro.mx/alta/${token}`, null],
    [`${base}/alta/${token.slice(1)}`, null],
    [`${base}/alta/${token}x`, null],
    [`${base}/alta/${token}?x=1`, null],
    [`${base}/alta/${token}/`, null],
    [`${base}/access/${token}`, null],
    ["K7Q4-MP2X", null],
    [token, null],
  ])("reads %j as %j", (input, url) => {
    expect(signupLinkUrl(input, base)).toBe(url);
  });
});
