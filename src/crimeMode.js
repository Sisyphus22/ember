// Crime mode, "Crimes of History": a film-noir globe with a pin for each case, coloured by what caught
// the killer. Filters by region and by how they were caught, a list in date order and a case file card.
import * as THREE from 'three';
import { CASES, HOW, REGIONS } from './crimeData.js';

const D2R = Math.PI / 180;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const years = (c) => (c.from === c.to ? `${c.from}` : `${c.from}–${c.to}`);

export function createCrimeMode({ camera, flyTo }) {
  let active = false, selected = null, region = 'all';
  const off = new Set(); // "how" groups switched off
  const cases = [...CASES].sort((a, b) => a.from - b.from || a.name.localeCompare(b.name));
  const visible = (c) => (region === 'all' || c.region === region) && !off.has(c.how);

  // ---------------------------------------------------------------- pins
  const layer = $('crime-markers');
  const markers = cases.map((c) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `crime-marker${c.how === 'unsolved' ? ' unsolved' : ''}`;
    el.style.setProperty('--c', HOW[c.how].c);
    el.innerHTML = `<span></span><em>${esc(c.name)}<small>${years(c)}</small></em>`;
    el.setAttribute('aria-label', `${c.name}, ${c.where}`);
    el.addEventListener('click', (e) => { e.stopPropagation(); select(c === selected ? null : c, false); });
    layer.appendChild(el);
    const cl = Math.cos(c.lat * D2R);
    return { c, el, v: new THREE.Vector3(cl * Math.sin(c.lon * D2R), Math.sin(c.lat * D2R), cl * Math.cos(c.lon * D2R)) };
  });
  const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
  function tick() {
    if (!active) return;
    const W = window.innerWidth, H = window.innerHeight, dist = camera.position.length();
    camDir.copy(camera.position).divideScalar(dist);
    const shown = [];
    for (const m of markers) {
      if (m.el.hidden) continue;
      const vis = m.v.dot(camDir) * dist - 1 > 0.03;
      m.el.style.display = vis ? '' : 'none';
      if (!vis) continue;
      tmp.copy(m.v).multiplyScalar(1.004).project(camera);
      m.x = (tmp.x * 0.5 + 0.5) * W; m.y = (-tmp.y * 0.5 + 0.5) * H; m.g = null;
      shown.push(m);
    }
    // Pins closer than a pin's width (several cases in one city) fan out in a small ring around their middle.
    for (const m of shown) {
      if (m.g) continue;
      const g = [m]; m.g = g;
      for (let k = 0; k < g.length; k++) for (const o of shown) {
        if (!o.g && Math.abs(o.x - g[k].x) < 12 && Math.abs(o.y - g[k].y) < 12) { o.g = g; g.push(o); }
      }
      if (g.length === 1) { m.el.style.transform = `translate(${m.x}px, ${m.y}px)`; continue; }
      const cx = g.reduce((s, o) => s + o.x, 0) / g.length, cy = g.reduce((s, o) => s + o.y, 0) / g.length;
      const r = 6 + 2.2 * g.length;
      g.forEach((o, i) => {
        const a = -Math.PI / 2 + (i / g.length) * 2 * Math.PI;
        o.el.style.transform = `translate(${cx + r * Math.cos(a)}px, ${cy + r * Math.sin(a)}px)`;
      });
    }
  }

  // ---------------------------------------------------------------- panel
  function renderFilters() {
    $('cr-regions').innerHTML = REGIONS.map(([id, name]) => {
      const n = cases.filter((c) => id === 'all' || c.region === id).length;
      return `<button type="button" data-region="${id}" aria-pressed="${id === region}">${name}<small>${n}</small></button>`;
    }).join('');
    const inRegion = cases.filter((c) => region === 'all' || c.region === region);
    $('cr-how').innerHTML = Object.entries(HOW).map(([k, h]) => {
      const n = inRegion.filter((c) => c.how === k).length;
      return `<button type="button" data-how="${k}" aria-pressed="${!off.has(k)}" style="--c:${h.c}" ${n ? '' : 'disabled'}><i class="${k}"></i>${h.name}<small>${n}</small></button>`;
    }).join('');
  }
  function renderList() {
    const shown = cases.filter(visible);
    $('cr-count').textContent = `${shown.length} case${shown.length === 1 ? '' : 's'}`;
    $('cr-list').innerHTML = shown.map((c) => `
      <button type="button" class="cr-row${c === selected ? ' on' : ''}" data-id="${c.id}" style="--c:${HOW[c.how].c}">
        <span class="yr">${c.from}</span><i class="${c.how}"></i>
        <span><b>${esc(c.name)}</b><small>${esc(c.country)}${c.aka ? ` · ${esc(c.aka)}` : ''}</small></span>
      </button>`).join('');
  }
  function apply() {
    for (const m of markers) m.el.hidden = !visible(m.c);
    if (selected && !visible(selected)) select(null);
    renderFilters();
    renderList();
  }
  $('cr-regions').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    region = b.dataset.region;
    apply();
    const R = { oceania: [134, -28, 2.6], europe: [12, 50, 2.5], americas: [-90, 20, 3.1], asia: [100, 28, 3.0], africa: [22, 2, 2.9] }[region];
    if (R) flyTo(R[0], R[1], R[2]);
  });
  $('cr-how').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.how;
    // The first click shows only that group; later clicks add or remove groups; the last one brings all back.
    if (off.size === 0) { for (const key of Object.keys(HOW)) if (key !== k) off.add(key); }
    else if (off.has(k)) off.delete(k);
    else { off.add(k); if (off.size === Object.keys(HOW).length) off.clear(); }
    apply();
  });
  $('cr-list').addEventListener('click', (e) => {
    const b = e.target.closest('.cr-row'); if (!b) return;
    const c = cases.find((x) => x.id === b.dataset.id);
    select(c === selected ? null : c, true);
  });

  // ---------------------------------------------------------------- the case file
  const SECTIONS = [
    ['victims', 'Victims'], ['did', 'What they did'], ['childhood', 'Childhood'], ['caught', 'How they were caught'],
    ['self', 'How they saw it'], ['ended', 'How it ended'], ['learned', 'What it taught'],
  ];
  function renderCard(c) {
    $('crime-card').hidden = !c;
    if (!c) return;
    const h = HOW[c.how];
    $('crime-card').style.setProperty('--c', h.c);
    $('cr-when').textContent = `${years(c)} · ${c.country}`;
    $('cr-name').textContent = c.name;
    $('cr-aka').textContent = c.aka ?? '';
    $('cr-aka').hidden = !c.aka;
    const src = c.papers?.includes('loc.gov') ? 'Chronicling America, Library of Congress' : 'Trove, National Library of Australia';
    $('cr-body').innerHTML = `
      <p class="cr-stamp">${c.how === 'unsolved' ? 'Unsolved' : `Caught · ${esc(h.name)}`}</p>
      <p class="cr-where">${esc(c.where)}</p>
      ${SECTIONS.filter(([k]) => c[k]).map(([k, t]) => `<section class="cr-sec ${k}"><h4>${t}</h4><p>${esc(c[k])}</p></section>`).join('')}
      ${c.papers ? `<a class="cr-papers" href="${esc(c.papers)}" target="_blank" rel="noopener">Read the newspapers of the time ↗<small>${src}</small></a>` : ''}`;
    $('crime-card').scrollTop = 0;
  }
  function select(c, fly) {
    selected = c;
    for (const m of markers) m.el.classList.toggle('current', m.c === c);
    for (const r of document.querySelectorAll('#cr-list .cr-row')) r.classList.toggle('on', r.dataset.id === c?.id);
    renderCard(c);
    if (c && fly) flyTo(c.lon, c.lat, 1.75);
    if (c) document.querySelector(`#cr-list .cr-row[data-id="${c.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  $('crime-close').addEventListener('click', (e) => { e.stopPropagation(); select(null); });
  window.addEventListener('keydown', (e) => { if (active && e.key === 'Escape' && selected) select(null); });

  apply();

  return {
    get cases() { return cases; },
    enter() {
      if (active) return;
      active = true;
      layer.hidden = false;
      document.body.classList.add('noir');
    },
    leave() {
      if (!active) return;
      active = false;
      layer.hidden = true;
      select(null);
      document.body.classList.remove('noir');
    },
    tick,
    select: (id, fly = true) => select(cases.find((c) => c.id === id) ?? null, fly),
  };
}
