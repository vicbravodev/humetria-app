export interface PadPoint {
  x: number;
  y: number;
}

/** The stroke as the server takes it (`Signatures\Data\Stroke`): lines of whole points in a 1000 × 400 box. */
export interface Stroke {
  w: 1000;
  h: 400;
  strokes: [number, number][][];
}

export const STROKE_LIMITS = { lines: 40, pointsPerLine: 500, points: 4000 } as const;

const WIDTH = 1000;
const HEIGHT = 400;

function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, Math.round(value)));
}

/** Keeps at most `max` points spread along the line, always its first and its last. */
function thin<T>(points: readonly T[], max: number): T[] {
  if (points.length <= max) return [...points];
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, index) => points[Math.round(index * step)]).filter((point): point is T => point !== undefined);
}

/** The lines drawn on a pad of `width` × `height`, in the server's box and within its limits; null when nothing was drawn. */
export function toStroke(lines: readonly (readonly PadPoint[])[], width: number, height: number): Stroke | null {
  if (width <= 0 || height <= 0) return null;
  const drawn = lines.filter((points) => points.length >= 2).slice(0, STROKE_LIMITS.lines);
  if (drawn.length === 0) return null;

  const share = Math.max(2, Math.floor(STROKE_LIMITS.points / drawn.length));
  const perLine = Math.min(STROKE_LIMITS.pointsPerLine, share);
  const strokes = drawn.map((points) =>
    thin(points, perLine).map(({ x, y }): [number, number] => [clamp((x / width) * WIDTH, WIDTH), clamp((y / height) * HEIGHT, HEIGHT)]),
  );
  return { w: WIDTH, h: HEIGHT, strokes };
}
