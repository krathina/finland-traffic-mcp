import { describe, expect, it } from "vitest";
import {
  angleDiffDeg,
  bearingDeg,
  type Line,
  lineLengthM,
  snapToLine,
  travelDirection,
} from "../../src/analysis/geometry.js";

// A straight east-west line in Helsinki, about 1.1 km long.
const EAST_WEST: Line = [
  [24.9, 60.17],
  [24.92, 60.17],
];

describe("bearingDeg", () => {
  it("is 0 going north and about 90 going east", () => {
    expect(bearingDeg([24.9, 60.17], [24.9, 60.18])).toBeCloseTo(0, 0);
    expect(bearingDeg([24.9, 60.17], [24.92, 60.17])).toBeCloseTo(90, 0);
    expect(bearingDeg([24.92, 60.17], [24.9, 60.17])).toBeCloseTo(270, 0);
  });
});

describe("lineLengthM", () => {
  it("measures 0.02° of longitude at 60.17° N as about 1.11 km", () => {
    expect(lineLengthM(EAST_WEST)).toBeGreaterThan(1100);
    expect(lineLengthM(EAST_WEST)).toBeLessThan(1120);
  });
});

describe("snapToLine", () => {
  it("returns the distance from the line and the distance along it", () => {
    // 0.00045° of latitude is about 50 m; 0.01° of longitude is half the line
    const snap = snapToLine([24.91, 60.17045], EAST_WEST);
    expect(snap.offsetM).toBeGreaterThan(48);
    expect(snap.offsetM).toBeLessThan(52);
    expect(snap.alongM).toBeCloseTo(lineLengthM(EAST_WEST) / 2, -1);
    expect(snap.bearingDeg).toBeCloseTo(90, 0);
  });

  it("clamps to the nearest end for a point beyond the line", () => {
    const snap = snapToLine([24.93, 60.17], EAST_WEST);
    expect(snap.alongM).toBeCloseTo(lineLengthM(EAST_WEST), 0);
  });
});

describe("angleDiffDeg", () => {
  it("returns the smallest angle between two bearings", () => {
    expect(angleDiffDeg(350, 10)).toBe(20);
    expect(angleDiffDeg(90, 270)).toBe(180);
    expect(angleDiffDeg(45, 45)).toBe(0);
  });
});

describe("travelDirection", () => {
  // Munkkiniemi on road 1: direction 1 points 280° (towards Turku)
  it("is direction 1 when travelling the way direction 1 points", () => {
    expect(travelDirection(280, 290)).toBe(1);
  });

  it("is direction 2 when travelling the opposite way", () => {
    expect(travelDirection(280, 100)).toBe(2);
  });

  it("is null when the road crosses the route instead of following it", () => {
    expect(travelDirection(280, 10)).toBeNull();
  });
});
