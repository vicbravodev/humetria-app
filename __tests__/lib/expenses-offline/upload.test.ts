import type { Sent } from "../../../lib/api";
import type { ExpenseDetail, Expenses } from "../../../lib/expenses";
import { toPending, type Target } from "../../../lib/expenses-offline/entry";
import { expenseStore, type CaptureInput } from "../../../lib/expenses-offline/store";
import { runExpenseUpload, type Read, type UploadDeps } from "../../../lib/expenses-offline/upload";
import { ADVANCE_DETAIL, DRAFTS, EXPENSES } from "../../support/expenses";
import { memoryFiles } from "../../support/memory-files";
import { memoryStore } from "../../support/memory-store";

const NOW = 1_797_000_000_000;
const ADVANCE = "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const FIRST = "0a000000-0000-4000-8000-000000000001";
const SECOND = "0a000000-0000-4000-8000-000000000002";
const fetchSpy = jest.spyOn(global, "fetch");

beforeEach(() => {
  fetchSpy.mockImplementation(() => Promise.resolve(new Response(new Blob(["file"]))));
});

afterAll(() => {
  fetchSpy.mockRestore();
});

function answer(status: number | null, json: unknown = null, retryAfter: number | null = null): Sent {
  return { status, json, retryAfter };
}

const ok = <T,>(value: T): Read<T> => ({ kind: "ok", value });
const INDEX: Expenses = { ...EXPENSES, pending: { data: [], total: "0.00", missingReceipts: 0 } };

interface Call {
  path: string;
  token: string;
  form: FormData;
}

function setup() {
  const kv = memoryStore();
  const files = memoryFiles();
  const store = expenseStore(kv, files);
  const calls: Call[] = [];
  const answers: Sent[] = [];
  const state: { now: number; token: string | null; index: Read<Expenses>; requests: Map<string, Read<ExpenseDetail>> } = {
    now: NOW,
    token: "tok-1",
    index: ok(INDEX),
    requests: new Map(),
  };
  const deps: UploadDeps = {
    owner: "key-1",
    slug: "acme",
    token: () => state.token,
    now: () => state.now,
    fetchIndex: jest.fn(() => Promise.resolve(state.index)),
    fetchRequest: jest.fn((_token: string, id: string) => Promise.resolve(state.requests.get(id) ?? ok({ ...ADVANCE_DETAIL, lines: [] }))),
    send: jest.fn(async (path: string, build: () => Promise<FormData>, token: string) => {
      calls.push({ path, token, form: await build() });
      return answers.shift() ?? answer(201, {});
    }),
  };

  async function keep(id: string, target: Target = { kind: "pending" }, over: Partial<CaptureInput> = {}) {
    return store.capture({
      id,
      owner: "key-1",
      now: state.now,
      target,
      fields: { amount: "350", categoryId: "c-food", spentOn: "2026-12-11", description: " Comida ", overrunReason: "" },
      invoice: null,
      receipt: { uri: `file:///cache/${id}.jpg`, name: "ticket.jpg", kind: "photo" },
      ...over,
    });
  }

  return { kv, files, store, calls, answers, state, deps, keep };
}

