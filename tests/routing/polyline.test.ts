import { describe, expect, it } from "vitest";
import { decodePolyline } from "../../src/routing/polyline.js";

describe("decodePolyline", () => {
  it("decodes the reference example at precision 5 into [lon, lat] points", () => {
    const points = decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 5);
    expect(points).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ]);
  });

  it("uses precision 6 by default", () => {
    // The same deltas read at precision 6 are ten times smaller.
    const [first] = decodePolyline("_p~iF~ps|U");
    expect(first?.[0]).toBeCloseTo(-12.02, 6);
    expect(first?.[1]).toBeCloseTo(3.85, 6);
  });

  it("returns no points for an empty string", () => {
    expect(decodePolyline("")).toEqual([]);
  });
});
