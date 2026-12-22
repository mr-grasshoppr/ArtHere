import { describe, expect, it } from "vitest";
import { isExactAddress, miniMapPins } from "../place-pins";

const loc = (streetAddress: string, lat: number | null = 45.5, lng: number | null = -122.6) => ({
  id: streetAddress,
  label: null,
  streetAddress,
  lat,
  lng,
});

describe("isExactAddress", () => {
  it.each(["417 SE 11th Ave, Portland, OR 97214", "809 NW Flanders St, Portland OR 97209", "Suite 2, 500 Main St, Oregon City", "12B 3rd St"])(
    "accepts %s",
    (a) => expect(isExactAddress(a)).toBe(true)
  );
  it.each(["Portland, OR", "Portland, OR 97214", "Portland, 97214", "Pearl District, Portland", "PO Box 12, Portland, OR", ""])(
    "rejects %s",
    (a) => expect(isExactAddress(a)).toBe(false)
  );
});

describe("miniMapPins", () => {
  it("pins every exact, geocoded location and drops the rest", () => {
    const pins = miniMapPins({
      showOnMap: true,
      locations: [loc("1 Main St"), loc("Portland, OR"), loc("2 Main St", null, null), loc("3 Main St")],
    });
    expect(pins.map((p) => p.id)).toEqual(["1 Main St", "3 Main St"]);
  });
  it("shows nothing for a place that keeps itself off the map", () => {
    expect(miniMapPins({ showOnMap: false, locations: [loc("1 Main St")] })).toEqual([]);
  });
});
