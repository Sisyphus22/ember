// Draws Ember's icon (a glowing ember-coloured planet) and writes build/icon.png. No dependencies.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const S = 512;
const px = Buffer.alloc(S * S * 4);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

const L = (() => { const v = [-0.5, 0.55, 0.67]; const n = Math.hypot(...v); return v.map((c) => c / n); })();
const SS = 3; // supersampling per axis
for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = ((x + (sx + 0.5) / SS) / S) * 2 - 1, v = 1 - ((y + (sy + 0.5) / SS) / S) * 2;
      const R = 0.80, d = Math.hypot(u, v);
      let cr = 0, cg = 0, cb = 0, ca = 0;
      // Outer glow
      const glow = Math.pow(clamp(1 - (d - R) / 0.2), 2.4) * (d > R ? 1 : 0);
      if (glow > 0) { cr = 1.0; cg = 0.45; cb = 0.15; ca = glow * 0.55; }
      if (d <= R) {
        const nx = u / R, ny = v / R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const diff = clamp(nx * L[0] + ny * L[1] + nz * L[2]);
        // Bands of "latitude" give the sphere a planet's grain.
        const lat = Math.asin(ny), lon = Math.atan2(nx, nz);
        const grid = Math.max(smooth(0.93, 1, Math.abs(Math.cos(lat * 6))), smooth(0.95, 1, Math.abs(Math.cos(lon * 4)))) * 0.18;
        const t = Math.pow(diff, 1.25);
        cr = mix(0.38, 1.0, smooth(0, 0.6, t));
        cg = mix(0.06, 0.86, smooth(0.25, 1, t) * 0.95);
        cb = mix(0.04, 0.45, smooth(0.6, 1, t));
        cr = cr * (1 - grid) + grid * 1.0; cg = cg * (1 - grid) + grid * 0.75; cb = cb * (1 - grid) + grid * 0.45;
        // Hot rim on the shadow side
        const rim = Math.pow(1 - nz, 3) * (1 - diff);
        cr += rim * 0.9; cg += rim * 0.35; cb += rim * 0.1;
        const edge = smooth(R, R - 0.008, d);
        ca = Math.max(ca * (1 - edge), edge);
      }
      r += cr * ca; g += cg * ca; b += cb * ca; a += ca;
    }
    const n = SS * SS, i = (y * S + x) * 4;
    const A = a / n;
    px[i] = Math.round(clamp(A ? r / a : 0) * 255);
    px[i + 1] = Math.round(clamp(A ? g / a : 0) * 255);
    px[i + 2] = Math.round(clamp(A ? b / a : 0) * 255);
    px[i + 3] = Math.round(clamp(A) * 255);
  }
}

// Minimal PNG encoder.
const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const byte of buf) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const raw = Buffer.alloc(S * (S * 4 + 1));
for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; px.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4); }
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'build', 'icon.png');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, png);
console.log('wrote', out);
