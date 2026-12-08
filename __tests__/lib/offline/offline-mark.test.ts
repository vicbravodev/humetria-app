import { canonicalText, challengeHash } from "../../../lib/offline/challenge";
import { offlineStore } from "../../../lib/offline/offline-store";
import { prepareMark, type MarkInput } from "../../../lib/offline/offline-mark";
import type { OfflineContext } from "../../../lib/offline/tickets";
import { memoryStore } from "../../support/memory-store";

const CONTEXT: OfflineContext = {
  tenantId: "t-1",
  employeeId: "e-1",
  centerId: "c-1",
  agreementVersion: 4,
  rpId: "humetria.mx",
  offline: true,
  qrTypes: ["start", "end"],
  remote: false,
};

const INPUT: MarkInput = { type: "start", qr: null, position: { latE5: 1916543, lngE5: -9913270, accuracyM: 12 }, declaredAt: 1_795_611_600 };
const NOW = 1_795_611_605_000;

async function readyStore() {
  const store = offlineStore(memoryStore());
  await store.saveContext(CONTEXT);
  await store.saveTickets([
    { ticket: "v1.new.mac", issuedAt: 200 },
    { ticket: "v1.old.mac", issuedAt: 100 },
  ]);
  return store;
}

describe("prepareMark", () => {
  it("spends the newest ticket, signs the challenge v1 with the phone's key and keeps the mark", async () => {
    const store = await readyStore();
    const sign = jest.fn((hash: Uint8Array) => Promise.resolve(hash.length === 32 ? "sig" : "bad"));

    const prepared = await prepareMark(INPUT, { store, deviceKeyId: "k-1", sign, now: () => NOW });

    const text = canonicalText({ ...CONTEXT, type: "start", qr: null, declaredAt: INPUT.declaredAt, position: INPUT.position, agreementVersion: 4, seq: 1, passId: null, ticket: "v1.new.mac" });
    expect(text).not.toBeNull();
    expect(sign).toHaveBeenCalledWith(challengeHash(text ?? ""));
    expect(prepared).toEqual({
      kind: "saved",
      mark: {
        schema: 1,
        seq: 1,
        employeeId: "e-1",
        createdAt: NOW,
        item: {
          seq: 1,
          type: "start",
          ticket: "v1.new.mac",
          center_id: "c-1",
          declared_at: INPUT.declaredAt,
          lat_e5: 1916543,
          lng_e5: -9913270,
          accuracy_m: 12,
          device_clock_at: 1_795_611_605,
          agreement_version: 4,
          signer: "app_key",
          device_key_id: "k-1",
          signature: "sig",
        },
        state: "queued",
        reason: null,
      },
    });
    expect((await store.tickets()).map((ticket) => ticket.ticket)).toEqual(["v1.old.mac"]);
    expect(await store.nextSeq()).toBe(2);
  });

  it("carries the QR when it was read and no position when there is none", async () => {
    const store = await readyStore();

    const prepared = await prepareMark({ ...INPUT, qr: "1.abc", position: null }, { store, deviceKeyId: "k-1", sign: () => Promise.resolve("sig"), now: () => NOW });

    expect(prepared.kind === "saved" ? prepared.mark.item : null).toMatchObject({ qr: "1.abc" });
    expect(prepared.kind === "saved" ? "lat_e5" in prepared.mark.item : true).toBe(false);
  });

  it("says why it cannot mark without a connection yet", async () => {
    const empty = offlineStore(memoryStore());
    const deps = { deviceKeyId: "k-1", sign: () => Promise.resolve("sig"), now: () => NOW };
    expect(await prepareMark(INPUT, { ...deps, store: empty })).toEqual({ kind: "not-ready", why: "no-context" });

    const off = await readyStore();
    await off.saveContext({ ...CONTEXT, offline: false });
    expect(await prepareMark(INPUT, { ...deps, store: off })).toEqual({ kind: "not-ready", why: "disabled" });

    const unsigned = await readyStore();
    await unsigned.saveContext({ ...CONTEXT, agreementVersion: null });
    expect(await prepareMark(INPUT, { ...deps, store: unsigned })).toEqual({ kind: "not-ready", why: "agreement" });

    const spent = await readyStore();
    await spent.saveTickets([]);
    expect(await prepareMark(INPUT, { ...deps, store: spent })).toEqual({ kind: "not-ready", why: "tickets" });
  });

  it("spends nothing when the person cancels the signature", async () => {
    const store = await readyStore();

    expect(await prepareMark(INPUT, { store, deviceKeyId: "k-1", sign: () => Promise.resolve(null), now: () => NOW })).toEqual({ kind: "cancelled" });
    expect(await store.tickets()).toHaveLength(2);
    expect(await store.marks()).toEqual([]);
  });
});
