// Mars: its own globe (MOLA heights), names (IAU), an ocean you can fill, the missions on the ground and
// the places people might one day live. Loaded the first time you switch to Mars.
import * as THREE from 'three';
import { createLabels } from './labels.js';
import { FACTS, OCEANS, PLACES, MISSIONS, SETTLE } from './marsData.js';

const MARS_M = 3389500;
const RW = 2880, RH = 1440; // drawing, 8 px/degree
const GW = 1440, GH = 720;  // figures, 4 px/degree
const D2R = Math.PI / 180;
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Height colours (sRGB): dark basalt in the deepest basins, rust over the plains, pale dust on the heights.
export const MARS_RAMP = [
  [-8200, '#2b2633'], [-6000, '#4a2e2a'], [-4500, '#6e3a26'], [-3000, '#8f4a2b'], [-1500, '#a85a32'], [0, '#bf6c3c'],
  [1500, '#cc8048'], [3000, '#d6955d'], [6000, '#e2b081'], [10000, '#ecc9a5'], [16000, '#f4e0c8'], [21500, '#fbf3ea'],
];
const glslVec = (hex) => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(', ')})`;

const VERT = /* glsl */ `
  uniform sampler2D uElev;
  uniform float uExag;
  uniform float uSea;
  uniform vec2 uTexel;
  varying vec3 vDir;
  varying vec3 vWorld;
  const float PI = 3.14159265359;
  vec2 dirToUv(vec3 d) { return vec2(atan(d.x, d.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI); }
  void main() {
    vec3 d = normalize(position);
    vec2 uv = dirToUv(d);
    vec2 o = uTexel * 1.3;
    float h0 = textureLod(uElev, uv, 0.0).r;
    float h1 = textureLod(uElev, uv + vec2(o.x, 0.0), 0.0).r;
    float h2 = textureLod(uElev, uv - vec2(o.x, 0.0), 0.0).r;
    float h3 = textureLod(uElev, uv + vec2(0.0, o.y), 0.0).r;
    float h4 = textureLod(uElev, uv - vec2(0.0, o.y), 0.0).r;
    float h = mix((h0 * 2.0 + h1 + h2 + h3 + h4) / 6.0, max(max(max(h1, h2), max(h3, h4)), h0), 0.4);
    vec3 p = d * (1.0 + uExag * max(h, uSea) / ${MARS_M.toFixed(1)});
    vDir = d;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uElev;
  uniform float uExag;
  uniform float uSea;
  uniform vec2 uTexel;
  uniform vec3 uLight;
  uniform vec3 uCamPos;
  varying vec3 vDir;
  varying vec3 vWorld;
  const float PI = 3.14159265359;
  const float R = ${MARS_M.toFixed(1)};
  vec2 dirToUv(vec3 d) { return vec2(atan(d.x, d.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI); }
  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
  float H(vec2 uv) { return texture(uElev, uv).r; }
  vec3 ramp(float h) {
    ${MARS_RAMP.map(([hh, c], i) => `${i ? 'else ' : ''}if (h < ${hh.toFixed(1)}) return srgb(${i ? `mix(${glslVec(MARS_RAMP[i - 1][1])}, ${glslVec(c)}, (h - ${MARS_RAMP[i - 1][0].toFixed(1)}) / ${(hh - MARS_RAMP[i - 1][0]).toFixed(1)})` : glslVec(c)});`).join('\n    ')}
    return srgb(${glslVec(MARS_RAMP[MARS_RAMP.length - 1][1])});
  }
  void main() {
    vec3 d = normalize(vDir);
    vec2 uv = dirToUv(d);
    float h = H(uv);
    float lat = asin(clamp(d.y, -1.0, 1.0));
    float lon = atan(d.x, d.z);
    vec2 tx = uTexel;
    float cellY = PI * R * tx.y;
    float cellX = max(2.0 * PI * R * tx.x * cos(lat), 2.0 * PI * R * tx.y * 0.05);
    float hE = H(uv + vec2(tx.x, 0.0)), hW = H(uv - vec2(tx.x, 0.0));
    float hN = H(uv - vec2(0.0, tx.y)), hS = H(uv + vec2(0.0, tx.y));
    vec3 east = vec3(cos(lon), 0.0, -sin(lon));
    vec3 north = vec3(-sin(lat) * sin(lon), cos(lat), -sin(lat) * cos(lon));
    float k = 2.0 + uExag * 0.45;
    vec3 n = normalize(d - k * ((hE - hW) / (2.0 * cellX) * east + (hN - hS) / (2.0 * cellY) * north));
    vec3 L = normalize(uLight);
    vec3 V = normalize(uCamPos - vWorld);
    float diff = max(dot(n, L), 0.0);
    float diffFlat = max(dot(d, L), 0.0);
    vec2 o3 = tx * 3.5;
    float ring = (H(uv + vec2(o3.x, 0.0)) + H(uv - vec2(o3.x, 0.0)) + H(uv + vec2(0.0, o3.y)) + H(uv - vec2(0.0, o3.y))) * 0.25;
    float cavity = clamp((h - ring) / 600.0, -1.0, 1.0);
    vec3 col = ramp(h) * (0.26 + 0.9 * diff) * (1.0 + 0.2 * cavity);

    // Polar ice: the northern dome of water ice standing above the lowlands, and the small permanent
    // cap of the south, off-centre from the pole.
    float latD = lat / PI * 180.0;
    float iceN = smoothstep(78.0, 80.5, latD) * smoothstep(-4500.0, -3900.0, h);
    vec3 cS = vec3(cos(-87.0 * PI / 180.0) * sin(-45.0 * PI / 180.0), sin(-87.0 * PI / 180.0), cos(-87.0 * PI / 180.0) * cos(-45.0 * PI / 180.0));
    float iceS = smoothstep(cos(5.5 * PI / 180.0), cos(3.0 * PI / 180.0), dot(d, cS));
    float ice = max(iceN, iceS);
    col = mix(col, srgb(vec3(0.93, 0.92, 0.94)) * (0.32 + 0.8 * diff), ice * 0.92);

    // Water up to the chosen level, darker where deeper.
    float aa = fwidth(h) * 0.7 + 1.0;
    float wet = smoothstep(uSea + aa, uSea - aa, h);
    vec3 sea = mix(srgb(vec3(0.17, 0.36, 0.52)), srgb(vec3(0.03, 0.09, 0.20)), smoothstep(0.0, 4000.0, uSea - h)) * (0.55 + 0.5 * diffFlat);
    col = mix(col, sea, wet);
    vec3 Hh = normalize(L + V);
    col += wet * srgb(vec3(1.0, 0.9, 0.8)) * pow(max(dot(d, Hh), 0.0), 500.0) * 0.18;

    // Dusty haze towards the limb.
    float rim = 1.0 - max(dot(d, V), 0.0);
    col = mix(col, col * 0.6 + srgb(vec3(0.85, 0.55, 0.40)) * 0.22, pow(rim, 2.6) * 0.7);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const ATMOS_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float i = pow(smoothstep(0.0, 0.3, -dot(vNormal, vView)), 2.4) * 0.55;
    vec3 c = vec3(0.95, 0.62, 0.42);
    gl_FragColor = vec4(c * i, i);
  }
`;

export function createMars({ scene, camera, flyTo, fmt, paintRange, fontFamily, atmosVert }) {
  let loaded = null, active = false;
  let mesh, atmos, labels, grid, relief, names = [];
  let level = -9000, exag = 10;
  const uniforms = {
    uElev: { value: null }, uExag: { value: 10 }, uSea: { value: -9000 },
    uTexel: { value: new THREE.Vector2(1 / RW, 1 / RH) },
    uLight: { value: new THREE.Vector3(1, 1, 1).normalize() }, uCamPos: { value: camera.position },
  };

  async function load() {
    const gz = async (name) => {
      const res = await fetch(`data/mars/${name}`);
      if (!res.ok) throw new Error(`Could not load ${name}`);
      return new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    };
    const [rb, gb, nm] = await Promise.all([
      gz('relief.bin.gz'),
      fetch('data/mars/grid.bin').then((r) => r.arrayBuffer()),
      fetch('data/mars/names.json').then((r) => r.json()),
    ]);
    relief = new Int16Array(rb.buffer, rb.byteOffset, RW * RH);
    grid = new Int16Array(gb);
    names = nm;
    const half = new Uint16Array(RW * RH);
    const lut = new Uint16Array(65536);
    for (let v = -32768; v < 32768; v++) lut[v + 32768] = THREE.DataUtils.toHalfFloat(v);
    for (let i = 0; i < half.length; i++) half[i] = lut[relief[i] + 32768];
    const tex = new THREE.DataTexture(half, RW, RH, THREE.RedFormat, THREE.HalfFloatType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    uniforms.uElev.value = tex;
    mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 1440, 720), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms }));
    atmos = new THREE.Mesh(new THREE.SphereGeometry(1.05, 96, 48), new THREE.ShaderMaterial({
      vertexShader: atmosVert, fragmentShader: ATMOS_FRAG, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    mesh.visible = atmos.visible = false;
    scene.add(mesh, atmos);
    labels = createLabels({ camera, fontFamily, atlas: {
      countries: [], cities: [],
      places: names.map((n) => ({ kind: n.kind, name: n.name, lon: n.lon, lat: n.lat, rank: n.rank, elev: n.elev })),
    } });
    computeAreas();
    setLevel(level);
  }

  // ---------------------------------------------------------------- figures from the 4 px/degree grid
  const rowArea = new Float64Array(GH);
  let total = 0;
  function computeAreas() {
    const R = MARS_M / 1000;
    for (let y = 0; y < GH; y++) {
      const a0 = Math.PI / 2 - (y / GH) * Math.PI, a1 = Math.PI / 2 - ((y + 1) / GH) * Math.PI;
      rowArea[y] = (2 * Math.PI * R * R * (Math.sin(a0) - Math.sin(a1))) / GW;
      total += rowArea[y] * GW;
    }
  }
  function waterStats(L) {
    let area = 0, vol = 0;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const h = grid[y * GW + x];
      if (h < L) { area += rowArea[y]; vol += rowArea[y] * (L - h) / 1000; }
    }
    return { share: area / total, area, vol, layer: (vol / total) * 1000 };
  }
  const heightAt = (lon, lat) => {
    const y = Math.min(GH - 1, Math.max(0, Math.floor(((90 - lat) / 180) * GH)));
    const x = Math.min(GW - 1, Math.max(0, Math.floor(((((lon + 180) % 360) + 360) % 360 / 360) * GW)));
    return grid[y * GW + x];
  };
  const reliefAt = (lon, lat) => {
    const y = Math.min(RH - 1, Math.max(0, Math.floor(((90 - lat) / 180) * RH)));
    const x = Math.min(RW - 1, Math.max(0, Math.floor(((((lon + 180) % 360) + 360) % 360 / 360) * RW)));
    return relief[y * RW + x];
  };

  // ---------------------------------------------------------------- panel
  let tab = 'explore', selected = null;
  $('mars-facts').innerHTML = FACTS.map(([k, v, e]) => `<tr><th>${k}</th><td>${v}</td><td>${e}</td></tr>`).join('');
  $('mars-ramp').style.background = `linear-gradient(90deg, ${MARS_RAMP.map(([h, c]) => `${c} ${((h + 8200) / 29700) * 100}%`).join(', ')})`;
  $('mars-oceans').innerHTML = OCEANS.map((o) => `<button type="button" data-level="${o.level}" aria-pressed="false">${o.label}</button>`).join('');
  const dots = (n) => `<span class="rate">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
  const lists = {
    explore: PLACES.map((p, i) => ({ ...p, cat: 'explore', i })),
    missions: MISSIONS.map((p, i) => ({ ...p, cat: 'missions', i })),
    settle: SETTLE.map((p, i) => ({ ...p, cat: 'settle', i })),
  };
  $('mars-explore').innerHTML = lists.explore.map((p) => `<button type="button" class="mars-row" data-cat="explore" data-i="${p.i}"><b>${esc(p.name)}</b><small>${p.kind}</small></button>`).join('');
  $('mars-missions').innerHTML = lists.missions.map((p) => `<button type="button" class="mars-row" data-cat="missions" data-i="${p.i}"><b><span class="yr">${p.year}</span>${esc(p.name)}</b><small>${p.who} · ${p.kind}</small></button>`).join('');
  $('mars-settle').innerHTML = lists.settle.map((p) => `<button type="button" class="mars-row settle" data-cat="settle" data-i="${p.i}"><b>${esc(p.name)}</b>
    <span class="rates"><span title="Water ice nearby">Ice ${dots(p.ice)}</span><span title="Easy landing: low and flat">Landing ${dots(p.land)}</span><span title="Warmth and sunlight">Sun ${dots(p.sun)}</span><span title="Shelter from radiation">Shelter ${dots(p.shelter)}</span></span></button>`).join('');

  function setTab(t) {
    tab = t;
    for (const b of document.querySelectorAll('#mars-tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === t));
    for (const s of document.querySelectorAll('.mars-pane')) s.hidden = s.dataset.pane !== t;
    buildMarkers();
  }
  for (const b of document.querySelectorAll('#mars-tabs button')) b.addEventListener('click', () => setTab(b.dataset.tab));
  $('mars-body').addEventListener('click', (e) => {
    const row = e.target.closest('.mars-row');
    if (row) select(lists[row.dataset.cat][+row.dataset.i], true);
  });
  $('mars-close').addEventListener('click', () => select(null));

  function select(p, fly = false) {
    selected = p;
    for (const r of document.querySelectorAll('.mars-row')) r.classList.toggle('on', !!p && r.dataset.cat === p.cat && +r.dataset.i === p.i);
    for (const m of markers) m.el.classList.toggle('current', m.p === p);
    $('mars-card').hidden = !p;
    if (!p) return;
    $('mars-card').dataset.cat = p.cat;
    $('mars-card-kind').textContent = p.cat === 'missions' ? `${p.who} · ${p.kind} · landed ${p.year}` : p.cat === 'settle' ? 'Where people might live' : p.kind;
    $('mars-card-title').textContent = p.name;
    const h = heightAt(p.lon, p.lat);
    $('mars-card-where').textContent = `${fmt(Math.abs(p.lat), 1)}° ${p.lat >= 0 ? 'N' : 'S'}, ${fmt(Math.abs(p.lon), 1)}° ${p.lon >= 0 ? 'E' : 'W'} · ${fmt(h)} m · air about ${fmt(pressure(h), 1)} mbar`;
    $('mars-card-text').textContent = p.text;
    const r = $('mars-card-rates');
    r.hidden = p.cat !== 'settle';
    if (p.cat === 'settle') r.innerHTML = [['Water ice', p.ice], ['Easy landing', p.land], ['Warmth and sun', p.sun], ['Shelter', p.shelter]].map(([k, v]) => `<div><span>${k}</span>${dots(v)}</div>`).join('');
    if (fly) flyTo(p.lon, p.lat, p.dist ? p.dist + 0.35 : 1.95);
  }

  // Water level.
  const slider = $('mars-sea');
  function setLevel(L) {
    level = L;
    slider.value = L;
    paintRange(slider);
    uniforms.uSea.value = L;
    for (const b of document.querySelectorAll('#mars-oceans button')) b.setAttribute('aria-pressed', String(+b.dataset.level === L));
    const dry = L <= -8200;
    $('mars-level').innerHTML = dry ? 'Dry' : `${L > 0 ? '+' : L < 0 ? '−' : '±'}${fmt(Math.abs(L))}<small> m</small>`;
    if (!grid) return;
    const s = waterStats(L);
    $('mars-sea-stats').innerHTML = [
      ['Under water', `${fmt(s.share * 100, s.share < 0.1 ? 1 : 0)} % of Mars`],
      ['Water area', `${fmt(s.area / 1e6, 2)} M km²`],
      ['Water', `${fmt(s.vol / 1e6, 1)} M km³`],
      ['Spread over all Mars', `${fmt(s.layer)} m deep`],
      ['Earth’s oceans, for scale', '1,335 M km³'],
    ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  }
  slider.addEventListener('input', () => setLevel(+slider.value));
  $('mars-oceans').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setLevel(+b.dataset.level); });

  // ---------------------------------------------------------------- markers
  const layer = $('mars-markers');
  let markers = [];
  function buildMarkers() {
    layer.innerHTML = '';
    const items = tab === 'missions' ? lists.missions : tab === 'settle' ? lists.settle : tab === 'explore' ? lists.explore : [];
    markers = items.map((p) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `mars-marker ${p.cat}`;
      el.innerHTML = `<span></span><em>${esc(p.name)}</em>`;
      el.title = p.name;
      el.addEventListener('click', () => select(p === selected ? null : p));
      layer.appendChild(el);
      return { p, el, v: new THREE.Vector3() };
    });
    for (const m of markers) m.el.classList.toggle('current', m.p === selected);
  }
  const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
  function placeMarkers() {
    const W = window.innerWidth, H = window.innerHeight, dist = camera.position.length();
    camDir.copy(camera.position).divideScalar(dist);
    for (const m of markers) {
      const { lon, lat } = m.p;
      const cl = Math.cos(lat * D2R);
      const r = 1 + (exag * Math.max(reliefAt(lon, lat), level)) / MARS_M + 0.002;
      tmp.set(cl * Math.sin(lon * D2R), Math.sin(lat * D2R), cl * Math.cos(lon * D2R));
      const facing = tmp.dot(camDir) * dist - 1;
      tmp.multiplyScalar(r).project(camera);
      const vis = facing > 0.03;
      m.el.style.display = vis ? '' : 'none';
      if (vis) m.el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * W}px, ${(-tmp.y * 0.5 + 0.5) * H}px)`;
    }
  }

  // ---------------------------------------------------------------- readout and search
  // Air pressure falls by a factor e every ~11 km of height; about 6.1 mbar at the areoid.
  const pressure = (h) => 6.1 * Math.exp(-h / 11100);
  function readout(lon, lat) {
    const h = heightAt(lon, lat);
    // The smallest named feature this point lies in.
    let best = null;
    const cl = Math.cos(lat * D2R);
    for (const n of names) {
      const dLat = (n.lat - lat) * D2R, dLon = (n.lon - lon) * D2R;
      const a = Math.sin(dLat / 2) ** 2 + cl * Math.cos(n.lat * D2R) * Math.sin(dLon / 2) ** 2;
      const km = 2 * 3389.5 * Math.asin(Math.min(1, Math.sqrt(a)));
      if (km < n.d / 2 && (!best || n.d < best.d)) best = n;
    }
    const p = pressure(h);
    const under = level > h && level > -8200;
    return {
      place: best ? best.name : lat > 80 ? 'North polar region' : lat < -80 ? 'South polar region' : 'Mars',
      height: under ? `${fmt(h)} m, under ${fmt(level - h)} m of water` : `${fmt(h)} m`,
      rows: [['Air pressure', `${fmt(p, 1)} mbar (${fmt(p / 10.13, 2)} % of Earth)`],
        ['Liquid water', p >= 6.12 ? 'possible for a while' : 'no: ice turns to vapour']],
    };
  }
  function search(q) {
    q = q.toLowerCase();
    const curated = [...lists.explore, ...lists.missions, ...lists.settle].filter((p) => p.name.toLowerCase().includes(q))
      .map((p) => ({ name: p.name, continent: p.cat === 'missions' ? `${p.who} ${p.kind.toLowerCase()}` : p.cat === 'settle' ? 'Possible settlement' : p.kind, p }));
    const named = names.filter((n) => n.name.toLowerCase().includes(q))
      .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || b.d - a.d)
      .slice(0, 8).map((n) => ({ name: n.name, continent: { region: 'Region', mons: 'Mountain', canyon: 'Valley or canyon', crater: `Crater, ${fmt(n.d)} km`, feature: 'Feature' }[n.kind], n }));
    return [...curated, ...named].slice(0, 9);
  }
  function choose(item) {
    if (item.p) { select(item.p, true); return; }
    const n = item.n;
    flyTo(n.lon, n.lat, Math.min(3.2, Math.max(1.18, 1.12 + n.d / 1400)));
  }

  return {
    get loaded() { return !!grid; },
    async enter() {
      loaded ??= load();
      await loaded;
      active = true;
      mesh.visible = atmos.visible = true;
      labels.enabled = $('show-names').checked;
      $('ro-temp-label').textContent = 'Air pressure';
      $('ro-sea-label').textContent = 'Liquid water';
      setTab(tab);
      $('mars-card').hidden = !selected;
    },
    leave() {
      active = false;
      if (!mesh) return;
      mesh.visible = atmos.visible = false;
      labels.enabled = false;
      labels.tick();
      $('ro-temp-label').textContent = 'Temperature';
      $('ro-sea-label').textContent = 'At this sea level';
      layer.innerHTML = ''; markers = [];
      $('mars-card').hidden = true;
    },
    set names(v) { if (labels) labels.enabled = v && active; },
    tick(userExag, light) {
      if (!active) return;
      exag = userExag / 3;
      uniforms.uExag.value = exag;
      uniforms.uLight.value.copy(light);
      labels.tick();
      placeMarkers();
    },
    readout, search, choose, setLevel, setTab, select: (cat, i) => select(lists[cat][i], true),
  };
}
