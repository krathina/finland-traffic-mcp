import type { Direction, TmsReading, TmsStation } from "../digitraffic/tms.js";
import { type Line, snapToLine, travelDirection } from "./geometry.js";

export interface StationOnRoute {
  station: TmsStation;
  /** Distance from the start of the route. */
  alongM: number;
  /** Distance from the station to the route line. */
  offsetM: number;
  /** The station direction that matches the driving direction. */
  direction: Direction;
  /** The live reading for that direction. */
  reading: TmsReading;
}

export interface AlongRouteOptions {
  /** Stations further than this from the route line are ignored. */
  maxOffsetM?: number;
  /** How far the station's road may deviate from the route's heading and still count as the same road. */
  maxAngleDeg?: number;
}

/** The stations a route passes, in driving order, each with the reading for the driving direction. */
export function stationsAlongRoute(
  stations: readonly TmsStation[],
  line: Line,
  { maxOffsetM = 80, maxAngleDeg = 45 }: AlongRouteOptions = {},
): StationOnRoute[] {
  const box = boundingBox(line, maxOffsetM);
  const result: StationOnRoute[] = [];

  for (const station of stations) {
    if (station.direction1BearingDeg === null) continue; // direction unknown
    if (!inBox(station, box)) continue; // cheap pre-filter before the per-segment search

    const snap = snapToLine([station.lon, station.lat], line);
    if (snap.offsetM > maxOffsetM) continue;

    const direction = travelDirection(station.direction1BearingDeg, snap.bearingDeg, maxAngleDeg);
    if (direction === null) continue; // the station's road crosses the route

    result.push({
      station,
      alongM: snap.alongM,
      offsetM: snap.offsetM,
      direction,
      reading: station.readings[direction],
    });
  }

  return result.sort((a, b) => a.alongM - b.alongM);
}

interface Box {
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

function boundingBox(line: Line, marginM: number): Box {
  const lons = line.map((p) => p[0]);
  const lats = line.map((p) => p[1]);
  const latMargin = marginM / 111_000;
  const maxLat = Math.max(...lats);
  const lonMargin = marginM / (111_000 * Math.cos((maxLat * Math.PI) / 180));
  return {
    minLon: Math.min(...lons) - lonMargin,
    maxLon: Math.max(...lons) + lonMargin,
    minLat: Math.min(...lats) - latMargin,
    maxLat: maxLat + latMargin,
  };
}

function inBox(station: TmsStation, box: Box): boolean {
  return (
    station.lon >= box.minLon &&
    station.lon <= box.maxLon &&
    station.lat >= box.minLat &&
    station.lat <= box.maxLat
  );
}
