// Ember — renderer: the globe, its data modes and the interface around it.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLOBE_VERT, GLOBE_FRAG, ATMOS_VERT, ATMOS_FRAG } from './shaders.js';
import { buildPaletteTexture, ELEV_BANDS, TEMP_STOPS, hexToRgb } from './palettes.js';
import { setSeaStack } from './history.js';
import { createHistoryMode } from './historyMode.js';
import { createDetail } from './detail.js';
import { createLabels } from './labels.js';
import { createCountryPage } from './countryPage.js';
import { createAnimalsMode } from './animalsMode.js';
import { createCrimeMode } from './crimeMode.js';
import { createMars } from './mars.js';

const EW = 2160, EH = 1080;   // elevation grid
const TW = 720, TH = 360;     // temperature grid
const CW = 1440, CH = 720;    // country grid
const EARTH_R = 6371;          // km
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const fmtArea = (km2) => (km2 >= 1e6 ? `${fmt(km2 / 1e6, 2)} M km²` : `${fmt(Math.round(km2 / 100) * 100)} km²`);

// ------------------------------------------------------------------ data loading
async function loadBin(name, Type) {
  const res = await fetch(`data/${name}`);
  if (!res.ok) throw new Error(`Could not load ${name}`);
  return new Type(await res.arrayBuffer());
}

async function loadGz(name) {
  const res = await fetch(`data/${name}`);
  if (!res.ok) throw new Error(`Could not load ${name}`);
  return new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

const [elev, tempRaw, borders, cgrid, countries, seaStack, popMeta, population, reliefBytes, waterBytes, landBorders, atlas, mapColor] = await Promise.all([
  loadBin('elevation.bin', Int16Array),
  loadBin('temperature.bin', Int16Array),
  loadBin('borders.bin', Float32Array),
  loadBin('countrygrid.bin', Uint8Array),
  fetch('data/countries.json').then((r) => r.json()),
  fetch('data/sealevel.json').then((r) => r.json()),
  fetch('data/population.json').then((r) => r.json()),
  loadGz('population.bin.gz'),
  loadGz('relief.bin.gz'),
  loadGz('water.bin.gz'),
  loadBin('landborders.bin', Float32Array),
  fetch('data/atlas.json').then((r) => r.json()),
  loadBin('mapcolor.bin', Uint8Array),
]);
// Detailed terrain (4'): only for drawing; the 10' grid above drives sea level and statistics.
const RW = 5400, RH = 2700;
const relief = new Int16Array(reliefBytes.buffer, reliefBytes.byteOffset, RW * RH);
const waterLines = new Float32Array(waterBytes.buffer, waterBytes.byteOffset, waterBytes.byteLength / 4);
setSeaStack(Float32Array.from(seaStack));
const countryById = new Map(countries.map((c) => [c.id, c]));

// Area of one elevation cell in each row (km²); cells shrink towards the poles.
const rowArea = new Float64Array(EH);
for (let y = 0; y < EH; y++) {
  const lat0 = (Math.PI / 2) - (y / EH) * Math.PI, lat1 = (Math.PI / 2) - ((y + 1) / EH) * Math.PI;
  rowArea[y] = (2 * Math.PI * EARTH_R * EARTH_R * (Math.sin(lat0) - Math.sin(lat1))) / EW;
}
const countryOfCell = new Uint8Array(EW * EH);
for (let y = 0; y < EH; y++) {
  const cy = Math.floor((y * CH) / EH);
  for (let x = 0; x < EW; x++) countryOfCell[y * EW + x] = cgrid[cy * CW + Math.floor((x * CW) / EW)];
}

// ------------------------------------------------------------------ sea level model
// The world ocean today: every connected body of water at or below 0 m that is large enough to be a sea.
// Small enclosed depressions (Dead Sea, Qattara, Death Valley) stay land.
const NBR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const queue = new Int32Array(EW * EH);
function floodFrom(seedTest, passable, out) {
  out.fill(0);
  let head = 0, tail = 0;
  for (let i = 0; i < EW * EH; i++) if (seedTest(i)) { out[i] = 1; queue[tail++] = i; }
  while (head < tail) {
    const i = queue[head++], x = i % EW, y = (i - x) / EW;
    for (const [dx, dy] of NBR) {
      const ny = y + dy;
      if (ny < 0 || ny >= EH) continue;
      const j = ny * EW + ((x + dx + EW) % EW);
      if (!out[j] && passable(j)) { out[j] = 1; queue[tail++] = j; }
    }
  }
}
const todayOcean = new Uint8Array(EW * EH); // water today: seas and the large lakes
const seaSource = new Uint8Array(EW * EH);  // only the seas: where rising water comes from
const lakes = new Uint8Array(EW * EH);      // lakes keep their water whatever the sea does
{
  // Label components of cells at or below sea level and keep the big ones.
  const label = new Int32Array(EW * EH).fill(-1);
  const sizes = [];
  for (let s = 0; s < EW * EH; s++) {
    if (label[s] !== -1 || elev[s] > 0) continue;
    const id = sizes.length;
    let head = 0, tail = 0;
    queue[tail++] = s; label[s] = id;
    while (head < tail) {
      const i = queue[head++], x = i % EW, y = (i - x) / EW;
      for (const [dx, dy] of NBR) {
        const ny = y + dy;
        if (ny < 0 || ny >= EH) continue;
        const j = ny * EW + ((x + dx + EW) % EW);
        if (label[j] === -1 && elev[j] <= 0) { label[j] = id; queue[tail++] = j; }
      }
    }
    sizes.push(tail);
  }
  // Below-sea-level bodies that are not the sea. In ETOPO the big lakes carry their lake-floor depth, and
  // a few desert basins lie below 0 m while being dry. Boxes are [south, west, north, east].
  const LAKES = [[36, 46, 48, 56], [41, -93, 50, -75], [51, 103, 56, 110], [31, 35, 32, 36]]; // Caspian, Great Lakes, Baikal, Dead Sea
  const DRY = [[28.5, 25, 31, 30], [-30.5, 135.5, -27, 139], [41.5, 88, 43.5, 90.5], [12, 39.5, 15, 42], [35.5, -117.5, 37, -116.5]]; // Qattara, Eyre, Turpan, Afar, Death Valley
  const inBox = (boxes, lat, lon) => boxes.some(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e);
  const center = new Map();
  for (let i = 0; i < EW * EH; i++) {
    const id = label[i];
    if (id < 0) continue;
    const c = center.get(id) ?? { x: 0, y: 0 };
    c.x += i % EW; c.y += (i / EW) | 0;
    center.set(id, c);
  }
  const kind = new Map();
  for (const [id, c] of center) {
    if (sizes[id] < 20) continue;
    const lat = 90 - ((c.y / sizes[id] + 0.5) * 180) / EH, lon = ((c.x / sizes[id] + 0.5) * 360) / EW - 180;
    kind.set(id, inBox(DRY, lat, lon) ? 'dry' : inBox(LAKES, lat, lon) ? 'lake' : 'sea');
  }
  for (let i = 0; i < EW * EH; i++) {
    const k = kind.get(label[i]);
    if (k === 'sea') { todayOcean[i] = 1; seaSource[i] = 1; }
    else if (k === 'lake') { todayOcean[i] = 1; lakes[i] = 1; }
  }
}
let landToday = 0;
for (let i = 0; i < EW * EH; i++) if (!todayOcean[i]) landToday += rowArea[(i / EW) | 0];

const water = new Uint8Array(EW * EH);
function computeWater(level) {
  if (level >= 0) floodFrom((i) => seaSource[i] === 1, (j) => elev[j] <= level, water);
  else floodFrom((i) => seaSource[i] === 1 && elev[i] <= level, (j) => elev[j] <= level, water);
  for (let i = 0; i < EW * EH; i++) water[i] |= lakes[i];
}

// ------------------------------------------------------------------ three.js scene
const canvas = $('globe');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const floatLinear = !!renderer.extensions.get('OES_texture_float_linear');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.01, 200);
const HOME = new THREE.Vector3(0.9, 1.2, 3.9).normalize().multiplyScalar(4.2); // starts looking at Africa and Europe
camera.position.copy(HOME);

