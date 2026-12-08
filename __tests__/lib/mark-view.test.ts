import { markView } from "../../lib/mark-view";

const zone = { latitude: 20.59, longitude: -100.39, radius: 80 };

describe("markView", () => {
  it("frames the mark alone when the center has no zone", () => {
    expect(markView({ latitude: 19.4, longitude: -99.1 }, null)).toEqual({ center: { latitude: 19.4, longitude: -99.1 }, reach: 120, route: false });
  });

  it("frames the zone with the mark inside it", () => {
    const view = markView({ latitude: 20.5901, longitude: -100.39 }, zone);

    expect(view.center).toEqual({ latitude: 20.59, longitude: -100.39 });
    expect(view.reach).toBe(80);
    expect(view.route).toBe(false);
  });

  it("outside, frames both ends with the line between them, as a trip: from the mark to the zone", () => {
    const view = markView({ latitude: 20.6, longitude: -100.39 }, zone);

    expect(view.route).toBe(true);
    expect(view.center.latitude).toBeCloseTo(20.595, 5);
    expect(view.center.longitude).toBeCloseTo(-100.39, 5);
    expect(view.reach).toBeGreaterThan(556);
    expect(view.reach).toBeLessThan(640);
  });
});
