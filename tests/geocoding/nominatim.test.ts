import { describe, expect, it } from "vitest";
import { createNominatimGeocoder, GeocodeError } from "../../src/geocoding/nominatim.js";
import { UpstreamError } from "../../src/http.js";
import espoo from "../fixtures/geocoding/nominatim-espoon-keskus.json" with { type: "json" };
import kamppi from "../fixtures/geocoding/nominatim-kamppi.json" with { type: "json" };
import { fetchReturning, jsonResponse } from "../helpers.js";

/** A clock that only moves when the geocoder sleeps, so the rate limit can be checked exactly. */
function fakeClock() {
  const clock = {
    t: 0,
    slept: [] as number[],
    now: () => clock.t,
    sleep: async (ms: number) => {
      clock.slept.push(ms);
      clock.t += ms;
    },
  };
  return clock;
}

describe("Nominatim geocoder", () => {
  it("looks up a place name in Finland only, with a clear User-Agent", async () => {
    const fetchFn = fetchReturning(espoo);
    const place = await createNominatimGeocoder({ fetchFn, ...fakeClock() }).geocode(
      "Espoon keskus",
    );

    expect(place.point).toEqual([24.6559783, 60.2049646]);
    expect(place.name).toBe("Espoon keskus");
    expect(place.displayName).toMatch(/^Espoon keskus, .*Espoo/);

    const url = new URL(String(fetchFn.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe("https://nominatim.openstreetmap.org/search");
    expect(url.searchParams.get("q")).toBe("Espoon keskus");
    expect(url.searchParams.get("countrycodes")).toBe("fi");
    expect(url.searchParams.get("format")).toBe("jsonv2");
    expect(url.searchParams.get("limit")).toBe("1");
    const headers = new Headers(fetchFn.mock.calls[0]?.[1]?.headers);
    expect(headers.get("User-Agent")).toMatch(/^finland-traffic-mcp\/.*github\.com/);
  });

  it("says clearly when a place is not found", async () => {
    const geocoder = createNominatimGeocoder({ fetchFn: fetchReturning([]), ...fakeClock() });

    const error = await geocoder.geocode("Atlantis").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GeocodeError);
    expect((error as Error).message).toMatch(/Atlantis.*not found in Finland/);
  });

  it("answers a repeated query from its cache", async () => {
    const fetchFn = fetchReturning(espoo);
    const geocoder = createNominatimGeocoder({ fetchFn, ...fakeClock() });

    await geocoder.geocode("Espoon keskus");
    const again = await geocoder.geocode("  espoon KESKUS ");
    expect(again.point).toEqual([24.6559783, 60.2049646]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("waits so that requests are at least one second apart", async () => {
    const clock = fakeClock();
    let call = 0;
    const fetchFn = async () => jsonResponse(call++ === 0 ? espoo : kamppi);
    const geocoder = createNominatimGeocoder({ fetchFn, ...clock });

    const [a, b] = await Promise.all([
      geocoder.geocode("Espoon keskus"),
      geocoder.geocode("Kamppi"),
    ]);
    expect(a.name).toBe("Espoon keskus");
    expect(b.name).toBe("Kamppi");
    expect(clock.slept).toEqual([1000]);
  });

  it("accepts coordinates as 'lat, lon' without a request", async () => {
    const fetchFn = fetchReturning([]);
    const place = await createNominatimGeocoder({ fetchFn, ...fakeClock() }).geocode(
      "60.1699, 24.9414",
    );

    expect(place.point).toEqual([24.9414, 60.1699]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("rejects coordinates outside Finland", async () => {
    const geocoder = createNominatimGeocoder({ fetchFn: fetchReturning([]), ...fakeClock() });

    await expect(geocoder.geocode("48.8566, 2.3522")).rejects.toThrow(/outside Finland/);
  });

  it("passes on a failed request as an UpstreamError", async () => {
    const geocoder = createNominatimGeocoder({
      fetchFn: fetchReturning({ error: "Too many requests" }, 429),
      ...fakeClock(),
    });

    const error = await geocoder.geocode("Kamppi").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).status).toBe(429);
  });
});
