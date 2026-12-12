import { entryKey, keptAs } from "../../../lib/expenses-offline/entry";
import { expenseStore, pendingLimit, type CaptureInput } from "../../../lib/expenses-offline/store";
import { memoryFiles } from "../../support/memory-files";
import { memoryStore } from "../../support/memory-store";

const ID = "0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f";
const NOW = 1_797_000_000_000;

function capture(over: Partial<CaptureInput> = {}): CaptureInput {
  return {
    id: ID,
    owner: "key-1",
    now: NOW,
    target: { kind: "pending" },
    fields: { amount: "350.00", categoryId: "c-food", spentOn: "2026-12-11", description: "", overrunReason: "" },
    invoice: null,
    receipt: { uri: "file:///cache/ImagePicker/ticket.jpg", name: "ticket.jpg", kind: "photo" },
    ...over,
  };
}

function setup() {
  const kv = memoryStore();
  const files = memoryFiles();
  return { kv, files, store: expenseStore(kv, files) };
}

describe("keeping an expense on the phone", () => {
  it("copies its files into the app's storage, then writes it to wait", async () => {
    const { kv, files, store } = setup();

    const kept = await store.capture(capture({ invoice: { uri: "file:///cache/DocumentPicker/factura.xml", name: "factura.xml" } }));

    expect(kept.files).toEqual({
      invoice: { path: `file:///docs/humetria-expenses/${ID}/invoice-factura.xml`, name: "factura.xml" },
      receipt: { path: `file:///docs/humetria-expenses/${ID}/receipt-ticket.jpg`, name: "ticket.jpg", kind: "photo" },
    });
    expect([...files.paths]).toHaveLength(2);
    expect(kv.data.get(entryKey(kept))).toEqual(kept);
    expect(kept).toMatchObject({ id: ID, owner: "key-1", createdAt: NOW, state: "queued", attempts: 0 });
  });

  it("writes nothing when a file cannot be copied", async () => {
    const { kv, files, store } = setup();
    files.failNext();

    await expect(store.capture(capture())).rejects.toThrow("The copy failed.");

    expect(kv.data.size).toBe(0);
  });

  it("keeps an expense without receipt", async () => {
    const { store } = setup();

    await expect(store.capture(capture({ receipt: null }))).resolves.toMatchObject({ files: { invoice: null, receipt: null } });
  });

  it("saves a correction under the same id and place in line, back to wait, keeping a file that did not change", async () => {
    const { kv, store } = setup();
    const first = await store.capture(capture());
    await store.put(keptAs(first, "Esa categoría ya no está disponible. Elija otra."));

    const corrected = await store.capture(capture({ now: NOW + 60_000, fields: { ...first.fields, categoryId: "c-hotel" }, receipt: { uri: first.files.receipt?.path ?? "", name: "ticket.jpg", kind: "photo" } }));

    expect(corrected).toMatchObject({ id: ID, createdAt: NOW, state: "queued", reason: null, fields: { categoryId: "c-hotel" } });
    expect(corrected.files.receipt?.path).toBe(first.files.receipt?.path);
    expect([...kv.data.keys()]).toEqual([entryKey(first)]);
  });
});

describe("reading the line", () => {
  it("gives the person's own entries in the order they were kept, and leaves a newer format alone", async () => {
    const { kv, store } = setup();
    const second = await store.capture(capture({ id: "1c7a0d3f-8e2b-4d4c-af90-2b3c4d5e6f70", now: NOW + 1 }));
    const first = await store.capture(capture());
    await store.capture(capture({ id: "2d8b1e40-9f3c-4e5d-b0a1-3c4d5e6f7081", owner: "key-2" }));
    kv.data.set("entry/9999999999999-x", { schema: 2 });

    expect((await store.entriesOf("key-1")).map((entry) => entry.id)).toEqual([first.id, second.id]);
    expect(await store.count("key-1")).toBe(2);
    expect(kv.data.has("entry/9999999999999-x")).toBe(true);
  });

  it("drops, with their files, the entries of another key: nobody can send them anymore (D1)", async () => {
    const { kv, files, store } = setup();
    const mine = await store.capture(capture());
    const theirs = await store.capture(capture({ id: "2d8b1e40-9f3c-4e5d-b0a1-3c4d5e6f7081", owner: "key-2" }));

    await store.dropOthers("key-1");

    expect(kv.data.has(entryKey(theirs))).toBe(false);
    expect(kv.data.has(entryKey(mine))).toBe(true);
    expect([...files.paths]).toEqual([mine.files.receipt?.path]);
  });
});

describe("dropping", () => {
  it("drops one entry with its files", async () => {
    const { kv, files, store } = setup();
    const kept = await store.capture(capture());

    await store.remove(kept);

    expect(kv.data.size).toBe(0);
    expect(files.paths.size).toBe(0);
  });

  it("forgets everything of a key («Quitar este teléfono»)", async () => {
    const { kv, files, store } = setup();
    await store.capture(capture());
    await store.capture(capture({ id: "1c7a0d3f-8e2b-4d4c-af90-2b3c4d5e6f70", now: NOW + 1 }));

    await store.forget("key-1");

    expect(kv.data.size).toBe(0);
    expect(files.paths.size).toBe(0);
  });
});

describe("the most kept to ask for later", () => {
  it("says so once what the server has and what waits on the phone reach the limit", async () => {
    const { store } = setup();
    await store.capture(capture());
    await store.capture(capture({ id: "1c7a0d3f-8e2b-4d4c-af90-2b3c4d5e6f70", target: { kind: "advance", requestId: "a-1", paidWith: null } }));
    const entries = await store.entriesOf("key-1");

    expect(pendingLimit(48, entries, 50)).toBeNull();
    expect(pendingLimit(49, entries, 50)).toBe("Ya tiene 50 gastos por enviar. Pida el reembolso de algunos o borre los que ya no apliquen.");
  });
});
