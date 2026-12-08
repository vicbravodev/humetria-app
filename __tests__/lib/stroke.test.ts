import { STROKE_LIMITS, toStroke } from "../../lib/stroke";

function line(count: number, y = 50) {
  return Array.from({ length: count }, (_, index) => ({ x: index % 300, y }));
}

describe("toStroke: the drawn lines in the server's box (Signatures\\Data\\Stroke)", () => {
  it("scales the pad's points to 1000 × 400, as whole numbers", () => {
    expect(toStroke([[{ x: 0, y: 0 }, { x: 150, y: 60 }, { x: 300, y: 120 }]], 300, 120)).toEqual({
      w: 1000,
      h: 400,
      strokes: [[[0, 0], [500, 200], [1000, 400]]],
    });
  });

  it("keeps a point that slid off the pad inside the box", () => {
    expect(toStroke([[{ x: -10, y: 50 }, { x: 320, y: 130 }]], 300, 120)?.strokes).toEqual([[[0, 167], [1000, 400]]]);
  });

  it("drops a tap: a line needs two points", () => {
    expect(toStroke([[{ x: 10, y: 10 }], [{ x: 10, y: 10 }, { x: 20, y: 20 }]], 100, 100)?.strokes).toEqual([[[100, 40], [200, 80]]]);
  });

  it("is null when nothing was drawn", () => {
    expect(toStroke([], 300, 120)).toBeNull();
    expect(toStroke([[{ x: 1, y: 1 }]], 300, 120)).toBeNull();
  });

  it("is null for a pad with no size yet", () => {
    expect(toStroke([line(3)], 0, 120)).toBeNull();
  });

  it("thins a long line to what the server takes, keeping its ends", () => {
    const stroke = toStroke([line(1200)], 300, 120);
    const kept = stroke?.strokes[0] ?? [];

    expect(kept.length).toBeLessThanOrEqual(STROKE_LIMITS.pointsPerLine);
    expect(kept[0]).toEqual([0, 167]);
    expect(kept.at(-1)).toEqual([997, 167]);
  });

  it("keeps the first lines and stays under the total the server takes", () => {
    const stroke = toStroke(Array.from({ length: 60 }, () => line(300)), 300, 120);

    expect(stroke?.strokes).toHaveLength(STROKE_LIMITS.lines);
    const total = (stroke?.strokes ?? []).reduce((sum, points) => sum + points.length, 0);
    expect(total).toBeLessThanOrEqual(STROKE_LIMITS.points);
    expect((stroke?.strokes ?? []).every((points) => points.length >= 2)).toBe(true);
  });
});