const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1.04;
controls.maxDistance = 9;
controls.autoRotateSpeed = 0.35;

// Detailed elevation as a float texture (metres).
// Stored as half floats (2 bytes, ~4 m steps at Everest's height) to keep graphics memory down.
const elevH = new Uint16Array(RW * RH);
{
  const lut = new Uint16Array(65536); // every Int16 height maps to one half float
  for (let v = -32768; v < 32768; v++) lut[v + 32768] = THREE.DataUtils.toHalfFloat(v);
  for (let i = 0; i < elevH.length; i++) elevH[i] = lut[relief[i] + 32768];
}
const elevTex = new THREE.DataTexture(elevH, RW, RH, THREE.RedFormat, THREE.HalfFloatType);
elevTex.magFilter = elevTex.minFilter = THREE.LinearFilter;
elevTex.wrapS = THREE.RepeatWrapping;
elevTex.needsUpdate = true;

// Water mask: R = water at the chosen sea level, G = water today, B = lake.
const maskData = new Uint8Array(EW * EH * 4);
const maskTex = new THREE.DataTexture(maskData, EW, EH, THREE.RGBAFormat, THREE.UnsignedByteType);
maskTex.magFilter = maskTex.minFilter = THREE.LinearFilter;
maskTex.wrapS = THREE.RepeatWrapping;

