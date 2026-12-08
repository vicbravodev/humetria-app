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
