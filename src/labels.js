// Names on the globe, like a printed atlas: oceans and seas, countries with their flags, capitals and
// cities, mountain ranges, deserts, plains, rivers and peaks. Drawn on a 2D canvas over the globe and
// only redrawn when the view changes. Labels further out are chosen by rank, then placed in order of
// importance, skipping any that would overlap one already placed.
import * as THREE from 'three';

const D2R = Math.PI / 180;

// The highest rank shown at a given camera height (Earth radii above the surface).
function maxRankFor(alt) {
  if (alt > 2.6) return 0;
  if (alt > 1.9) return 1;
  if (alt > 1.3) return 2;
  if (alt > 0.85) return 3;
  if (alt > 0.5) return 4;
  if (alt > 0.28) return 5;
  if (alt > 0.15) return 6;
  if (alt > 0.08) return 7;
  return 9;
}

const STYLE = {
  ocean: { font: 'italic 500 19px', color: '#a9cdea', spacing: 6, upper: true, order: 0 },
  country: { font: '650 15px', color: '#fff4e8', spacing: 0.5, order: 1 },
  capital: { font: '600 13.5px', color: '#ffe9cf', order: 2 },
  sea: { font: 'italic 500 13.5px', color: '#97c1e2', spacing: 1.5, order: 3 },
  range: { font: 'italic 600 12.5px', color: '#e7c49b', spacing: 2.5, upper: true, order: 4 },
  desert: { font: 'italic 600 12.5px', color: '#efd593', spacing: 2.5, upper: true, order: 4 },
  city: { font: '500 12.5px', color: '#efe3d6', order: 5 },
  plain: { font: 'italic 500 12px', color: '#cfdcae', spacing: 1.5, order: 6 },
  river: { font: 'italic 500 12px', color: '#9fd0f5', order: 7 },
  peak: { font: '500 12px', color: '#f3dcc0', order: 8 },
  // Mars
  region: { font: 'italic 600 14px', color: '#ffe1c4', spacing: 3, upper: true, order: 0 },
  canyon: { font: 'italic 600 12.5px', color: '#ffc08f', spacing: 1.5, order: 2 },
  mons: { font: '600 12.5px', color: '#fff0de', order: 3 },
  feature: { font: 'italic 500 12px', color: '#e8c7a8', spacing: 1, order: 5 },
  crater: { font: '500 12px', color: '#f5e6d6', order: 6 },
};