// Rivers (R) and lakes (G) from Natural Earth 1:10m, drawn once into a large texture.
function buildWaterTexture() {
  const W = 4096, H = 2048; // close up, detail.js draws rivers sharper for the area in view
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = g.lineCap = 'round';
  const X = (lon) => ((lon + 180) / 360) * W, Y = (lat) => ((90 - lat) / 180) * H;
  const lakes = [], rivers = [];
  for (let k = 0; k < waterLines.length;) {
    const kind = waterLines[k], rank = waterLines[k + 1], n = waterLines[k + 2];
    (kind === 1 ? lakes : rivers).push([rank, k + 3, n]);
    k += 3 + n * 2;
  }
  const trace = (start, n, close) => {
    g.beginPath();
    let plon = 0;
    for (let j = 0; j < n; j++) {
      const lon = waterLines[start + j * 2], lat = waterLines[start + j * 2 + 1];
      if (j === 0 || Math.abs(lon - plon) > 180) g.moveTo(X(lon), Y(lat)); else g.lineTo(X(lon), Y(lat));
      plon = lon;
    }
    if (close) g.closePath();
  };
  g.fillStyle = '#00ff00';
  for (const [, start, n] of lakes) { trace(start, n, true); g.fill(); }
  g.strokeStyle = '#ff0000';
  rivers.sort((a, b) => b[0] - a[0]);
  for (const [rank, start, n] of rivers) {
    g.lineWidth = Math.max(0.7, 1.9 - rank * 0.15);
    g.globalAlpha = Math.min(1, 1.15 - rank * 0.06);
    trace(start, n, false); g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false; // row 0 is the north, as in the data textures
  tex.wrapS = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}
const waterTex = buildWaterTexture();

// Political map: a soft colour for each country, from Natural Earth's seven-colour scheme, so
// neighbours never share a colour. Alpha marks land that belongs to a country.
function buildPoliticalTexture() {
  const PAL = ['#f2d27e', '#bfe0a0', '#f3b49c', '#cdb8e6', '#f6c2d8', '#e6cfa6', '#a9dccb'].map(hexToRgb);
  const px = new Uint8Array(CW * CH * 4);
  for (let i = 0; i < CW * CH; i++) {
    const k = mapColor[i];
    if (!k) continue;
    const [r, g, b] = PAL[(k - 1) % PAL.length];
    px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(px, CW, CH, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// Temperature for the current (possibly fractional) month, °C.
const tempF = new Float32Array(TW * TH);
const tempTex = new THREE.DataTexture(tempF, TW, TH, THREE.RedFormat, THREE.FloatType);
tempTex.magFilter = tempTex.minFilter = floatLinear ? THREE.LinearFilter : THREE.NearestFilter;
tempTex.wrapS = THREE.RepeatWrapping;

const uniforms = {
  uElev: { value: elevTex },
  uMask: { value: maskTex },
  uOverlay: { value: null },
  uPolit: { value: buildPoliticalTexture() },
  uWater: { value: waterTex },
  uRivers: { value: 1 },
  uTemp: { value: tempTex },
  uPalElev: { value: buildPaletteTexture('elevation-smooth') },
  uPalElevStep: { value: buildPaletteTexture('elevation-stepped') },
  uPalTemp: { value: buildPaletteTexture('temperature') },
  uMode: { value: 0 },
  uSea: { value: 0 },
  uExag: { value: 30 },
  uStepped: { value: 1 },
  uLight: { value: new THREE.Vector3(1, 1, 1).normalize() },
  uTexel: { value: new THREE.Vector2(1 / RW, 1 / RH) },
  uMaskTexel: { value: new THREE.Vector2(1 / EW, 1 / EH) },
  uCamPos: { value: camera.position },
};

const globe = new THREE.Mesh(
  new THREE.SphereGeometry(1, 2048, 1024),
  new THREE.ShaderMaterial({ vertexShader: GLOBE_VERT, fragmentShader: GLOBE_FRAG, uniforms }),
);
scene.add(globe);

const atmosphere = new THREE.Mesh(
  new THREE.SphereGeometry(1.075, 96, 48),
  new THREE.ShaderMaterial({
    vertexShader: ATMOS_VERT, fragmentShader: ATMOS_FRAG, uniforms: { uNoir: { value: 0 } },
    side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }),
);
scene.add(atmosphere);

// A quiet starfield.
{
  const n = 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 60 + Math.random() * 40;
    const s = Math.sqrt(1 - u * u);
    pos.set([r * s * Math.cos(t), r * u, r * s * Math.sin(t)], i * 3);
    const warm = Math.random();
    const b = 0.35 + Math.random() * 0.65;
    col.set([b, b * (0.85 + 0.15 * warm), b * (0.75 + 0.25 * (1 - warm))], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.8 })));
}

// ------------------------------------------------------------------ borders
const D2R = Math.PI / 180;
function lonLatToVec(lon, lat, r, out = new THREE.Vector3()) {
  const cl = Math.cos(lat * D2R);
  return out.set(cl * Math.sin(lon * D2R) * r, Math.sin(lat * D2R) * r, cl * Math.cos(lon * D2R) * r);
}
function elevAt(lon, lat) {
  const y = Math.min(EH - 1, Math.max(0, Math.floor(((90 - lat) / 180) * EH)));
  const x = Math.min(EW - 1, Math.max(0, Math.floor((((lon + 180) % 360 + 360) % 360 / 360) * EW)));
  return { h: elev[y * EW + x], i: y * EW + x };
}
// Highest detailed height around a point, so lines drawn on the globe stay above the terrain.
function reliefMax(lon, lat) {
  const cy = Math.floor(((90 - lat) / 180) * RH), cx = Math.floor((((lon + 180) % 360 + 360) % 360 / 360) * RW);
  let m = -11000;
  for (let dy = -2; dy <= 2; dy++) {
    const y = Math.min(RH - 1, Math.max(0, cy + dy));
    for (let dx = -2; dx <= 2; dx++) m = Math.max(m, relief[y * RW + ((cx + dx + RW) % RW)]);
  }
  return m;
}
function surfaceRadius(lon, lat) {
  const { i } = elevAt(lon, lat);
  let s = todayOcean[i] ? 0 : Math.max(reliefMax(lon, lat), 0);
  if ((uniforms.uMode.value === 0 || uniforms.uMode.value === 3) && water[i]) s = uniforms.uSea.value;
  return 1 + (uniforms.uExag.value * Math.max(s, 0)) / (EARTH_R * 1000) + 0.0012;
}

const borderGeo = new THREE.BufferGeometry();
const borderPos = new Float32Array((landBorders.length / 4) * 6);
borderGeo.setAttribute('position', new THREE.BufferAttribute(borderPos, 3));
const borderLines = new THREE.LineSegments(borderGeo, new THREE.LineBasicMaterial({ color: 0xfff1e2, transparent: true, opacity: 0.32 }));
scene.add(borderLines);

const highlightGeo = new THREE.BufferGeometry();
const highlightLines = new THREE.LineSegments(highlightGeo, new THREE.LineBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.95 }));
highlightLines.renderOrder = 2;
scene.add(highlightLines);
let highlighted = null;

