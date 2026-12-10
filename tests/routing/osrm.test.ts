import { describe, expect, it } from "vitest";
import type { Point } from "../../src/analysis/geometry.js";
import { UpstreamError } from "../../src/http.js";
import { createOsrmRouter } from "../../src/routing/osrm.js";
import { mainRoads } from "../../src/routing/router.js";
import osrm from "../fixtures/routing/osrm-espoo-helsinki.json" with { type: "json" };
import { fetchReturning } from "../helpers.js";

const ESPOON_KESKUS: Point = [24.6559, 60.2052];
const HELSINKI_CENTRE: Point = [24.9414, 60.1699];

describe("OSRM router", () => {
  it("asks for alternatives, full GeoJSON geometry and steps", async () => {
    const fetchFn = fetchReturning(osrm);
    await createOsrmRouter({ fetchFn }).routes(ESPOON_KESKUS, HELSINKI_CENTRE);

    const url = new URL(String(fetchFn.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe(
      "https://router.project-osrm.org/route/v1/driving/24.6559,60.2052;24.9414,60.1699",
    );
    expect(url.searchParams.get("alternatives")).toBe("true");
    expect(url.searchParams.get("geometries")).toBe("geojson");
    expect(url.searchParams.get("overview")).toBe("full");
    expect(url.searchParams.get("steps")).toBe("true");
  });

  it("returns the route with its line, length, time and roads", async () => {
    const [route, ...rest] = await createOsrmRouter({ fetchFn: fetchReturning(osrm) }).routes(
      ESPOON_KESKUS,
      HELSINKI_CENTRE,
    );

    expect(rest).toHaveLength(0);
    expect(route?.source).toBe("osrm");
    expect(route?.lengthM).toBeCloseTo(18_668.3, 1);
    expect(route?.durationS).toBeCloseTo(1452.6, 1);
    expect(route?.line[0]).toEqual([24.65589, 60.205213]);
    expect(route && mainRoads(route)).toEqual(["Turunväylä", "Mannerheimintie"]);
    expect(route?.roads.find((r) => r.name === "Turunväylä")?.ref).toBe("1");
  });

  it("treats a code other than Ok as an error", async () => {
    const router = createOsrmRouter({
      fetchFn: fetchReturning({ code: "NoRoute", message: "Impossible route" }),
    });

    const error = await router.routes(ESPOON_KESKUS, HELSINKI_CENTRE).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).message).toMatch(/OSRM.*NoRoute/);
  });
});
