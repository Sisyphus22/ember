// Builds Ember's detailed terrain layers (npm run terrain):
//
//   app/data/relief.bin.gz   Int16 [2700][5400]: ETOPO 2022 height in metres every 4 arc-minutes, north row first
//   app/data/water.bin.gz    Float32 records of Natural Earth 1:10m rivers and lakes (see buildWater)
//   app/data/landborders.bin Float32 segments [lon0, lat0, lon1, lat1] of borders between countries on land
//
// The coarser 10' grid from build-data.mjs still drives the sea-level and statistics logic; these
// layers only make the globe sharper: shading, mountain height, rivers and lakes.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const rawDir = path.join(root, 'data-raw', 'terrain');
const outDir = path.join(root, 'app', 'data');
await mkdir(rawDir, { recursive: true });

async function fetchCached(name, url) {
  const file = path.join(rawDir, name);
  if (existsSync(file) && (await stat(file)).size > 0) return readFile(file, 'utf8');
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      process.stdout.write(`  fetching ${name} (try ${attempt})… `);
      execFileSync('curl', ['-sS', '--fail', '--http1.1', '-L', '-m', '900', '-o', file + '.part', url]);
      await rename(file + '.part', file);
      const text = await readFile(file, 'utf8');
      console.log(`${(text.length / 1e6).toFixed(1)} MB`);
      return text;
    } catch (e) {
      console.log(`failed: ${e.message.split('\n')[0]}`);
      if (attempt === 5) throw e;
      await new Promise((r) => setTimeout(r, 4000 * attempt));
    }
  }
}

// ---------------------------------------------------------------- relief (ETOPO 2022, 4')
const RW = 5400, RH = 2700, STRIDE = 16; // 15" * 16 = 4 arc-minutes
async function buildRelief() {
  console.log('Relief: ETOPO 2022 every 4 arc-minutes (NOAA NCEI) via ERDDAP');
  const out = new Int16Array(RW * RH);
  const bands = 27, rowsPerBand = RH / bands;
  for (let b = 0; b < bands; b++) {
    // Source rows run south -> north.
    const i0 = b * rowsPerBand * STRIDE, i1 = ((b + 1) * rowsPerBand - 1) * STRIDE;
    const url = `https://coastwatch.pfeg.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.asc?z%5B${i0}:${STRIDE}:${i1}%5D%5B0:${STRIDE}:${(RW - 1) * STRIDE}%5D`;
    const text = await fetchCached(`etopo4_band${b}.asc`, url);
    const lines = text.slice(text.indexOf('z.z[')).split(/\r?\n/).slice(1);
    let k = 0;
    for (const line of lines) {
      if (!line.startsWith('[')) continue;
      const vals = line.slice(line.indexOf(',') + 1).split(',');
      if (vals.length !== RW) throw new Error(`band ${b}: row of ${vals.length}`);
      const y = RH - 1 - (b * rowsPerBand + k);
      for (let x = 0; x < RW; x++) out[y * RW + x] = Math.round(+vals[x]);
      k++;
    }
    if (k !== rowsPerBand) throw new Error(`band ${b}: ${k} rows`);
  }
  const gz = gzipSync(Buffer.from(out.buffer), { level: 9 });
  await writeFile(path.join(outDir, 'relief.bin.gz'), gz);
  console.log(`  relief.bin.gz ${(gz.length / 1e6).toFixed(1)} MB`);
}

// ---------------------------------------------------------------- rivers and lakes (Natural Earth 10m)
// water.bin.gz is a flat Float32 list of records: [kind, rank, n, lon0, lat0, … lon(n-1), lat(n-1)],
// kind 0 = river centre line (rank = Natural Earth scalerank, 0 biggest), kind 1 = lake outline ring.
async function buildWater() {
  console.log('Rivers and lakes: Natural Earth 1:10m');
  const base = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
  const rivers = JSON.parse(await fetchCached('ne_10m_rivers_lake_centerlines.geojson', base + 'ne_10m_rivers_lake_centerlines.geojson'));
  const lakes = JSON.parse(await fetchCached('ne_10m_lakes.geojson', base + 'ne_10m_lakes.geojson'));
  const rec = [];
  let nr = 0, nl = 0;
  const push = (kind, rank, pts) => {
    if (pts.length < 2) return;
    rec.push(kind, rank, pts.length);
    for (const [lon, lat] of pts) rec.push(lon, lat);
  };
  for (const f of rivers.features) {
    const g = f.geometry; if (!g) continue;
    const rank = f.properties.scalerank ?? 10;
    if (f.properties.featurecla && /lake centerline/i.test(f.properties.featurecla)) continue; // lakes are filled instead
    const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const l of lines) { push(0, rank, l); nr++; }
  }
  for (const f of lakes.features) {
    const g = f.geometry; if (!g) continue;
    const rank = f.properties.scalerank ?? 10;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const p of polys) for (const ring of p) { push(1, rank, ring); nl++; }
  }
  const gz = gzipSync(Buffer.from(new Float32Array(rec).buffer), { level: 9 });
  await writeFile(path.join(outDir, 'water.bin.gz'), gz);
  console.log(`  ${nr} river lines, ${nl} lake rings, water.bin.gz ${(gz.length / 1e6).toFixed(1)} MB`);
}

// ---------------------------------------------------------------- land borders (Natural Earth 50m)
// Only the borders between countries, without coastlines: the globe draws its own, finer coasts.
async function buildLandBorders() {
  const url = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_boundary_lines_land.geojson';
  const gj = JSON.parse(await fetchCached('ne_50m_admin_0_boundary_lines_land.geojson', url));
  const segs = [];
  for (const f of gj.features) {
    const g = f.geometry; if (!g) continue;
    const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const l of lines) for (let i = 1; i < l.length; i++) segs.push(l[i - 1][0], l[i - 1][1], l[i][0], l[i][1]);
  }
  await writeFile(path.join(outDir, 'landborders.bin'), Buffer.from(new Float32Array(segs).buffer));
  console.log(`Land borders: ${segs.length / 4} segments`);
}

await buildLandBorders();
await buildWater();
await buildRelief();
