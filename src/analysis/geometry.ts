import type { Direction } from "../digitraffic/tms.js";

/** A point as [longitude, latitude], the GeoJSON order. */
export type Point = readonly [number, number];
/** A route line: points in driving order. */
export type Line = readonly Point[];

const EARTH_RADIUS_M = 6_371_008.8;
const RAD = Math.PI / 180;

/**
 * Projects to local metres around a reference latitude (equirectangular).
 * Accurate to well under 1 % over the few hundred metres each calculation spans.
 */
function toMetres([lon, lat]: Point, refLat: number): [number, number] {
  return [lon * RAD * EARTH_RADIUS_M * Math.cos(refLat * RAD), lat * RAD * EARTH_RADIUS_M];
}

export function distanceM(a: Point, b: Point): number {
  const refLat = (a[1] + b[1]) / 2;
  const [ax, ay] = toMetres(a, refLat);
  const [bx, by] = toMetres(b, refLat);
  return Math.hypot(bx - ax, by - ay);
}

/** Compass bearing from a to b: 0 = north, 90 = east. */
export function bearingDeg(a: Point, b: Point): number {
  const refLat = (a[1] + b[1]) / 2;
  const [ax, ay] = toMetres(a, refLat);
  const [bx, by] = toMetres(b, refLat);
  return (Math.atan2(bx - ax, by - ay) / RAD + 360) % 360;
}

export function lineLengthM(line: Line): number {
  let total = 0;
  for (let i = 1; i < line.length; i++) total += distanceM(line[i - 1] as Point, line[i] as Point);
  return total;
}

/** Smallest angle between two bearings, 0–180. */
export function angleDiffDeg(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

export interface Snap {
  /** Distance from the point to the line. */
  offsetM: number;
  /** Distance along the line to the closest spot. */
  alongM: number;
  /** Bearing of the line at the closest spot. */
  bearingDeg: number;
}

/** Finds the spot on the line closest to the point. */
export function snapToLine(point: Point, line: Line): Snap {
  let best: Snap = { offsetM: Number.POSITIVE_INFINITY, alongM: 0, bearingDeg: 0 };
  let along = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1] as Point;
    const b = line[i] as Point;
    const refLat = a[1];
    const [ax, ay] = toMetres(a, refLat);
    const [bx, by] = toMetres(b, refLat);
    const [px, py] = toMetres(point, refLat);
    const dx = bx - ax;
    const dy = by - ay;
    const segment = Math.hypot(dx, dy);
    const t =
      segment === 0
        ? 0
        : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / segment ** 2));
    const offset = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (offset < best.offsetM && segment > 0) {
      best = { offsetM: offset, alongM: along + t * segment, bearingDeg: bearingDeg(a, b) };
    }
    along += segment;
  }
  return best;
}

/**
 * Which of a station's two directions a route travels in, given the bearing of the station's
 * direction 1 and the route's bearing at the station. Null when the station's road is not
 * roughly parallel to the route (for example a road crossing over it on a bridge).
 */
export function travelDirection(
  direction1BearingDeg: number,
  routeBearingDeg: number,
  maxAngleDeg = 45,
): Direction | null {
  const diff = angleDiffDeg(direction1BearingDeg, routeBearingDeg);
  if (diff <= maxAngleDeg) return 1;
  if (diff >= 180 - maxAngleDeg) return 2;
  return null;
}