const tmpV = new THREE.Vector3();
function writeSegments(target, start, count, offset = 0, src = borders) {
  for (let s = 0; s < count; s++) {
    const k = (start + s) * 4;
    const lon0 = src[k], lat0 = src[k + 1], lon1 = src[k + 2], lat1 = src[k + 3];
    lonLatToVec(lon0, lat0, surfaceRadius(lon0, lat0), tmpV); target.set([tmpV.x, tmpV.y, tmpV.z], (offset + s) * 6);
    lonLatToVec(lon1, lat1, surfaceRadius(lon1, lat1), tmpV); target.set([tmpV.x, tmpV.y, tmpV.z], (offset + s) * 6 + 3);
  }
}
function updateBorders() {
  writeSegments(borderPos, 0, landBorders.length / 4, 0, landBorders);
  borderGeo.attributes.position.needsUpdate = true;
  borderGeo.computeBoundingSphere();
  if (highlighted) setHighlight(highlighted);
}
function setHighlight(country) {
  highlighted = country;
  const [start, count] = country.segs;
  const pos = new Float32Array(count * 6);
  writeSegments(pos, start, count);
  // Lift the highlight a touch so it sits on top of the ordinary border.
  for (let i = 0; i < pos.length; i += 3) { tmpV.fromArray(pos, i).multiplyScalar(1.0008).toArray(pos, i); }
  highlightGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  highlightGeo.computeBoundingSphere();
}

// ------------------------------------------------------------------ state updates
let mode = 0;
let seaLevel = 0;
let month = 0;

function sliderToLevel(v) {
  const t = v / 1000;
  if (t < 0.2) return -130 * (1 - t / 0.2);
  const u = (t - 0.2) / 0.8;
  return 1000 * u * u;
}
function levelToSlider(level) {
  if (level < 0) return (1 - level / -130) * 0.2 * 1000;
  return (0.2 + 0.8 * Math.sqrt(level / 1000)) * 1000;
}
function roundLevel(l) {
  const a = Math.abs(l);
  const step = a < 10 ? 0.1 : a < 100 ? 1 : a < 300 ? 5 : 10;
  return Math.round(l / step) * step;
}

const SEA_PRESETS = [
  { level: -120, label: 'Ice age −120 m', caption: 'The last glacial maximum, about 20,000 years ago, with sea level about 120 m lower than today' },
  { level: 0, label: 'Today', caption: 'Present-day coastline' },
  { level: 1, label: '+1 m', caption: 'Around the upper range projected for 2100 under high emissions' },
  { level: 7, label: 'Greenland +7 m', caption: 'If the whole Greenland ice sheet melted' },
  { level: 66, label: 'All ice +66 m', caption: 'If every glacier and ice sheet on Earth melted, Antarctica included' },
  { level: 200, label: '+200 m', caption: 'A drowned world, beyond anything ice could cause' },
];

let seaRaf = 0;
function setSeaLevel(level, { fromSlider = false } = {}) {
  seaLevel = roundLevel(level);
  uniforms.uSea.value = seaLevel;
  $('sea-value').textContent = `${seaLevel > 0 ? '+' : seaLevel < 0 ? '−' : '±'}${fmt(Math.abs(seaLevel), Math.abs(seaLevel) < 10 && seaLevel % 1 ? 1 : 0)}`;
  const preset = SEA_PRESETS.find((p) => Math.abs(p.level - seaLevel) < 0.05);
  $('sea-caption').textContent = preset ? preset.caption
    : seaLevel < 0 ? 'Sea level lower than today: land in sand colour was sea floor'
    : 'Land in ember colour would lie below the water';
  for (const b of document.querySelectorAll('#sea-presets button')) b.setAttribute('aria-pressed', String(+b.dataset.level === seaLevel));
  if (!fromSlider) { $('sea-slider').value = levelToSlider(seaLevel); }
  paintRange($('sea-slider'));
  cancelAnimationFrame(seaRaf);
  seaRaf = requestAnimationFrame(() => applyWater(seaLevel));
}

