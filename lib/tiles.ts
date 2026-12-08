/**
 * The map under a mark on Android, from OpenStreetMap's tiles: Web Mercator, 256 px tiles. Google's map would need a key of
 * the company's account; these need none and name their source on the map («© OpenStreetMap»).
 */
import type { Coordinates } from "./geo";

export interface Box {
  width: number;
  height: number;
}

export interface Tile {
  key: string;
  url: string;
  left: number;
  top: number;
}

const SIZE = 256;
const EQUATOR = 156543.03392;

function world(point: Coordinates, zoom: number): { x: number; y: number } {
  const scale = SIZE * 2 ** zoom;
  const sin = Math.sin((point.latitude * Math.PI) / 180);
  return {
    x: ((point.longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

/** Where a point falls in the box whose middle is the view's center. */
export function project(point: Coordinates, center: Coordinates, zoom: number, box: Box): { x: number; y: number } {
  const at = world(point, zoom);
  const middle = world(center, zoom);
  return { x: Math.round((at.x - middle.x + box.width / 2) * 100) / 100, y: Math.round((at.y - middle.y + box.height / 2) * 100) / 100 };
}

/** The tiles that cover the box, each with its place in it. */
export function tilesAround(center: Coordinates, zoom: number, box: Box): Tile[] {
  const middle = world(center, zoom);
  const left = middle.x - box.width / 2;
  const top = middle.y - box.height / 2;
  const count = 2 ** zoom;
  const tiles: Tile[] = [];
  for (let ty = Math.floor(top / SIZE); ty <= Math.floor((top + box.height - 1) / SIZE); ty += 1) {
    for (let tx = Math.floor(left / SIZE); tx <= Math.floor((left + box.width - 1) / SIZE); tx += 1) {
      if (ty < 0 || ty >= count) continue;
      const wrapped = ((tx % count) + count) % count;
      const key = `${String(zoom)}/${String(wrapped)}/${String(ty)}`;
      tiles.push({ key, url: `https://tile.openstreetmap.org/${key}.png`, left: Math.round(tx * SIZE - left), top: Math.round(ty * SIZE - top) });
    }
  }
  return tiles;
}

export function metersPerPixel(latitude: number, zoom: number): number {
  return (EQUATOR * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;
}

/** The closest zoom (3 to 17) that fits a reach in meters around the middle, with room around it. */
export function fitZoom(latitude: number, reach: number, height: number): number {
  const span = Math.max(reach, 1) * 3.2;
  const zoom = Math.floor(Math.log2((EQUATOR * Math.cos((latitude * Math.PI) / 180) * height) / span));
  return Math.min(17, Math.max(3, zoom));
}
