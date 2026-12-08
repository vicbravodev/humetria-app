import { fitZoom, metersPerPixel, project, tilesAround } from "../../lib/tiles";

describe("project", () => {
  it("puts the view's center in the middle of the box", () => {
    expect(project({ latitude: 20.59, longitude: -100.39 }, { latitude: 20.59, longitude: -100.39 }, 16, { width: 360, height: 170 })).toEqual({ x: 180, y: 85 });
  });

  it("puts a point east and north of the center to the right and up", () => {
    const at = project({ latitude: 20.591, longitude: -100.389 }, { latitude: 20.59, longitude: -100.39 }, 16, { width: 360, height: 170 });
    expect(at.x).toBeGreaterThan(180);
    expect(at.y).toBeLessThan(85);
  });
});

describe("tilesAround", () => {
  it("covers the box with the tiles of the zoom, each placed where it falls", () => {
    const tiles = tilesAround({ latitude: 0, longitude: 0 }, 1, { width: 256, height: 256 });

    expect(tiles).toEqual([
      { key: "1/0/0", url: "https://tile.openstreetmap.org/1/0/0.png", left: -128, top: -128 },
      { key: "1/1/0", url: "https://tile.openstreetmap.org/1/1/0.png", left: 128, top: -128 },
      { key: "1/0/1", url: "https://tile.openstreetmap.org/1/0/1.png", left: -128, top: 128 },
      { key: "1/1/1", url: "https://tile.openstreetmap.org/1/1/1.png", left: 128, top: 128 },
    ]);
  });
});

describe("metersPerPixel", () => {
  it("is about 2.4 m at zoom 16 on the equator", () => {
    expect(metersPerPixel(0, 16)).toBeCloseTo(2.39, 2);
  });
});

describe("fitZoom", () => {
  it("is close for a zone of 80 m", () => {
    expect(fitZoom(20.59, 80, 170)).toBe(16);
  });

  it("opens up to fit a mark 2 km away", () => {
    expect(fitZoom(20.59, 2000, 170)).toBe(11);
  });
});