// Recomputes the water mask for a sea level; the sea-level panel's figures only in that mode.
function applyWater(level) {
  uniforms.uSea.value = level;
  computeWater(level);
  let flooded = 0, exposed = 0;
  const byCountry = new Float64Array(256);
  for (let i = 0; i < EW * EH; i++) {
    const w = water[i], o = todayOcean[i];
    maskData[i * 4] = w ? 255 : 0;
    maskData[i * 4 + 1] = o ? 255 : 0;
    maskData[i * 4 + 2] = lakes[i] ? 255 : 0;
    maskData[i * 4 + 3] = 255;
    if (w && !o) { const a = rowArea[(i / EW) | 0]; flooded += a; byCountry[countryOfCell[i]] += a; }
    else if (o && !w) exposed += rowArea[(i / EW) | 0];
  }
  maskTex.needsUpdate = true;
  updateBorders();
  if (level !== seaLevel) return;

  const rows = [];
  if (seaLevel > 0) {
    rows.push(['Land under water', fmtArea(flooded), 'hot']);
    rows.push(['Share of today’s land', `${fmt((flooded / landToday) * 100, flooded / landToday < 0.01 ? 2 : 1)} %`, 'hot']);
    const top = [...byCountry.entries()].filter(([id, a]) => id > 0 && a > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
    for (const [id, a] of top) rows.push([countryById.get(id)?.name ?? '—', fmtArea(a)]);
  } else if (seaLevel < 0) {
    rows.push(['Sea floor turned dry land', fmtArea(exposed), 'hot']);
    rows.push(['Land area compared with today', `+${fmt((exposed / landToday) * 100, 1)} %`, 'hot']);
  } else {
    rows.push(['Land surface today', fmtArea(landToday)]);
    rows.push(['Share of the Earth', `${fmt((landToday / 510.07e6) * 100, 1)} %`]);
  }
  $('sea-stats').innerHTML = rows.map(([k, v, c]) => `<dt>${k}</dt><dd class="${c ?? ''}">${v}</dd>`).join('');
}

function setMonth(m) {
  month = ((m % 12) + 12) % 12;
  const m0 = Math.floor(month), m1 = (m0 + 1) % 12, t = month - m0;
  const a = m0 * TW * TH, b = m1 * TW * TH;
  for (let i = 0; i < TW * TH; i++) tempF[i] = (tempRaw[a + i] * (1 - t) + tempRaw[b + i] * t) / 10;
  tempTex.needsUpdate = true;
  $('month-name').textContent = t < 0.15 || t > 0.85 ? MONTHS[Math.round(month) % 12] : `${MONTHS[m0]} → ${MONTHS[m1]}`;
  $('month-slider').value = month;
  paintRange($('month-slider'));
  updateTempStats();
}

let tempStatsTimer = 0;
function updateTempStats() {
  clearTimeout(tempStatsTimer);
  tempStatsTimer = setTimeout(() => {
    let hot = { v: -1e9 }, cold = { v: 1e9 }, landA = 0, freeze = 0, scorch = 0;
    for (let y = 0; y < TH; y++) {
      const lat = 89.75 - y * 0.5, area = Math.cos(lat * D2R);
      for (let x = 0; x < TW; x++) {
        const lon = -179.75 + x * 0.5;
        const { i } = elevAt(lon, lat);
        if (todayOcean[i]) continue;
        const v = tempF[y * TW + x];
        landA += area;
        if (v < 0) freeze += area;
        if (v >= 30) scorch += area;
        if (v > hot.v) hot = { v, lon, lat, c: countryOfCell[i] };
        if (v < cold.v) cold = { v, lon, lat, c: countryOfCell[i] };
      }
    }
    const where = (p) => countryById.get(p.c)?.name ?? (p.lat < -60 ? 'Antarctica' : 'open land');
    $('temp-stats').innerHTML = [
      ['Hottest land', `${fmt(hot.v, 1)} °C`, 'hot'], ['', where(hot)],
      ['Coldest land', `${fmt(cold.v, 1)} °C`], ['', where(cold)],
      ['Land below freezing', `${fmt((freeze / landA) * 100, 0)} %`],
      ['Land at 30 °C or more', `${fmt((scorch / landA) * 100, 0)} %`, 'hot'],
    ].map(([k, v, c]) => `<dt>${k}</dt><dd class="${c ?? ''}">${v}</dd>`).join('');
  }, 60);
}

function setMode(m) {
  mode = m;
  uniforms.uMode.value = m;
  for (const b of document.querySelectorAll('.modes button')) b.setAttribute('aria-selected', String(+b.dataset.mode === m));
  for (const s of document.querySelectorAll('.mode-body')) s.hidden = +s.dataset.for !== m;
  $('ro-sea-row').hidden = m !== 0 && m !== 3;
  $('event-card').hidden = true;
  labels.enabled = namesByMode[m];
  $('show-names').checked = namesByMode[m];
  borderLines.material.opacity = m === 4 ? 0.75 : 0.32;
  borderLines.material.color.set(m === 4 ? 0x5b4636 : 0xfff1e2);
  if (m !== 4) countryPage.close();
  if (m === 5) animals.enter(); else animals.leave();
  if (m === 6) crime.enter(); else crime.leave();
  atmosphere.material.uniforms.uNoir.value = m === 6 ? 1 : 0;
  if (m === 3) history.enter();
  else if (uniforms.uSea.value !== seaLevel) applyWater(seaLevel);
  updateBorders();
}

function paintRange(el) {
  const p = ((el.value - el.min) / (el.max - el.min)) * 100;
  el.style.setProperty('--fill', `${p}%`);
}

// ------------------------------------------------------------------ legends
function buildElevationLegend() {
  const share = new Float64Array(ELEV_BANDS.length);
  let total = 0;
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
    const h = elev[y * EW + x];
    const k = ELEV_BANDS.findIndex((b) => h < b.max);
    share[k === -1 ? ELEV_BANDS.length - 1 : k] += rowArea[y];
    total += rowArea[y];
  }
  const maxShare = Math.max(...share);
  $('elev-legend').innerHTML = ELEV_BANDS.slice().reverse().map((b, ri) => {
    const i = ELEV_BANDS.length - 1 - ri, p = (share[i] / total) * 100;
    return `<li><span class="sw" style="background:${b.color}"></span><span>${b.label}</span>` +
      `<span class="bar"><i style="width:${(share[i] / maxShare) * 100}%"></i></span><span class="pct">${fmt(p, p < 1 ? 1 : 0)} %</span></li>`;
  }).join('');
}
function buildTempRamp() {
  const stops = TEMP_STOPS.map((s) => `${s.color} ${((s.t + 40) / 80) * 100}%`).join(', ');
  $('temp-ramp').style.background = `linear-gradient(90deg, ${stops})`;
}

// ------------------------------------------------------------------ hover readout
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const unitSphere = new THREE.Sphere(new THREE.Vector3(), 1);
let lastPointer = null;

