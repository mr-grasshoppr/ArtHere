/**
 * Builds src/data/boulder-regions.json: the shapes on the map tab of
 * Boulder's pre-launch page (src/app/cities/boulder).
 *
 *   npx tsx scripts/build-boulder-regions.mts
 *
 * The same idea as build-map-regions.mts does for Portland: the city's own
 * districts ('area', Boulder's official subcommunities, from City of Boulder
 * open data) and the towns around it ('city', from the U.S. Census Bureau).
 */
import { writeFileSync } from 'node:fs';
import polygonClipping, { type MultiPolygon } from 'polygon-clipping';
import simplify from 'simplify-js';
import polylabel from 'polylabel';

const SUBCOMMUNITIES = 'https://gis.bouldercolorado.gov/ags_svr1/rest/services/plan/Subcommunities/MapServer/0';
const CENSUS = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer';
const TOLERANCE = 0.0001; // about 10 m

/** Official name -> [name, map label], where the official one isn't what people say. */
const NAMES: Record<string, [string, string]> = {
  'Central Boulder - University Hill': ['University Hill', 'The Hill'],
  'Colorado University': ['CU Boulder', 'CU'],
  'North Boulder': ['North Boulder', 'North'],
  'Central Boulder': ['Central Boulder', 'Central'],
  'East Boulder': ['East Boulder', 'East'],
  'South Boulder': ['South Boulder', 'South'],
  'Southeast Boulder': ['Southeast Boulder', 'Southeast'],
};
// [name, census layer]: 4 is incorporated towns, 5 named communities.
const TOWNS: [string, 4 | 5][] = [
  ['Louisville', 4], ['Lafayette', 4], ['Superior', 4], ['Longmont', 4], ['Erie', 4], ['Lyons', 4], ['Niwot', 5],
];

async function query(url: string, where: string, fields: string) {
  const params = new URLSearchParams({ where, outFields: fields, outSR: '4326', f: 'geojson', geometryPrecision: '6' });
  const res = await fetch(`${url}/query?${params}`);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const { features } = (await res.json()) as { features?: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[] };
  if (!features?.length) throw new Error(`Nothing found for ${where}`);
  return features;
}

const parts = (f: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>) =>
  (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as MultiPolygon;
const round = (n: number) => Math.round(n * 1e5) / 1e5;
const span = (ring: [number, number][]) => {
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
};

function feature(name: string, shortName: string, level: 'area' | 'city', shape: MultiPolygon) {
  const coordinates = shape
    .map((poly) =>
      poly
        .map((ring) => simplify(ring.map(([x, y]) => ({ x, y })), TOLERANCE, true).map((p): [number, number] => [round(p.x), round(p.y)]))
        .filter((ring) => ring.length >= 4)
    )
    .filter((poly) => poly.length > 0);
  const biggest = coordinates.reduce((a, b) => (span(b[0]) > span(a[0]) ? b : a));
  const [x, y] = polylabel(biggest, 0.0005);
  return {
    type: 'Feature',
    geometry: { type: 'MultiPolygon', coordinates },
    properties: { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, shortName, level, labelPoint: [round(x), round(y)] },
  };
}

const districts = await query(SUBCOMMUNITIES, '1=1', 'SUBCOMMUNITY');
const boulder = polygonClipping.union(...(districts.map(parts) as [MultiPolygon]));
const areas = districts.map((f) => {
  const official = String(f.properties!.SUBCOMMUNITY);
  const [name, short] = NAMES[official] ?? [official, official];
  return feature(name, short, 'area', parts(f));
});
const towns = await Promise.all(
  TOWNS.map(async ([name, layer]) => {
    const [town] = await query(`${CENSUS}/${layer}`, `STATE='08' AND BASENAME='${name}'`, 'BASENAME');
    return feature(name, name, 'city', polygonClipping.difference(parts(town), boulder));
  })
);

const out = new URL('../src/data/boulder-regions.json', import.meta.url);
writeFileSync(
  out,
  JSON.stringify({ type: 'FeatureCollection', attribution: 'Boundaries: City of Boulder Open Data, U.S. Census Bureau', features: [...areas, ...towns] }) + '\n'
);
console.log([...areas, ...towns].map((f) => `${f.properties.level} ${f.properties.name} ${f.properties.labelPoint}`).join('\n'));
