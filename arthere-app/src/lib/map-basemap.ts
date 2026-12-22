// The dark basemap shared by the city map (GeoMap) and the mini-map on place
// pages (PlaceMiniMap), so the two always look like the same map.

import type maplibregl from 'maplibre-gl';

// OpenFreeMap: free vector tiles with no API key or usage cap. Overridable so
// a Mapbox/MapTiler style can be swapped in without a code change.
export const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/dark';
export const PAGE_BG = '#0a0a0a';
const WATER = '#1d2b3a';
// Below this the map is an overview — quadrants, cities, rivers, freeways;
// at and above it, neighborhoods and the full street map.
export const DETAIL_ZOOM = 11.5;

// Basemap layers the overview keeps. Everything else — minor roads, labels,
// buildings, parks, rail, freeway casings — only appears from DETAIL_ZOOM.
const OVERVIEW_LAYERS = new Set(['background', 'water', 'waterway', 'highway_motorway_inner', 'highway_motorway_subtle']);

/**
 * Pares the stock dark style down for the overview and adjusts it to the
 * site: page-black background, rivers a readable slate blue, freeways a
 * single fine grey line with no shields or names, and — zoomed in — streets
 * and street names lifted enough to read, since that's where a pin click
 * lands. The mini-map has no region shapes to stand in for the streets, so it
 * passes 0 to keep them at every zoom.
 */
export function simplifyBasemap(map: maplibregl.Map, detailZoom = DETAIL_ZOOM) {
  for (const layer of map.getStyle().layers) {
    if (OVERVIEW_LAYERS.has(layer.id)) continue;
    map.setLayerZoomRange(layer.id, Math.max(layer.minzoom ?? 0, detailZoom), layer.maxzoom ?? 24);
  }
  const paint = (layer: string, prop: string, value: unknown) => {
    if (map.getLayer(layer)) map.setPaintProperty(layer, prop, value);
  };
  paint('background', 'background-color', PAGE_BG);
  paint('water', 'fill-color', WATER);
  paint('waterway', 'line-color', WATER);
  paint('waterway', 'line-width', ['interpolate', ['linear'], ['zoom'], 8, 0.4, 14, 1.2]);
  paint('highway_motorway_inner', 'line-color', '#4d4d4d');
  paint('highway_motorway_inner', 'line-width', ['interpolate', ['linear'], ['zoom'], 6, 0.4, 10, 0.8, 13, 1.6, 16, 4, 20, 10]);
  paint('highway_motorway_subtle', 'line-color', '#3d3d3d');
  paint('highway_motorway_subtle', 'line-width', 0.5);
  paint('highway_motorway_casing', 'line-color', '#262626');
  paint('highway_minor', 'line-color', '#2a2a2a');
  paint('highway_major_inner', 'line-color', '#2e2e2e');
  paint('highway_name_other', 'text-color', '#9a9a9a');
  paint('highway_name_motorway', 'text-color', '#8a8a8a');
}