describe("uploading «Por subir»", () => {
  it("sends an expense to «Por enviar» with its id, fields and files, and drops it with them once the server has it", async () => {
    const { store, files, calls, deps, keep } = setup();
    await keep(FIRST, { kind: "pending" }, { invoice: { uri: "file:///cache/f.xml", name: "f.xml" } });

    const result = await runExpenseUpload(store, deps);

    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.path).toBe("/companies/acme/expenses/pending");
    expect(call?.token).toBe("tok-1");
    expect(call?.form.get("id")).toBe(FIRST);
    expect(call?.form.get("amount")).toBe("350.00");
    expect(call?.form.get("category_id")).toBe("c-food");
    expect(call?.form.get("spent_on")).toBe("2026-12-11");
    expect(call?.form.get("description")).toBe("Comida");
    expect(call?.form.get("overrun_reason")).toBeNull();
    expect(call?.form.get("from_queue")).toBeNull();
    expect(call?.form.get("invoice")).toBeInstanceOf(Blob);
    expect(call?.form.get("receipt")).toBeInstanceOf(Blob);
    expect(fetchSpy).toHaveBeenCalledWith(`file:///docs/humetria-expenses/${FIRST}/invoice-f.xml`);
    expect(await store.entriesOf("key-1")).toEqual([]);
    expect(files.paths.size).toBe(0);
    expect(result.uploaded).toEqual([FIRST]);
  });

  it.each([
    ["a retry the server already had (200)", answer(200, {})],
    ["one already sent or moved to an advance (409)", answer(409, { code: "already_sent", requestId: "r-1" })],
  ])("takes %s as arrived", async (_case, sent) => {
    const { store, answers, deps, keep } = setup();
    await keep(FIRST);
    answers.push(sent);

    await runExpenseUpload(store, deps);

    expect(await store.entriesOf("key-1")).toEqual([]);
  });

  it("sends an expense of an advance to its lines, with how it was paid and never from_queue, however long it waited", async () => {
    const { store, calls, deps, keep, kv, state } = setup();
    const kept = await keep(FIRST, { kind: "advance", requestId: ADVANCE, paidWith: "company_card" });
    await store.put({ ...kept, attempts: 2 });
    state.now = NOW + 10 * 60_000;

    await runExpenseUpload(store, deps);

    expect(calls[0]?.path).toBe(`/companies/acme/expenses/requests/${ADVANCE}/lines`);
    expect(calls[0]?.form.get("id")).toBe(FIRST);
    expect(calls[0]?.form.get("paid_with")).toBe("company_card");
    expect(calls[0]?.form.get("from_queue")).toBeNull();
    expect(kv.data.size).toBe(0);
  });

  it("leaves paid_with to the server when the person did not say", async () => {
    const { store, calls, deps, keep } = setup();
    await keep(FIRST, { kind: "advance", requestId: ADVANCE, paidWith: null });

    await runExpenseUpload(store, deps);

    expect(calls[0]?.form.get("paid_with")).toBeNull();
  });

  it("says from_queue only from the second try of one to «Por enviar»", async () => {
    const { store, calls, deps, keep } = setup();
    const kept = await keep(FIRST);
    await store.put({ ...kept, attempts: 1 });

    await runExpenseUpload(store, deps);

    expect(calls[0]?.form.get("from_queue")).toBe("1");
  });

  it("says from_queue for one to «Por enviar» kept more than a minute before it goes up: it waited on the phone for signal", async () => {
    const { store, calls, deps, keep, state } = setup();
    await keep(FIRST);
    state.now = NOW + 61_000;

    await runExpenseUpload(store, deps);

    expect(calls[0]?.form.get("from_queue")).toBe("1");
  });

  it("says no from_queue for one to «Por enviar» that goes up within the minute it was kept, on its first try", async () => {
    const { store, calls, deps, keep, state } = setup();
    await keep(FIRST);
    state.now = NOW + 60_000;

    await runExpenseUpload(store, deps);

    expect(calls[0]?.form.get("from_queue")).toBeNull();
  });

  it("drops without sending what GET / already lists in «Por enviar»", async () => {
    const { store, calls, state, deps, keep, files } = setup();
    await keep(FIRST.toUpperCase());
    const draft = DRAFTS[0];
    if (draft === undefined) throw new Error("The fixture has a draft.");
    state.index = ok({ ...INDEX, pending: { data: [{ ...draft, id: FIRST }], total: "350.00", missingReceipts: 0 } });

    const result = await runExpenseUpload(store, deps);

    expect(calls).toEqual([]);
    expect(await store.entriesOf("key-1")).toEqual([]);
    expect(files.paths.size).toBe(0);
    expect(result.uploaded).toEqual([FIRST]);
  });

  it("drops without sending what an advance already has among its lines (GET requests/{id}, D2)", async () => {
    const { store, calls, state, deps, keep } = setup();
    await keep(FIRST, { kind: "advance", requestId: ADVANCE, paidWith: null });
    await keep(SECOND, { kind: "advance", requestId: ADVANCE, paidWith: null });
    const line = ADVANCE_DETAIL.lines[0];
    if (line === undefined) throw new Error("The fixture has a line.");
    state.requests.set(ADVANCE, ok({ ...ADVANCE_DETAIL, lines: [{ ...line, id: FIRST }] }));

    await runExpenseUpload(store, deps);

    expect(deps.fetchRequest).toHaveBeenCalledTimes(1);
    expect(calls.map((call) => call.form.get("id"))).toEqual([SECOND]);
    expect(await store.entriesOf("key-1")).toEqual([]);
  });

  it("goes one by one in the order they were kept, reading the session again before each", async () => {
    const { store, calls, state, deps, keep } = setup();
    await keep(SECOND);
    state.now += 1000;
    await keep(FIRST);
    const tokens = ["tok-a", "tok-b", "tok-c"];
    deps.token = () => tokens.shift() ?? null;

    await runExpenseUpload(store, deps);

    expect(calls.map((call) => [call.form.get("id"), call.token])).toEqual([[SECOND, "tok-b"], [FIRST, "tok-c"]]);
  });

  it("waits with nothing sent when there is no session", async () => {
    const { store, calls, state, deps, keep } = setup();
    await keep(FIRST);
    state.token = null;

    await runExpenseUpload(store, deps);

    expect(deps.fetchIndex).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
    expect(await store.entriesOf("key-1")).toHaveLength(1);
  });

  it("runs one upload at a time: a second call while one goes gets the same one", async () => {
    const { store, deps, keep } = setup();
    await keep(FIRST);

    const [first, second] = await Promise.all([runExpenseUpload(store, deps), runExpenseUpload(store, deps)]);

    expect(deps.send).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  it("says while one is being sent", async () => {
    const { store, deps, keep } = setup();
    await keep(FIRST);
    const seen: (string | null)[] = [];
    deps.sending = (id) => {
      seen.push(id);
    };

    await runExpenseUpload(store, deps);

    expect(seen).toEqual([FIRST, null]);
  });

  it("drops the entries of another key with their files: they can never go up (D1)", async () => {
    const { store, files, deps, keep, calls } = setup();
    await keep(FIRST, { kind: "pending" }, { owner: "key-old" });
    await keep(SECOND);

    await runExpenseUpload(store, deps);

    expect(calls.map((call) => call.form.get("id"))).toEqual([SECOND]);
    expect(await store.entriesOf("key-old")).toEqual([]);
    expect(files.paths.size).toBe(0);
  });
});

describe("when the server does not take it yet", () => {
  it("tries again later after no answer, and stops there: there is no signal", async () => {
    const { store, calls, answers, deps, keep } = setup();
    await keep(FIRST);
    await keep(SECOND, { kind: "pending" }, { now: NOW + 1 });
    answers.push(answer(null));

    const result = await runExpenseUpload(store, deps);

    expect(calls).toHaveLength(1);
    const entries = await store.entriesOf("key-1");
    expect(entries.map((entry) => [entry.id, entry.state, entry.attempts])).toEqual([[FIRST, "queued", 1], [SECOND, "queued", 0]]);
    expect(entries[0]?.nextAttemptAt).toBe(NOW + 5000);
    expect(result.nextAt).toBe(NOW);
  });

  it("tries again later after a server error, and goes on with the next", async () => {
    const { store, calls, answers, deps, keep } = setup();
    await keep(FIRST);
    await keep(SECOND, { kind: "pending" }, { now: NOW + 1 });
    answers.push(answer(503));

    const result = await runExpenseUpload(store, deps);

    expect(calls).toHaveLength(2);
    expect((await store.entriesOf("key-1")).map((entry) => [entry.id, entry.attempts, entry.nextAttemptAt])).toEqual([[FIRST, 1, NOW + 5000]]);
    expect(result.nextAt).toBe(NOW + 5000);
  });

  it("does not send one before its time", async () => {
    const { store, calls, deps, keep } = setup();
    const kept = await keep(FIRST);
    await store.put({ ...kept, attempts: 1, nextAttemptAt: NOW + 5000 });

    await runExpenseUpload(store, deps);

    expect(calls).toEqual([]);
  });

  it("waits what Retry-After says on 429 and stops there", async () => {
    const { store, calls, answers, deps, keep } = setup();
    await keep(FIRST);
    await keep(SECOND, { kind: "pending" }, { now: NOW + 1 });
    answers.push(answer(429, null, 42));

    await runExpenseUpload(store, deps);

    expect(calls).toHaveLength(1);
    expect((await store.entriesOf("key-1"))[0]).toMatchObject({ id: FIRST, state: "queued", nextAttemptAt: NOW + 42_000 });
  });

  it("stops on 401 with the entry still waiting, as it was", async () => {
    const { store, calls, answers, deps, keep } = setup();
    const first = await keep(FIRST);
    await keep(SECOND, { kind: "pending" }, { now: NOW + 1 });
    answers.push(answer(401, { code: "session_expired" }));

    await runExpenseUpload(store, deps);

    expect(calls).toHaveLength(1);
    expect((await store.entriesOf("key-1"))[0]).toEqual(first);
  });

  const unread: [string, Read<Expenses>][] = [
    ["no answer", { kind: "none" }],
    ["a 401", { kind: "refused", status: 401 }],
    ["Gastos off in the company (404)", { kind: "refused", status: 404 }],
  ];

  it.each(unread)("sends nothing when GET / gives %s", async (_case, read) => {
    const { store, calls, state, deps, keep } = setup();
    await keep(FIRST);
    state.index = read;

    await runExpenseUpload(store, deps);

    expect(calls).toEqual([]);
    expect((await store.entriesOf("key-1"))[0]).toMatchObject({ state: "queued", attempts: 0 });
  });
});

describe("when the server refuses it", () => {
  const refused = (fields: Record<string, string>, code = "expense_refused") => answer(422, { code, fields });

  it("keeps one to «Por enviar» with the first reason, and goes on", async () => {
    const { store, calls, answers, deps, keep } = setup();
    await keep(FIRST);
    await keep(SECOND, { kind: "pending" }, { now: NOW + 1 });
    answers.push(refused({ invoice: "La factura no está a nombre de la empresa.", receipt: "Otro." }));

    await runExpenseUpload(store, deps);

    expect(calls).toHaveLength(2);
    expect(await store.entriesOf("key-1")).toEqual([
      expect.objectContaining({ id: FIRST, state: "kept", reason: "La factura no está a nombre de la empresa.", note: null }),
    ]);
  });

  it("drops one of an advance that the advance already has: the server checked it before its id (D3)", async () => {
    const { store, answers, deps, keep } = setup();
    await keep(FIRST, { kind: "advance", requestId: ADVANCE, paidWith: null });
    answers.push(refused({ invoice: "Esta factura ya se presentó en otro gasto." }));
    const line = ADVANCE_DETAIL.lines[0];
    if (line === undefined) throw new Error("The fixture has a line.");
    const reads = [ok({ ...ADVANCE_DETAIL, lines: [] }), ok({ ...ADVANCE_DETAIL, lines: [{ ...line, id: FIRST }] })];
    deps.fetchRequest = jest.fn(() => Promise.resolve(reads.shift() ?? ok(ADVANCE_DETAIL)));

    const result = await runExpenseUpload(store, deps);

    expect(deps.fetchRequest).toHaveBeenCalledTimes(2);
    expect(await store.entriesOf("key-1")).toEqual([]);
    expect(result.uploaded).toEqual([FIRST]);
  });

  it("keeps one of an advance that no longer takes expenses, to send to «Por enviar» instead", async () => {
    const { store, answers, deps, keep } = setup();
    await keep(FIRST, { kind: "advance", requestId: ADVANCE, paidWith: null });
    answers.push(refused({ request: "Este anticipo ya no admite gastos: ya se envió a revisión." }));

    await runExpenseUpload(store, deps);

    expect(await store.entriesOf("key-1")).toEqual([
      expect.objectContaining({ state: "kept", reason: "Este anticipo ya no admite gastos: ya se envió a revisión.", note: "closed" }),
    ]);
  });

  it("sends it to «Por enviar» once the person says so («Mandarlo a Por enviar»), with the same id", async () => {
    const { store, answers, calls, deps, keep } = setup();
    await keep(FIRST, { kind: "advance", requestId: ADVANCE, paidWith: null });
    answers.push(refused({ request: "Este anticipo ya no admite gastos: ya se envió a revisión." }));
    await runExpenseUpload(store, deps);
    const [kept] = await store.entriesOf("key-1");
    if (kept === undefined) throw new Error("It was kept.");

    await store.put(toPending(kept));
    await runExpenseUpload(store, deps);

    expect(calls.map((call) => [call.path, call.form.get("id")])).toEqual([
      [`/companies/acme/expenses/requests/${ADVANCE}/lines`, FIRST],
      ["/companies/acme/expenses/pending", FIRST],
    ]);
    expect(await store.entriesOf("key-1")).toEqual([]);
  });

  it("keeps waiting what goes to «Por enviar» while Gastos is off in the center, and still sends what goes to an advance (C-19)", async () => {
    const { store, calls, answers, deps, keep } = setup();
    await keep(FIRST);
    await keep(SECOND, { kind: "pending" }, { now: NOW + 1 });
    await keep(ADVANCE, { kind: "advance", requestId: ADVANCE, paidWith: null }, { now: NOW + 2 });
    answers.push(refused({ request: "Gastos está apagado en su centro." }, "center_disabled"));

    await runExpenseUpload(store, deps);

    expect(calls.map((call) => call.form.get("id"))).toEqual([FIRST, ADVANCE]);
    expect((await store.entriesOf("key-1")).map((entry) => [entry.id, entry.state, entry.note, entry.attempts])).toEqual([
      [FIRST, "queued", "frozen", 0],
      [SECOND, "queued", "frozen", 0],
    ]);
  });

  it("does not send to «Por enviar» when GET / says the center is frozen, and takes the note away once it is not", async () => {
    const { store, calls, state, deps, keep } = setup();
    await keep(FIRST);
    await keep(SECOND, { kind: "advance", requestId: ADVANCE, paidWith: null }, { now: NOW + 1 });
    state.index = ok({ ...INDEX, frozen: true });

    await runExpenseUpload(store, deps);

    expect(calls.map((call) => call.form.get("id"))).toEqual([SECOND]);
    expect(await store.entriesOf("key-1")).toEqual([expect.objectContaining({ id: FIRST, state: "queued", note: "frozen" })]);

    state.index = ok(INDEX);
    await runExpenseUpload(store, deps);

    expect(await store.entriesOf("key-1")).toEqual([]);
  });

  it.each([
    ["a 409 that is not «already sent»", answer(409, { code: "conflict" })],
    ["a 413", answer(413, null)],
  ])("keeps it after %s", async (_case, sent) => {
    const { store, answers, deps, keep } = setup();
    await keep(FIRST);
    answers.push(sent);

    await runExpenseUpload(store, deps);

    expect(await store.entriesOf("key-1")).toEqual([expect.objectContaining({ state: "kept", reason: "No se pudo subir este gasto." })]);
  });
});

describe("what cannot go up", () => {
  it("keeps it after a 404 when GET / still answers: the id is someone else's", async () => {
    const { store, answers, deps, keep } = setup();
    await keep(FIRST);
    answers.push(answer(404, { code: "not_found" }));

    await runExpenseUpload(store, deps);

    expect(deps.fetchIndex).toHaveBeenCalledTimes(2);
    expect(await store.entriesOf("key-1")).toEqual([expect.objectContaining({ state: "kept", reason: "No se pudo subir este gasto." })]);
  });

  it("stops with it waiting after a 404 when GET / is 404 too: Gastos was turned off (D4)", async () => {
    const { store, calls, answers, state, deps, keep } = setup();
    await keep(FIRST);
    await keep(SECOND, { kind: "pending" }, { now: NOW + 1 });
    answers.push(answer(404, { code: "not_found" }));
    deps.fetchIndex = jest.fn().mockResolvedValueOnce(state.index).mockResolvedValue({ kind: "refused", status: 404 });

    await runExpenseUpload(store, deps);

    expect(calls).toHaveLength(1);
    expect((await store.entriesOf("key-1")).map((entry) => [entry.state, entry.attempts])).toEqual([["queued", 0], ["queued", 0]]);
  });

  it("keeps one whose file is no longer on the phone, without sending it", async () => {
    const { store, files, calls, deps, keep } = setup();
    const kept = await keep(FIRST);
    files.lose(kept.files.receipt?.path ?? "");

    await runExpenseUpload(store, deps);

    expect(calls).toEqual([]);
    expect(await store.entriesOf("key-1")).toEqual([expect.objectContaining({ state: "kept", reason: "El archivo ya no está en el teléfono." })]);
  });

  it("keeps one that has waited 30 days, without sending it", async () => {
    const { store, calls, state, deps, keep } = setup();
    await keep(FIRST);
    state.now = NOW + 30 * 86_400_000 + 1;

    await runExpenseUpload(store, deps);

    expect(calls).toEqual([]);
    expect(await store.entriesOf("key-1")).toEqual([expect.objectContaining({ state: "kept", reason: "Lleva 30 días sin subirse." })]);
  });
});
