// Which of a place's locations get a pin on the mini-map on its own page.

export interface PlacePin {
  id: string;
  label: string | null;
  lat: number;
  lng: number;
}

/**
 * Whether an address names a building, not just a city or neighborhood. "Portland, OR"
 * geocodes fine, but to the middle of downtown, so a close-up pin would be
 * wrong. Looks for a part that starts with a house number and a street name:
 * "417 SE 11th Ave, Portland", or "Suite 2, 500 Main St".
 */
export function isExactAddress(address: string): boolean {
  return address.split(',').some((part) => /^\s*\d+[a-z]?(-\d+)?\s+(?=.*[a-z])/i.test(part));
}

/** Empty when the place has no exact, geocoded address, or keeps itself off the map. */
export function miniMapPins(place: {
  showOnMap: boolean;
  locations: { id: string; label: string | null; streetAddress: string; lat: number | null; lng: number | null }[];
}): PlacePin[] {
  if (!place.showOnMap) return [];
  return place.locations.flatMap(({ id, label, streetAddress, lat, lng }) =>
    lat != null && lng != null && isExactAddress(streetAddress) ? [{ id, label, lat, lng }] : []
  );
}
