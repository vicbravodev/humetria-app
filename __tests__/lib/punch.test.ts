import type { Stroke } from "../../lib/stroke";
import { ApiError } from "../../lib/api";
import {
  acceptAgreement,
  beginAgreement,
  fetchPunch,
  markChallenge,
  qrCodeFrom,
  sendMark,
} from "../../lib/punch";

const SCREEN = {
  now: "2026-11-09T15:00:00Z",
  center: "Planta Norte",
  timezone: "America/Mexico_City",
  mode: "onsite",
  marks: [{ type: "start", time: "09:00", date: "2026-11-09", clock: null }],
  next: ["break_start", "end"],
  qrTypes: ["start", "end"],
  zones: [{ latitude: 19.4326, longitude: -99.1332, radius: 50 }],
  agreement: null,
};

describe("punch", () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  function respond(status: number, body: unknown) {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify(body), { status }));
  }

  function lastCall(): { url: unknown; init: RequestInit | undefined; body: unknown } {
    const call = fetchSpy.mock.calls.at(-1);
    const body = call?.[1]?.body;
    return { url: call?.[0], init: call?.[1], body: typeof body === "string" ? JSON.parse(body) : null };
  }

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it("reads the screen of Marcar with the session", async () => {
    respond(200, SCREEN);

    await expect(fetchPunch("acme", "s-1")).resolves.toEqual(SCREEN);
    expect(lastCall().url).toBe(
      "http://localhost/api/worker/v1/companies/acme/punch",
    );
    expect(lastCall().init?.headers).toMatchObject({
      Authorization: "Bearer s-1",
    });
  });

  it("refuses a screen that is not the contract's", async () => {
    respond(200, { ...SCREEN, next: ["lunch"] });

    await expect(fetchPunch("acme", "s-1")).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("refuses zones that are not circles", async () => {
    respond(200, { ...SCREEN, zones: [{ latitude: "19.4", longitude: -99.1, radius: 50 }] });

    await expect(fetchPunch("acme", "s-1")).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("asks for the challenge of a mark", async () => {
    respond(200, {
      challenge: "abc",
      challengeExpiresAt: "2026-11-09T15:01:00Z",
    });

    await expect(markChallenge("acme", "s-1")).resolves.toBe("abc");
    expect(lastCall().url).toBe(
      "http://localhost/api/worker/v1/companies/acme/punch/challenge",
    );
    expect(lastCall().init?.method).toBe("POST");
  });

  it("sends a mark and gives the day, its flag and its evidence", async () => {
    respond(201, {
      marks: SCREEN.marks,
      next: SCREEN.next,
      flag: null,
      evidence: "strong",
    });

    const result = await sendMark("acme", "s-1", {
      type: "start",
      challenge: "abc",
      signature: "sig",
      qr: "q-1",
      position: { latitude: 19.4, longitude: -99.1, accuracy: 12 },
    });

    expect(result).toEqual({
      ok: true,
      marks: SCREEN.marks,
      next: SCREEN.next,
      flag: null,
      evidence: "strong",
    });
    expect(lastCall().body).toEqual({
      type: "start",
      challenge: "abc",
      signature: "sig",
      qr: "q-1",
      position: { latitude: 19.4, longitude: -99.1, accuracy: 12 },
    });
  });

  it("gives the reason of a mark refused, with the next steps, the agreement and the center when they come", async () => {
    respond(422, {
      code: "mark_rejected",
      reason: "agreement_not_accepted",
      next: ["start"],
      agreement: { version: 4, body: "Texto." },
    });

    await expect(
      sendMark("acme", "s-1", {
        type: "start",
        challenge: "a",
        signature: "s",
        qr: null,
        position: null,
      }),
    ).resolves.toEqual({
      ok: false,
      reason: "agreement_not_accepted",
      next: ["start"],
      agreement: { version: 4, body: "Texto." },
      center: null,
    });
  });

  it("lets any other error through as it came", async () => {
    respond(422, { code: "signature_invalid" });

    await expect(
      sendMark("acme", "s-1", {
        type: "start",
        challenge: "a",
        signature: "s",
        qr: null,
        position: null,
      }),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("begins the agreement with the version read, or says it was accepted or changed", async () => {
    respond(200, {
      pending: "p-1",
      challenge: "h",
      challengeExpiresAt: "2026-11-09T15:01:00Z",
    });
    await expect(beginAgreement("acme", "s-1", 4, null)).resolves.toEqual({
      kind: "sign",
      pending: "p-1",
      challenge: "h",
    });
    expect(lastCall().body).toEqual({ version: 4, stroke: null });

    respond(200, { accepted: true });
    await expect(beginAgreement("acme", "s-1", 4, null)).resolves.toEqual({
      kind: "accepted",
      acta: null,
    });

    respond(409, {
      code: "agreement_outdated",
      agreement: { version: 5, body: "Nuevo." },
    });
    await expect(beginAgreement("acme", "s-1", 4, null)).resolves.toEqual({
      kind: "outdated",
      agreement: { version: 5, body: "Nuevo." },
    });
  });

  it("says there is no acta of its own when another signature accepted it first, or the acta is not the contract's", async () => {
    respond(201, { accepted: true, acta: null });
    await expect(acceptAgreement("acme", "s-1", "p-1", "sig")).resolves.toEqual({ kind: "accepted", acta: null });

    respond(201, { accepted: true, acta: { id: "a-1" } });
    await expect(acceptAgreement("acme", "s-1", "p-1", "sig")).resolves.toEqual({ kind: "accepted", acta: null });
  });

  it("sends the stroke the person drew with the version read", async () => {
    respond(200, { pending: "p-1", challenge: "h", challengeExpiresAt: "2026-11-09T15:01:00Z" });
    const stroke: Stroke = { w: 1000, h: 400, strokes: [[[0, 0], [10, 10]]] };

    await beginAgreement("acme", "s-1", 4, stroke);

    expect(lastCall().body).toEqual({ version: 4, stroke });
  });

  it("accepts the agreement with the phone's signature, and keeps the acta's folio", async () => {
    respond(201, { accepted: true, acta: { id: "a-1", folio: "ACT-2026-7F3K92QD" } });

    await expect(acceptAgreement("acme", "s-1", "p-1", "sig")).resolves.toEqual(
      { kind: "accepted", acta: { id: "a-1", folio: "ACT-2026-7F3K92QD" } },
    );
    expect(lastCall().url).toBe(
      "http://localhost/api/worker/v1/companies/acme/agreement",
    );
    expect(lastCall().body).toEqual({
      pending: "p-1",
      signature: "sig",
    });
  });
});

describe("qrCodeFrom", () => {
  it("takes only the code of the center's screen of the person's company", () => {
    expect(
      qrCodeFrom("https://humetria.com.mx/me/acme/punch?q=Zx9_-a", "acme"),
    ).toEqual({ ok: true, code: "Zx9_-a" });
  });

  it("says a code of another company is not theirs, without sending it", () => {
    expect(
      qrCodeFrom("https://humetria.com.mx/me/otra/punch?q=Zx9", "acme"),
    ).toEqual({ ok: false, reason: "other_company" });
  });

  it("says what is not a code of a center's screen", () => {
    for (const scanned of [
      "hola",
      "https://humetria.com.mx/me/acme/week",
      "https://humetria.com.mx/me/acme/punch",
      "https://humetria.com.mx/me/acme/punch?q=",
    ]) {
      expect(qrCodeFrom(scanned, "acme")).toEqual({
        ok: false,
        reason: "not_a_code",
      });
    }
  });
});
