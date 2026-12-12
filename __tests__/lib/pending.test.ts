import { pendingItems, pendingTotal } from "../../lib/pending";

function section(key: string, pending: unknown, externalUrl: unknown = null) {
  return { key, label: `Sección ${key}`, description: `Detalle ${key}`, pending, externalUrl };
}

describe("pendingItems", () => {
  it("lists only the sections with something pending", () => {
    const items = pendingItems([section("attendance", 1), section("vacations", 0), section("survey", null)]);

    expect(items.map((item) => item.key)).toEqual(["attendance"]);
  });

  it("opens in the app what the app does, and the rest in the browser with its address", () => {
    const items = pendingItems([
      section("disclosure", 2, "https://humetria.com.mx/me/alba/disclosure"),
      section("onboarding", 3),
      section("attendance", 1),
      section("vacations", 1),
    ]);

    expect(items).toEqual([
      { key: "onboarding", label: "Sección onboarding", description: "Detalle onboarding", pending: 3, opens: { in: "app" } },
      { key: "attendance", label: "Sección attendance", description: "Detalle attendance", pending: 1, opens: { in: "app" } },
      { key: "vacations", label: "Sección vacations", description: "Detalle vacations", pending: 1, opens: { in: "app" } },
      { key: "disclosure", label: "Sección disclosure", description: "Detalle disclosure", pending: 2, opens: { in: "web", url: "https://humetria.com.mx/me/alba/disclosure" } },
    ]);
  });

  it("leaves out a section the app cannot open and that has no web address", () => {
    expect(pendingItems([section("survey", 1, null), section("survey", 1, 7)])).toEqual([]);
  });

  it("ignores a pending count that is not a whole positive number", () => {
    expect(pendingItems([section("attendance", "2"), section("attendance", 1.5), section("attendance", -1)])).toEqual([]);
  });
});

describe("pendingTotal", () => {
  it("adds what is pending in every listed item", () => {
    expect(pendingTotal([section("onboarding", 3), section("attendance", 1), section("vacations", 0)])).toBe(4);
  });

  it("is zero with nothing pending", () => {
    expect(pendingTotal([])).toBe(0);
  });
});

/** What `expenses` brings in the home (docs/api/gastos.md §1.1): what is missing, the advances to prove and the team's. */
const EXPENSES_DETAIL = {
  missingReceipts: 1,
  missingTotal: "250.00",
  missingFirst: { category: "Casetas", amount: "250.00" },
  advances: [{ id: "a-1", reason: "Feria industrial en León", left: "1650.00" }],
  teamWaiting: 2,
  teamUrl: "https://humetria.com.mx/me/alba/expenses/team",
};

function expensesSection(detail: unknown, pending: unknown = 4) {
  return { ...section("expenses", pending, "https://humetria.com.mx/me/alba/expenses"), detail };
}

describe("Gastos in Pendientes", () => {
  it("opens in the app with what waits, after the app's own and before the browser's", () => {
    const items = pendingItems([section("disclosure", 1, "https://humetria.com.mx/me/alba/disclosure"), expensesSection(EXPENSES_DETAIL), section("vacations", 1)]);

    expect(items.map((item) => item.key)).toEqual(["vacations", "expenses", "disclosure"]);
    expect(items[1]).toEqual({ key: "expenses", label: "Sección expenses", description: "Detalle expenses", pending: 4, opens: { in: "app" }, expenses: EXPENSES_DETAIL });
  });

  it("counts what its cards show: the team only with its address", () => {
    const [item] = pendingItems([expensesSection({ ...EXPENSES_DETAIL, teamUrl: null }, 4)]);

    expect(item?.pending).toBe(2);
    expect(pendingTotal([expensesSection({ ...EXPENSES_DETAIL, teamUrl: null }, 4)])).toBe(2);
  });

  it("leaves it out, and counts nothing, when its detail is not what the server sends", () => {
    const wrong = [
      undefined,
      null,
      { ...EXPENSES_DETAIL, missingReceipts: "1" },
      { ...EXPENSES_DETAIL, advances: [{ id: "a-1", reason: "Feria" }] },
      { ...EXPENSES_DETAIL, missingFirst: { category: "Casetas" } },
      { ...EXPENSES_DETAIL, teamWaiting: -1 },
    ];
    for (const detail of wrong) {
      expect(pendingItems([expensesSection(detail)])).toEqual([]);
      expect(pendingTotal([expensesSection(detail)])).toBe(0);
    }
  });

  it("leaves it out with nothing waiting", () => {
    expect(pendingItems([expensesSection({ ...EXPENSES_DETAIL, missingReceipts: 0, missingFirst: null, advances: [], teamWaiting: 0 }, 0)])).toEqual([]);
  });
});
