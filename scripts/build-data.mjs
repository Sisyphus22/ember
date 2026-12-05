// Downloads open datasets and converts them into the compact binary grids Ember ships with.
// Run with: npm run data
//
//   app/data/elevation.bin    Int16, 2160 x 1080, metres, row 0 = 90°N, col 0 = 180°W  (ETOPO 2022, NOAA NCEI)
//   app/data/temperature.bin  Int16, 12 x 720 x 360, tenths of °C, same orientation     (GHCN_CAMS + NCEP/NCAR, NOAA PSL)
//   app/data/borders.bin      Float32 pairs (lon, lat) of line segments                  (Natural Earth 50m)
//   app/data/countries.json   name, centroid and bounding box of each country           (Natural Earth 50m)

import { mkdir, writeFile, readFile, stat, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = path.join(root, 'data-raw');
const outDir = path.join(root, 'app', 'data');
await mkdir(rawDir, { recursive: true });
await mkdir(outDir, { recursive: true });

async function fetchCached(name, url) {
  const file = path.join(rawDir, name);
  if (existsSync(file) && (await stat(file)).size > 0) return readFile(file, 'utf8');
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      process.stdout.write(`  fetching ${name} (try ${attempt})… `);
      // curl copes better than fetch with the long, slow responses of these data servers.
      execFileSync('curl', ['-sS', '--fail', '--http1.1', '-m', '600', '-o', file + '.part', url]);
      await rename(file + '.part', file);
      const text = await readFile(file, 'utf8');
      console.log(`${(text.length / 1e6).toFixed(1)} MB`);
      return text;
    } catch (e) {
      console.log(`failed: ${e.message}`);
      if (attempt === 4) throw e;
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
}

// Parses the data rows of an OPeNDAP / ERDDAP ".asc"/".ascii" response: lines like "[i][j], v, v, v".
function parseAsciiRows(text, varPrefix) {
  const start = text.indexOf(varPrefix);
  const body = text.slice(start).split('\n').slice(1);
  const rows = [];
  for (const line of body) {
    if (!line.startsWith('[')) break;
    const parts = line.split(',');
    rows.push(parts.slice(1).map(Number));
  }
  return rows;
}

// ---------------------------------------------------------------- Elevation (ETOPO 2022)
const EW = 2160, EH = 1080, STRIDE = 40; // 15" * 40 = 10 arc-minutes
async function buildElevation() {
  console.log('Elevation: ETOPO 2022 (NOAA NCEI) via ERDDAP');
  const out = new Int16Array(EW * EH);
  const bands = 8;
  const rowsPerBand = EH / bands;
  for (let b = 0; b < bands; b++) {
    // Rows in the source run south -> north; index 0 is the southernmost row.
    const i0 = b * rowsPerBand * STRIDE;
    const i1 = ((b + 1) * rowsPerBand - 1) * STRIDE;
    const url = `https://coastwatch.pfeg.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.asc?z%5B${i0}:${STRIDE}:${i1}%5D%5B0:${STRIDE}:${(EW - 1) * STRIDE}%5D`;
    const text = await fetchCached(`etopo_band${b}.asc`, url);
    const rows = parseAsciiRows(text, 'z.z[');
    if (rows.length !== rowsPerBand || rows[0].length !== EW) throw new Error(`unexpected ETOPO band shape ${rows.length}x${rows[0]?.length}`);
    rows.forEach((r, k) => {
      const southIndex = b * rowsPerBand + k;
      const y = EH - 1 - southIndex;
      for (let x = 0; x < EW; x++) out[y * EW + x] = Math.round(r[x]);
    });
  }
  await writeFile(path.join(outDir, 'elevation.bin'), Buffer.from(out.buffer));
  return out;
}

// ---------------------------------------------------------------- Temperature (GHCN_CAMS land + NCEP ocean)
const TW = 720, TH = 360;
async function buildTemperature(elev) {
  console.log('Temperature: GHCN_CAMS 1991–2020 (land) + NCEP/NCAR reanalysis (sea), NOAA PSL');
  // One request per month: the server cuts off responses for the whole year at once.
  const land = [];
  for (let m = 0; m < 12; m++) {
    const t = await fetchCached(
      `ghcncams_ltm_1991_2020_m${m}.ascii`,
      `https://psl.noaa.gov/thredds/dodsC/Datasets/ghcncams/Derived/air.mon.ltm.1991-2020.nc.ascii?air%5B${m}:1:${m}%5D%5B0:1:359%5D%5B0:1:719%5D`,
    );
    land.push(...parseAsciiRows(t, 'air.air['));
  }
  const seaText = await fetchCached(
    'ncep_air_mon_ltm.ascii',
    'https://psl.noaa.gov/thredds/dodsC/Datasets/ncep.reanalysis.derived/surface/air.mon.ltm.nc.ascii?air%5B0:1:11%5D%5B0:1:72%5D%5B0:1:143%5D',
  );
  // land: 12*360 rows of 720, lat 89.75 -> -89.75, lon 0.25 -> 359.75 (K)
  const sea = parseAsciiRows(seaText, 'air.air['); // 12*73 rows of 144, lat 90 -> -90, lon 0 -> 357.5 (°C)
  if (land.length !== 12 * 360 || sea.length !== 12 * 73) throw new Error('unexpected temperature shapes');

  const out = new Int16Array(12 * TW * TH);
  const seaAt = (m, lat, lon) => {
    const fy = (90 - lat) / 2.5, fx = (((lon % 360) + 360) % 360) / 2.5;
    const y0 = Math.min(71, Math.floor(fy)), x0 = Math.floor(fx) % 144, x1 = (x0 + 1) % 144;
    const ty = fy - y0, tx = fx - Math.floor(fx);
    const r0 = sea[m * 73 + y0], r1 = sea[m * 73 + y0 + 1];
    return (r0[x0] * (1 - tx) + r0[x1] * tx) * (1 - ty) + (r1[x0] * (1 - tx) + r1[x1] * tx) * ty;
  };
  const elevAt = (lat, lon) => {
    const y = Math.min(EH - 1, Math.floor(((90 - lat) / 180) * EH));
    const x = Math.min(EW - 1, Math.floor(((lon + 180) / 360) * EW));
    return elev[y * EW + x];
  };
  // Ground height averaged over 2.5° boxes, standing in for the reanalysis model's own terrain.
  const BW = 144, BH = 72, box = new Float64Array(BW * BH), cnt = new Float64Array(BW * BH);
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
    const b = Math.floor((y * BH) / EH) * BW + Math.floor((x * BW) / EW);
    box[b] += Math.max(0, elev[y * EW + x]); cnt[b]++;
  }
  for (let b = 0; b < box.length; b++) box[b] /= cnt[b];
  const smoothAt = (lat, lon) => {
    const fy = Math.min(BH - 1.001, Math.max(0, ((90 - lat) / 180) * BH - 0.5));
    const fx = ((lon + 180) / 360) * BW - 0.5;
    const y0 = Math.floor(fy), ty = fy - y0, x0 = Math.floor(fx), tx = fx - x0;
    const g = (yy, xx) => box[yy * BW + ((xx % BW) + BW) % BW];
    return (g(y0, x0) * (1 - tx) + g(y0, x0 + 1) * tx) * (1 - ty) + (g(y0 + 1, x0) * (1 - tx) + g(y0 + 1, x0 + 1) * tx) * ty;
  };
  let replaced = 0;
  for (let m = 0; m < 12; m++) {
    for (let y = 0; y < TH; y++) {
      const lat = 89.75 - y * 0.5;
      const row = land[m * 360 + y];
      for (let x = 0; x < TW; x++) {
        const lon = -179.75 + x * 0.5;
        const srcX = (x + 360) % 720; // our col 0 is 180°W = source lon 180.25
        let v = row[srcX];
        // Reanalysis near-surface air already sits on the model's smooth 2.5° terrain; correct it with
        // 6.5 °C/km only for how far the real ground lies above or below that terrain.
        const fallback = seaAt(m, lat, lon) - 0.0065 * (Math.max(0, elevAt(lat, lon)) - smoothAt(lat, lon));
        let c = v > -1e30 && v < 400 ? v - 273.15 : fallback;
        // GHCN_CAMS has a few corrupt patches (e.g. 50–60 °C in the Colombian Amazon). Where the station
        // grid disagrees wildly with the reanalysis, trust the reanalysis.
        if (Math.abs(c - fallback) > 12 || c > 40) { c = Math.min(fallback, 40); replaced++; }
        out[m * TW * TH + y * TW + x] = Math.round(c * 10);
      }
    }
  }
  console.log(`  ${replaced} of ${12 * TW * TH} cells replaced as implausible`);
  await writeFile(path.join(outDir, 'temperature.bin'), Buffer.from(out.buffer));
}

