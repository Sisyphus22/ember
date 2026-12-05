// Country page: opened by clicking a country in Map mode. A flat, shaded elevation map of the country on
// its own, with its cities, rivers and lakes, and a column of facts worked out from Ember's own data:
// height, what a higher sea would flood, cities, climate and neighbours. A second country can be put
// beside it; both maps then share one height scale so they compare fairly.
import { TEMP_STOPS, hexToRgb } from './palettes.js';

const D2R = Math.PI / 180;
const TILE = 480, LEVEL_DEG = [8, 4, 2];            // detail tiles served by the app shell (see main.js)
const SEA_STEPS = [
  { level: 1, note: 'about the rise expected by 2100' },
  { level: 7, note: 'if Greenland’s ice melted' },
  { level: 66, note: 'if all ice on Earth melted' },
  { level: 200, note: '' },
];
const BAND_COLORS = ['#7fb77e', '#a7b85b', '#c7a443', '#c4842f', '#a2602a', '#7b4226', '#5e3424'];
const SNOW = '#e8e4de', BELOW = '#5f9fc6';
const MONTH3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function createCountryPage(ctx) {
  const {
    atlas, countryById, cgrid, CW, CH, relief, RW, RH, EW, EH, elev, todayOcean, countryOfCell, rowArea,
    floodLevel, tempRaw, TW, TH, population, popMeta, waterLines, borders, flyTo, fmt, fmtArea,
  } = ctx;
  const $ = (sel, el = root) => el.querySelector(sel);
  const atlasById = new Map(atlas.countries.map((c) => [c.id, c]));
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  // ---------------------------------------------------------------- page skeleton
  const root = document.createElement('section');
  root.className = 'country-page';
  root.hidden = true;
  root.innerHTML = `
    <div class="cp-main">
      <div class="cp-bar">
        <div class="cp-compare">
          <input type="search" placeholder="Compare with another country…" autocomplete="off" spellcheck="false" aria-label="Compare with another country">
          <ul class="cp-results" hidden></ul>
        </div>
        <button type="button" class="cp-btn cp-uncompare" hidden>Remove comparison</button>
        <span class="cp-spacer"></span>
        <button type="button" class="cp-btn cp-globe">Show on the globe</button>
        <button type="button" class="cp-close" aria-label="Close">×</button>
      </div>
      <div class="cp-maps"></div>
      <p class="cp-credit">Elevation: NOAA NCEI, ETOPO 2022 Global Relief Model (doi:10.25921/fd45-gt74). Borders, cities, rivers and lakes: Natural Earth. Colours show bands of height chosen for this map.</p>
    </div>
    <aside class="cp-facts"></aside>`;
  document.body.appendChild(root);

  let state = null; // { ids: [a, b?], token }
  let token = 0;
  $('.cp-close').addEventListener('click', () => close());
  $('.cp-globe').addEventListener('click', () => {
    const c = countryById.get(state.ids[0]);
    close();
    flyTo(c.lon, c.lat, 2.2);
  });
  $('.cp-uncompare').addEventListener('click', () => open(state.ids[0]));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) close(); });
  window.addEventListener('resize', () => { if (!root.hidden) render(); });

  // Compare search
  const input = $('.cp-compare input'), results = $('.cp-results');
  const allCountries = [...countryById.values()].filter((c) => atlasById.get(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  let hits = [];
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    hits = q ? allCountries.filter((c) => c.name.toLowerCase().includes(q) && c.id !== state.ids[0])
      .sort((a, b) => a.name.toLowerCase().indexOf(q) - b.name.toLowerCase().indexOf(q)).slice(0, 8) : [];
    results.innerHTML = hits.map((c, i) => `<li data-i="${i}">${flagImg(c.id, 'cp-flag-s')}${esc(c.name)}</li>`).join('');
    results.hidden = !hits.length;
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && hits[0]) pick(hits[0]); });
  results.addEventListener('pointerdown', (e) => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(hits[+li.dataset.i]); } });
  input.addEventListener('blur', () => setTimeout(() => { results.hidden = true; }, 100));
  function pick(c) { input.value = ''; results.hidden = true; open(state.ids[0], c.id); }

  function flagImg(id, cls) {
    const a = atlasById.get(id);
    return a?.flag ? `<img class="${cls}" src="flags/${a.flag}.svg" alt="">` : '';
  }

  // ---------------------------------------------------------------- open / close
  function open(id, compareId = null) {
    if (!countryById.get(id)) return;
    state = { ids: compareId ? [id, compareId] : [id] };
    root.hidden = false;
    $('.cp-uncompare').hidden = !compareId;
    render();
  }
  function close() {
    root.hidden = true;
    state = null;
    token++;
  }

  // ---------------------------------------------------------------- per-country data
  const infoCache = new Map();
  function info(id) {
    if (infoCache.has(id)) return infoCache.get(id);
    const c = countryById.get(id), a = atlasById.get(id) ?? {};
    // Land cells at 10' (today's land only).
    const cells = [];
    let area = 0;
    let lowest = Infinity;
    // Cells below 0 m right by the water are mostly fjords, lagoons and coastal shelf in the coarse grid,
    // not dry land; the real low spots (Qattara, Death Valley, the Caspian lowland) lie inland.
    const nearWater = (i) => {
      const x = i % EW, y = (i - x) / EW;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const ny = y + dy; if (ny < 0 || ny >= EH) continue;
        if (todayOcean[ny * EW + ((x + dx + EW) % EW)]) return true;
      }
      return false;
    };
    for (let i = 0; i < EW * EH; i++) {
      if (countryOfCell[i] !== id || todayOcean[i]) continue;
      cells.push(i); area += rowArea[(i / EW) | 0];
      if (elev[i] < lowest && (elev[i] >= 0 || !nearWater(i))) lowest = elev[i];
    }
    // People in 2017 (HYDE), per 0.25° cell.
    const PN = popMeta.width * popMeta.height, last = population.subarray((popMeta.years.length - 1) * PN, popMeta.years.length * PN);
    const popCells = [];
    let rawSum = 0;
    for (let i = 0; i < CW * CH; i++) {
      if (cgrid[i] !== id) continue;
      const v = last[i];
      if (v < 0.5) continue;
      const y = (i / CW) | 0, lat0 = 90 - (y * 180) / CH, lat1 = lat0 - 180 / CH;
      const cellKm2 = (2 * Math.PI * 6371 * 6371 * (Math.sin(lat0 * D2R) - Math.sin(lat1 * D2R))) / CW;
      const people = 10 ** (popMeta.logMin + ((v - 1) / 254) * popMeta.logSpan) * cellKm2;
      const ex = Math.floor((((i % CW) + 0.5) * EW) / CW), ey = Math.floor(((y + 0.5) * EH) / CH);
      popCells.push([ey * EW + ex, people]);
      rawSum += people;
    }
    const series = popMeta.countries[String(id)];
    const people = series ? series[series.length - 1] : a.pop ?? 0;
    // Monthly temperature averaged over the country's 0.5° cells.
    const temps = new Array(12).fill(0);
    let tw = 0;
    for (let y = 0; y < TH; y++) {
      const lat = 90 - ((y + 0.5) * 180) / TH, w = Math.cos(lat * D2R);
      const gy = Math.floor(((y + 0.5) * CH) / TH);
      for (let x = 0; x < TW; x++) {
        if (cgrid[gy * CW + Math.floor(((x + 0.5) * CW) / TW)] !== id) continue;
        for (let m = 0; m < 12; m++) temps[m] += (tempRaw[m * TW * TH + y * TW + x] / 10) * w;
        tw += w;
      }
    }
    if (!tw) { // a country smaller than one cell: use the cell under its label
      const x = Math.min(TW - 1, Math.floor(((c.lon + 180) / 360) * TW)), y = Math.min(TH - 1, Math.floor(((90 - c.lat) / 180) * TH));
      for (let m = 0; m < 12; m++) temps[m] = tempRaw[m * TW * TH + y * TW + x] / 10;
      tw = 1;
    } else for (let m = 0; m < 12; m++) temps[m] /= tw;
    // Neighbours: countries whose 0.25° cells touch this one's.
    const nb = new Set();
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      if (cgrid[y * CW + x] !== id) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ny = y + dy; if (ny < 0 || ny >= CH) continue;
        const o = cgrid[ny * CW + ((x + dx + CW) % CW)];
        if (o && o !== id) nb.add(o);
      }
    }
    const res = { c, a, cells, area, lowest: Number.isFinite(lowest) ? Math.max(lowest, -430) : null, popCells, rawSum, people, temps, neighbours: [...nb].map((n) => countryById.get(n)).filter(Boolean).sort((p, q) => p.name.localeCompare(q.name)), floods: null };
    infoCache.set(id, res);
    return res;
  }

  const floodCache = new Map();
  function floodsFor(inf) {
    if (inf.floods) return inf.floods;
    inf.floods = SEA_STEPS.map(({ level }) => {
      if (!floodCache.has(level)) { const w = new Uint8Array(EW * EH); floodLevel(level, w); floodCache.set(level, w); }
      const w = floodCache.get(level);
      let a = 0;
      for (const i of inf.cells) if (w[i]) a += rowArea[(i / EW) | 0];
      let p = 0;
      for (const [i, n] of inf.popCells) if (w[i] && !todayOcean[i]) p += n;
      return { share: inf.area ? a / inf.area : 0, people: inf.rawSum ? (p / inf.rawSum) * inf.people : 0 };
    });
    return inf.floods;
  }

  // ---------------------------------------------------------------- the map
  function reliefAt(lon, lat) {
    const fx = ((lon + 180) / 360) * RW - 0.5, fy = ((90 - lat) / 180) * RH - 0.5;
    const x0 = Math.floor(fx), y0 = Math.max(0, Math.min(RH - 2, Math.floor(fy)));
    const tx = fx - x0, ty = Math.max(0, Math.min(1, fy - y0));
    const xa = ((x0 % RW) + RW) % RW, xb = (xa + 1) % RW, r0 = y0 * RW, r1 = r0 + RW;
    return (relief[r0 + xa] * (1 - tx) + relief[r0 + xb] * tx) * (1 - ty) + (relief[r1 + xa] * (1 - tx) + relief[r1 + xb] * tx) * ty;
  }
  const tiles = new Map(); // "L/ty/tx" -> Int16Array | Promise
  function getTile(key) {
    if (!tiles.has(key)) {
      tiles.set(key, fetch(`tiles/${key}.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
        const t = b && b.byteLength === TILE * TILE * 2 ? new Int16Array(b) : null;
        tiles.set(key, t);
        return t;
      }).catch(() => { tiles.set(key, null); return null; }));
    }
    return tiles.get(key);
  }

  // A map's geometry: box, pixel size and which tiles give enough detail.
  function geometry(c, boxW, boxH) {
    let [x0, y0, x1, y1] = c.bbox;
    const padX = (x1 - x0) * 0.04 + 0.05, padY = (y1 - y0) * 0.04 + 0.05;
    x0 -= padX; x1 += padX; y0 = Math.max(-89.9, y0 - padY); y1 = Math.min(89.9, y1 + padY);
    const k = Math.cos(((y0 + y1) / 2) * D2R);
    const aspect = ((x1 - x0) * k) / (y1 - y0);
    let W = boxW, H = W / aspect;
    if (H > boxH) { H = boxH; W = H * aspect; }
    W = Math.max(40, Math.round(W)); H = Math.max(40, Math.round(H));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scale = Math.min(dpr, Math.sqrt(2.2e6 / (W * H)));
    const PW = Math.round(W * scale), PH = Math.round(H * scale);
    // Finest tile level whose detail is still useful at this size, with at most 16 tiles.
    const degPerPx = (x1 - x0) / PW;
    let level = -1;
    for (let L = 0; L < 3; L++) {
      const res = LEVEL_DEG[L] / TILE;
      const n = (Math.floor((90 - y0) / LEVEL_DEG[L]) - Math.floor((90 - y1) / LEVEL_DEG[L]) + 1) * (Math.floor((x1 + 180) / LEVEL_DEG[L]) - Math.floor((x0 + 180) / LEVEL_DEG[L]) + 1);
      if (n > 16) break;
      level = L;
      if (res <= degPerPx * 0.9) break;
    }
    if (degPerPx >= 1 / 15) level = -1; // the built-in 4' grid is already enough
    return { x0, x1, y0, y1, W, H, PW, PH, level };
  }

  function tileKeys(g) {
    if (g.level < 0) return [];
    const d = LEVEL_DEG[g.level], keys = [];
    for (let ty = Math.floor((90 - g.y1) / d); ty <= Math.floor((90 - g.y0) / d); ty++)
      for (let tx = Math.floor((g.x0 + 180) / d); tx <= Math.floor((g.x1 + 180) / d); tx++) keys.push(`${g.level}/${ty}/${((tx % (360 / d)) + 360 / d) % (360 / d)}`);
    return keys;
  }

  function sampleHeights(g) {
    const { PW, PH, x0, x1, y0, y1, level } = g;
    const out = new Float32Array(PW * PH);
    const d = level >= 0 ? LEVEL_DEG[level] : 0;
    for (let py = 0; py < PH; py++) {
      const lat = y1 - ((py + 0.5) / PH) * (y1 - y0);
      for (let px = 0; px < PW; px++) {
        const lon = x0 + ((px + 0.5) / PW) * (x1 - x0);
        let v = null;
        if (d) {
          const ty = Math.floor((90 - lat) / d), txr = Math.floor((lon + 180) / d), tx = ((txr % (360 / d)) + 360 / d) % (360 / d);
          const t = tiles.get(`${level}/${ty}/${tx}`);
          if (t instanceof Int16Array) {
            const fr = ((90 - ty * d - lat) / d) * TILE - 0.5, fc = ((lon + 180 - txr * d) / d) * TILE - 0.5;
            const r0 = Math.max(0, Math.min(TILE - 2, Math.floor(fr))), c0 = Math.max(0, Math.min(TILE - 2, Math.floor(fc)));
            const ar = Math.max(0, Math.min(1, fr - r0)), ac = Math.max(0, Math.min(1, fc - c0));
            const i = r0 * TILE + c0;
            v = (t[i] * (1 - ac) + t[i + 1] * ac) * (1 - ar) + (t[i + TILE] * (1 - ac) + t[i + TILE + 1] * ac) * ar;
          }
        }
        out[py * PW + px] = v ?? reliefAt(lon, lat);
      }
    }
    return out;
  }

  function rasterMask(c, g) {
    const { PW, PH, x0, x1, y0, y1 } = g;
    const mask = new Uint8Array(PW * PH);
    const [s0, n] = c.segs;
    const X = (lon) => ((lon - x0) / (x1 - x0)) * PW;
    for (let py = 0; py < PH; py++) {
      const lat = y1 - ((py + 0.5) / PH) * (y1 - y0);
      const xs = [];
      for (let k = s0; k < s0 + n; k++) {
        const ax = borders[k * 4], ay = borders[k * 4 + 1], bx = borders[k * 4 + 2], by = borders[k * 4 + 3];
        if ((ay > lat) !== (by > lat)) xs.push(X(ax + ((lat - ay) / (by - ay)) * (bx - ax)));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil(xs[k] - 0.5)), b = Math.min(PW - 1, Math.floor(xs[k + 1] - 0.5));
        for (let px = a; px <= b; px++) mask[py * PW + px] = 1;
      }
    }
    return mask;
  }

  // Nice round band limits from the spread of heights.
  function niceBreaks(values) {
    const land = values.filter((v) => v > 0).sort((a, b) => a - b);
    if (land.length < 10) return [100, 200, 500, 1000];
    const q = (f) => land[Math.min(land.length - 1, Math.floor(f * land.length))];
    const nice = (v) => {
      if (v < 10) return Math.max(1, Math.round(v));
      const m = 10 ** Math.floor(Math.log10(v));
      return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 10].map((s) => s * m).reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
    };
    const out = [];
    for (let k = 1; k <= 6; k++) {
      const b = nice(q(k / 7));
      if (b > (out[out.length - 1] ?? 0) && b < land[land.length - 1]) out.push(b);
    }
    return out.length ? out : [nice(q(0.5))];
  }
  function bandOf(v, breaks) {
    if (v < 0) return -1;
    let k = 0;
    while (k < breaks.length && v >= breaks[k]) k++;
    return k;
  }
  function bandColors(breaks) {
    const n = breaks.length + 1;
    const cols = BAND_COLORS.slice(0, n);
    if (breaks[breaks.length - 1] >= 2000) cols[n - 1] = SNOW;
    return cols.map(hexToRgb);
  }

  function paint(m, breaks) {
    const { g, hts, mask, canvas } = m;
    const { PW, PH, x0, x1, y0, y1 } = g;
    canvas.width = PW; canvas.height = PH;
    canvas.style.width = g.W + 'px'; canvas.style.height = g.H + 'px';
    const cx = canvas.getContext('2d');
    const img = cx.createImageData(PW, PH), px = img.data;
    const cols = bandColors(breaks), below = hexToRgb(BELOW);
    const latMid = (y0 + y1) / 2;
    const dxm = ((x1 - x0) / PW) * 111320 * Math.cos(latMid * D2R), dym = ((y1 - y0) / PH) * 110540;
    const z = Math.min(14, Math.max(1.6, Math.sqrt(dxm / 60)));
    const L = [-0.55, 0.55, 0.63]; // light from the north-west
    const shares = new Float64Array(breaks.length + 2);
    let total = 0;
    for (let y = 0; y < PH; y++) {
      const cosw = Math.cos((y1 - ((y + 0.5) / PH) * (y1 - y0)) * D2R);
      for (let x = 0; x < PW; x++) {
        const i = y * PW + x, h = hts[i];
        const e = hts[y * PW + Math.min(PW - 1, x + 1)], w = hts[y * PW + Math.max(0, x - 1)];
        const nn = hts[Math.max(0, y - 1) * PW + x], s = hts[Math.min(PH - 1, y + 1) * PW + x];
        const gx = ((e - w) / (2 * dxm)) * z, gy = ((nn - s) / (2 * dym)) * z;
        const len = Math.hypot(gx, gy, 1);
        const lit = (-gx * L[0] - gy * L[1] + L[2]) / len / L[2];
        let r, gg, b;
        if (mask[i]) {
          const k = bandOf(h, breaks);
          const c = k < 0 ? below : cols[k];
          const f = Math.max(0.35, Math.min(1.35, 0.3 + 0.7 * lit));
          r = c[0] * f; gg = c[1] * f; b = c[2] * f;
          if (!m.wet[i]) { shares[k + 1] += cosw; total += cosw; }
        } else if (h > 0) { // neighbouring land, quiet grey
          const f = Math.max(0.5, Math.min(1.3, 0.45 + 0.55 * lit));
          r = 46 * f; gg = 43 * f; b = 40 * f;
        } else { r = 15; gg = 21; b = 31; }
        px[i * 4] = r; px[i * 4 + 1] = gg; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    // Lakes and rivers, only over this country.
    const sx = PW / (x1 - x0), sy = PH / (y1 - y0);
    const X = (lon) => (lon - x0) * sx, Y = (lat) => (y1 - lat) * sy;
    const off = document.createElement('canvas');
    off.width = PW; off.height = PH;
    const oc = off.getContext('2d');
    const mi = oc.createImageData(PW, PH);
    for (let i = 0; i < PW * PH; i++) if (mask[i]) mi.data[i * 4 + 3] = 255;
    oc.putImageData(mi, 0, 0);
    oc.globalCompositeOperation = 'source-in';
    oc.drawImage(canvas, 0, 0);
    oc.globalCompositeOperation = 'source-atop';
    oc.lineJoin = oc.lineCap = 'round';
    const span = x1 - x0, maxRank = span < 6 ? 10 : span < 15 ? 8 : span < 35 ? 6 : 4;
    const pxScale = PW / g.W;
    for (let k = 0; k < waterLines.length;) {
      const kind = waterLines[k], rank = waterLines[k + 1], n = waterLines[k + 2], s0 = k + 3;
      k = s0 + n * 2;
      if (rank > maxRank) continue;
      let inside = false;
      for (let j = 0; j < n; j += 4) { const lo = waterLines[s0 + j * 2], la = waterLines[s0 + j * 2 + 1]; if (lo >= x0 && lo <= x1 && la >= y0 && la <= y1) { inside = true; break; } }
      if (!inside) continue;
      oc.beginPath();
      for (let j = 0; j < n; j++) { const a = X(waterLines[s0 + j * 2]), b = Y(waterLines[s0 + j * 2 + 1]); if (j) oc.lineTo(a, b); else oc.moveTo(a, b); }
      if (kind === 1) { oc.closePath(); oc.fillStyle = '#2f6595'; oc.fill(); }
      else { oc.strokeStyle = 'rgba(70, 140, 205, 0.9)'; oc.lineWidth = Math.max(0.7, 2.3 - rank * 0.2) * pxScale; oc.stroke(); }
    }
    cx.drawImage(off, 0, 0);
    // Border.
    const c = m.c, [s0, n] = c.segs;
    cx.beginPath();
    for (let k = s0; k < s0 + n; k++) { cx.moveTo(X(borders[k * 4]), Y(borders[k * 4 + 1])); cx.lineTo(X(borders[k * 4 + 2]), Y(borders[k * 4 + 3])); }
    cx.strokeStyle = 'rgba(255, 150, 110, 0.85)'; cx.lineWidth = 1.2 * pxScale; cx.stroke();
    // Cities.
    const placed = [];
    const cities = atlas.cities.filter((ct) => ct.lon >= x0 && ct.lon <= x1 && ct.lat >= y0 && ct.lat <= y1 && mask[Math.min(PH - 1, Math.floor(Y(ct.lat))) * PW + Math.min(PW - 1, Math.floor(X(ct.lon)))]);
    const fs = 12.5 * pxScale;
    cx.textBaseline = 'middle'; cx.lineJoin = 'round';
    let count = 0;
    for (const ct of cities) {
      const cx0 = X(ct.lon), cy0 = Y(ct.lat), cap = ct.capital;
      cx.font = `${cap ? 700 : 600} ${cap ? fs * 1.12 : fs}px "Segoe UI Variable Text", "Segoe UI", sans-serif`;
      const tw = cx.measureText(ct.name).width;
      const left = cx0 + 8 * pxScale + tw > PW - 2; // no room on the right: put the name on the left
      const tx0 = left ? cx0 - 7 * pxScale - tw : cx0 + 7 * pxScale;
      const box = left ? [tx0 - 2, cy0 - fs * 0.7, cx0 + 5 * pxScale, cy0 + fs * 0.7] : [cx0 - 5 * pxScale, cy0 - fs * 0.7, cx0 + 8 * pxScale + tw, cy0 + fs * 0.7];
      if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      placed.push(box);
      cx.beginPath(); cx.arc(cx0, cy0, (cap ? 4 : 2.8) * pxScale, 0, Math.PI * 2);
      cx.fillStyle = '#fff8ee'; cx.strokeStyle = 'rgba(15, 10, 8, 0.85)'; cx.lineWidth = 1.6 * pxScale; cx.fill(); cx.stroke();
      if (cap) { cx.beginPath(); cx.arc(cx0, cy0, 1.6 * pxScale, 0, Math.PI * 2); cx.fillStyle = '#c2401f'; cx.fill(); }
      cx.lineWidth = 3.2 * pxScale; cx.strokeStyle = 'rgba(15, 10, 8, 0.85)'; cx.fillStyle = '#fff4e6';
      cx.strokeText(ct.name, tx0, cy0); cx.fillText(ct.name, tx0, cy0);
      if (++count >= 24) break;
    }
    // Band legend beside the map.
    const legend = m.el.querySelector('.cp-bands');
    const rows = [];
    const allCols = bandColors(breaks);
    for (let k = breaks.length; k >= -1; k--) {
      const share = total ? shares[k + 1] / total : 0;
      if (k === -1 && share < 0.005) continue;
      const col = k < 0 ? BELOW : `rgb(${allCols[k].join(',')})`;
      const range = k < 0 ? 'below sea level' : k === 0 ? `under ${fmt(breaks[0])} m` : k === breaks.length ? `over ${fmt(breaks[k - 1])} m` : `${fmt(breaks[k - 1])}–${fmt(breaks[k])} m`;
      rows.push(`<li style="--c:${col};flex-grow:${Math.max(share, 0.04).toFixed(3)}"><span class="cp-pct">${fmt(share * 100, 0)}%</span><span class="cp-range">${range}</span></li>`);
    }
    legend.innerHTML = `<ol>${rows.join('')}</ol>`;
  }

  function stats(m) {
    let lo = Infinity, hi = -Infinity, sum = 0, n = 0, hiAt = null;
    const { hts, mask, g } = m;
    for (let i = 0; i < hts.length; i++) {
      if (!mask[i] || m.wet[i]) continue;
      const h = hts[i];
      if (h < -430) continue; // no dry land lies lower than the Dead Sea shore
      if (h < lo) lo = h;
      if (h > hi) { hi = h; hiAt = i; }
      sum += h; n++;
    }
    let peak = null;
    for (const p of atlas.places) {
      if (p.kind !== 'peak' || p.lon < g.x0 || p.lon > g.x1 || p.lat < g.y0 || p.lat > g.y1) continue;
      const i = Math.min(g.PH - 1, Math.floor(((g.y1 - p.lat) / (g.y1 - g.y0)) * g.PH)) * g.PW + Math.min(g.PW - 1, Math.floor(((p.lon - g.x0) / (g.x1 - g.x0)) * g.PW));
      if (mask[i] && (!peak || p.elev > peak.elev)) peak = p;
    }
    return { lo: n ? lo : 0, hi: n ? hi : 0, mean: n ? sum / n : 0, peak, hiAt };
  }

  function cityHeights(m) {
    const { g, mask } = m;
    const list = [];
    for (const ct of atlas.cities) {
      if (ct.lon < g.x0 || ct.lon > g.x1 || ct.lat < g.y0 || ct.lat > g.y1) continue;
      const i = Math.min(g.PH - 1, Math.floor(((g.y1 - ct.lat) / (g.y1 - g.y0)) * g.PH)) * g.PW + Math.min(g.PW - 1, Math.floor(((ct.lon - g.x0) / (g.x1 - g.x0)) * g.PW));
      if (!mask[i]) continue;
      list.push({ name: ct.name, capital: ct.capital, h: Math.max(0, m.hts[i]) });
      if (list.length >= 6) break;
    }
    return list;
  }

  // ---------------------------------------------------------------- render
  function render() {
    const my = ++token;
    const ids = state.ids;
    const maps = $('.cp-maps');
    maps.className = `cp-maps ${ids.length > 1 ? 'two' : 'one'}`;
    maps.innerHTML = ids.map((id) => `
      <figure class="cp-map">
        <span class="cp-tag">${flagImg(id, 'cp-flag-s')}${esc(countryById.get(id).name)}</span>
        <div class="cp-canvas-wrap"><canvas></canvas></div>
        <div class="cp-bands"></div>
        <span class="cp-loading" hidden>Loading finer detail…</span>
      </figure>`).join('');
    const figs = [...maps.querySelectorAll('.cp-map')];
    const ms = ids.map((id, k) => {
      const c = countryById.get(id), el = figs[k], wrap = el.querySelector('.cp-canvas-wrap');
      const g = geometry(c, wrap.clientWidth - 8, wrap.clientHeight - 8);
      const m = { id, c, el, canvas: el.querySelector('canvas'), g };
      m.mask = rasterMask(c, g);
      // Pixels over today's seas and large lakes (Ember's 10' water), left out of the height figures.
      m.wet = new Uint8Array(g.PW * g.PH);
      for (let py = 0; py < g.PH; py++) {
        const ey = Math.min(EH - 1, Math.floor(((90 - (g.y1 - ((py + 0.5) / g.PH) * (g.y1 - g.y0))) / 180) * EH));
        for (let px = 0; px < g.PW; px++) {
          const lon = g.x0 + ((px + 0.5) / g.PW) * (g.x1 - g.x0);
          const ex = ((Math.floor(((lon + 180) / 360) * EW) % EW) + EW) % EW;
          if (m.mask[py * g.PW + px] && todayOcean[ey * EW + ex]) m.wet[py * g.PW + px] = 1;
        }
      }
      m.hts = sampleHeights(g);
      return m;
    });
    const sharedBreaks = () => {
      const vals = [];
      for (const m of ms) for (let i = 0; i < m.hts.length; i += 7) if (m.mask[i] && !m.wet[i]) vals.push(m.hts[i]);
      return niceBreaks(vals);
    };
    let breaks = sharedBreaks();
    for (const m of ms) paint(m, breaks);
    renderFacts(ms);
    // Finer heights: fetch the tiles, then repaint each map once its tiles are in.
    let cached = false;
    for (const m of ms) {
      const keys = tileKeys(m.g);
      if (!keys.length) continue;
      const missing = keys.filter((k) => !(tiles.get(k) instanceof Int16Array));
      if (!missing.length) { cached = true; continue; }
      const loading = m.el.querySelector('.cp-loading');
      loading.hidden = false;
      Promise.all(keys.map(getTile)).then(() => {
        if (my !== token) return;
        loading.hidden = true;
        m.hts = sampleHeights(m.g);
        breaks = sharedBreaks();
        for (const mm of ms) paint(mm, breaks);
        renderFacts(ms);
      });
    }
    if (cached) { // tiles already on hand were used by sampleHeights above; nothing more to fetch
      breaks = sharedBreaks();
      for (const m of ms) paint(m, breaks);
    }
  }

  // ---------------------------------------------------------------- facts column
  function tempColor(t) {
    const s = TEMP_STOPS;
    if (t <= s[0].t) return s[0].color;
    for (let i = 1; i < s.length; i++) if (t <= s[i].t) {
      const f = (t - s[i - 1].t) / (s[i].t - s[i - 1].t), a = hexToRgb(s[i - 1].color), b = hexToRgb(s[i].color);
      return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * f)).join(',')})`;
    }
    return s[s.length - 1].color;
  }
  const people = (n) => (n >= 1e9 ? `${fmt(n / 1e9, 2)} billion` : n >= 1e6 ? `${fmt(n / 1e6, 1)} million` : n >= 1e4 ? fmt(Math.round(n / 1000) * 1000) : fmt(Math.round(n / 10) * 10));
  const pct = (s) => (s === 0 ? '0 %' : s < 0.001 ? '< 0.1 %' : `${fmt(s * 100, s < 0.1 ? 1 : 0)} %`);

  function climateChart(temps) {
    const lo = Math.min(-10, ...temps), hi = Math.max(30, ...temps);
    const Y = (t) => 70 - ((t - lo) / (hi - lo)) * 64;
    const bars = temps.map((t, m) => {
      const y = Y(t);
      return `<rect x="${m * 22 + 3}" y="${Math.min(y, Y(0)).toFixed(1)}" width="16" height="${Math.max(1.5, Math.abs(Y(0) - y)).toFixed(1)}" rx="3" fill="${tempColor(t)}"><title>${MONTHS[m]}: ${fmt(t, 1)} °C</title></rect>` +
        `<text x="${m * 22 + 11}" y="86" text-anchor="middle">${MONTH3[m][0]}</text>`;
    }).join('');
    return `<svg class="cp-climate" viewBox="0 0 264 92" role="img" aria-label="Average temperature by month"><line x1="0" x2="264" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" />${bars}</svg>`;
  }

  function renderFacts(ms) {
    const facts = root.querySelector('.cp-facts');
    const infos = ms.map((m) => ({ m, inf: info(m.id), st: stats(m) }));
    if (infos.length === 1) {
      const [{ m, inf, st }] = infos;
      const { c, a } = inf;
      const t = inf.temps, mean = t.reduce((p, q) => p + q, 0) / 12;
      const cold = t.indexOf(Math.min(...t)), warm = t.indexOf(Math.max(...t));
      const fl = floodsFor(inf);
      const cities = cityHeights(m);
      const firstWet = SEA_STEPS.findIndex((s, k) => fl[k].share >= 0.001);
      facts.innerHTML = `
        <header class="cp-head">${flagImg(m.id, 'cp-flag')}<div><h2>${esc(c.name)}</h2><p>${esc([a.subregion, a.continent].filter((v, i, arr) => v && arr.indexOf(v) === i).join(' · '))}</p></div></header>
        <dl class="cp-kv">
          ${a.capital ? `<dt>Capital</dt><dd>${esc(a.capital)}</dd>` : ''}
          <dt>People (2017)</dt><dd>${people(inf.people)}</dd>
          <dt>Land area</dt><dd>${fmtArea(inf.area)}</dd>
          ${inf.area > 0 ? `<dt>People per km²</dt><dd>${fmt(inf.people / inf.area, inf.people / inf.area < 10 ? 1 : 0)}</dd>` : ''}
          ${a.big?.length ? `<dt>Largest cities</dt><dd>${a.big.map(esc).join(', ')}</dd>` : ''}
        </dl>
        <h3>Height</h3>
        <p>${esc(c.name)}’s land rises from ${fmt(Math.round(inf.lowest ?? st.lo))} m to ${fmt(Math.round(st.hi))} m above sea level, and lies ${fmt(Math.round(st.mean))} m high on average.${st.peak ? ` Its best-known peak is ${esc(st.peak.name)}, ${fmt(st.peak.elev)} m.` : ''}</p>
        <h3>If the sea rose</h3>
        ${firstWet < 0 ? `<p>Even a sea 200 m higher than today would not reach ${esc(c.name)}’s land${st.lo > 0 ? '' : ' (its low ground is cut off from the ocean)'}.</p>` : `
        <table class="cp-table"><thead><tr><th>Sea level</th><th>Land under water</th><th>People living there</th></tr></thead><tbody>
          ${SEA_STEPS.map((s, k) => `<tr><td>+${s.level} m${s.note ? `<small>${s.note}</small>` : ''}</td><td>${pct(fl[k].share)}</td><td>${people(fl[k].people)}</td></tr>`).join('')}
        </tbody></table>
        <p class="cp-note">From Ember’s 10′ sea-level model, which leaves out tides, defences and land sinking or rising.</p>`}
        ${cities.length ? `<h3>Cities and their height</h3><ul class="cp-cities">${cities.map((ct) => `<li><span>${esc(ct.name)}${ct.capital ? ' <small>capital</small>' : ''}</span><span>${fmt(Math.round(ct.h))} m</span></li>`).join('')}</ul>` : ''}
        <h3>Climate</h3>
        <p>Average temperature over the country, 1991–2020: ${MONTHS[cold]} is the coldest month at ${fmt(t[cold], 1)} °C and ${MONTHS[warm]} the warmest at ${fmt(t[warm], 1)} °C. Over the year it averages ${fmt(mean, 1)} °C.</p>
        ${climateChart(t)}
        ${inf.neighbours.length ? `<h3>Neighbours</h3><div class="cp-chips">${inf.neighbours.map((n) => `<button type="button" data-open="${n.id}">${flagImg(n.id, 'cp-flag-s')}${esc(n.name)}</button><button type="button" class="cp-vs" data-vs="${n.id}" title="Compare ${esc(c.name)} with ${esc(n.name)}">vs</button>`).join('')}</div>` : ''}`;
    } else {
      const rows = [];
      const both = (label, f) => rows.push(`<tr><th>${label}</th>${infos.map((x) => `<td>${f(x)}</td>`).join('')}</tr>`);
      both('Capital', ({ inf }) => esc(inf.a.capital ?? '–'));
      both('People (2017)', ({ inf }) => people(inf.people));
      both('Land area', ({ inf }) => fmtArea(inf.area));
      both('People per km²', ({ inf }) => fmt(inf.area ? inf.people / inf.area : 0, 0));
      both('Lowest land', ({ inf, st }) => `${fmt(Math.round(inf.lowest ?? st.lo))} m`);
      both('Highest land', ({ st }) => `${fmt(Math.round(st.hi))} m`);
      both('Average height', ({ st }) => `${fmt(Math.round(st.mean))} m`);
      SEA_STEPS.slice(1, 3).forEach((s) => {
        const k = SEA_STEPS.indexOf(s);
        both(`Under water at +${s.level} m`, ({ inf }) => pct(floodsFor(inf)[k].share));
      });
      both('Warmest month', ({ inf }) => { const t = inf.temps, w = t.indexOf(Math.max(...t)); return `${MONTH3[w]}, ${fmt(t[w], 1)} °C`; });
      both('Coldest month', ({ inf }) => { const t = inf.temps, w = t.indexOf(Math.min(...t)); return `${MONTH3[w]}, ${fmt(t[w], 1)} °C`; });
      both('Yearly average', ({ inf }) => `${fmt(inf.temps.reduce((p, q) => p + q, 0) / 12, 1)} °C`);
      facts.innerHTML = `
        <header class="cp-head cp-head-two">${infos.map(({ m, inf }) => `<div>${flagImg(m.id, 'cp-flag')}<h2>${esc(inf.c.name)}</h2></div>`).join('<span class="cp-vs-big">vs</span>')}</header>
        <table class="cp-table cp-compare-table"><tbody>${rows.join('')}</tbody></table>
        <h3>Climate</h3>
        ${infos.map(({ inf }) => `<p class="cp-climate-name">${esc(inf.c.name)}</p>${climateChart(inf.temps)}`).join('')}
        <p class="cp-note">Both maps use the same bands of height, so their colours can be compared directly.</p>`;
    }
    facts.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => open(+b.dataset.open)));
    facts.querySelectorAll('[data-vs]').forEach((b) => b.addEventListener('click', () => open(state.ids[0], +b.dataset.vs)));
  }

  return { open, close, get isOpen() { return !root.hidden; } };
}
