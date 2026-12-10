import { createLiveActivity, createWidget } from "expo-widgets";

import type { DayGlance } from "../../lib/glance";
import { AndroidGlance } from "../../modules/android-glance";
import DayActivity from "../../widgets/day-activity.android";
import DayWidget from "../../widgets/day-widget.android";

jest.mock("expo-widgets", () => ({ createWidget: jest.fn(), createLiveActivity: jest.fn() }));
jest.mock("../../modules/android-glance", () => ({ AndroidGlance: { show: jest.fn() } }));

const GLANCE: DayGlance = { state: "working", title: "Está trabajando", detail: "Desde las 9:02", next: "Salir a comer", url: "humetria://", markUrl: "humetria://mark?type=break_start", company: "Humetría", initials: "H", band: "#0B7A6F", onBand: "#FFFFFF", bandTrack: "#5BA59D", soft: "#0B7A6F", softDim: "#063D38", status: "", since: "", worked: "", timerFrom: "", markedAt: "", share: 0, steps: [] };

// Android has no widget nor Live Activity of expo-widgets: creating them there threw and closed the app after the finger.
describe("Android", () => {
  it("never creates the iOS widget nor the Live Activity", () => {
    // The same calls lib/glance.ts makes on iOS.
    const show: (props: DayGlance) => void = DayWidget.show;
    const start: (props: DayGlance, url: string) => unknown = DayActivity.start;
    show(GLANCE);
    start(GLANCE, GLANCE.url);
    expect(DayActivity.getInstances()).toEqual([]);

    expect(createWidget).not.toHaveBeenCalled();
    expect(createLiveActivity).not.toHaveBeenCalled();
  });

  it("puts the day on Android's own widget «Mi día» and the tile «Marcar»", () => {
    DayWidget.show(GLANCE);

    expect(AndroidGlance?.show).toHaveBeenCalledWith(GLANCE);
  });
});
