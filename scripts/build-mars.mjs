// Builds Ember's Mars (npm run mars) from public NASA and USGS data:
//
//   app/data/mars/relief.bin.gz  Int16 [1440][2880] heights in metres, 8 px/degree (~7.4 km), north row
//                                first, columns from 180°W. For drawing the globe.
//   app/data/mars/grid.bin       Int16 [720][1440], 4 px/degree, for figures and the water level.
//   app/data/mars/names.json     named features (IAU) with label points, ranks and, for mountains, heights.
//
// Sources (downloaded into data-raw/mars/ the first time):
//   MOLA Mission Experiment Gridded Data Record, 16 px/degree (megt90n000eb.img), NASA PDS Geosciences Node.
//     Heights are relative to the Mars areoid (the "sea level" of Mars), in metres.
//   Gazetteer of Planetary Nomenclature, Mars centre points, IAU / USGS Astrogeology.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const raw = path.join(root, 'data-raw', 'mars');
const out = path.join(root, 'app', 'data', 'mars');
mkdirSync(raw, { recursive: true });
mkdirSync(out, { recursive: true });

function get(file, url) {
  const f = path.join(raw, file);
  if (!existsSync(f) || statSync(f).size === 0) {
    console.log(`  fetching ${file}`);
    execFileSync('curl', ['-sS', '--fail', '-L', '-m', '900', '-o', f, url]);
  }
  return f;
}

// ---------------------------------------------------------------- elevation
console.log('MOLA elevation');
const img = readFileSync(get('megt90n000eb.img', 'https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.img'));
const SW = 5760, SH = 2880; // 16 px/degree, columns from 0°E eastwards, rows from 90°N
const src = new Int16Array(SW * SH);
for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
  // Re-centre on 0°: output column 0 is 180°W, which is source column 2880 (180°E).
  src[y * SW + ((x + SW / 2) % SW)] = img.readInt16BE((y * SW + x) * 2);
}
function downsample(f) {
  const W = SW / f, H = SH / f, o = new Int16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += src[(y * f + dy) * SW + x * f + dx];
    o[y * W + x] = Math.round(s / (f * f));
  }
  return o;
}
const relief = downsample(2), grid = downsample(4);
writeFileSync(path.join(out, 'relief.bin.gz'), gzipSync(Buffer.from(relief.buffer), { level: 9 }));
writeFileSync(path.join(out, 'grid.bin'), Buffer.from(grid.buffer));
let lo = { h: 1e9 }, hi = { h: -1e9 };
for (let i = 0; i < src.length; i++) {
  if (src[i] < lo.h) lo = { h: src[i], i };
  if (src[i] > hi.h) hi = { h: src[i], i };
}
const at = (i) => [((i % SW) + 0.5) / 16 - 180, 90 - (Math.floor(i / SW) + 0.5) / 16].map((v) => Math.round(v * 100) / 100);
console.log(`  highest ${hi.h} m at ${at(hi.i)}, lowest ${lo.h} m at ${at(lo.i)}`);

// ---------------------------------------------------------------- names
console.log('Names');
const zip = get('names.zip', 'https://asc-planetarynames-data.s3.us-west-2.amazonaws.com/MARS_nomenclature_center_pts.zip');
const dbfFile = path.join(raw, 'names', 'MARS_nomenclature_center_pts.dbf');
if (!existsSync(dbfFile)) execFileSync('tar', ['-xf', zip, '-C', path.join(raw, 'names')]);
const b = readFileSync(dbfFile);
const n = b.readUInt32LE(4), headLen = b.readUInt16LE(8), recLen = b.readUInt16LE(10);
const fields = [];
for (let o = 32; b[o] !== 0x0d; o += 32) fields.push([b.toString('latin1', o, o + 11).replace(/\0.*/s, ''), b[o + 16]]);
const recs = [];
for (let i = 0; i < n; i++) {
  let o = headLen + i * recLen + 1;
  const r = {};
  for (const [name, len] of fields) { r[name] = b.toString('utf8', o, o + len).trim(); o += len; }
  recs.push(r);
}

// What kind of label each feature type gets, and how its size sets its rank (0 = seen from furthest out).
const KIND = {
  Terra: 'region', Planitia: 'region', Planum: 'region', Vastitas: 'region',
  Mons: 'mons', Tholus: 'mons', Patera: 'mons',
  Vallis: 'canyon', Chasma: 'canyon', Labyrinthus: 'canyon', Fossa: 'canyon',
  Crater: 'crater',
};
const rankBy = (d, steps) => { for (let i = 0; i < steps.length; i++) if (d >= steps[i]) return i; return steps.length; };
const names = [];
for (const r of recs) {
  if (r.approval !== 'Adopted by IAU') continue;
  const t = r.type.split(',')[0];
  if (t === 'Albedo Feature' || t === 'Macula' || t === 'Landing site name') continue;
  const kind = KIND[t] ?? 'feature';
  const d = +r.diameter;
  let lon = +r.center_lon; if (lon > 180) lon -= 360;
  const lat = +r.center_lat;
  const rank =
    kind === 'region' ? rankBy(d, [1800, 1000, 500, 250]) :
    kind === 'mons' ? (t === 'Mons' ? rankBy(d, [400, 250, 150, 80, 40]) + 1 : rankBy(d, [300, 150, 80, 40]) + 3) :
    kind === 'canyon' ? rankBy(d, [2500, 1200, 600, 300, 150, 80]) :
    kind === 'crater' ? rankBy(d, [400, 250, 150, 90, 50, 25, 10]) + 1 :
    rankBy(d, [800, 400, 200, 100, 50]) + 2;
  const item = { kind, name: r.clean_name || r.name, lon: Math.round(lon * 100) / 100, lat: Math.round(lat * 100) / 100, rank, d: Math.round(d) };
  if (kind === 'mons' && / Mons$/.test(r.clean_name || r.name)) {
    // Summit: the highest MOLA cell within the feature's extent.
    let best = -1e9;
    const y0 = Math.max(0, Math.floor((90 - +r.max_lat) * 16)), y1 = Math.min(SH - 1, Math.ceil((90 - +r.min_lat) * 16));
    let w = +r.min_lon, e = +r.max_lon;
    if (e < w) e += 360;
    for (let y = y0; y <= y1; y++) for (let lx = w; lx <= e; lx += 1 / 16) {
      let L = lx % 360; if (L > 180) L -= 360;
      const x = Math.min(SW - 1, Math.floor((L + 180) * 16));
      best = Math.max(best, src[y * SW + x]);
    }
    if (best > -1e9) item.elev = best;
  }
  names.push(item);
}
names.sort((a, b2) => a.rank - b2.rank || b2.d - a.d);
writeFileSync(path.join(out, 'names.json'), JSON.stringify(names));
const count = (k) => names.filter((x) => x.kind === k).length;
console.log(`  ${names.length} names: ${count('region')} regions, ${count('mons')} mountains, ${count('canyon')} canyons, ${count('crater')} craters, ${count('feature')} other`);
console.log('  ' + names.filter((x) => x.elev).sort((a, b2) => b2.elev - a.elev).slice(0, 5).map((x) => `${x.name} ${x.elev} m`).join(', '));
