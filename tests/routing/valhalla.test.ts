import { describe, expect, it } from "vitest";
import { lineLengthM, type Point } from "../../src/analysis/geometry.js";
import { UpstreamError } from "../../src/http.js";
import { mainRoads } from "../../src/routing/router.js";
import { createValhallaRouter } from "../../src/routing/valhalla.js";
import routes from "../fixtures/routes/espoo-helsinki-routes.json" with { type: "json" };
import valhalla from "../fixtures/routing/valhalla-espoo-helsinki.json" with { type: "json" };
import { fetchReturning } from "../helpers.js";

const ESPOON_KESKUS: Point = [24.6559, 60.2052];
const HELSINKI_CENTRE: Point = [24.9414, 60.1699];

describe("Valhalla router", () => {
  it("asks for alternatives with the points in lat/lon order", async () => {
    const fetchFn = fetchReturning(valhalla);
    await createValhallaRouter({ fetchFn }).routes(ESPOON_KESKUS, HELSINKI_CENTRE);

    const url = new URL(String(fetchFn.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe("https://valhalla1.openstreetmap.de/route");
    const request = JSON.parse(url.searchParams.get("json") ?? "{}");
    expect(request.costing).toBe("auto");
    expect(request.alternates).toBeGreaterThanOrEqual(1);
    expect(request.locations).toEqual([
      { lat: 60.2052, lon: 24.6559 },
      { lat: 60.1699, lon: 24.9414 },
    ]);
    const headers = new Headers(fetchFn.mock.calls[0]?.[1]?.headers);
    expect(headers.get("User-Agent")).toMatch(/^finland-traffic-mcp\//);
  });

  it("returns the main route and the alternative", async () => {
    const found = await createValhallaRouter({ fetchFn: fetchReturning(valhalla) }).routes(
      ESPOON_KESKUS,
      HELSINKI_CENTRE,
    );

    expect(found).toHaveLength(2);
    const [a, b] = found;
    expect(a?.source).toBe("valhalla");
    expect(a?.lengthM).toBeCloseTo(22_023, 0);
    expect(a?.durationS).toBeCloseTo(1652.9, 1);
    expect(b?.lengthM).toBeCloseTo(18_630, 0);
  });

  it("decodes each route line to the same points as the recorded GeoJSON", async () => {
    const [a, b] = await createValhallaRouter({ fetchFn: fetchReturning(valhalla) }).routes(
      ESPOON_KESKUS,
      HELSINKI_CENTRE,
    );
    const expected = (id: string) =>
      routes.features.find((f) => f.properties.id === id)?.geometry.coordinates;

    expect(a?.line).toEqual(expected("A"));
    expect(b?.line).toEqual(expected("B"));
    expect(lineLengthM(a?.line ?? [])).toBeGreaterThan(22_023 * 0.98);
  });

  it("names the roads from the maneuvers, with the road number kept apart", async () => {
    const [a, b] = await createValhallaRouter({ fetchFn: fetchReturning(valhalla) }).routes(
      ESPOON_KESKUS,
      HELSINKI_CENTRE,
    );

    expect(a && mainRoads(a)).toEqual(["Turunväylä", "Kehä I", "Länsiväylä"]);
    expect(b && mainRoads(b)).toEqual(["Turunväylä", "Mannerheimintie"]);
    expect(a?.roads.find((r) => r.name === "Turunväylä")?.ref).toBe("1");
    expect(a?.roads.find((r) => r.name === "Kehä I")?.ref).toBeNull();
  });

  it("reports Valhalla's own error message", async () => {
    const router = createValhallaRouter({
      fetchFn: fetchReturning({ error_code: 442, error: "No path could be found" }, 400),
    });

    const error = await router.routes(ESPOON_KESKUS, HELSINKI_CENTRE).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).message).toMatch(/Valhalla.*No path could be found/);
  });
});
