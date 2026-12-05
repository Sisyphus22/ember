// History mode: a single timeline from 2 million years ago to 2017. Before 10,000 BC it draws where the
// human species lived; after that, how many people lived where (HYDE 3.2.1). Coastlines follow the sea
// level of the time and ice sheets grow and melt with it.
import * as THREE from 'three';
import {
  SPECIES, EVENTS, ICE, iceFactor, seaLevelAt, posToYearsAgo, yearsAgoToPos, timeLabel, NOW, HYDE_START, HISTORY_START,
} from './history.js';
import { hexToRgb } from './palettes.js';

const D2R = Math.PI / 180;
const EARTH_R = 6371;

// People per km², glowing like embers: dim red for scattered bands, white-hot for cities.
const POP_STOPS = [
  // t = 0 at 0.001 people per km², 0.43 at 1, 0.57 at 10, 0.71 at 100, 0.86 at 1,000, 1 at 10,000.
  [0.0, [80, 16, 10], 0.0], [0.15, [95, 20, 11], 0.35], [0.43, [150, 32, 15], 0.7], [0.57, [200, 58, 22], 0.88],
  [0.71, [242, 112, 36], 0.96], [0.86, [255, 190, 95], 1], [1, [255, 248, 225], 1],
];
function buildPopLut() {
  const lut = new Uint8Array(256 * 4);
  for (let v = 1; v < 256; v++) {
    const t = (v - 1) / 254;
    let i = 1;
    while (i < POP_STOPS.length - 1 && t > POP_STOPS[i][0]) i++;
    const [t0, c0, a0] = POP_STOPS[i - 1], [t1, c1, a1] = POP_STOPS[i];
    const f = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
    lut.set([0, 1, 2].map((k) => c0[k] + (c1[k] - c0[k]) * f).concat([255 * (a0 + (a1 - a0) * f)]), v * 4);
  }
  return lut;
}

