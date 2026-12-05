// Builds Ember's atlas layer (npm run atlas): the names drawn on the globe in Map mode and by the
// "Names" switch, plus the colours of the political map and a flag for each country.
//
//   app/data/atlas.json  { countries, cities, places } with label points and ranks (Natural Earth)
//   app/data/mapcolor.bin Uint8 [720][1440]: political map colour group (1-7) per 0.25° cell, 0 = none
//   app/flags/<xx>.svg   country flags (flag-icons, MIT), by ISO 3166 two-letter code
//
// Ranks: the lower the number, the further out a label shows (0 = always, 9 = only close up).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const rawDir = path.join(root, 'data-raw', 'atlas');
const outDir = path.join(root, 'app', 'data');
mkdirSync(rawDir, { recursive: true });
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';

function load(name, dir = rawDir) {
  const file = path.join(dir, name + '.geojson');
  if (!existsSync(file) || statSync(file).size === 0) {
    console.log(`  fetching ${name}`);
    execFileSync('curl', ['-sS', '--fail', '-L', '-m', '600', '-o', file, NE + name + '.geojson']);
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}
const r2 = (v) => Math.round(v * 100) / 100;

// A point well inside a polygon (for labels): the sampled point farthest from any edge.
function labelPoint(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  let best = null;
  for (const poly of polys) {
    const outer = poly[0];
    let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
    for (const [x, y] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const N = 24;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / (N + 1), y = y0 + ((y1 - y0) * (j + 0.5)) / (N + 1);
      let inside = false, dmin = Infinity;
      for (const ring of poly) {
        for (let k = 0, m = ring.length - 1; k < ring.length; m = k++) {
          const [ax, ay] = ring[k], [bx, by] = ring[m];
          if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
          const cl = Math.cos(y * Math.PI / 180);
          const dx = (bx - ax) * cl, dy = by - ay, px = (x - ax) * cl, py = y - ay;
          const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
          dmin = Math.min(dmin, Math.hypot(px - t * dx, py - t * dy));
        }
      }
      if (inside && (!best || dmin > best.d)) best = { d: dmin, x, y };
    }
  }
  return best ? [r2(best.x), r2(best.y)] : null;
}

// ---------------------------------------------------------------- countries
console.log('Countries');
const countriesGj = JSON.parse(readFileSync(path.join(root, 'data-raw', 'ne_50m_admin_0_countries.geojson'), 'utf8'));
const flagDir = path.join(root, 'node_modules', 'flag-icons', 'flags', '4x3');
const flagOut = path.join(root, 'app', 'flags');
mkdirSync(flagOut, { recursive: true });
const countries = [];
for (const f of countriesGj.features) {
  const p = f.properties;
  let iso2 = (p.ISO_A2 !== '-99' ? p.ISO_A2 : p.ISO_A2_EH !== '-99' ? p.ISO_A2_EH : '').toLowerCase();
  if (p.NAME === 'Kosovo') iso2 = 'xk';
  if (p.NAME === 'Taiwan') iso2 = 'tw';
  let flag = '';
  if (iso2 && existsSync(path.join(flagDir, iso2 + '.svg'))) { copyFileSync(path.join(flagDir, iso2 + '.svg'), path.join(flagOut, iso2 + '.svg')); flag = iso2; }
  countries.push({
    name: p.NAME_EN || p.NAME, short: p.NAME, lon: r2(p.LABEL_X), lat: r2(p.LABEL_Y),
    rank: Math.max(0, Math.round((p.MIN_LABEL ?? 5) - 2)), flag,
    id: countries.length + 1, a3: p.ADM0_A3, continent: p.CONTINENT, subregion: p.SUBREGION, pop: p.POP_EST,
  });
}

// Political colours: same 0.25° grid and feature order as countrygrid.bin (build-data.mjs).
const grid = new Uint8Array(readFileSync(path.join(outDir, 'countrygrid.bin')));
const colors = new Uint8Array(grid.length);
for (let i = 0; i < grid.length; i++) if (grid[i]) colors[i] = countriesGj.features[grid[i] - 1].properties.MAPCOLOR7 || 1;
writeFileSync(path.join(outDir, 'mapcolor.bin'), colors);

// ---------------------------------------------------------------- cities
console.log('Cities');
const cities = [];
for (const f of load('ne_50m_populated_places_simple').features) {
  const p = f.properties;
  const capital = p.adm0cap === 1 || p.featurecla === 'Admin-0 capital';
  // Rank from size and importance: world cities and capitals show from further out.
  const pop = p.pop_max || 0;
  let rank = pop > 1e7 ? 1 : pop > 5e6 ? 2 : pop > 2e6 ? 3 : pop > 1e6 ? 4 : pop > 3e5 ? 5 : 6;
  if (capital) rank = Math.max(1, rank - 2);
  if (p.worldcity) rank = Math.max(1, rank - 1);
  cities.push({ name: p.name, lon: r2(p.longitude), lat: r2(p.latitude), rank, capital: capital ? 1 : 0, pop });
}
// Each country's capital and largest cities, for its card in Map mode.
const byA3 = new Map(countries.map((c) => [c.a3, c]));
for (const f of load('ne_50m_populated_places_simple').features) {
  const p = f.properties, c = byA3.get(p.adm0_a3);
  if (!c) continue;
  if (p.adm0cap === 1 && !c.capital) c.capital = p.name;
  (c.big ??= []).push([p.name, p.pop_max || 0]);
}
for (const c of countries) {
  c.big = (c.big ?? []).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n]) => n);
  delete c.a3;
}
cities.sort((a, b) => a.rank - b.rank || b.pop - a.pop);
cities.forEach((c) => delete c.pop);

