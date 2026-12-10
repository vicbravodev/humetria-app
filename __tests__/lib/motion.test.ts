import { DURATION, REDUCED_FADE, SPRINGS, staggerDelay } from "../../lib/motion";

describe("staggerDelay", () => {
  it("lets each row enter 30 ms after the one before", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBe(30);
    expect(staggerDelay(3)).toBe(90);
  });

  it("stops growing after the eighth row, so a long list never makes the person wait", () => {
    expect(staggerDelay(8)).toBe(240);
    expect(staggerDelay(40)).toBe(240);
    expect(staggerDelay(-2)).toBe(0);
  });
});

describe("DURATION", () => {
  it("keeps the rhythm agreed: a touch, a change, a fill", () => {
    expect(DURATION).toEqual({ tap: 150, change: 250, fill: 600 });
  });
});

describe("springs (canvas «Movimiento»)", () => {
  it("moves iPhone with SwiftUI's smooth spring and Android with Expressive's spatial ones", () => {
    expect(SPRINGS.ios.spatial).toEqual({ stiffness: 195, damping: 27.9, mass: 1 });
    expect(SPRINGS.android.spatial).toEqual({ stiffness: 380, damping: 31.2, mass: 1 });
    expect(SPRINGS.android.fast).toEqual({ stiffness: 800, damping: 33.9, mass: 1 });
  });

  it("keeps the one festive spring for the stamp and the checks", () => {
    expect(SPRINGS.ios.festive).toEqual({ stiffness: 158, damping: 15.6, mass: 1 });
  });

  it("presses with a quick spring on iPhone and Material's fast effects spring on Android", () => {
    expect(SPRINGS.ios.tap).toEqual({ stiffness: 438.6, damping: 36, mass: 1 });
    expect(SPRINGS.android.tap).toEqual({ stiffness: 3800, damping: 123.3, mass: 1 });
    expect(SPRINGS.android.effects).toEqual({ stiffness: 1600, damping: 80, mass: 1 });
  });

  it("pops each check with the bouncy spring on iPhone and the fast effects one, without bounce, on Android", () => {
    expect(SPRINGS.ios.pop).toEqual(SPRINGS.ios.festive);
    expect(SPRINGS.android.pop).toEqual({ stiffness: 3800, damping: 123.3, mass: 1 });
  });

  it("fades in 150 ms when the phone asks to reduce motion", () => {
    expect(REDUCED_FADE).toBe(150);
  });
});
