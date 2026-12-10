import { z } from "zod";
import type { Point } from "../analysis/geometry.js";
import { type FetchFn, getJson, UpstreamError } from "../http.js";

/** OpenStreetMap's public geocoder: at most 1 request per second, clear User-Agent, cache results. */
export const NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org";

export interface Place {
  /** Short name, e.g. "Kamppi". */
  name: string;
  /** Full address, e.g. "Kamppi, Eteläinen suurpiiri, Helsinki, …". */
  displayName: string;
  point: Point;
}

export interface Geocoder {
  geocode(query: string): Promise<Place>;
}

export class GeocodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeocodeError";
  }
}

const ResultsSchema = z.array(
  z.object({
    lat: z.coerce.number(),
    lon: z.coerce.number(),
    name: z.string(),
    display_name: z.string(),
  }),
);

/** "60.1699, 24.9414" or "60.1699 24.9414": latitude first, as map apps copy them. */
const COORDINATES = /^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/;

/** A generous box around Finland, including Åland and Lapland. */
const FINLAND = { minLat: 59.3, maxLat: 70.2, minLon: 19.0, maxLon: 31.6 };

export interface NominatimOptions {
  fetchFn?: FetchFn;
  baseUrl?: string;
  timeoutMs?: number;
  minIntervalMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export function createNominatimGeocoder(options: NominatimOptions = {}): Geocoder {
  const baseUrl = options.baseUrl ?? NOMINATIM_BASE_URL;
  const minIntervalMs = options.minIntervalMs ?? 1000;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const cache = new Map<string, Promise<Place>>();

  // Requests run one after another, each at least minIntervalMs after the previous one started.
  let queue: Promise<unknown> = Promise.resolve();
  let lastStart = Number.NEGATIVE_INFINITY;
  const throttled = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(async () => {
      const wait = lastStart + minIntervalMs - now();
      if (wait > 0) await sleep(wait);
      lastStart = now();
      return task();
    });
    queue = run.catch(() => undefined);
    return run;
  };

  async function search(query: string): Promise<Place> {
    const url = new URL("/search", baseUrl);
    url.searchParams.set("q", query);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("countrycodes", "fi");
    url.searchParams.set("limit", "1");

    const body = await throttled(() => getJson("Nominatim", url, options));
    const parsed = ResultsSchema.safeParse(body);
    if (!parsed.success) {
      throw new UpstreamError("Nominatim", `unexpected response: ${z.prettifyError(parsed.error)}`);
    }
    const [best] = parsed.data;
    if (!best) throw new GeocodeError(`"${query}" was not found in Finland.`);
    return {
      name: best.name || query,
      displayName: best.display_name,
      point: [best.lon, best.lat],
    };
  }

  return {
    geocode(query) {
      const coordinates = parseCoordinates(query);
      if (coordinates) return coordinates;

      const key = query.trim().replace(/\s+/g, " ").toLowerCase();
      const cached = cache.get(key);
      if (cached) return cached;
      const pending = search(query.trim());
      cache.set(key, pending);
      // Don't keep failures: the next call may succeed.
      pending.catch(() => cache.delete(key));
      return pending;
    },
  };
}

function parseCoordinates(query: string): Promise<Place> | undefined {
  const match = COORDINATES.exec(query);
  if (!match) return undefined;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  const inFinland =
    lat >= FINLAND.minLat &&
    lat <= FINLAND.maxLat &&
    lon >= FINLAND.minLon &&
    lon <= FINLAND.maxLon;
  if (!inFinland) {
    return Promise.reject(
      new GeocodeError(
        `${lat}, ${lon} is outside Finland. Give latitude first, e.g. 60.17, 24.94.`,
      ),
    );
  }
  const label = `${lat}, ${lon}`;
  return Promise.resolve({ name: label, displayName: label, point: [lon, lat] });
}