export function createHistoryMode(ctx) {
  const { elev, EW, EH, lakes, population, popMeta, countryById, uniforms, camera, onSeaLevel, flyTo, fmt } = ctx;
  const $ = (id) => document.getElementById(id);
  const PW = popMeta.width, PH = popMeta.height, PN = PW * PH;
  const years = popMeta.years;

  // ---------------------------------------------------------- overlay texture (RGBA, 0.25°)
  const overlay = new Uint8Array(PN * 4);
  const overlayTex = new THREE.DataTexture(overlay, PW, PH, THREE.RGBAFormat);
  overlayTex.colorSpace = THREE.SRGBColorSpace;
  overlayTex.magFilter = overlayTex.minFilter = THREE.LinearFilter;
  overlayTex.wrapS = THREE.RepeatWrapping;
  overlayTex.needsUpdate = true;
  (uniforms.uOverlay ??= { value: null }).value = overlayTex;

  // Elevation cell under each overlay cell.
  const elevIndex = new Int32Array(PN);
  for (let y = 0; y < PH; y++) {
    const ey = Math.min(EH - 1, Math.floor(((y + 0.5) * EH) / PH));
    for (let x = 0; x < PW; x++) elevIndex[y * PW + x] = ey * EW + Math.min(EW - 1, Math.floor(((x + 0.5) * EW) / PW));
  }
  const rowSin = new Float32Array(PH), rowCos = new Float32Array(PH);
  for (let y = 0; y < PH; y++) {
    const lat = (90 - ((y + 0.5) * 180) / PH) * D2R;
    rowSin[y] = Math.sin(lat); rowCos[y] = Math.cos(lat);
  }
  const popLut = buildPopLut();
  const speciesRgb = SPECIES.map((s) => hexToRgb(s.color));
  const weight = new Float32Array(PN);
  const accR = new Float32Array(PN), accG = new Float32Array(PN), accB = new Float32Array(PN), accW = new Float32Array(PN), accMax = new Float32Array(PN);
  const iceW = new Float32Array(PN);
  const speciesAt = new Uint16Array(PN); // bit per species with a strong presence, for the readout

  // ---------------------------------------------------------- species model
  function discsAt(sp, ya) {
    if (ya > sp.from || ya < sp.to) return [];
    const k = sp.keys;
    if (ya >= k[0].t) return k[0].d;
    if (ya <= k[k.length - 1].t) return k[k.length - 1].d;
    let i = 1;
    while (ya < k[i].t) i++;
    const a = k[i - 1], b = k[i], f = (a.t - ya) / (a.t - b.t);
    const n = Math.max(a.d.length, b.d.length), out = [];
    for (let j = 0; j < n; j++) {
      const da = a.d[j] ?? [b.d[j][0], b.d[j][1], 0], db = b.d[j] ?? [da[0], da[1], 0];
      out.push([da[0] + (db[0] - da[0]) * f, da[1] + (db[1] - da[1]) * f, da[2] + (db[2] - da[2]) * f]);
    }
    return out;
  }

  // Marks each cell's coverage by a set of discs (0..1, soft edge) into `out`, taking the maximum.
  function rasterDiscs(discs, out) {
    for (const [lon, lat, rKm] of discs) {
      if (rKm < 15) continue;
      const ang = rKm / EARTH_R;
      const latC = lat * D2R, sinC = Math.sin(latC), cosC = Math.cos(latC);
      const y0 = Math.max(0, Math.floor(((90 - (lat + ang / D2R)) / 180) * PH));
      const y1 = Math.min(PH - 1, Math.ceil(((90 - (lat - ang / D2R)) / 180) * PH));
      for (let y = y0; y <= y1; y++) {
        const cl = Math.max(rowCos[y], 0.01);
        const dLon = Math.min(180, ang / D2R / cl);
        const xc = ((lon + 180) / 360) * PW, half = (dLon / 360) * PW;
        for (let xx = Math.floor(xc - half); xx <= Math.ceil(xc + half); xx++) {
          const x = ((xx % PW) + PW) % PW;
          const cellLon = ((x + 0.5) / PW) * 360 - 180;
          const cosd = sinC * rowSin[y] + cosC * rowCos[y] * Math.cos((cellLon - lon) * D2R);
          const d = Math.acos(Math.min(1, Math.max(-1, cosd)));
          if (d > ang) continue;
          const s = d / ang;
          const w = s < 0.75 ? 1 : 1 - (s - 0.75) / 0.25;
          const i = y * PW + x;
          if (w > out[i]) out[i] = w;
        }
      }
    }
  }

  // ---------------------------------------------------------- drawing one moment
  let pos = 1, ya = posToYearsAgo(1), sea = 0, lastSea = NaN;
  let era = 'people';
  let activeSpecies = [];

  function drawSpecies(seaNow) {
    accR.fill(0); accG.fill(0); accB.fill(0); accW.fill(0); accMax.fill(0); speciesAt.fill(0);
    activeSpecies = [];
    SPECIES.forEach((sp, si) => {
      const d = discsAt(sp, ya);
      if (!d.length || d.every((x) => x[2] < 15)) return;
      activeSpecies.push(sp);
      weight.fill(0);
      rasterDiscs(d, weight);
      const [r, g, b] = speciesRgb[si];
      for (let i = 0; i < PN; i++) {
        const w = weight[i];
        if (w <= 0) continue;
        accR[i] += r * w; accG[i] += g * w; accB[i] += b * w; accW[i] += w;
        if (w > accMax[i]) accMax[i] = w;
        if (w > 0.5) speciesAt[i] |= 1 << si;
      }
    });
    iceW.fill(0);
    const f = iceFactor(seaNow);
    if (f > 0) rasterDiscs(ICE.map(({ lon, lat, r }) => [lon, lat, r * f]), iceW);
    for (let i = 0; i < PN; i++) {
      const e = elevIndex[i];
      const land = !lakes[e] && elev[e] > seaNow;
      const o = i * 4;
      if (!land) { overlay[o + 3] = 0; continue; }
      if (iceW[i] > 0) {
        overlay[o] = 236; overlay[o + 1] = 242; overlay[o + 2] = 248; overlay[o + 3] = Math.round(235 * iceW[i]);
        speciesAt[i] = 0;
        continue;
      }
      const w = accW[i];
      if (w <= 0) { overlay[o + 3] = 0; continue; }
      overlay[o] = accR[i] / w; overlay[o + 1] = accG[i] / w; overlay[o + 2] = accB[i] / w;
      overlay[o + 3] = Math.round(200 * accMax[i]);
    }
  }

  function popStep() {
    const year = NOW - ya;
    let i = 0;
    while (i < years.length - 2 && year > years[i + 1]) i++;
    const t = Math.max(0, Math.min(1, (year - years[i]) / (years[i + 1] - years[i])));
    return { i, t };
  }

  function drawPeople(seaNow) {
    const { i, t } = popStep();
    const a = population.subarray(i * PN, (i + 1) * PN), b = population.subarray((i + 1) * PN, (i + 2) * PN);
    for (let k = 0; k < PN; k++) {
      const o = k * 4;
      const e = elevIndex[k];
      if (lakes[e] || elev[e] <= seaNow - 1) { overlay[o + 3] = 0; continue; }
      const v = Math.round(a[k] * (1 - t) + b[k] * t);
      if (v === 0) { overlay[o + 3] = 0; continue; }
      const l = v * 4;
      overlay[o] = popLut[l]; overlay[o + 1] = popLut[l + 1]; overlay[o + 2] = popLut[l + 2]; overlay[o + 3] = popLut[l + 3];
    }
  }

  function worldPopulation() {
    const { i, t } = popStep();
    const a = popMeta.world[i], b = popMeta.world[i + 1];
    return Math.exp(Math.log(a) * (1 - t) + Math.log(b) * t);
  }
  function countryPopulation(id) {
    const arr = popMeta.countries[String(id)];
    if (!arr) return null;
    const { i, t } = popStep();
    const a = arr[i], b = arr[i + 1];
    if (!a || !b) return a * (1 - t) + b * t;
    return Math.exp(Math.log(a) * (1 - t) + Math.log(b) * t);
  }

  function draw() {
    sea = seaLevelAt(ya);
    era = ya <= HYDE_START ? 'people' : 'species';
    if (era === 'species') drawSpecies(sea); else drawPeople(sea);
    overlayTex.needsUpdate = true;
    if (!(Math.abs(sea - lastSea) < 1.5)) { lastSea = sea; onSeaLevel(sea); }
    updatePanel();
  }

  // ---------------------------------------------------------- panel, legend, events
  const fmtPeople = (n) => n >= 1e9 ? `${fmt(n / 1e9, 2)} billion` : n >= 1e6 ? `${fmt(n / 1e6, n < 1e7 ? 1 : 0)} million` : fmt(Math.round(n / 1000) * 1000);

  function updatePanel() {
    $('hist-time').textContent = timeLabel(ya);
    $('hist-slider').value = pos;
    ctx.paintRange($('hist-slider'));
    const seaR = Math.round(sea);
    const seaTxt = seaR === 0 ? 'Sea level as today' : `Sea level ${seaR > 0 ? '+' : '−'}${fmt(Math.abs(seaR))} m`;
    if (era === 'species') {
      $('hist-sub').textContent = `Human species · ${seaTxt}`;
      $('hist-legend').innerHTML = `<p class="legend-title">Species alive now</p><ul class="species-list">` +
        activeSpecies.map((s) => `<li><span class="sw" style="background:${s.color}"></span><span><b>${s.name}</b><small>${s.note}</small></span></li>`).join('') +
        `</ul>` + (iceFactor(sea) > 0 ? `<p class="legend-ice"><span class="sw ice"></span>Ice sheets</p>` : '');
      $('hist-stats').innerHTML = `<dt>Human species alive</dt><dd class="hot">${activeSpecies.length}</dd>`;
    } else {
      $('hist-sub').textContent = `People per km² · ${seaTxt}`;
      $('hist-legend').innerHTML = `<div class="ramp pop-ramp"></div><div class="scale-ends"><span>0.001</span><span>10,000 people per km²</span></div>`;
      $('hist-stats').innerHTML = `<dt>People in the world</dt><dd class="hot">${fmtPeople(worldPopulation())}</dd>`;
    }
    updateEventCard();
  }

  const markerLayer = $('markers');
  const markers = EVENTS.map((ev) => {
    const el = document.createElement('button');
    el.className = 'marker';
    el.type = 'button';
    el.title = ev.title;
    el.innerHTML = '<span></span>';
    el.addEventListener('click', () => { showEvent(ev, true); });
    markerLayer.appendChild(el);
    const v = new THREE.Vector3(Math.cos(ev.lat * D2R) * Math.sin(ev.lon * D2R), Math.sin(ev.lat * D2R), Math.cos(ev.lat * D2R) * Math.cos(ev.lon * D2R));
    return { ev, el, v, p: yearsAgoToPos(ev.ya) };
  });

  let pinned = null;
  function currentEvent() {
    let best = null;
    for (const m of markers) if (m.p <= pos + 1e-4 && pos - m.p < 0.05 && (!best || m.p > best.p)) best = m;
    return best?.ev ?? null;
  }
  function showEvent(ev, fly) {
    pinned = ev;
    renderCard(ev);
    if (fly) flyTo(ev.lon, ev.lat, 2.4);
  }
  function renderCard(ev) {
    const card = $('event-card');
    if (!ev) { card.hidden = true; return; }
    card.hidden = false;
    $('event-when').textContent = timeLabel(ev.ya);
    $('event-title').textContent = ev.title;
    $('event-text').textContent = ev.text;
    card.onclick = () => flyTo(ev.lon, ev.lat, 2.4);
  }
  function updateEventCard() {
    const ev = currentEvent();
    if (pinned && Math.abs(yearsAgoToPos(pinned.ya) - pos) < 0.05) return renderCard(pinned);
    pinned = null;
    renderCard(ev);
  }

  const tmp = new THREE.Vector3();
  function updateMarkers(active) {
    const camDir = camera.position.clone().normalize();
    const w = window.innerWidth, h = window.innerHeight;
    for (const m of markers) {
      const show = active && m.p <= pos + 1e-4 && pos - m.p < 0.06 && m.v.dot(camDir) > 0.15;
      if (!show) { m.el.style.display = 'none'; continue; }
      tmp.copy(m.v).multiplyScalar(1.01).project(camera);
      m.el.style.display = '';
      m.el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * w}px, ${(-tmp.y * 0.5 + 0.5) * h}px)`;
      const fresh = 1 - (pos - m.p) / 0.06;
      m.el.style.opacity = (0.35 + 0.65 * fresh).toFixed(2);
      m.el.classList.toggle('current', m.ev === (pinned ?? currentEvent()));
    }
  }

  // ---------------------------------------------------------- controls
  function setPos(p) {
    pos = Math.max(0, Math.min(1, p));
    ya = posToYearsAgo(pos);
    scheduleDraw();
  }
  let raf = 0;
  function scheduleDraw() { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }

  $('hist-slider').addEventListener('input', (e) => setPos(+e.target.value));
  let playing = false, last = 0;
  $('hist-play').addEventListener('click', () => {
    playing = !playing;
    if (playing && pos >= 0.999) setPos(0);
    $('hist-play').textContent = playing ? '❚❚' : '▶';
    last = performance.now();
  });
  const stepEvent = (dir) => {
    const sorted = markers.slice().sort((a, b) => a.p - b.p);
    const target = dir > 0 ? sorted.find((m) => m.p > pos + 1e-4) : sorted.reverse().find((m) => m.p < pos - 1e-4);
    if (target) { setPos(target.p); showEvent(target.ev, true); }
  };
  $('hist-prev').addEventListener('click', () => stepEvent(-1));
  $('hist-next').addEventListener('click', () => stepEvent(1));

  // Era ticks under the slider.
  $('hist-ticks').innerHTML = [
    [HISTORY_START, '2 million'], [HYDE_START, '10,000 BC'], [NOW - 1500, '1500'], [NOW - 2017, '2017'],
  ].map(([y, label]) => `<span style="left:${(yearsAgoToPos(y) * 100).toFixed(1)}%">${label}</span>`).join('');

  return {
    get seaLevel() { return sea; },
    enter() { lastSea = NaN; draw(); },
    tick(now, active) {
      if (active && playing) {
        const dt = Math.min(0.1, (now - last) / 1000);
        setPos(pos + dt * 0.011);
        if (pos >= 1) { playing = false; $('hist-play').textContent = '▶'; }
      }
      last = now;
      updateMarkers(active);
    },
    // Readout rows for a point: [label, value] pairs.
    describe(lon, lat, countryId) {
      const x = Math.min(PW - 1, Math.floor(((lon + 180) / 360) * PW)), y = Math.min(PH - 1, Math.floor(((90 - lat) / 180) * PH));
      const k = y * PW + x;
      if (era === 'species') {
        const names = SPECIES.filter((_, si) => speciesAt[k] & (1 << si)).map((s) => s.name);
        return [['Living here', names.length ? names.join(', ') : '—'], ['Time', timeLabel(ya)]];
      }
      const { i, t } = popStep();
      const v = population[i * PN + k] * (1 - t) + population[(i + 1) * PN + k] * t;
      const dens = v < 0.5 ? 0 : 10 ** (popMeta.logMin + ((v - 1) / 254) * popMeta.logSpan);
      const cp = countryId ? countryPopulation(countryId) : null;
      return [
        ['People per km²', dens === 0 ? 'nobody' : dens < 0.1 ? fmt(dens, 3) : dens < 10 ? fmt(dens, 1) : fmt(dens)],
        [`Country, ${timeLabel(ya)}`, cp == null ? '—' : fmtPeople(cp)],
      ];
    },
  };
}
