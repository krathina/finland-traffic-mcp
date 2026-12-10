import { z } from "zod";
import type { Point } from "../analysis/geometry.js";
import { type FetchFn, getJson, UpstreamError } from "../http.js";
import { decodePolyline } from "./polyline.js";
import { appendRoad, type RoadSection, type Route, type Router } from "./router.js";

/** The FOSSGIS public server: free, fair use, no key. */
export const VALHALLA_BASE_URL = "https://valhalla1.openstreetmap.de";

const ManeuverSchema = z.object({
  length: z.number(),
  street_names: z.array(z.string()).optional(),
});

const TripSchema = z.object({
  summary: z.object({ length: z.number(), time: z.number() }),
  legs: z.array(z.object({ shape: z.string(), maneuvers: z.array(ManeuverSchema) })).min(1),
});

const ResponseSchema = z.object({
  trip: TripSchema,
  alternates: z.array(z.object({ trip: TripSchema })).optional(),
});

/** Road numbers in street_names: "1", "51", "E 12". Everything else is a name. */
const ROAD_NUMBER = /^(?:E ?)?\d+$/;

export interface ValhallaOptions {
  fetchFn?: FetchFn;
  baseUrl?: string;
  timeoutMs?: number;
  /** How many alternatives to ask for besides the best route. */
  alternates?: number;
}

export function createValhallaRouter(options: ValhallaOptions = {}): Router {
  const baseUrl = options.baseUrl ?? VALHALLA_BASE_URL;
  const alternates = options.alternates ?? 2;

  return {
    name: "Valhalla",
    async routes(from, to) {
      const request = {
        locations: [toLocation(from), toLocation(to)],
        costing: "auto",
        alternates,
        units: "kilometers",
        directions_type: "maneuvers",
      };
      const url = new URL("/route", baseUrl);
      url.searchParams.set("json", JSON.stringify(request));

      const body = await getJson("Valhalla", url, options);
      const parsed = ResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new UpstreamError(
          "Valhalla",
          `unexpected response: ${z.prettifyError(parsed.error)}`,
        );
      }
      const trips = [parsed.data.trip, ...(parsed.data.alternates ?? []).map((a) => a.trip)];
      return trips.map(toRoute);
    },
  };
}

function toLocation([lon, lat]: Point) {
  return { lat, lon };
}

function toRoute(trip: z.infer<typeof TripSchema>): Route {
  const line: Point[] = [];
  const roads: RoadSection[] = [];
  for (const leg of trip.legs) {
    // Legs share their joining point; keep it once.
    const points = decodePolyline(leg.shape, 6);
    line.push(...(line.length > 0 ? points.slice(1) : points));
    for (const m of leg.maneuvers) {
      const names = m.street_names ?? [];
      const name = names.find((n) => !ROAD_NUMBER.test(n));
      if (!name) continue;
      const ref = names.find((n) => ROAD_NUMBER.test(n)) ?? null;
      appendRoad(roads, { name, ref, lengthM: m.length * 1000 });
    }
  }
  return {
    source: "valhalla",
    line,
    lengthM: trip.summary.length * 1000,
    durationS: trip.summary.time,
    roads,
  };
}
