import { describe, expect, it } from "vitest";
import type { Point } from "../../src/analysis/geometry.js";
import { UpstreamError } from "../../src/http.js";
import { mainRoads, type Route, type Router, withFallback } from "../../src/routing/router.js";

const FROM: Point = [24.6559, 60.2052];
const TO: Point = [24.9414, 60.1699];

function route(source: Route["source"]): Route {
  return { source, line: [FROM, TO], lengthM: 1000, durationS: 60, roads: [] };
}

function stubRouter(name: string, result: Route[] | Error): Router & { calls: number } {
  const stub = {
    name,
    calls: 0,
    async routes() {
      stub.calls++;
      if (result instanceof Error) throw result;
      return result;
    },
  };
  return stub;
}

describe("withFallback", () => {
  it("uses the primary router when it answers", async () => {
    const primary = stubRouter("valhalla", [route("valhalla")]);
    const fallback = stubRouter("osrm", [route("osrm")]);

    const found = await withFallback(primary, fallback).routes(FROM, TO);
    expect(found.map((r) => r.source)).toEqual(["valhalla"]);
    expect(fallback.calls).toBe(0);
  });

  it("falls back when the primary router fails or finds nothing", async () => {
    for (const primaryResult of [new UpstreamError("Valhalla", "timed out"), []]) {
      const fallback = stubRouter("osrm", [route("osrm")]);
      const found = await withFallback(stubRouter("valhalla", primaryResult), fallback).routes(
        FROM,
        TO,
      );
      expect(found.map((r) => r.source)).toEqual(["osrm"]);
    }
  });

  it("names both failures when neither router answers", async () => {
    const router = withFallback(
      stubRouter("valhalla", new UpstreamError("Valhalla", "timed out")),
      stubRouter("osrm", new UpstreamError("OSRM", "HTTP 503")),
    );

    const error = await router.routes(FROM, TO).catch((e: unknown) => e);
    expect(String(error)).toMatch(/timed out/);
    expect(String(error)).toMatch(/HTTP 503/);
  });
});

describe("mainRoads", () => {
  const base = route("valhalla");

  it("keeps roads that cover at least a tenth of the route, in driving order", () => {
    const r: Route = {
      ...base,
      lengthM: 10_000,
      roads: [
        { name: "Kirkkojärventie", ref: null, lengthM: 900 },
        { name: "Turunväylä", ref: "1", lengthM: 5_000 },
        { name: "Pikkutie", ref: null, lengthM: 300 },
        { name: "Mannerheimintie", ref: null, lengthM: 2_000 },
      ],
    };
    expect(mainRoads(r)).toEqual(["Turunväylä", "Mannerheimintie"]);
  });

  it("adds up a road that appears in several pieces", () => {
    const r: Route = {
      ...base,
      lengthM: 10_000,
      roads: [
        { name: "Pohjoinen Rautatiekatu", ref: null, lengthM: 600 },
        { name: "Antinkatu", ref: null, lengthM: 100 },
        { name: "Pohjoinen Rautatiekatu", ref: null, lengthM: 600 },
      ],
    };
    expect(mainRoads(r)).toEqual(["Pohjoinen Rautatiekatu"]);
  });

  it("names the longest road when no road reaches a tenth", () => {
    const r: Route = {
      ...base,
      lengthM: 10_000,
      roads: [
        { name: "A", ref: null, lengthM: 500 },
        { name: "B", ref: null, lengthM: 800 },
      ],
    };
    expect(mainRoads(r)).toEqual(["B"]);
  });
});
