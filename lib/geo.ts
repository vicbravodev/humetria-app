import type { Zone } from "./punch";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS = 6_371_000;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Meters along the ground between two points (haversine). */
export function metersBetween(a: Coordinates, b: Coordinates): number {
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The zone closest to where the person marked: how far from its center, rounded to the meter, and whether inside it. */
export function nearestZone(at: Coordinates, zones: readonly Zone[]): { zone: Zone; meters: number; inside: boolean } | null {
  let best: { zone: Zone; meters: number; inside: boolean } | null = null;
  for (const zone of zones) {
    const meters = metersBetween(at, zone);
    if (best === null || meters < best.meters) best = { zone, meters: Math.round(meters), inside: meters <= zone.radius };
  }
  return best;
}

/** Where a point lies from an origin, in meters east and north: enough for a small drawing of the zone. */
export function offsetMeters(origin: Coordinates, point: Coordinates): { east: number; north: number } {
  const north = radians(point.latitude - origin.latitude) * EARTH_RADIUS;
  const east = radians(point.longitude - origin.longitude) * EARTH_RADIUS * Math.cos(radians(origin.latitude));
  return { east, north };
}

/** «18 m», «1.5 km», «576 km». */
export function distanceLabel(meters: number): string {
  if (meters < 1_000) return `${String(Math.round(meters))} m`;
  const km = meters / 1_000;
  return `${km < 10 ? km.toFixed(1) : String(Math.round(km))} km`;
}

/**
 * A mark far from the zone does not fit on the small map: the circle would shrink to a dot. Past a kilometer, or eight
 * radii in a larger zone, the screen says the distance instead of an empty map.
 */
export function drawable(near: { zone: Zone; meters: number }): boolean {
  return near.meters <= Math.max(1_000, near.zone.radius * 8);
}