function updateReadout() {
  if (!lastPointer) return;
  pointer.set((lastPointer.x / window.innerWidth) * 2 - 1, -(lastPointer.y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.ray.intersectSphere(unitSphere, tmpV);
  if (!hit) {
    $('ro-place').textContent = 'Hover over the globe';
    for (const id of ['ro-pos', 'ro-elev', 'ro-temp', 'ro-sea']) $(id).textContent = '–';
    return;
  }
  const lat = Math.asin(hit.y) / D2R, lon = Math.atan2(hit.x, hit.z) / D2R;
  if (planet === 'mars') {
    if (!mars.loaded) return;
    const r = mars.readout(lon, lat);
    $('ro-place').textContent = r.place;
    $('ro-pos').textContent = `${fmt(Math.abs(lat), 2)}° ${lat >= 0 ? 'N' : 'S'}, ${fmt(Math.abs(lon), 2)}° ${lon >= 0 ? 'E' : 'W'}`;
    $('ro-elev').textContent = r.height;
    [[$('ro-temp-label'), $('ro-temp')], [$('ro-sea-label'), $('ro-sea')]].forEach(([k, v], j) => { k.textContent = r.rows[j][0]; v.textContent = r.rows[j][1]; });
    return;
  }
  const { h, i } = elevAt(lon, lat);
  const c = countryById.get(countryOfCell[i]);
  const ocean = todayOcean[i];
  $('ro-place').textContent = c ? c.name : ocean ? oceanName(lon, lat) : lat < -60 ? 'Antarctica' : 'Land';
  $('ro-pos').textContent = `${fmt(Math.abs(lat), 2)}° ${lat >= 0 ? 'N' : 'S'}, ${fmt(Math.abs(lon), 2)}° ${lon >= 0 ? 'E' : 'W'}`;
  $('ro-elev').textContent = h < 0 && ocean ? `${fmt(-h)} m deep` : `${fmt(h)} m`;
  const tx = Math.min(TW - 1, Math.floor(((lon + 180) / 360) * TW)), ty = Math.min(TH - 1, Math.floor(((90 - lat) / 180) * TH));
  $('ro-temp-label').textContent = `Temp. in ${MONTHS[Math.round(month) % 12].slice(0, 3)}`;
  $('ro-temp').textContent = `${fmt(tempF[ty * TW + tx], 1)} °C`;
  if (mode === 3) {
    const [[l1, v1], [l2, v2]] = history.describe(lon, lat, countryOfCell[i]);
    $('ro-temp-label').textContent = l1; $('ro-temp').textContent = v1;
    $('ro-sea-label').textContent = l2; $('ro-sea').textContent = v2;
    const hs = history.seaLevel;
    if (ocean || water[i]) $('ro-elev').textContent = water[i] ? `${fmt(Math.max(0, hs - h))} m under the sea` : `${fmt(h)} m (dry land then)`;
    return;
  }
  $('ro-sea-label').textContent = 'At this sea level';
  if (mode === 0) {
    const w = water[i];
    $('ro-sea').textContent = ocean && w ? `${fmt(seaLevel - h)} m of water`
      : ocean && !w ? 'Dry land (exposed sea floor)'
      : w ? `Flooded, ${fmt(seaLevel - h, seaLevel - h < 10 ? 1 : 0)} m deep`
      : `${fmt(h - seaLevel, h - seaLevel < 10 ? 1 : 0)} m above the water`;
  }
}
function oceanName(lon, lat) {
  if (lat > 66) return 'Arctic Ocean';
  if (lat < -58) return 'Southern Ocean';
  if (lon > 20 && lon < 115 && lat < 28) return 'Indian Ocean';
  if (lon >= 115 && lon < 147 && lat < -30) return 'Indian Ocean';
  if (lon > -70 && lon <= 20) return lat > 0 ? 'North Atlantic Ocean' : 'South Atlantic Ocean';
  if (lon > -100 && lon <= -70 && lat > 8) return 'North Atlantic Ocean';
  return lat > 0 ? 'North Pacific Ocean' : 'South Pacific Ocean';
}
canvas.addEventListener('pointermove', (e) => { lastPointer = { x: e.clientX, y: e.clientY }; updateReadout(); });
canvas.addEventListener('pointerleave', () => { lastPointer = null; $('ro-place').textContent = 'Hover over the globe'; });

// ------------------------------------------------------------------ fly-to
let flight = null;
function flyTo(lon, lat, dist) {
  const from = camera.position.clone();
  const to = lonLatToVec(lon, lat, 1).multiplyScalar(dist);
  flight = { from, to, t0: performance.now(), dur: 1400 };
  controls.autoRotate = false;
  $('auto-spin').checked = false;
}
function stepFlight(now) {
  if (!flight) return;
  const t = Math.min(1, (now - flight.t0) / flight.dur);
  const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const r0 = flight.from.length(), r1 = flight.to.length();
  const dir = flight.from.clone().normalize().lerp(flight.to.clone().normalize(), e).normalize();
  // Pull back a little mid-flight so long hops feel like a hop, not a slide.
  const lift = Math.sin(Math.PI * e) * 0.35 * flight.from.angleTo(flight.to);
  camera.position.copy(dir.multiplyScalar(r0 + (r1 - r0) * e + lift));
  if (t >= 1) flight = null;
}

// ------------------------------------------------------------------ search
const searchEl = $('search'), resultsEl = $('search-results');
let results = [], activeResult = 0;
function renderResults() {
  resultsEl.hidden = results.length === 0;
  resultsEl.innerHTML = results.map((c, i) =>
    `<li role="option" data-i="${i}" aria-selected="${i === activeResult}">${c.name}<small>${c.continent ?? ''}</small></li>`).join('');
}
function chooseCountry(c) {
  if (planet === 'mars') { searchEl.value = c.name; results = []; renderResults(); mars.choose(c); searchEl.blur(); return; }
  searchEl.value = c.name;
  results = []; renderResults();
  const [x0, y0, x1, y1] = c.bbox;
  const span = Math.max(x1 - x0, (y1 - y0) * 1.4);
  const dist = Math.min(4.6, Math.max(1.55, 1.35 + span / 32));
  flyTo(c.lon, c.lat, dist);
  setHighlight(c);
  searchEl.blur();
}
searchEl.addEventListener('input', () => {
  const q = searchEl.value.trim().toLowerCase();
  if (!q) { results = []; renderResults(); return; }
  if (planet === 'mars') { results = mars.loaded ? mars.search(q) : []; activeResult = 0; renderResults(); return; }
  results = countries
    .filter((c) => c.name.toLowerCase().includes(q) || c.iso?.toLowerCase() === q)
    .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || (b.pop - a.pop))
    .slice(0, 8);
  activeResult = 0; renderResults();
});
searchEl.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { activeResult = Math.min(results.length - 1, activeResult + 1); renderResults(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { activeResult = Math.max(0, activeResult - 1); renderResults(); e.preventDefault(); }
  else if (e.key === 'Enter' && results[activeResult]) chooseCountry(results[activeResult]);
  else if (e.key === 'Escape') { results = []; renderResults(); searchEl.blur(); }
});
resultsEl.addEventListener('pointerdown', (e) => {
  const li = e.target.closest('li');
  if (li) { e.preventDefault(); chooseCountry(results[+li.dataset.i]); }
});
searchEl.addEventListener('blur', () => setTimeout(() => { results = []; renderResults(); }, 120));

// ------------------------------------------------------------------ controls wiring
for (const b of document.querySelectorAll('.modes button')) b.addEventListener('click', () => setMode(+b.dataset.mode));

$('sea-presets').innerHTML = SEA_PRESETS.map((p) => `<button type="button" data-level="${p.level}" aria-pressed="false">${p.label}</button>`).join('');
for (const b of document.querySelectorAll('#sea-presets button')) b.addEventListener('click', () => setSeaLevel(+b.dataset.level));
$('sea-slider').addEventListener('input', (e) => setSeaLevel(sliderToLevel(+e.target.value), { fromSlider: true }));

$('elev-stepped').addEventListener('change', (e) => { uniforms.uStepped.value = e.target.checked ? 1 : 0; });

let playing = false, lastPlay = 0;
$('month-slider').addEventListener('input', (e) => setMonth(+e.target.value));
$('month-play').addEventListener('click', () => {
  playing = !playing;
  $('month-play').textContent = playing ? '❚❚' : '▶';
  $('month-play').setAttribute('aria-label', playing ? 'Pause' : 'Play through the year');
  lastPlay = performance.now();
});

// The relief slider sets the exaggeration seen from orbit; close up it eases towards a quarter of
// that, so low coasts and hills don't turn into walls when you look at them from nearby.
let userExag = 30, bordersExag = 30;
const exagFor = (alt) => userExag * Math.min(1, Math.max(0.25, alt / 0.45));
$('relief').addEventListener('input', (e) => {
  userExag = +e.target.value;
  uniforms.uExag.value = exagFor(camera.position.length() - 1);
  bordersExag = uniforms.uExag.value;
  $('relief-out').textContent = `${e.target.value}×`;
  paintRange(e.target);
  clearTimeout(reliefTimer);
  reliefTimer = setTimeout(updateBorders, 80);
});
let reliefTimer = 0;
$('show-borders').addEventListener('change', (e) => { borderLines.visible = e.target.checked && planet === 'earth'; });
$('show-rivers').addEventListener('change', (e) => { uniforms.uRivers.value = e.target.checked ? 1 : 0; });
$('auto-spin').addEventListener('change', (e) => { controls.autoRotate = e.target.checked; });
$('reset-view').addEventListener('click', () => {
  flyTo(Math.atan2(HOME.x, HOME.z) / D2R, Math.asin(HOME.y / HOME.length()) / D2R, HOME.length());
  highlighted = null; highlightGeo.deleteAttribute('position');
});
$('open-sources').addEventListener('click', () => $('sources-dialog').showModal());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  if (['1', '2', '3', '4', '5', '6', '7'].includes(e.key)) { if (planet === 'mars') setPlanet('earth'); setMode(+e.key - 1); }
  if (e.key === 'm' || e.key === 'M') setPlanet(planet === 'mars' ? 'earth' : 'mars');
  if (e.key === '/' ) { e.preventDefault(); searchEl.focus(); }
});

