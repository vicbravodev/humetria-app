import { metersBetween, nearestZone, offsetMeters } from "../../lib/geo";

const ZONE = { latitude: 20.5888, longitude: -100.3899, radius: 80 };

describe("metersBetween", () => {
  it("measures a short walk on the ground", () => {
    // 0.001° of latitude is about 111 m.
    expect(Math.round(metersBetween({ latitude: 20.5888, longitude: -100.3899 }, { latitude: 20.5898, longitude: -100.3899 }))).toBe(111);
  });

  it("is zero at the same place", () => {
    expect(metersBetween(ZONE, ZONE)).toBe(0);
  });
});

describe("nearestZone", () => {
  it("takes the zone whose center is closest, and says how far and whether the person is inside", () => {
    const far = { latitude: 20.6, longitude: -100.4, radius: 50 };
    const near = nearestZone({ latitude: 20.58896, longitude: -100.3899 }, [far, ZONE]);

    expect(near?.zone).toEqual(ZONE);
    expect(near?.meters).toBe(18);
    expect(near?.inside).toBe(true);
  });

  it("says outside past the radius", () => {
    expect(nearestZone({ latitude: 20.5898, longitude: -100.3899 }, [ZONE])?.inside).toBe(false);
  });

  it("has nothing to say without zones", () => {
    expect(nearestZone({ latitude: 20.5888, longitude: -100.3899 }, [])).toBeNull();
  });
});

describe("offsetMeters", () => {
  it("places a point east and north of another, in meters", () => {
    const { east, north } = offsetMeters(ZONE, { latitude: 20.5898, longitude: -100.3889 });

    expect(Math.round(north)).toBe(111);
    expect(Math.round(east)).toBe(104);
  });
});
