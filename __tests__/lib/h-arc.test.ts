import { H_ARC } from "../../lib/h-arc";

function points(flat: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let index = 0; index + 1 < flat.length; index += 2) out.push([flat[index] ?? 0, flat[index + 1] ?? 0]);
  return out;
}

const distance = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// The h of the symbol, as dots a glance can draw: SwiftUI in a widget has no paths, but it has circles.
describe("H_ARC", () => {
  it("runs the arch from the left foot, over the top, to the right foot", () => {
    const arch = points(H_ARC.arch);
    expect(arch[0]?.[0]).toBeCloseTo(12 / 64, 2);
    expect(arch[0]?.[1]).toBeCloseTo(56 / 61, 2);
    expect(arch.at(-1)?.[0]).toBeCloseTo(52 / 64, 2);
    expect(arch.at(-1)?.[1]).toBeCloseTo(56 / 61, 2);
    const top = Math.min(...arch.map((point) => point[1]));
    expect(top).toBeLessThan(25 / 61);
  });

  it("spaces the dots evenly and close enough to read as one stroke", () => {
    const arch = points(H_ARC.arch);
    const gaps = arch.slice(1).map((point, index) => distance(point, arch[index] ?? point));
    const shortest = Math.min(...gaps);
    const longest = Math.max(...gaps);
    expect(longest - shortest).toBeLessThan(0.01);
    expect(longest).toBeLessThan(H_ARC.dot * 0.6);
  });

  it("draws the stem of the h above the left foot, which never fills", () => {
    const stem = points(H_ARC.stem);
    expect(stem.every((point) => Math.abs(point[0] - 12 / 64) < 0.001)).toBe(true);
    expect(stem[0]?.[1]).toBeCloseTo(4 / 61, 2);
  });
});
