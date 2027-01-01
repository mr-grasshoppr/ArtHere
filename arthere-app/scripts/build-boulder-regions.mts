/**
 * Builds src/data/boulder-regions.json: the shapes on the map tab of
 * Boulder's pre-launch page (src/app/cities/boulder).
 *
 *   npx tsx scripts/build-boulder-regions.mts
 *
 * The same idea as build-map-regions.mts does for Portland: the city's own
 * districts ('area', Boulder's official subcommunities, from City of Boulder
 * open data) and the towns around it ('city', from the U.S. Census Bureau).
 * 'valley' is the unnamed land between the districts, filled in behind them.
 */
import { writeFileSync } from 'node:fs';
import polygonClipping, { type MultiPolygon } from 'polygon-clipping';
import simplify from 'simplify-js';

const SUBCOMMUNITIES = 'https://gis.bouldercolorado.gov/ags_svr1/rest/services/plan/Subcommunities/MapServer/0';
// The Boulder Valley Comprehensive Plan area: the city and the land around it that
// the city and county plan together.
const VALLEY = 'https://gis.bouldercolorado.gov/ags_svr1/rest/services/plan/BVCPAreas/MapServer/0';
const CENSUS = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer';
const TOLERANCE = 0.0001; // about 10 m
const FULL_SIZE_LETTER = 0.0032; // degrees of longitude per letter, with BoulderMap's margins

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

/** Distance from the origin to a segment, measured as the half side of the square that reaches it. */
function reach(ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const at = (t: number) => Math.max(Math.abs(ax + t * dx), Math.abs(ay + t * dy));
  const turns = [-ax / dx, -ay / dy, (ay - ax) / (dx - dy), -(ax + ay) / (dx + dy)].filter((t) => t > 0 && t < 1);
  return Math.min(at(0), at(1), ...turns.map(at));
}

/**
 * Where a shape's name goes: as near its middle as it can sit without touching
 * a border, and how wide (in degrees of longitude) it can run there. Squashing
 * the shape by the name's proportions turns "how big can the name be here" into
 * "how big a square fits here".
 */
function fitLabel(poly: [number, number][][], label: string) {
  const aspect = (label.length * 0.42) / 0.75; // Bebas Neue capitals, width over height
  const kx = Math.cos((poly[0][0][1] * Math.PI) / 180) / aspect;
  const rings = poly.map((ring) => ring.map(([x, y]) => [x * kx, y]));
  const room = (px: number, py: number) => {
    let inside = false, d = Infinity;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j], [bx, by] = ring[i];
        if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
        d = Math.min(d, reach(ax - px, ay - py, bx - px, by - py));
      }
    }
    return inside ? d : -d;
  };
  const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const STEPS = 150;
  const spots: { x: number; y: number; d: number }[] = [];
  for (let i = 0; i <= STEPS; i++) {
    for (let j = 0; j <= STEPS; j++) {
      const x = x0 + (i / STEPS) * (x1 - x0), y = y0 + (j / STEPS) * (y1 - y0), d = room(x, y);
      if (d > 0) spots.push({ x, y, d });
    }
  }
  const cx = spots.reduce((sum, p) => sum + p.x, 0) / spots.length;
  const cy = spots.reduce((sum, p) => sum + p.y, 0) / spots.length;
  // Enough room for the map's full-size lettering, or close to the most there is.
  const roomy = Math.min(0.88 * Math.max(...spots.map((p) => p.d)), (label.length * FULL_SIZE_LETTER * kx) / 2);
  const off = (p: { x: number; y: number }) => Math.hypot((p.x - cx) * aspect, p.y - cy);
  const best = spots.filter((p) => p.d >= roomy).reduce((a, b) => (off(b) < off(a) ? b : a));
  return { labelPoint: [round(best.x / kx), round(best.y)], labelWidth: round((2 * best.d) / kx) };
}

function feature(name: string, shortName: string, level: 'area' | 'city', shape: MultiPolygon) {
  const coordinates = shape
    .map((poly) =>
      poly
        .map((ring) => simplify(ring.map(([x, y]) => ({ x, y })), TOLERANCE, true).map((p): [number, number] => [round(p.x), round(p.y)]))
        .filter((ring) => ring.length >= 4)
    )
    .filter((poly) => poly.length > 0);
  const biggest = coordinates.reduce((a, b) => (span(b[0]) > span(a[0]) ? b : a));
  return {
    type: 'Feature',
    geometry: { type: 'MultiPolygon', coordinates },
    properties: { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, shortName, level, ...fitLabel(biggest, shortName) },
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

// Outer edges only, so nothing between the districts is left as a hole.
const valley = polygonClipping
  .union(boulder, ...(await query(VALLEY, '1=1', 'PLANNINGAREA')).map(parts))
  .map(([ring]) => [simplify(ring.map(([x, y]) => ({ x, y })), TOLERANCE, true).map((p): [number, number] => [round(p.x), round(p.y)])])
  .filter(([ring]) => ring.length >= 4 && span(ring) > 1e-5);

const out = new URL('../src/data/boulder-regions.json', import.meta.url);
writeFileSync(
  out,
  JSON.stringify({ type: 'FeatureCollection', attribution: 'Boundaries: City of Boulder Open Data, U.S. Census Bureau', valley: { type: 'MultiPolygon', coordinates: valley }, features: [...areas, ...towns] }) + '\n'
);
console.log([...areas, ...towns].map((f) => `${f.properties.level} ${f.properties.name} ${f.properties.labelPoint}`).join('\n'));
