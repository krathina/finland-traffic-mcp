import type { Point } from "../analysis/geometry.js";

/**
 * Decodes an encoded polyline (Google's format) into [lon, lat] points.
 * Valhalla uses 6 decimals of precision; Google and OSRM's default use 5.
 */
export function decodePolyline(encoded: string, precision = 6): Point[] {
  const factor = 10 ** precision;
  const points: Point[] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;

  // Each number is a zig-zag encoded delta, written in 5-bit chunks offset by 63.
  const next = (): number => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };

  while (index < encoded.length) {
    lat += next();
    lon += next();
    points.push([lon / factor, lat / factor]);
  }
  return points;
}
