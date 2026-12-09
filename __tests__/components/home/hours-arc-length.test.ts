import { ARCH_LENGTH, ARC_WIDTH, drawnLength } from "../../../components/home/hours-arc";

describe("drawnLength (round 5: the h read ~3.5 points over, the round tip past the end)", () => {
  it("ends the visible stroke, tip included, exactly at the share: half is half", () => {
    expect(drawnLength(0.5) + ARC_WIDTH / 2).toBeCloseTo(ARCH_LENGTH / 2, 5);
    expect(drawnLength(0.9) + ARC_WIDTH / 2).toBeCloseTo(ARCH_LENGTH * 0.9, 5);
  });

  it("is the whole arch when the day is done, its tip on the track's, and nothing before any hour", () => {
    expect(drawnLength(1)).toBe(ARCH_LENGTH);
    expect(drawnLength(0)).toBe(0);
  });
});

it("shows the first minutes as a dot, never as nothing", () => {
  expect(drawnLength(0.01)).toBeGreaterThan(0);
});
