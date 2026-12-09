import { describe, expect, it } from "vitest";
import { stationsAlongRoute } from "../../src/analysis/along-route.js";
import type { Line } from "../../src/analysis/geometry.js";
import { buildTmsStations, type TmsStation } from "../../src/digitraffic/tms.js";
import data from "../fixtures/digitraffic/tms-data.json" with { type: "json" };
import constants from "../fixtures/digitraffic/tms-sensor-constants.json" with { type: "json" };
import stations from "../fixtures/digitraffic/tms-stations.json" with { type: "json" };
import routes from "../fixtures/routes/espoo-helsinki-routes.json" with { type: "json" };

const tms = buildTmsStations({ stations, data, constants }, new Date("2026-12-09T12:15:00Z"));

function route(id: "A" | "B"): Line {
  const feature = routes.features.find((f) => f.properties.id === id);
  if (!feature) throw new Error(`route ${id} missing`);
  return feature.geometry.coordinates as unknown as Line;
}

const names = (list: { station: TmsStation }[]) => list.map((s) => s.station.name);

// Espoo centre → Helsinki centre, recorded 2026-12-09 (Valhalla, OpenStreetMap data)
describe("stationsAlongRoute on Espoo → Helsinki", () => {
  it("lists the stations in driving order", () => {
    const along = stationsAlongRoute(tms, route("B"));
    const distances = along.map((s) => s.alongM);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(names(along)[0]).toBe("vt1_Espoo_Tuomarila");
    expect(names(along).at(-1)).toBe("vt1_Munkkiniemi");
  });

  it("uses direction 2 on Turunväylä, which is the direction towards Helsinki", () => {
    const along = stationsAlongRoute(tms, route("B"));
    const roadOne = along.filter((s) => s.station.roadNumber === 1);
    expect(roadOne.length).toBeGreaterThanOrEqual(10);
    expect(roadOne.every((s) => s.direction === 2)).toBe(true);
  });

  it("reads Munkkiniemi as 71 % of free flow towards Helsinki, not the 52 % outbound", () => {
    const munkkiniemi = stationsAlongRoute(tms, route("B")).find(
      (s) => s.station.name === "vt1_Munkkiniemi",
    );
    expect(munkkiniemi?.reading.percentOfFreeFlow).toBe(71);
  });

  it("follows the alternative over Kehä I and Länsiväylä", () => {
    const along = names(stationsAlongRoute(tms, route("A")));
    expect(along).toContain("st101_Espoo_Keilaniemi");
    expect(along).toContain("kt51_Hanasaari");
    expect(along).not.toContain("vt1_Munkkiniemi");
  });
});

describe("stationsAlongRoute filters", () => {
  const line: Line = [
    [24.9, 60.17],
    [24.92, 60.17],
  ]; // heading east

  function stationAt(lon: number, lat: number, bearing: number | null): TmsStation {
    const reading = { speedKmh: 50, percentOfFreeFlow: 90, freeFlowKmh: 60, measuredAt: null };
    return {
      id: 1,
      name: "test",
      roadNumber: null,
      lon,
      lat,
      direction1BearingDeg: bearing,
      readings: { 1: reading, 2: { ...reading, percentOfFreeFlow: 40 } },
    };
  }

  it("ignores a station on a road that crosses the route", () => {
    expect(stationsAlongRoute([stationAt(24.91, 60.17, 0)], line)).toEqual([]);
  });

  it("ignores a station too far from the route", () => {
    expect(stationsAlongRoute([stationAt(24.91, 60.172, 90)], line)).toEqual([]); // ~220 m away
  });

  it("ignores a station without a known road bearing", () => {
    expect(stationsAlongRoute([stationAt(24.91, 60.17, null)], line)).toEqual([]);
  });

  it("returns the reading for the direction being driven", () => {
    const [hit] = stationsAlongRoute([stationAt(24.91, 60.17, 270)], line);
    expect(hit?.direction).toBe(2);
    expect(hit?.reading.percentOfFreeFlow).toBe(40);
  });
});
