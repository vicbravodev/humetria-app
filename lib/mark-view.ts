import { type Coordinates, metersBetween } from "./geo";
import type { Zone } from "./punch";

export interface MarkView {
  /** The middle of the map. */
  center: Coordinates;
  /** Meters from the middle that must fit. */
  reach: number;
  /** Outside the zone: a line from where the mark was taken to the zone, as a trip. */
  route: boolean;
}

/** What the map under a mark frames: the mark alone, the zone with the mark in it, or both ends of the way to the zone. */
export function markView(at: Coordinates, zone: Zone | null): MarkView {
  if (zone === null) return { center: { latitude: at.latitude, longitude: at.longitude }, reach: 120, route: false };
  const meters = metersBetween(at, zone);
  if (meters <= zone.radius) return { center: { latitude: zone.latitude, longitude: zone.longitude }, reach: zone.radius, route: false };
  return {
    center: { latitude: (at.latitude + zone.latitude) / 2, longitude: (at.longitude + zone.longitude) / 2 },
    reach: meters / 2 + zone.radius,
    route: true,
  };
}
