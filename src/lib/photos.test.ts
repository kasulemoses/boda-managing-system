import { describe, expect, it } from "vitest";
import {
  COMPRESSION_STEPS,
  extensionFor,
  PHOTO_PROFILES,
  bikePhotoPath,
  conditionPhotoPath,
  fitWithin,
  isPhotoPathIn,
  riderPhotoPath,
} from "./photos";

describe("photo paths", () => {
  it("puts each photo in its parking's folder with a fresh file name", () => {
    const a = riderPhotoPath("org1", "c1");
    const b = riderPhotoPath("org1", "c1");
    expect(a).toMatch(/^orgs\/org1\/customers\/c1\/\d+-[a-z0-9]+\.jpg$/);
    expect(a).not.toBe(b);
    expect(bikePhotoPath("org1", "UEK123A")).toMatch(/^orgs\/org1\/motorcycles\/UEK123A\//);
    expect(conditionPhotoPath("org1", "s1")).toMatch(/^orgs\/org1\/sessions\/s1\//);
  });

  it("checks a path belongs to a folder", () => {
    const p = riderPhotoPath("org1", "c1");
    expect(isPhotoPathIn(p, "orgs/org1/customers/c1")).toBe(true);
    expect(isPhotoPathIn(p, "orgs/org1/customers/c2")).toBe(false);
    expect(isPhotoPathIn("orgs/org1/customers/c1/../x", "orgs/org1/customers/c1")).toBe(false);
  });
});

describe("fitWithin", () => {
  it("scales the longest side down and never up", () => {
    expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3000, 4000, 1280)).toEqual({ width: 960, height: 1280 });
    expect(fitWithin(800, 600, 1280)).toEqual({ width: 800, height: 600 });
  });
});

describe("compression settings", () => {
  it("keeps every kind of photo small", () => {
    expect(PHOTO_PROFILES.rider.maxSide).toBeLessThanOrEqual(640);
    for (const p of Object.values(PHOTO_PROFILES)) {
      expect(p.targetBytes).toBeLessThanOrEqual(100_000);
    }
  });

  it("only ever gets smaller with each step", () => {
    for (let i = 1; i < COMPRESSION_STEPS.length; i++) {
      expect(COMPRESSION_STEPS[i].scale).toBeLessThanOrEqual(COMPRESSION_STEPS[i - 1].scale);
      expect(COMPRESSION_STEPS[i].quality).toBeLessThanOrEqual(COMPRESSION_STEPS[i - 1].quality);
    }
  });

  it("names files by format", () => {
    expect(extensionFor("image/webp")).toBe("webp");
    expect(extensionFor("image/jpeg")).toBe("jpg");
    expect(bikePhotoPath("o", "UEK123A", "webp")).toMatch(/\.webp$/);
  });
});
