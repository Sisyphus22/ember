// Zoomed-in detail. When the camera comes close, Ember lays a 3 x 3 mosaic of fine elevation tiles
// (1', 30" or 15" depending on height; served and cached by the app shell from NOAA's ETOPO 2022)
// over the area in view, together with rivers and lakes drawn thin enough for that scale.
// Until a tile arrives, its part of the mosaic is filled from the built-in 4' relief, so nothing pops.
import * as THREE from 'three';

const TILE = 480, N = TILE * 3;            // mosaic of 3 x 3 tiles
const LEVEL_DEG = [8, 4, 2];               // tile size in degrees for 1', 30", 15"
const LEVEL_MAX_ALT = [0.32, 0.15, 0.075]; // camera height (Earth radii) below which a level is used
const WATER_PX = 2048;

export function createDetail({ renderer, relief, RW, RH, waterLines, uniforms, camera }) {
  const data = new Float32Array(N * N);
  const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.FloatType);
  const floatLinear = !!renderer.extensions.get('OES_texture_float_linear');
  tex.magFilter = tex.minFilter = floatLinear ? THREE.LinearFilter : THREE.NearestFilter;
  tex.needsUpdate = true;

  const wcv = document.createElement('canvas');
  wcv.width = wcv.height = WATER_PX;
  const wg = wcv.getContext('2d');
  const wtex = new THREE.CanvasTexture(wcv);
  wtex.flipY = false;
  wtex.minFilter = THREE.LinearMipmapLinearFilter;
  wtex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  Object.assign(uniforms, {
    uDetail: { value: tex },
    uDetailWater: { value: wtex },
    uDetailBox: { value: new THREE.Vector4(0, 0, 1, 1) },
    uDetailTexel: { value: new THREE.Vector2(1 / N, 1 / N) },
    uDetailOn: { value: 0 },
  });

  // Bounding boxes of the river and lake records, so a redraw only touches what is in view.
  const records = [];
  for (let k = 0; k < waterLines.length;) {
    const kind = waterLines[k], rank = waterLines[k + 1], n = waterLines[k + 2], s = k + 3;
    let x0 = 999, x1 = -999, y0 = 999, y1 = -999;
    for (let j = 0; j < n; j++) {
      const lon = waterLines[s + j * 2], lat = waterLines[s + j * 2 + 1];
      if (lon < x0) x0 = lon; if (lon > x1) x1 = lon; if (lat < y0) y0 = lat; if (lat > y1) y1 = lat;
    }
    records.push({ kind, rank, s, n, x0, x1, y0, y1 });
    k = s + n * 2;
  }

  let current = null;   // { level, ty0, tx0, deg }
  let wanted = null, wantedSince = 0;
  const cache = new Map(); // "level/ty/tx" -> Int16Array, most recent last
  let generation = 0;

  function reliefAt(lon, lat) {
    // Bilinear sample of the built-in 4' grid (cell centres).
    const fx = ((lon + 180) / 360) * RW - 0.5, fy = ((90 - lat) / 180) * RH - 0.5;
    const x0 = Math.floor(fx), y0 = Math.max(0, Math.min(RH - 2, Math.floor(fy)));
    const tx = fx - x0, ty = Math.max(0, Math.min(1, fy - y0));
    const xa = ((x0 % RW) + RW) % RW, xb = (xa + 1) % RW;
    const r0 = y0 * RW, r1 = r0 + RW;
    return (relief[r0 + xa] * (1 - tx) + relief[r0 + xb] * tx) * (1 - ty) + (relief[r1 + xa] * (1 - tx) + relief[r1 + xb] * tx) * ty;
  }

  function choose() {
    const alt = camera.position.length() - 1;
    let level = -1;
    for (let l = 0; l < 3; l++) if (alt < LEVEL_MAX_ALT[l]) level = l;
    if (level < 0) return null;
    const p = camera.position.clone().normalize();
    const lat = Math.asin(p.y) * 180 / Math.PI, lon = Math.atan2(p.x, p.z) * 180 / Math.PI;
    // Near the poles a degree of longitude is short; step down a level so the mosaic still covers the view.
    if (Math.abs(lat) > 60 && level > 0) level--;
    const deg = LEVEL_DEG[level], rows = 180 / deg, cols = 360 / deg;
    const cty = Math.max(1, Math.min(rows - 2, Math.floor((90 - lat) / deg)));
    const ctx = Math.floor((lon + 180) / deg) % cols;
    return { level, deg, rows, cols, ty0: cty - 1, tx0: (ctx - 1 + cols) % cols };
  }
  const same = (a, b) => a && b && a.level === b.level && a.ty0 === b.ty0 && a.tx0 === b.tx0;

  function placeTile(t, i, j, tile) {
    for (let r = 0; r < TILE; r++) {
      const dst = (i * TILE + r) * N + j * TILE;
      for (let c = 0; c < TILE; c++) data[dst + c] = tile[r * TILE + c];
    }
    tex.needsUpdate = true;
  }

  function build(t) {
    current = t;
    const gen = ++generation;
    const lon0 = t.tx0 * t.deg - 180, latTop = 90 - t.ty0 * t.deg, span = t.deg * 3;
    // Fill from the built-in relief first.
    for (let r = 0; r < N; r++) {
      const lat = latTop - ((r + 0.5) / N) * span;
      for (let c = 0; c < N; c++) data[r * N + c] = reliefAt(lon0 + ((c + 0.5) / N) * span, lat);
    }
    tex.needsUpdate = true;
    uniforms.uDetailBox.value.set((lon0 + 180) / 360, (90 - latTop) / 180, span / 360, span / 180);
    uniforms.uDetailTexel.value.set(span / 360 / N, span / 180 / N);
    drawWater(lon0, latTop, span, t.level);
    // Then the fine tiles, centre first.
    const order = [[1, 1], [0, 1], [1, 0], [1, 2], [2, 1], [0, 0], [0, 2], [2, 0], [2, 2]];
    for (const [i, j] of order) {
      const ty = t.ty0 + i, tx = (t.tx0 + j) % t.cols, key = `${t.level}/${ty}/${tx}`;
      if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); placeTile(t, i, j, v); continue; }
      fetch(`tiles/${key}.bin`).then((res) => (res.ok ? res.arrayBuffer() : null)).then((buf) => {
        if (!buf || buf.byteLength !== TILE * TILE * 2) return;
        const tile = new Int16Array(buf);
        cache.set(key, tile);
        while (cache.size > 64) cache.delete(cache.keys().next().value);
        if (gen === generation) placeTile(t, i, j, tile);
      }).catch(() => {});
    }
  }

  function drawWater(lon0, latTop, span, level) {
    const W = WATER_PX, px = W / span; // pixels per degree
    wg.globalCompositeOperation = 'source-over';
    wg.globalAlpha = 1;
    wg.fillStyle = '#000'; wg.fillRect(0, 0, W, W);
    wg.globalCompositeOperation = 'lighter';
    wg.lineJoin = wg.lineCap = 'round';
    const X = (lon) => ((((lon - lon0) % 360) + 540) % 360 - 180) * px, Y = (lat) => (latTop - lat) * px;
    const inView = (r) => r.y1 >= latTop - span && r.y0 <= latTop && (r.x1 - r.x0 > 180 || X(r.x1) >= 0 && X(r.x0) <= W || X(r.x0) > X(r.x1));
    const trace = (r, close) => {
      wg.beginPath();
      let px0 = 0;
      for (let j = 0; j < r.n; j++) {
        const x = X(waterLines[r.s + j * 2]), y = Y(waterLines[r.s + j * 2 + 1]);
        if (j === 0 || Math.abs(x - px0) > W) wg.moveTo(x, y); else wg.lineTo(x, y);
        px0 = x;
      }
      if (close) wg.closePath();
    };
    const kmPerPx = 111.2 / px;
    wg.fillStyle = '#00ff00';
    for (const r of records) if (r.kind === 1 && inView(r)) { trace(r, true); wg.fill(); }
    wg.strokeStyle = '#ff0000';
    for (const r of records) {
      if (r.kind !== 0 || !inView(r)) continue;
      const km = Math.max(0.35, 2.6 - r.rank * 0.22); // drawn width in km: wide for big rivers
      wg.lineWidth = Math.max(1.1, Math.min(9, km / kmPerPx));
      wg.globalAlpha = Math.min(1, 1.1 - r.rank * 0.05);
      trace(r, false); wg.stroke();
    }
    wtex.needsUpdate = true;
  }

  return {
    tick(now) {
      const t = choose();
      if (!t) { uniforms.uDetailOn.value = Math.max(0, uniforms.uDetailOn.value - 0.08); return; }
      if (!same(t, wanted)) { wanted = t; wantedSince = now; }
      // Wait until the view settles before rebuilding, so flying past doesn't fetch every tile on the way.
      if (!same(t, current) && now - wantedSince > 250) build(t);
      if (same(t, current)) uniforms.uDetailOn.value = Math.min(1, uniforms.uDetailOn.value + 0.08);
      else uniforms.uDetailOn.value = Math.max(0, uniforms.uDetailOn.value - 0.08);
    },
  };
}
