import { describe, expect, it } from "vitest";
import { buildTmsStations, type TmsStation } from "../../src/digitraffic/tms.js";
import data from "../fixtures/digitraffic/tms-data.json" with { type: "json" };
import constants from "../fixtures/digitraffic/tms-sensor-constants.json" with { type: "json" };
import stations from "../fixtures/digitraffic/tms-stations.json" with { type: "json" };

const RECORDED_AT = new Date("2026-12-09T12:15:00Z");

function build(date = RECORDED_AT): TmsStation[] {
  return buildTmsStations({ stations, data, constants }, date);
}

function station(id: number, date?: Date): TmsStation {
  const found = build(date).find((s) => s.id === id);
  if (!found) throw new Error(`station ${id} missing`);
  return found;
}

const MUNKKINIEMI = 23117; // road 1, direction 1 = towards Turku
const TUOMARILA = 20007; // road 1, seasonal free-flow speed (105 summer / 95 winter)
const SATERINMETSA = 20016; // measures direction 2 only

describe("buildTmsStations", () => {
  it("keeps only stations that are collecting data", () => {
    const result = build();
    expect(result).toHaveLength(42);
    expect(result.some((s) => s.id === 89)).toBe(false);
  });

  it("reads name, road number, position and road bearing", () => {
    const s = station(MUNKKINIEMI);
    expect(s.name).toBe("vt1_Munkkiniemi");
    expect(s.roadNumber).toBe(1);
    expect(s.lon).toBeCloseTo(24.87, 1);
    expect(s.lat).toBeCloseTo(60.2, 1);
    expect(s.direction1BearingDeg).toBe(280);
  });

  it("reads live speed, percent of free flow and free-flow speed per direction", () => {
    const { readings } = station(MUNKKINIEMI);
    expect(readings[1]).toEqual({
      speedKmh: 42,
      percentOfFreeFlow: 52,
      freeFlowKmh: 80,
      measuredAt: expect.any(String),
    });
    expect(readings[2]).toEqual({
      speedKmh: 43,
      percentOfFreeFlow: 71,
      freeFlowKmh: 60,
      measuredAt: "2026-12-09T12:13:08Z",
    });
  });

  it("picks the free-flow speed that is valid on the given date", () => {
    expect(station(TUOMARILA, new Date("2026-12-09T12:00:00Z")).readings[1].freeFlowKmh).toBe(95);
    expect(station(TUOMARILA, new Date("2026-07-01T12:00:00Z")).readings[1].freeFlowKmh).toBe(105);
    expect(station(TUOMARILA, new Date("2026-03-31T12:00:00Z")).readings[1].freeFlowKmh).toBe(95);
    expect(station(TUOMARILA, new Date("2026-04-01T12:00:00Z")).readings[1].freeFlowKmh).toBe(105);
  });

  it("uses the Finnish date for the season, not UTC", () => {
    // 31 March 23:30 UTC is already 1 April in Finland (UTC+3 in summer time)
    expect(station(TUOMARILA, new Date("2026-03-31T23:30:00Z")).readings[1].freeFlowKmh).toBe(105);
  });

  it("returns nulls for a direction without live data", () => {
    const { readings } = station(SATERINMETSA);
    expect(readings[1].speedKmh).toBeNull();
    expect(readings[1].percentOfFreeFlow).toBeNull();
    expect(readings[2].speedKmh).toBe(67);
    expect(readings[2].percentOfFreeFlow).toBe(70);
  });

  it("rejects a response with an unexpected shape", () => {
    expect(() => buildTmsStations({ stations: { foo: 1 }, data, constants }, RECORDED_AT)).toThrow(
      /Digitraffic/,
    );
  });
});
