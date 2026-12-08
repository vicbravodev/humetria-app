import { DURATION, staggerDelay } from "../../lib/motion";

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
