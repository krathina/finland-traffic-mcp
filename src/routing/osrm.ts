import { z } from "zod";
import type { Point } from "../analysis/geometry.js";
import { type FetchFn, getJson, UpstreamError } from "../http.js";
import { appendRoad, type RoadSection, type Route, type Router } from "./router.js";

/** The OSRM demo server: free, fair use, no key. Often returns only one route. */
export const OSRM_BASE_URL = "https://router.project-osrm.org";

const RouteSchema = z.object({
  distance: z.number(),
  duration: z.number(),
  geometry: z.object({ coordinates: z.array(z.tuple([z.number(), z.number()])) }),
  legs: z.array(
    z.object({
      steps: z.array(
        z.object({ name: z.string(), ref: z.string().optional(), distance: z.number() }),
      ),
    }),
  ),
});

const ResponseSchema = z.object({
  code: z.string(),
  message: z.string().optional(),
  routes: z.array(RouteSchema).optional(),
});

export interface OsrmOptions {
  fetchFn?: FetchFn;
  baseUrl?: string;
  timeoutMs?: number;
}

export function createOsrmRouter(options: OsrmOptions = {}): Router {
  const baseUrl = options.baseUrl ?? OSRM_BASE_URL;

  return {
    name: "OSRM",
    async routes(from, to) {
      const url = new URL(`/route/v1/driving/${coord(from)};${coord(to)}`, baseUrl);
      url.searchParams.set("alternatives", "true");
      url.searchParams.set("geometries", "geojson");
      url.searchParams.set("overview", "full");
      url.searchParams.set("steps", "true");

      const body = await getJson("OSRM", url, options);
      const parsed = ResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new UpstreamError("OSRM", `unexpected response: ${z.prettifyError(parsed.error)}`);
      }
      const { code, message, routes } = parsed.data;
      if (code !== "Ok") {
        throw new UpstreamError("OSRM", `${code}${message ? ` (${message})` : ""}`);
      }
      return (routes ?? []).map(toRoute);
    },
  };
}

function coord([lon, lat]: Point): string {
  return `${lon},${lat}`;
}

function toRoute(route: z.infer<typeof RouteSchema>): Route {
  const roads: RoadSection[] = [];
  for (const leg of route.legs) {
    for (const step of leg.steps) {
      if (!step.name) continue;
      // OSRM lists several numbers as "1;E18"; the first is the national road number.
      const ref = step.ref?.split(";")[0]?.trim() || null;
      appendRoad(roads, { name: step.name, ref, lengthM: step.distance });
    }
  }
  return {
    source: "osrm",
    line: route.geometry.coordinates,
    lengthM: route.distance,
    durationS: route.duration,
    roads,
  };
}
