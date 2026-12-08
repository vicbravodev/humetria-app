import { apiFetch } from "../../../lib/api";
import { signChallenge } from "../../../lib/crypto";
import { offlineStore } from "../../../lib/offline/offline-store";
import { deliverQueue, fetchTickets, signOffline } from "../../../lib/offline/remote";
import { QUEUE_SCHEMA, type QueuedMark } from "../../../lib/offline/queue";
import { unlockKey } from "../../../lib/unlock";
import { memoryStore } from "../../support/memory-store";

jest.mock("../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../lib/api")>("../../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../../lib/unlock", () => ({ unlockKey: jest.fn() }));
jest.mock("../../../lib/crypto", () => ({ signChallenge: jest.fn(() => Promise.resolve("sig")) }));

const CONTEXT = { tenantId: "t", employeeId: "e-1", centerId: "c", agreementVersion: 4, rpId: "x", offline: true, qrTypes: [], remote: false };

function mark(seq: number): QueuedMark {
  return {
    schema: QUEUE_SCHEMA,
    seq,
    employeeId: "e-1",
    createdAt: 1,
    item: { seq, type: "start", ticket: `v1.t${String(seq)}.mac`, center_id: "c", declared_at: 1, agreement_version: 4, signer: "app_key", device_key_id: "k", signature: "s" },
    state: "queued",
    reason: null,
  };
}

const fetchMock = jest.spyOn(global, "fetch");

beforeEach(() => {
  jest.clearAllMocks();
});

describe("fetchTickets", () => {
  it("asks a batch with the session and keeps its tickets and context", async () => {
    const store = offlineStore(memoryStore());
    jest.mocked(apiFetch).mockResolvedValue({ tickets: [{ ticket: "v1.a.mac", issuedAt: 5 }], context: CONTEXT });

    await fetchTickets(store, "alba", "s-1");

    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/punch/offline/tickets", { method: "POST", sessionToken: "s-1" });
    expect(await store.tickets()).toEqual([{ ticket: "v1.a.mac", issuedAt: 5 }]);
    expect(await store.context()).toEqual(CONTEXT);
  });
});

describe("deliverQueue", () => {
  it("sends the queue without a session and lets go of what the server received", async () => {
    const store = offlineStore(memoryStore());
    await store.commitMark(mark(1), []);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ results: [{ seq: 1, status: "received" }], tickets: [{ ticket: "v1.n.mac", issuedAt: 9 }], context: CONTEXT }), { status: 200 }));

    const delivered = await deliverQueue(store, "alba", () => 1_000);

    const [url, init] = fetchMock.mock.calls[0] ?? ["", undefined];
    const sent: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    expect(typeof url === "string" ? url : "").toMatch(/\/api\/worker\/v1\/companies\/alba\/punch\/offline$/);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ Accept: "application/json", "Content-Type": "application/json", "X-App-Version": "1.0.0" });
    expect(sent).toEqual({ items: [mark(1).item] });
    expect(delivered).toEqual({ notices: [{ seq: 1, employeeId: "e-1", kind: "received" }], nextAt: null });
    expect(await store.marks()).toEqual([]);
    expect(await store.tickets()).toEqual([{ ticket: "v1.n.mac", issuedAt: 9 }]);
  });

  it("keeps the queue and says when to try again when there is no network", async () => {
    const store = offlineStore(memoryStore());
    await store.commitMark(mark(1), []);
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));

    const delivered = await deliverQueue(store, "alba", () => 1_000);

    expect(delivered).toEqual({ notices: [], nextAt: 6_000 });
    expect(await store.marks()).toHaveLength(1);
  });
});

describe("signOffline", () => {
  it("asks the face or the finger and signs the hash after offline:", async () => {
    jest.mocked(unlockKey).mockResolvedValue("priv");

    await expect(signOffline(Uint8Array.from([0xfb, 0xff]))).resolves.toBe("sig");
    expect(signChallenge).toHaveBeenCalledWith("priv", "-_8", "offline:");
  });

  it("gives null when the person cancels", async () => {
    jest.mocked(unlockKey).mockRejectedValue(new Error("cancelled"));

    await expect(signOffline(Uint8Array.from([1]))).resolves.toBeNull();
  });
});
