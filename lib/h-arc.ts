/*
 * The h of Humetría's symbol (the stem and the arch of Hoy, `lib/arc.ts`) as dots. SwiftUI in a widget or a Live Activity
 * has no paths, only shapes: circles close enough together read as the same round stroke. Coordinates are 0 to 1 of a box
 * 64 wide and 61 tall (the viewBox of Hoy's arc, from y 2), flattened as x, y, x, y…
 */

const WIDTH = 64;
const HEIGHT = 61;
const TOP = 2;
const STROKE = 7;
const STEP = STROKE * 0.45;

type Point = [number, number];

function cubic(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const x = u ** 3 * p0[0] + 3 * u ** 2 * t * p1[0] + 3 * u * t ** 2 * p2[0] + t ** 3 * p3[0];
  const y = u ** 3 * p0[1] + 3 * u ** 2 * t * p1[1] + 3 * u * t ** 2 * p2[1] + t ** 3 * p3[1];
  return [x, y];
}

function line(from: Point, to: Point, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  });
}

/** Evenly spaced points along a dense polyline, `step` apart. */
function evenly(polyline: Point[], step: number): Point[] {
  const lengths = [0];
  for (let index = 1; index < polyline.length; index += 1) {
    const a = polyline[index - 1] ?? [0, 0];
    const b = polyline[index] ?? a;
    lengths.push((lengths.at(-1) ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lengths.at(-1) ?? 0;
  const count = Math.max(1, Math.round(total / step));
  const out: Point[] = [];
  let segment = 1;
  for (let index = 0; index <= count; index += 1) {
    const target = (total * index) / count;
    while (segment < lengths.length - 1 && (lengths[segment] ?? 0) < target) segment += 1;
    const start = lengths[segment - 1] ?? 0;
    const end = lengths[segment] ?? start;
    const a = polyline[segment - 1] ?? [0, 0];
    const b = polyline[segment] ?? a;
    const t = end === start ? 0 : (target - start) / (end - start);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

function flat(points: Point[]): number[] {
  return points.flatMap(([x, y]) => [Math.round((x / WIDTH) * 1000) / 1000, Math.round(((y - TOP) / HEIGHT) * 1000) / 1000]);
}

const archLine: Point[] = [
  ...line([12, 58], [12, 36], 40),
  ...Array.from({ length: 121 }, (_, index) => cubic([12, 36], [12, 17], [52, 17], [52, 36], index / 120)),
  ...line([52, 36], [52, 58], 40),
];

export const H_ARC = {
  /** The arch, from the left foot to the right: the hours fill it in this order. */
  arch: flat(evenly(archLine, STEP)),
  /** The stem above the left foot: always the track's color. */
  stem: flat(evenly(line([12, 6], [12, 36], 40), STEP)),
  /** The dot's diameter, as a share of the box's width. */
  dot: STROKE / WIDTH,
  /** The box's height for a width of 1. */
  ratio: HEIGHT / WIDTH,
};
