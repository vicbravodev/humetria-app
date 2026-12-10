import { setItems } from "expo-quick-actions";

import type { DayGlance } from "../../lib/glance";
import { quickActionsFor, syncQuickActions } from "../../lib/quick-actions";

jest.mock("expo-quick-actions", () => ({ setItems: jest.fn(() => Promise.resolve()) }));

const WORKING: DayGlance = { state: "working", title: "Está trabajando", detail: "Entró a las 9:02", next: "Salir a comer", url: "humetria://", markUrl: "humetria://mark?type=break_start", company: "Humetría", initials: "H", band: "#0B7A6F", onBand: "#FFFFFF", bandTrack: "#5BA59D", soft: "#0B7A6F", softDim: "#063D38", status: "", since: "", worked: "", timerFrom: "", markedAt: "", share: 0, steps: [] };

describe("quickActionsFor", () => {
  // The long press names the mark on its own item: choosing it is the person's intent, unlike a tap on a glance.
  it("puts the next step of the day first, then Mi semana and Pedir vacaciones", () => {
    expect(quickActionsFor(WORKING)).toEqual([
      { id: "mark", title: "Salir a comer", icon: "symbol:clock.badge.checkmark", params: { url: "humetria://mark?type=break_start" } },
      { id: "week", title: "Mi semana", icon: "symbol:calendar", params: { url: "humetria://week" } },
      { id: "vacations", title: "Pedir vacaciones", icon: "symbol:sun.max", params: { url: "humetria://vacations/request" } },
    ]);
  });

  it("offers no mark when the day has no step", () => {
    expect(quickActionsFor({ ...WORKING, state: "finished", next: "", markUrl: "" }).map((action) => action.id)).toEqual(["week", "vacations"]);
  });
});

describe("syncQuickActions", () => {
  it("puts the actions on the icon, and never fails the screen", async () => {
    await syncQuickActions(WORKING);
    expect(setItems).toHaveBeenCalledWith(quickActionsFor(WORKING));

    jest.mocked(setItems).mockRejectedValueOnce(new Error("no"));
    await expect(syncQuickActions(WORKING)).resolves.toBeUndefined();
  });
});