// ------------------------------------------------------------------ main loop
const lightView = new THREE.Vector3(-0.55, 0.55, 0.9).normalize();
function frame(now) {
  stepFlight(now);
  const alt = camera.position.length() - 1;
  controls.rotateSpeed = Math.min(1, 0.04 + 0.26 * alt);
  controls.zoomSpeed = 0.6 + 0.2 * alt;
  controls.update();
  uniforms.uExag.value = exagFor(alt);
  if (Math.abs(uniforms.uExag.value - bordersExag) > 0.06 * userExag) {
    bordersExag = uniforms.uExag.value;
    clearTimeout(reliefTimer);
    reliefTimer = setTimeout(updateBorders, 60);
  }
  // Light follows the camera, from its upper left, so the side you look at is always lit.
  uniforms.uLight.value.copy(lightView).applyQuaternion(camera.quaternion).normalize();
  if (planet === 'mars') mars.tick(userExag, uniforms.uLight.value);
  else { detail.tick(now); labels.tick(); }
  animals.tick(now);
  crime.tick();
  if (playing) {
    const dt = (now - lastPlay) / 1000; lastPlay = now;
    setMonth(month + dt * 1.2);
  }
  history.tick(now, mode === 3 && planet === 'earth');
  if (flight || controls.autoRotate) updateReadout();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ history
const history = createHistoryMode({
  elev, EW, EH, lakes, population, popMeta, countryById, uniforms, camera, flyTo, fmt, paintRange,
  onSeaLevel: (level) => { if (mode === 3) applyWater(level); },
});

const detail = createDetail({ renderer, relief, RW, RH, waterLines, uniforms, camera });

// ------------------------------------------------------------------ names and the country page
const labels = createLabels({ camera, atlas, fontFamily: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif' });
const namesByMode = [false, false, false, false, true, false, false]; // Map mode shows names from the start
$('show-names').addEventListener('change', (e) => {
  if (planet === 'mars') { mars.names = e.target.checked; return; }
  namesByMode[mode] = e.target.checked; labels.enabled = e.target.checked;
});
const countryPage = createCountryPage({
  atlas, countryById, cgrid, CW, CH, relief, RW, RH, EW, EH, elev, todayOcean, countryOfCell, rowArea,
  floodLevel: (level, out) => {
    floodFrom((i) => seaSource[i] === 1, (j) => elev[j] <= level, out);
    for (let i = 0; i < EW * EH; i++) out[i] |= lakes[i];
  },
  tempRaw, TW, TH, population, popMeta, waterLines, borders, flyTo, fmt, fmtArea,
});

const animals = createAnimalsMode({ camera, canvas, flyTo, fmt, paintRange });
const crime = createCrimeMode({ camera, flyTo });

// ------------------------------------------------------------------ Mars
let planet = 'earth';
const mars = createMars({ scene, camera, flyTo, fmt, paintRange, fontFamily: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif', atmosVert: ATMOS_VERT });
async function setPlanet(p) {
  if (p === planet) return;
  planet = p;
  const onMars = p === 'mars';
  for (const b of document.querySelectorAll('.planet button')) b.setAttribute('aria-selected', String(b.dataset.planet === p));
  document.body.classList.toggle('on-mars', onMars);
  $('mars-body').hidden = !onMars;
  searchEl.placeholder = onMars ? 'Fly to a place on Mars…' : 'Fly to a country…';
  searchEl.value = ''; results = []; renderResults();
  if (onMars) {
    countryPage.close();
    animals.leave();
    crime.leave();
    atmosphere.material.uniforms.uNoir.value = 0;
    labels.enabled = false; labels.tick();
    $('event-card').hidden = true;
    globe.visible = atmosphere.visible = borderLines.visible = highlightLines.visible = false;
    $('ro-sea-row').hidden = false;
    $('show-names').checked = true;
    if (!mars.loaded) { $('loading').querySelector('p').textContent = 'Landing on Mars…'; $('loading').classList.remove('done'); }
    await mars.enter();
    $('loading').classList.add('done');
    if (planet !== 'mars') { mars.leave(); return; }
    flyTo(-75, 8, 3.6);
  } else {
    mars.leave();
    globe.visible = atmosphere.visible = highlightLines.visible = true;
    borderLines.visible = $('show-borders').checked;
    setMode(mode);
    flyTo(Math.atan2(HOME.x, HOME.z) / D2R, Math.asin(HOME.y / HOME.length()) / D2R, HOME.length());
  }
  updateReadout();
}
for (const b of document.querySelectorAll('.planet button')) b.addEventListener('click', () => setPlanet(b.dataset.planet));

// In Map mode, hovering outlines a country and clicking opens its page.
function countryAtPointer(x, y) {
  pointer.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.ray.intersectSphere(unitSphere, tmpV);
  if (!hit) return null;
  const lat = Math.asin(hit.y) / D2R, lon = Math.atan2(hit.x, hit.z) / D2R;
  const gx = Math.min(CW - 1, Math.floor(((lon + 180) / 360) * CW)), gy = Math.min(CH - 1, Math.floor(((90 - lat) / 180) * CH));
  return countryById.get(cgrid[gy * CW + gx]) ?? null;
}
let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (planet !== 'earth' || mode !== 4 || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
  const c = countryAtPointer(e.clientX, e.clientY);
  if (c) countryPage.open(c.id);
});
canvas.addEventListener('pointermove', (e) => {
  if (planet !== 'earth' || mode !== 4 || e.buttons) return;
  const c = countryAtPointer(e.clientX, e.clientY);
  canvas.style.cursor = c ? 'pointer' : '';
  if (c && c !== highlighted) setHighlight(c);
});

// ------------------------------------------------------------------ start
buildElevationLegend();
buildTempRamp();
setMonth(new Date().getMonth());
setMode(0);
setSeaLevel(0);
paintRange($('relief'));
requestAnimationFrame(frame);
requestAnimationFrame(() => $('loading').classList.add('done'));

// Handle for scripted screenshots during development (see EMBER_SNAPSHOT in main.js).
window.emberDebug = { flyTo, camera, controls, uniforms, countryPage, countries, animals, crime, setMode, setPlanet, mars };
