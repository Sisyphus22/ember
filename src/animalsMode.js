// Animals mode: migrating species as glowing swarms that move through the year. Each animal in a swarm
// follows its species' track with its own small offset in place and time, so a population spreads out
// where it rests and strings out along the way when it travels. Drawn on a 2D canvas over the globe.
import * as THREE from 'three';
import { GROUPS, SPECIES, dayOf, MONTH_START } from './animals.js';

const D2R = Math.PI / 180, R_KM = 6371;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PER_SPECIES = 240;
const DAYS_PER_SEC = 365 / 60; // 1×: a year in a minute
const $ = (id) => document.getElementById(id);

function vecOf(lon, lat) {
  const cl = Math.cos(lat * D2R);
  return [cl * Math.sin(lon * D2R), Math.sin(lat * D2R), cl * Math.cos(lon * D2R)];
}
function dateLabel(d) {
  const day = Math.floor(((d % 365) + 365) % 365);
  let m = 11;
  while (MONTH_START[m] > day) m--;
  return `${day - MONTH_START[m] + 1} ${MONTHS[m]}`;
}
// "nests in western Europe" -> "western Europe", for "on the way from ... to ...".
const bare = (p) => p.replace(/^(nests|calving|feeding|breeding beaches|moulting on|crossing|caves|winter forests of|fir forests of)\s+((in|on|off|at)\s+)?/, '').replace(/^’s beaches/, '');
function gauss() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

// A track: keyframes with day, unit vector and spread, plus the first one again a year later.
function prepTrack(keys) {
  const n = keys.length;
  const T = { n, day: [], x: [], y: [], z: [], r: [], place: [], om: [], moving: [] };
  for (const [m, d, lon, lat, km, place] of [...keys, keys[0]]) {
    const v = vecOf(lon, lat);
    T.day.push(dayOf(m, d)); T.x.push(v[0]); T.y.push(v[1]); T.z.push(v[2]);
    T.r.push(Math.max(km, 35) / R_KM); T.place.push(place);
  }
  T.day[n] += 365;
  let len = 0;
  for (let i = 0; i < n; i++) {
    const dot = T.x[i] * T.x[i + 1] + T.y[i] * T.y[i + 1] + T.z[i] * T.z[i + 1];
    T.om.push(Math.acos(Math.min(1, Math.max(-1, dot))));
    T.moving.push(T.om[i] > 0.004);
    len += T.om[i];
  }
  T.km = len * R_KM;
  return T;
}

// Position on a track at day d (wraps around the year). Writes into `o`.
function sample(T, d, o) {
  const d0 = T.day[0];
  const t = ((((d - d0) % 365) + 365) % 365) + d0;
  let k = 0;
  while (k < T.n - 1 && t >= T.day[k + 1]) k++;
  const span = T.day[k + 1] - T.day[k];
  const f = span > 0 ? Math.min(1, (t - T.day[k]) / span) : 0;
  const fe = 0.5 * f + 0.5 * f * f * (3 - 2 * f);
  const om = T.om[k];
  let s0 = 1 - fe, s1 = fe;
  if (om > 1e-5) { const so = Math.sin(om); s0 = Math.sin((1 - fe) * om) / so; s1 = Math.sin(fe * om) / so; }
  o.x = T.x[k] * s0 + T.x[k + 1] * s1;
  o.y = T.y[k] * s0 + T.y[k + 1] * s1;
  o.z = T.z[k] * s0 + T.z[k + 1] * s1;
  o.r = (T.r[k] + (T.r[k + 1] - T.r[k]) * f) * (T.moving[k] ? 1 - 0.5 * Math.sin(Math.PI * f) : 1);
  o.k = k; o.f = f;
  return o;
}

function glowSprite(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.18, color);
  gr.addColorStop(0.45, color + '55');
  gr.addColorStop(1, color + '00');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  return c;
}

