import { expenseSnapshots, type HomeCopy } from "../../../lib/expenses-offline/snapshot";
import { EXPENSES } from "../../support/expenses";
import { memoryStore } from "../../support/memory-store";

const HOME: HomeCopy = {
  company: { name: "Constructora Acme", initials: "CA", logo: null, logoDark: null, colors: null },
  person: { firstName: "María", fullName: "María López" },
  sections: [{ key: "expenses", label: "Mis gastos", description: "Sus anticipos y lo que ha pedido", pending: 3, externalUrl: null }],
};

describe("the last copy of «Mis gastos» and of the start, for no signal", () => {
  it("reads back what was kept, for the same key only", async () => {
    const snapshots = expenseSnapshots(memoryStore());

    await snapshots.saveIndex("key-1", EXPENSES);
    await snapshots.saveHome("key-1", HOME);

    expect(await snapshots.readIndex("key-1")).toEqual(EXPENSES);
    expect(await snapshots.readHome("key-1")).toEqual(HOME);
    expect(await snapshots.readIndex("key-2")).toBeNull();
    expect(await snapshots.readHome("key-2")).toBeNull();
  });

  it("keeps only what the start's Cuenta needs", async () => {
    const kv = memoryStore();

    const home = { ...HOME, now: "2026-12-12T15:00:00Z", day: null };

    await expenseSnapshots(kv).saveHome("key-1", home);

    expect(kv.data.get("snapshot/home")).toEqual({ owner: "key-1", value: HOME });
  });

  it("reads a copy that is damaged, or from an older app, as none", async () => {
    const kv = memoryStore();
    await kv.transact([["snapshot/index", { owner: "key-1", value: { data: [] } }], ["snapshot/home", { owner: "key-1", value: { company: {} } }]], []);

    expect(await expenseSnapshots(kv).readIndex("key-1")).toBeNull();
    expect(await expenseSnapshots(kv).readHome("key-1")).toBeNull();
  });

  it("forgets both («Quitar este teléfono»)", async () => {
    const kv = memoryStore();
    const snapshots = expenseSnapshots(kv);
    await snapshots.saveIndex("key-1", EXPENSES);
    await snapshots.saveHome("key-1", HOME);

    await snapshots.forget();

    expect(kv.data.size).toBe(0);
  });
});
