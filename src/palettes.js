// Colour scales. Each is baked into a 1-D texture the globe shader samples.
import * as THREE from 'three';

export const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// Height bands, sea floor to summits. `max` is the upper bound in metres.
export const ELEV_BANDS = [
  { max: -6000, label: 'Over 6,000 m deep', color: '#081428' },
  { max: -4000, label: '4,000–6,000 m deep', color: '#0d2142' },
  { max: -2000, label: '2,000–4,000 m deep', color: '#14335e' },
  { max: -200, label: '200–2,000 m deep', color: '#1f4f80' },
  { max: 0, label: '0–200 m deep', color: '#3a7ba3' },
  { max: 200, label: '0–200 m', color: '#3f7348' },
  { max: 500, label: '200–500 m', color: '#6f9150' },
  { max: 1000, label: '500–1,000 m', color: '#b0a65e' },
  { max: 2000, label: '1,000–2,000 m', color: '#c4874c' },
  { max: 3000, label: '2,000–3,000 m', color: '#93573a' },
  { max: Infinity, label: 'Over 3,000 m', color: '#e9e1d8' },
];

// Smooth version: colour stops at fixed heights.
const ELEV_SMOOTH = [
  [-11000, '#050c1c'], [-6000, '#0a1a36'], [-4000, '#10284e'], [-2000, '#1a3f6c'], [-200, '#2a6290'], [0, '#5b9cc0'],
  [1, '#356b40'], [200, '#4f8048'], [500, '#86a05a'], [1000, '#bfae66'], [2000, '#c38550'], [3000, '#8f5a40'],
  [4500, '#b8a79a'], [6000, '#f4eee8'], [9000, '#ffffff'],
];

export const TEMP_STOPS = [
  { t: -40, color: '#2a1856' }, { t: -28, color: '#2f3f95' }, { t: -15, color: '#3a7cc8' }, { t: -5, color: '#8cc6e6' },
  { t: 0, color: '#e6f3f7' }, { t: 8, color: '#f1e7a3' }, { t: 16, color: '#f7c066' }, { t: 24, color: '#f08a3c' },
  { t: 32, color: '#d24a25' }, { t: 40, color: '#7d1717' },
];

// Height -> 0..1 texture coordinate. A square-root scale gives the shallow and low bands room.
export function elevToT(h) {
  return 0.5 + Math.sign(h) * Math.sqrt(Math.min(Math.abs(h), 11000) / 11000) * 0.5;
}
function tToElev(t) {
  const s = (t - 0.5) * 2;
  return Math.sign(s) * s * s * 11000;
}

function sampleStops(stops, v) {
  if (v <= stops[0][0]) return hexToRgb(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [v0, c0] = stops[i - 1], [v1, c1] = stops[i];
      const t = (v - v0) / (v1 - v0), a = hexToRgb(c0), b = hexToRgb(c1);
      return a.map((x, k) => x + (b[k] - x) * t);
    }
  }
  return hexToRgb(stops[stops.length - 1][1]);
}

export function buildPaletteTexture(kind) {
  const N = 2048;
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    let rgb;
    if (kind === 'temperature') {
      rgb = sampleStops(TEMP_STOPS.map((s) => [s.t, s.color]), -45 + t * 90);
    } else {
      const h = tToElev(t);
      if (kind === 'elevation-stepped') {
        const band = ELEV_BANDS.find((b) => h < b.max) ?? ELEV_BANDS[ELEV_BANDS.length - 1];
        rgb = hexToRgb(band.color);
      } else {
        rgb = sampleStops(ELEV_SMOOTH, h);
      }
    }
    data.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
  }
  const tex = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = kind === 'elevation-stepped' ? THREE.NearestFilter : THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