export function createAnimalsMode({ camera, canvas: globeCanvas, flyTo, fmt, paintRange }) {
  const groupById = new Map(GROUPS.map((g) => [g.id, { ...g, shown: true, sprite: glowSprite(g.color) }]));
  const species = SPECIES.map((s) => {
    const tracks = s.tracks.map(prepTrack);
    const parts = [];
    for (let i = 0; i < PER_SPECIES; i++) {
      parts.push({
        tr: i % tracks.length,
        dt: Math.max(-9, Math.min(9, gauss() * 3.5)),
        a: Math.max(-1.7, Math.min(1.7, gauss() * 0.55)),
        b: Math.max(-1.7, Math.min(1.7, gauss() * 0.55)),
        ph: Math.random() * 6.283, w: 0.6 + Math.random() * 1.2,
      });
    }
    return { ...s, tracks, parts, screen: new Float32Array(PER_SPECIES * 2), km: Math.max(...tracks.map((t) => t.km)) };
  });
  const byId = new Map(species.map((s) => [s.id, s]));

  // ---------------------------------------------------------------- overlay canvas
  const cv = document.createElement('canvas');
  cv.className = 'swarms';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  let dpr = 1;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(window.innerWidth * dpr);
    cv.height = Math.round(window.innerHeight * dpr);
    cv.style.width = window.innerWidth + 'px';
    cv.style.height = window.innerHeight + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- state and panel
  let day = dayOf(new Date().getMonth() + 1, new Date().getDate());
  let playing = false, wasPlaying = true, speed = 1, last = 0, active = false, cleared = true;
  let selected = null, shownDay = -1, cardDay = -1;
  const slider = $('an-slider');

  $('an-ticks').innerHTML = MONTHS.map((m, i) => `<span style="left:${((MONTH_START[i] + 15) / 365) * 100}%">${m[0]}</span>`).join('');
  $('an-groups').innerHTML = GROUPS.map((gr) => `
    <div class="an-group" style="--c:${gr.color}">
      <button type="button" class="an-group-head" data-group="${gr.id}" aria-pressed="true"><i></i>${gr.name}</button>
      <div class="an-chips">${species.filter((s) => s.group === gr.id).map((s) =>
        `<button type="button" data-id="${s.id}" aria-pressed="false"><span>${s.icon}</span>${s.name}</button>`).join('')}</div>
    </div>`).join('');

  function setDay(d) {
    day = ((d % 365) + 365) % 365;
    slider.value = day;
    paintRange(slider);
    const whole = Math.floor(day);
    if (whole !== shownDay) { shownDay = whole; $('an-date').textContent = dateLabel(day); }
  }
  function setPlaying(p) {
    playing = p;
    last = performance.now();
    $('an-play').textContent = p ? '❚❚' : '▶';
    $('an-play').setAttribute('aria-label', p ? 'Pause' : 'Play through the year');
  }
  slider.addEventListener('input', () => setDay(+slider.value));
  $('an-play').addEventListener('click', () => setPlaying(!playing));
  for (const b of document.querySelectorAll('#an-speed button')) b.addEventListener('click', () => {
    speed = +b.dataset.speed;
    for (const o of document.querySelectorAll('#an-speed button')) o.setAttribute('aria-pressed', String(o === b));
  });
  $('an-groups').addEventListener('click', (e) => {
    const head = e.target.closest('.an-group-head');
    if (head) {
      const gr = groupById.get(head.dataset.group);
      gr.shown = !gr.shown;
      head.setAttribute('aria-pressed', String(gr.shown));
      if (!gr.shown && selected?.group === gr.id) select(null);
      return;
    }
    const chip = e.target.closest('[data-id]');
    if (chip) select(selected?.id === chip.dataset.id ? null : byId.get(chip.dataset.id), true);
  });
  $('animal-close').addEventListener('click', (e) => { e.stopPropagation(); select(null); });

  function select(s, fly = false) {
    selected = s;
    for (const b of document.querySelectorAll('#an-groups [data-id]')) b.setAttribute('aria-pressed', String(b.dataset.id === s?.id));
    $('animal-card').hidden = !s;
    cardDay = -1;
    if (!s) return;
    const gr = groupById.get(s.group);
    if (!gr.shown) { gr.shown = true; document.querySelector(`.an-group-head[data-group="${gr.id}"]`).setAttribute('aria-pressed', 'true'); }
    const card = $('animal-card');
    card.style.setProperty('--c', gr.color);
    $('animal-group').textContent = gr.name;
    $('animal-name').textContent = `${s.icon} ${s.name}`;
    $('animal-latin').textContent = s.latin;
    $('animal-text').textContent = s.text;
    const km = Math.round(s.km / (s.km > 3000 ? 1000 : 50)) * (s.km > 3000 ? 1000 : 50);
    $('animal-km').textContent = `About ${fmt(km)} km a year, there and back${s.tracks.length > 1 ? ' (longest route)' : ''}`;
    if (fly) flyToSpecies(s);
  }
  function flyToSpecies(s) {
    let cx = 0, cy = 0, cz = 0, n = 0;
    for (const T of s.tracks) for (let i = 0; i < T.n; i++) { cx += T.x[i]; cy += T.y[i]; cz += T.z[i]; n++; }
    const l = Math.hypot(cx, cy, cz) || 1; cx /= l; cy /= l; cz /= l;
    let ang = 0;
    for (const T of s.tracks) for (let i = 0; i < T.n; i++) ang = Math.max(ang, Math.acos(Math.min(1, cx * T.x[i] + cy * T.y[i] + cz * T.z[i])));
    flyTo(Math.atan2(cx, cz) / D2R, Math.asin(cy) / D2R, Math.min(4.4, Math.max(1.32, 1.3 + ang * 2.1)));
  }
  function updateCard() {
    if (!selected || Math.floor(day) === cardDay) return;
    cardDay = Math.floor(day);
    const o = {};
    const lines = selected.tracks.map((T, i) => {
      sample(T, day, o);
      const a = T.place[o.k], b = T.place[o.k + 1];
      const what = T.moving[o.k] ? `on the way from ${bare(a)} to ${bare(b)}` : /^(the |[A-Z])/.test(a) ? `at ${a}` : a;
      const who = selected.trackNames?.[i];
      return who ? `<b>${who}</b> ${what}` : what[0].toUpperCase() + what.slice(1);
    });
    $('animal-now').innerHTML = `<span>${dateLabel(day)}</span>${lines.join('<br>')}`;
  }

  // Clicking a swarm on the globe picks that species.
  let downAt = null;
  globeCanvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
  globeCanvas.addEventListener('pointerup', (e) => {
    if (!active || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
    let best = null, bd = 14 * 14;
    for (const s of species) {
      if (!groupById.get(s.group).shown) continue;
      for (let i = 0; i < PER_SPECIES; i++) {
        const dx = s.screen[2 * i] - e.clientX, dy = s.screen[2 * i + 1] - e.clientY, d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; best = s; }
      }
    }
    if (best) select(best === selected ? null : best);
  });

  // ---------------------------------------------------------------- drawing
  const camDir = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const o = {}, o2 = {};

  // Point of a particle on the globe at day d, with its own offset; returns false when out of sight.
  function place(s, pt, d, t, out, dist) {
    const T = s.tracks[pt.tr];
    sample(T, d + pt.dt, out);
    const { x, y, z } = out;
    const h = Math.hypot(x, z) || 1e-6;
    const ex = z / h, ez = -x / h;                     // east
    const nx = -y * x / h, ny = h, nz = -y * z / h;    // north
    const a = pt.a + 0.12 * Math.sin(t * pt.w + pt.ph), b = pt.b + 0.12 * Math.cos(t * pt.w * 0.8 + pt.ph);
    const r = out.r;
    let px = x + (a * ex + b * nx) * r, py = y + b * ny * r, pz = z + (a * ez + b * nz) * r;
    const l = Math.hypot(px, py, pz);
    px /= l; py /= l; pz /= l;
    out.face = (px * camDir.x + py * camDir.y + pz * camDir.z) * dist - 1;
    out.px = px * 1.004; out.py = py * 1.004; out.pz = pz * 1.004;
    return out.face > 0;
  }

  function drawRoute(s, W, H, dist) {
    const gr = groupById.get(s.group);
    g.save();
    g.strokeStyle = gr.color;
    g.globalAlpha = 0.6;
    g.lineWidth = 1.6;
    g.setLineDash([5, 5]);
    for (const T of s.tracks) {
      g.beginPath();
      let pen = false;
      for (let d = 0; d <= 365; d += 0.5) {
        sample(T, T.day[0] + d, o);
        if ((o.x * camDir.x + o.y * camDir.y + o.z * camDir.z) * dist - 1 < 0.01) { pen = false; continue; }
        p.set(o.x * 1.003, o.y * 1.003, o.z * 1.003).project(camera);
        const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
        if (pen) g.lineTo(x, y); else g.moveTo(x, y);
        pen = true;
      }
      g.stroke();
    }
    g.setLineDash([]);
    // The places on the way, each named once.
    const seen = new Set(), boxes = [];
    g.font = '600 12.5px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const T of s.tracks) for (let i = 0; i < T.n; i++) {
      const name = T.place[i];
      if (seen.has(name)) continue;
      seen.add(name);
      if ((T.x[i] * camDir.x + T.y[i] * camDir.y + T.z[i] * camDir.z) * dist - 1 < 0.02) continue;
      p.set(T.x[i] * 1.003, T.y[i] * 1.003, T.z[i] * 1.003).project(camera);
      const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
      g.globalAlpha = 0.95;
      g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2);
      g.fillStyle = '#0b1226'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = gr.color; g.stroke();
      const label = name[0].toUpperCase() + name.slice(1);
      const tw = g.measureText(label).width;
      const box = [x + 6, y - 8, x + 10 + tw, y + 8];
      if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      boxes.push(box);
      g.lineWidth = 3.2; g.strokeStyle = 'rgba(5, 9, 22, 0.85)';
      g.strokeText(label, x + 8, y);
      g.fillStyle = '#eef2ff';
      g.fillText(label, x + 8, y);
    }
    g.restore();
  }

  function draw(now) {
    const W = window.innerWidth, H = window.innerHeight;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const dist = camera.position.length();
    camDir.copy(camera.position).divideScalar(dist);
    const t = now / 1000;
    const size = Math.max(7, Math.min(18, 15 / Math.sqrt(dist - 0.75)));
    if (selected && groupById.get(selected.group).shown) drawRoute(selected, W, H, dist);
    g.globalCompositeOperation = 'lighter';
    const trail = 2.2;
    const fovK = 2 * Math.tan((camera.fov * D2R) / 2);
    for (const s of species) {
      const gr = groupById.get(s.group);
      const scr = s.screen;
      scr.fill(-1e5);
      if (!gr.shown) continue;
      const dim = selected && selected !== s;
      const sz = dim ? size * 0.7 : selected ? size * 1.15 : size;
      const base = dim ? 0.28 : 0.9;
      g.beginPath();
      for (let i = 0; i < s.parts.length; i++) {
        const pt = s.parts[i];
        if (!place(s, pt, day, t, o, dist)) continue;
        p.set(o.px, o.py, o.pz).project(camera);
        const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
        if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
        scr[2 * i] = x; scr[2 * i + 1] = y;
        // A tight herd seen close up would pile into one white blob: smaller, fainter dots there.
        const rpx = (o.r * H) / (Math.max(0.02, dist - 1) * fovK);
        const szp = Math.min(sz, Math.max(4.5, rpx * 0.55));
        const dens = Math.min(1, Math.max(0.2, (Math.PI * rpx * rpx) / (s.parts.length * szp * szp * 0.3)));
        g.globalAlpha = base * dens * Math.min(1, o.face / 0.04);
        g.drawImage(gr.sprite, x - szp / 2, y - szp / 2, szp, szp);
        // A short trail back to where it was a couple of days ago, so you can see which way it goes.
        if (place(s, pt, day - trail, t, o2, dist)) {
          q.set(o2.px, o2.py, o2.pz).project(camera);
          const x2 = (q.x * 0.5 + 0.5) * W, y2 = (-q.y * 0.5 + 0.5) * H;
          if ((x2 - x) ** 2 + (y2 - y) ** 2 > 4) { g.moveTo(x2, y2); g.lineTo(x, y); }
        }
      }
      g.globalAlpha = dim ? 0.12 : 0.38;
      g.strokeStyle = gr.color;
      g.lineWidth = dim ? 0.8 : 1.2;
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  setDay(day);
  return {
    enter() {
      active = true;
      $('animal-card').hidden = !selected;
      if (wasPlaying) setPlaying(true);
    },
    leave() {
      if (!active) return;
      active = false;
      wasPlaying = playing;
      setPlaying(false);
      $('animal-card').hidden = true;
    },
    tick(now) {
      if (!active) {
        if (!cleared) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); cleared = true; }
        return;
      }
      cleared = false;
      if (playing) {
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        setDay(day + dt * DAYS_PER_SEC * speed);
      }
      updateCard();
      draw(now);
    },
    select: (id, fly = true) => select(byId.get(id) ?? null, fly),
    setDay, setPlaying,
  };
}
