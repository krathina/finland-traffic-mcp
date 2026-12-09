import { z } from "zod";
import type { DigitrafficClient } from "./client.js";
import { DigitrafficError } from "./client.js";

/** Traffic measurement station (TMS, "LAM" in Finnish) data from the Digitraffic Road API. */

export type Direction = 1 | 2;

export interface TmsReading {
  /** 5-minute rolling average speed. */
  speedKmh: number | null;
  /** The same speed as a percentage of the free-flow speed: the congestion signal. */
  percentOfFreeFlow: number | null;
  /** Free-flow speed for this direction, valid on the requested date (it changes by season). */
  freeFlowKmh: number | null;
  measuredAt: string | null;
}

export interface TmsStation {
  id: number;
  /** Digitraffic's station name, e.g. "vt1_Munkkiniemi". */
  name: string;
  /** Road number parsed from the name prefix (vt1 → 1), if present. */
  roadNumber: number | null;
  lon: number;
  lat: number;
  /** Compass bearing of direction 1; direction 2 is the opposite way. */
  direction1BearingDeg: number | null;
  readings: Record<Direction, TmsReading>;
}

const StationsSchema = z.object({
  features: z.array(
    z.object({
      id: z.number(),
      geometry: z.object({ coordinates: z.array(z.number()).min(2) }),
      properties: z.object({ name: z.string(), collectionStatus: z.string() }),
    }),
  ),
});

const DataSchema = z.object({
  stations: z.array(
    z.object({
      id: z.number(),
      sensorValues: z.array(
        z.object({ name: z.string(), value: z.number(), measuredTime: z.string().optional() }),
      ),
    }),
  ),
});

const ConstantsSchema = z.object({
  stations: z.array(
    z.object({
      id: z.number(),
      sensorConstantValues: z.array(
        z.object({
          name: z.string(),
          value: z.number(),
          validFrom: z.string(), // "MM-DD"
          validTo: z.string(), // "MM-DD", may wrap over the new year
        }),
      ),
    }),
  ),
});

type Constant = z.infer<typeof ConstantsSchema>["stations"][number]["sensorConstantValues"][number];

export interface RawTmsResponses {
  stations: unknown;
  data: unknown;
  constants: unknown;
}

export const TMS_PATHS = {
  stations: "/api/tms/v1/stations",
  data: "/api/tms/v1/stations/data",
  constants: "/api/tms/v1/stations/sensor-constants",
} as const;

export async function loadTmsStations(
  client: DigitrafficClient,
  date: Date = new Date(),
): Promise<TmsStation[]> {
  const [stations, data, constants] = await Promise.all([
    client.getJson(TMS_PATHS.stations),
    client.getJson(TMS_PATHS.data),
    client.getJson(TMS_PATHS.constants),
  ]);
  return buildTmsStations({ stations, data, constants }, date);
}

/** Joins the three TMS responses into one list of active stations with readings per direction. */
export function buildTmsStations(raw: RawTmsResponses, date: Date): TmsStation[] {
  const stations = parse(StationsSchema, raw.stations, TMS_PATHS.stations);
  const data = parse(DataSchema, raw.data, TMS_PATHS.data);
  const constants = parse(ConstantsSchema, raw.constants, TMS_PATHS.constants);

  const sensorsById = new Map(data.stations.map((s) => [s.id, s.sensorValues]));
  const constantsById = new Map(constants.stations.map((s) => [s.id, s.sensorConstantValues]));
  const today = finnishMonthDay(date);

  return stations.features
    .filter((f) => f.properties.collectionStatus === "GATHERING")
    .map((f) => {
      const sensors = new Map((sensorsById.get(f.id) ?? []).map((v) => [v.name, v]));
      const stationConstants = constantsById.get(f.id) ?? [];
      const reading = (dir: Direction): TmsReading => {
        const speed = sensors.get(`KESKINOPEUS_5MIN_LIUKUVA_SUUNTA${dir}`);
        const percent = sensors.get(`KESKINOPEUS_5MIN_LIUKUVA_SUUNTA${dir}_VVAPAAS${dir}`);
        return {
          speedKmh: speed?.value ?? null,
          percentOfFreeFlow: percent?.value ?? null,
          freeFlowKmh: constantOn(stationConstants, `VVAPAAS${dir}`, today),
          measuredAt: speed?.measuredTime ?? null,
        };
      };
      const [lon = Number.NaN, lat = Number.NaN] = f.geometry.coordinates;
      return {
        id: f.id,
        name: f.properties.name,
        roadNumber: roadNumberFromName(f.properties.name),
        lon,
        lat,
        direction1BearingDeg: constantOn(stationConstants, "Tien_suunta", today),
        readings: { 1: reading(1), 2: reading(2) },
      };
    });
}

function parse<T>(schema: z.ZodType<T>, value: unknown, path: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new DigitrafficError(
      `Digitraffic response from ${path} has an unexpected shape: ${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

/** Road number from a station name such as "vt1_…", "kt51_…", "st101_…" or "mt1234_…". */
function roadNumberFromName(name: string): number | null {
  const match = /^(?:vt|kt|st|mt)(\d+)_/i.exec(name);
  return match?.[1] ? Number(match[1]) : null;
}

/** The value of a named constant whose "MM-DD" validity range includes the given day. */
function constantOn(constants: Constant[], name: string, monthDay: string): number | null {
  const valid = constants.find((c) => {
    if (c.name !== name) return false;
    return c.validFrom <= c.validTo
      ? monthDay >= c.validFrom && monthDay <= c.validTo
      : monthDay >= c.validFrom || monthDay <= c.validTo; // range wraps over the new year
  });
  return valid?.value ?? null;
}

/** "MM-DD" of the given instant in Finnish local time. */
function finnishMonthDay(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Helsinki",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("month")}-${part("day")}`;
}