// ---------------------------------------------------------------- Borders and country index (Natural Earth)
async function buildBorders() {
  console.log('Borders: Natural Earth 50m admin 0 countries');
  const text = await fetchCached(
    'ne_50m_admin_0_countries.geojson',
    'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',
  );
  const gj = JSON.parse(text);
  const segs = [];
  const countries = [];
  for (const f of gj.features) {
    const p = f.properties;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const segStart = segs.length / 4;
    let area = 0, cx = 0, cy = 0;
    const parts = [];
    for (const poly of polys) {
      for (const ring of poly) {
        for (let i = 1; i < ring.length; i++) {
          const [x0, y0] = ring[i - 1], [x1, y1] = ring[i];
          segs.push(x0, y0, x1, y1);
        }
      }
      const outer = poly[0];
      let a = 0, sx = 0, sy = 0, px0 = 180, py0 = 90, px1 = -180, py1 = -90;
      for (let i = 0; i < outer.length - 1; i++) {
        const [x0, y0] = outer[i], [x1, y1] = outer[i + 1];
        const cr = x0 * y1 - x1 * y0;
        a += cr; sx += (x0 + x1) * cr; sy += (y0 + y1) * cr;
        px0 = Math.min(px0, x0); px1 = Math.max(px1, x0); py0 = Math.min(py0, y0); py1 = Math.max(py1, y0);
      }
      parts.push({ a: Math.abs(a), box: [px0, py0, px1, py1] });
      // Centre on the largest polygon so overseas territories don't pull it away.
      if (Math.abs(a) > Math.abs(area)) { area = a; cx = sx / (3 * a); cy = sy / (3 * a); }
    }
    // The view box covers the main landmass and any part at least 15% its size.
    let minX = 180, minY = 90, maxX = -180, maxY = -90;
    for (const part of parts) {
      if (part.a < Math.abs(area) * 0.15) continue;
      minX = Math.min(minX, part.box[0]); minY = Math.min(minY, part.box[1]);
      maxX = Math.max(maxX, part.box[2]); maxY = Math.max(maxY, part.box[3]);
    }
    countries.push({
      name: p.NAME_EN || p.NAME,
      iso: p.ISO_A3 !== '-99' ? p.ISO_A3 : p.ADM0_A3,
      continent: p.CONTINENT,
      pop: p.POP_EST,
      lon: +cx.toFixed(3), lat: +cy.toFixed(3),
      bbox: [minX, minY, maxX, maxY].map((v) => +v.toFixed(3)),
      segs: [segStart, segs.length / 4 - segStart],
    });
  }
  // Country lookup grid (0.25°): each cell holds 1 + the index of the country covering it, 0 for none.
  // Filled scanline by scanline with the even-odd rule, so each polygon is crossed once per row.
  const CW = 1440, CH = 720;
  const grid = new Uint8Array(CW * CH);
  gj.features.forEach((f, idx) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) {
      for (let y = 0; y < CH; y++) {
        const lat = 90 - (y + 0.5) * (180 / CH);
        const xs = [];
        for (const ring of poly) {
          for (let i = 1; i < ring.length; i++) {
            const [x0, y0] = ring[i - 1], [x1, y1] = ring[i];
            if ((y0 > lat) !== (y1 > lat)) xs.push(x0 + ((lat - y0) / (y1 - y0)) * (x1 - x0));
          }
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const c0 = Math.max(0, Math.ceil((xs[k] + 180) / (360 / CW) - 0.5));
          const c1 = Math.min(CW - 1, Math.floor((xs[k + 1] + 180) / (360 / CW) - 0.5));
          for (let c = c0; c <= c1; c++) grid[y * CW + c] = idx + 1;
        }
      }
    }
  });
  // The grid indexes features in file order; store that order alongside the sorted list.
  countries.forEach((c, i) => (c.id = i + 1));
  countries.sort((a, b) => a.name.localeCompare(b.name));
  await writeFile(path.join(outDir, 'countrygrid.bin'), Buffer.from(grid.buffer));
  await writeFile(path.join(outDir, 'borders.bin'), Buffer.from(new Float32Array(segs).buffer));
  await writeFile(path.join(outDir, 'countries.json'), JSON.stringify(countries));
  console.log(`  ${segs.length / 4} segments, ${countries.length} countries`);
}

// ---------------------------------------------------------------- Sea level history (Spratt & Lisiecki 2016)
async function buildSeaLevel() {
  console.log('Sea level history: Spratt & Lisiecki (2016) stack, NOAA NCEI');
  const text = await fetchCached('spratt2016.txt', 'https://www.ncei.noaa.gov/pub/data/paleo/contributions_by_author/spratt2016/spratt2016.txt');
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith('age_calkaBP'));
  const levels = [];
  for (const line of lines.slice(start + 1)) {
    const c = line.trim().split(/\t/);
    if (c.length < 6) continue;
    levels[+c[0]] = +(+c[5]).toFixed(1); // SeaLev_longPC1, metres relative to today, one value per thousand years
  }
  // Used as published. Its first few thousand years sit a few metres high (within its uncertainty);
  // Ember uses a separate Holocene curve for the last 12,000 years.
  await writeFile(path.join(outDir, 'sealevel.json'), JSON.stringify(levels));
  console.log(`  ${levels.length} values, 0–${levels.length - 1} ka`);
}

const elev = await buildElevation();
await buildSeaLevel();
await buildTemperature(elev);
await buildBorders();
console.log('Done.');