// ---------------------------------------------------------------- physical and marine names
console.log('Seas, mountains, deserts, rivers, peaks');
const places = [];
for (const f of load('ne_50m_geography_marine_polys').features) {
  const p = f.properties;
  if (!p.name || p.featurecla === 'river' || p.featurecla === 'reef') continue;
  const pt = labelPoint(f.geometry); if (!pt) continue;
  const kind = p.featurecla === 'ocean' ? 'ocean' : 'sea';
  places.push({ kind, name: p.name_en || p.name, lon: pt[0], lat: pt[1], rank: kind === 'ocean' ? 0 : Math.min(8, 1 + p.scalerank) });
}
const KINDS = { 'Range/mtn': 'range', Desert: 'desert', Plateau: 'plain', Plain: 'plain', Basin: 'plain', Tundra: 'plain', Continent: null };
for (const f of load('ne_50m_geography_regions_polys').features) {
  const p = f.properties;
  const kind = KINDS[p.FEATURECLA];
  if (!kind || !p.NAME_EN || p.SCALERANK > 4) continue;
  const pt = labelPoint(f.geometry); if (!pt) continue;
  if (places.some((q) => q.name === p.NAME_EN && Math.abs(q.lon - pt[0]) < 10 && Math.abs(q.lat - pt[1]) < 10)) continue;
  places.push({ kind, name: p.NAME_EN, lon: pt[0], lat: pt[1], rank: (kind === 'plain' ? 2 : 1) + p.SCALERANK });
}
for (const f of load('ne_10m_geography_regions_elevation_points').features) {
  const p = f.properties;
  if (p.featurecla !== 'mountain' || !p.name_en || p.scalerank > 4 || !(p.elevation > 1500)) continue;
  places.push({ kind: 'peak', name: p.name_en, lon: r2(p.long_x), lat: r2(p.lat_y), rank: 3 + p.scalerank, elev: p.elevation });
}
// Rivers: one label per named river, on the middle of its longest piece.
const rivers = new Map();
for (const f of load('ne_10m_rivers_lake_centerlines', path.join(root, 'data-raw', 'terrain')).features) {
  const p = f.properties, g = f.geometry;
  const name = p.name_en || p.name;
  if (!g || !name || p.scalerank > 5 || /lake centerline/i.test(p.featurecla || '')) continue;
  const lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
  for (const l of lines) {
    let len = 0;
    for (let i = 1; i < l.length; i++) len += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
    const prev = rivers.get(name);
    if (!prev || len > prev.len) rivers.set(name, { len, l, rank: p.scalerank });
  }
}
for (const [name, { l, rank, len }] of rivers) {
  if (len < 2) continue;
  // Walk to the halfway point along the line, and keep the local direction for the label's angle.
  let half = len / 2, i = 1;
  for (; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (half <= d) break; half -= d; }
  const a = l[Math.max(0, i - 3)], b = l[Math.min(l.length - 1, i + 2)], m = l[Math.min(i, l.length - 1)];
  places.push({ kind: 'river', name, lon: r2(m[0]), lat: r2(m[1]), rank: 3 + rank, dir: r2(Math.atan2(b[1] - a[1], (b[0] - a[0]) * Math.cos(m[1] * Math.PI / 180))) });
}
places.sort((a, b) => a.rank - b.rank);

writeFileSync(path.join(outDir, 'atlas.json'), JSON.stringify({ countries, cities, places }));
const n = (k) => places.filter((p) => p.kind === k).length;
console.log(`  ${countries.length} countries (${countries.filter((c) => c.flag).length} flags), ${cities.length} cities, ` +
  `${n('ocean')} oceans, ${n('sea')} seas, ${n('range')} ranges, ${n('desert')} deserts, ${n('plain')} plains, ${n('peak')} peaks, ${n('river')} rivers`);