export function createLabels({ camera, atlas, fontFamily }) {
  const cv = document.createElement('canvas');
  cv.className = 'labels';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  const vec = (lon, lat) => new THREE.Vector3(Math.cos(lat * D2R) * Math.sin(lon * D2R), Math.sin(lat * D2R), Math.cos(lat * D2R) * Math.cos(lon * D2R));
  const items = [];
  for (const c of atlas.countries) items.push({ kind: 'country', text: c.name, rank: c.rank, lon: c.lon, lat: c.lat, flag: c.flag });
  for (const c of atlas.cities) items.push({ kind: c.capital ? 'capital' : 'city', text: c.name, rank: c.rank, lon: c.lon, lat: c.lat, dot: true });
  for (const p of atlas.places) {
    const it = { kind: p.kind, text: p.name, rank: p.rank, lon: p.lon, lat: p.lat };
    if (p.kind === 'peak' || (p.kind === 'mons' && p.elev)) { it.text = `▲ ${p.name}  ${p.elev.toLocaleString('en-US')} m`; }
    if (p.kind === 'crater') it.dot = true;
    if (p.kind === 'river') { it.dir = p.dir; }
    items.push(it);
  }
  for (const it of items) {
    const st = STYLE[it.kind];
    it.st = st;
    it.v = vec(it.lon, it.lat);
    if (st.upper) it.text = it.text.toUpperCase();
    if (it.dir !== undefined) it.v2 = vec(it.lon + Math.cos(it.dir) * 0.4 / Math.max(0.2, Math.cos(it.lat * D2R)), it.lat + Math.sin(it.dir) * 0.4);
  }
  items.sort((a, b) => a.rank - b.rank || a.st.order - b.st.order);

  const flags = new Map();
  function flagImage(code) {
    if (!flags.has(code)) {
      const img = new Image();
      img.onload = () => { dirty = true; };
      img.src = `flags/${code}.svg`;
      flags.set(code, img);
    }
    const img = flags.get(code);
    return img.complete && img.naturalWidth ? img : null;
  }

  let enabled = false, dirty = true, lastKey = '', dpr = 1;
  const camDir = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();

  function resize() {
    dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(window.innerWidth * dpr);
    cv.height = Math.round(window.innerHeight * dpr);
    cv.style.width = window.innerWidth + 'px';
    cv.style.height = window.innerHeight + 'px';
    dirty = true;
  }
  window.addEventListener('resize', resize);
  resize();

  function draw() {
    const W = window.innerWidth, H = window.innerHeight;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!enabled) return;
    const dist = camera.position.length(), alt = dist - 1, maxRank = maxRankFor(alt);
    camDir.copy(camera.position).divideScalar(dist);
    const placed = [];
    const hits = (x0, y0, x1, y1) => {
      for (const b of placed) if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return true;
      return false;
    };
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    let budget = 260;
    for (const it of items) {
      if (it.rank > maxRank) break;
      // Visible from the camera: the point's height above the horizon plane, with a little margin.
      const facing = it.v.dot(camDir) * dist - 1;
      if (facing < 0.02) continue;
      p.copy(it.v).multiplyScalar(1.003).project(camera);
      if (p.z > 1) continue;
      const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
      if (x < -50 || x > W + 50 || y < -20 || y > H + 20) continue;
      const st = it.st;
      g.font = `${st.font} ${fontFamily}`;
      if ('letterSpacing' in g) g.letterSpacing = `${st.spacing ?? 0}px`;
      it.w ??= {};
      const tw = (it.w[st.font] ??= g.measureText(it.text).width);
      const fl = it.flag ? flagImage(it.flag) : null;
      const fw = fl ? 21 : 0;
      const hgt = parseFloat(st.font.match(/(\d+(?:\.\d+)?)px/)[1]) + 4;
      let angle = 0;
      if (it.v2) {
        q.copy(it.v2).project(camera);
        angle = Math.atan2(-(q.y - p.y) * H, (q.x - p.x) * W);
        if (angle > Math.PI / 2) angle -= Math.PI; else if (angle < -Math.PI / 2) angle += Math.PI;
      }
      // Box for overlap tests (rotated labels use their bounding square, which is good enough).
      const tx = it.dot ? x + 6 : x - (tw + fw) / 2;
      let bx0 = tx - 3, bx1 = tx + tw + fw + 3, by0 = y - hgt / 2, by1 = y + hgt / 2;
      if (it.dot) bx0 = x - 4;
      if (angle) { const r = (tw / 2) * Math.abs(Math.sin(angle)) + hgt / 2; bx0 = x - tw / 2 * Math.abs(Math.cos(angle)) - 4; bx1 = x + tw / 2 * Math.abs(Math.cos(angle)) + 4; by0 = y - r; by1 = y + r; }
      if (hits(bx0, by0, bx1, by1)) continue;
      placed.push([bx0, by0, bx1, by1]);
      // Fade near the horizon.
      g.globalAlpha = Math.min(1, facing / 0.12);
      g.fillStyle = st.color;
      g.strokeStyle = 'rgba(12, 9, 7, 0.82)';
      g.lineWidth = 3.2;
      if (angle) {
        g.save(); g.translate(x, y); g.rotate(angle);
        g.strokeText(it.text, -tw / 2, 0); g.fillText(it.text, -tw / 2, 0);
        g.restore();
      } else {
        if (it.dot) {
          g.beginPath(); g.arc(x, y, it.kind === 'capital' ? 3.6 : 2.6, 0, Math.PI * 2);
          g.fillStyle = '#fff6ea'; g.fill(); g.lineWidth = 1.6; g.stroke();
          if (it.kind === 'capital') { g.beginPath(); g.arc(x, y, 1.4, 0, Math.PI * 2); g.fillStyle = '#c2401f'; g.fill(); }
          g.fillStyle = st.color; g.lineWidth = 3.2;
        }
        if (fl) {
          g.save();
          g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 3;
          g.drawImage(fl, tx, y - 6.75, 18, 13.5);
          g.restore();
        }
        g.strokeText(it.text, tx + fw, y);
        g.fillText(it.text, tx + fw, y);
      }
      g.globalAlpha = 1;
      if (--budget <= 0) break;
    }
  }

  return {
    set enabled(v) { if (v !== enabled) { enabled = v; dirty = true; } },
    get enabled() { return enabled; },
    tick() {
      const e = camera.matrixWorld.elements, pr = camera.projectionMatrix.elements;
      const key = `${e[12].toFixed(4)},${e[13].toFixed(4)},${e[14].toFixed(4)},${e[0].toFixed(4)},${e[1].toFixed(4)},${e[4].toFixed(4)},${pr[0].toFixed(4)}`;
      if (key !== lastKey || dirty) { lastKey = key; dirty = false; draw(); }
    },
  };
}
