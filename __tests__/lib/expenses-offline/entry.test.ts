import {
  EXPENSE_QUEUE_SCHEMA,
  entryKey,
  isTooOld,
  keptAs,
  newEntry,
  noted,
  readEntry,
  requeued,
  retriedLater,
  toPending,
  type QueuedExpense,
} from "../../../lib/expenses-offline/entry";

const NOW = 1_797_000_000_000;
const DAY = 86_400_000;

function entry(over: Partial<QueuedExpense> = {}): QueuedExpense {
  return {
    ...newEntry({
      id: "0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f",
      owner: "key-1",
      createdAt: NOW,
      target: { kind: "pending" },
      fields: { amount: "350.00", categoryId: "c-food", spentOn: "2026-12-11", description: "", overrunReason: "" },
      files: { invoice: null, receipt: { path: "file:///docs/humetria-expenses/alba/0b6f/ticket.jpg", name: "ticket.jpg", kind: "photo" } },
    }),
    ...over,
  };
}

describe("a new entry", () => {
  it("waits for its first try right away, in the format of today", () => {
    expect(entry()).toMatchObject({ schema: EXPENSE_QUEUE_SCHEMA, attempts: 0, nextAttemptAt: 0, state: "queued", reason: null, note: null });
    expect(EXPENSE_QUEUE_SCHEMA).toBe(1);
  });

  it("keeps its id in lower case, as the server compares it", () => {
    expect(entry({ ...newEntry({ ...entry(), id: "0B6F9C2E-7D1A-4C3B-9E8F-1A2B3C4D5E6F" }) }).id).toBe("0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f");
  });

  it("is stored in the order it was kept", () => {
    expect(entryKey(entry())).toBe(`entry/${String(NOW)}-0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f`);
    expect(entryKey(entry({ createdAt: 5 }))).toBe("entry/0000000000005-0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f");
  });
});

describe("readEntry", () => {
  it("reads an entry of format 1, for a reimbursement or an advance", () => {
    const advance = entry({ target: { kind: "advance", requestId: "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b", paidWith: null }, files: { invoice: { path: "file:///x.xml", name: "x.xml" }, receipt: null } });

    expect(readEntry(JSON.parse(JSON.stringify(entry())))).toEqual(entry());
    expect(readEntry(JSON.parse(JSON.stringify(advance)))).toEqual(advance);
  });

  it("leaves an entry of a newer format alone, so an older app never breaks it", () => {
    expect(readEntry({ ...entry(), schema: 2, somethingNew: true })).toBe("newer");
  });

  it.each([
    ["nothing", null],
    ["a text", "entry"],
    ["no id", { ...entry(), id: 3 }],
    ["no owner", { ...entry(), owner: null }],
    ["a target it does not know", { ...entry(), target: { kind: "trip" } }],
    ["an advance without its id", { ...entry(), target: { kind: "advance", paidWith: null } }],
    ["a way of paying it does not know", { ...entry(), target: { kind: "advance", requestId: "a-1", paidWith: "cash" } }],
    ["fields without an amount", { ...entry(), fields: { categoryId: null, spentOn: "2026-12-11", description: "", overrunReason: "" } }],
    ["a receipt that is not a photo nor a PDF", { ...entry(), files: { invoice: null, receipt: { path: "file:///x", name: "x", kind: "xml" } } }],
    ["a state it does not know", { ...entry(), state: "sending" }],
    ["a note it does not know", { ...entry(), note: "gone" }],
    ["no format", { ...entry(), schema: undefined }],
  ])("ignores a damaged one (%s)", (_what, value) => {
    expect(readEntry(value)).toBeNull();
  });
});

describe("what becomes of an entry", () => {
  it("waits longer each time it got no answer, or as long as the server asked", () => {
    const once = retriedLater(entry(), NOW, null);
    expect(once).toMatchObject({ attempts: 1, nextAttemptAt: NOW + 5_000, state: "queued" });
    expect(retriedLater(once, NOW, null)).toMatchObject({ attempts: 2, nextAttemptAt: NOW + 10_000 });
    expect(retriedLater(entry(), NOW, 60)).toMatchObject({ attempts: 1, nextAttemptAt: NOW + 60_000 });
  });

  it("stays on the phone with the server's reason when it was not taken", () => {
    expect(keptAs(entry({ note: "frozen" }), "Esa categoría ya no está disponible. Elija otra.")).toMatchObject({
      state: "kept",
      reason: "Esa categoría ya no está disponible. Elija otra.",
      note: null,
    });
  });

  it("says Gastos is off in the center while it waits", () => {
    expect(noted(entry(), "frozen")).toMatchObject({ state: "queued", note: "frozen" });
    expect(noted(entry({ note: "frozen" }), null).note).toBeNull();
  });

  it("goes back to wait, with what the person corrected and the same id, once they save it again", () => {
    const corrected = requeued(keptAs(retriedLater(entry(), NOW, null), "No"), { ...entry().fields, categoryId: "c-hotel" }, entry().files);

    expect(corrected).toMatchObject({ id: entry().id, state: "queued", reason: null, attempts: 0, nextAttemptAt: 0, fields: { categoryId: "c-hotel" } });
  });

  it("goes to «Por enviar» when its advance no longer takes expenses, with the same id", () => {
    const closed = keptAs(entry({ target: { kind: "advance", requestId: "a-1", paidWith: "own" } }), "Este anticipo ya no admite gastos: ya se envió a revisión.");

    expect(toPending(closed)).toMatchObject({ id: entry().id, target: { kind: "pending" }, state: "queued", reason: null, attempts: 0 });
  });

  it("is too old once it waited more than 30 days", () => {
    expect(isTooOld(entry(), NOW + 30 * DAY)).toBe(false);
    expect(isTooOld(entry(), NOW + 30 * DAY + 1)).toBe(true);
  });
});
