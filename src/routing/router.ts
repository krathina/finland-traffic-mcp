import type { Line, Point } from "../analysis/geometry.js";

/** A stretch of a route on one named road. */
export interface RoadSection {
  name: string;
  /** Road number, e.g. "1" for Turunväylä, when the router gives one. */
  ref: string | null;
  lengthM: number;
}

export interface Route {
  source: "valhalla" | "osrm";
  line: Line;
  lengthM: number;
  /** The router's own estimate, without live traffic. */
  durationS: number;
  /** Named roads in driving order; unnamed ramps are left out. */
  roads: RoadSection[];
}

export interface Router {
  readonly name: string;
  /** Driving routes from one point to another, best first. */
  routes(from: Point, to: Point): Promise<Route[]>;
}

/** Tries the primary router; if it fails or finds nothing, asks the fallback. */
export function withFallback(primary: Router, fallback: Router): Router {
  return {
    name: `${primary.name} (fallback ${fallback.name})`,
    async routes(from, to) {
      let primaryProblem: string;
      try {
        const found = await primary.routes(from, to);
        if (found.length > 0) return found;
        primaryProblem = `${primary.name}: no route found`;
      } catch (error) {
        primaryProblem = error instanceof Error ? error.message : String(error);
      }
      try {
        return await fallback.routes(from, to);
      } catch (error) {
        const fallbackProblem = error instanceof Error ? error.message : String(error);
        throw new Error(`No router could answer. ${primaryProblem}; ${fallbackProblem}`);
      }
    },
  };
}

/**
 * The roads that describe a route, e.g. ["Turunväylä", "Kehä I", "Länsiväylä"]:
 * each road covering at least `minShare` of the route, in driving order.
 */
export function mainRoads(route: Route, minShare = 0.1): string[] {
  const totals = new Map<string, number>();
  for (const road of route.roads) {
    totals.set(road.name, (totals.get(road.name) ?? 0) + road.lengthM);
  }
  const main = [...totals].filter(([, m]) => m >= route.lengthM * minShare).map(([name]) => name);
  if (main.length > 0 || totals.size === 0) return main;
  const longest = [...totals].reduce((a, b) => (b[1] > a[1] ? b : a));
  return [longest[0]];
}

/** Adds a section, merging it into the previous one when the road is the same. */
export function appendRoad(roads: RoadSection[], section: RoadSection): void {
  const last = roads.at(-1);
  if (last && last.name === section.name) {
    last.lengthM += section.lengthM;
    last.ref ??= section.ref;
  } else {
    roads.push({ ...section });
  }
}
