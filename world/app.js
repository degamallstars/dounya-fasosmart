/* Dounya Explorer: globe, maps, terrain, live weather, space layers, mines, volcanoes,
   search, directions with GPS navigation, time travel, forecasts, real 3D relief and flight mode.
   In English and French. */
{
'use strict';
const V = '20261214'; // version tag on the site's own files, so a new release is never mixed with cached old files
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem('wx.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('wx.' + k, JSON.stringify(v)); } catch (e) {} }
};
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
async function getJSON(url, opt = {}) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), opt.timeout || 20000);
  try {
    const r = await fetch(url, { signal: c.signal, method: opt.method || 'GET', body: opt.body, headers: opt.headers });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
async function getText(url, timeout = 15000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), timeout);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
  finally { clearTimeout(t); }
}
let toastT;
function toast(msg, ms = 3800) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms); }
let statusNow = '';
let statusT;
const setStatus = (m, ms) => {
  statusNow = m || ''; const el = $('#statusMsg'); el.textContent = statusNow; el.parentElement.hidden = !statusNow;
  clearTimeout(statusT); if (statusNow && ms) statusT = setTimeout(() => setStatus(''), ms);
};
const RAD = Math.PI / 180;

/* ---------- language: English or French ----------
   index.html picks the language before anything is drawn. English is written in this file; French is a
   word list (lang-fr.js) downloaded only by French visitors. Fixed texts on the page are swapped by a
   small watcher (i18n); texts built with numbers or names inside go through T() and tf(). */
const LANG = document.documentElement.lang === 'fr' ? 'fr' : 'en';
const NAVL = navigator.language || '';
const LOC = LANG === 'fr' ? (/^fr/i.test(NAVL) ? NAVL : 'fr-FR') : (/^en/i.test(NAVL) ? NAVL : 'en-GB');
const i18n = {
  d: null, mod: null, done: new WeakMap(), obs: null,
  SKIP: 'script,style,[data-notr],.maplibregl-canvas-container,.maplibregl-marker,.maplibregl-ctrl-attrib-inner',
  ATTRS: ['title', 'aria-label', 'placeholder'],
  async load() {
    if (LANG !== 'fr') return;
    try { const m = await import('/world/lang-fr.js?v=' + V); i18n.mod = m; i18n.d = m.default; }
    catch (e) { console.warn('language file', e); i18n.d = null; }
  },
  // one text: the words are looked up, the spaces around them are kept
  tx(s, key) {
    const d = i18n.d; if (!d || !s) return s;
    const c = s.trim(); if (!c || !/[A-Za-z]/.test(c)) return s;
    const v = d[key || c]; if (v == null) return s;
    const at = s.indexOf(c); return s.slice(0, at) + v + s.slice(at + c.length);
  },
  node(n) {
    const v = n.nodeValue; if (i18n.done.get(n) === v) return;
    const p = n.parentElement; if (!p || p.closest(i18n.SKIP)) return;
    const t = i18n.tx(v, p.dataset.tk); i18n.done.set(n, t); if (t !== v) n.nodeValue = t;
  },
  attrs(e) { for (const a of i18n.ATTRS) { const v = e.getAttribute(a); if (v) { const t = i18n.tx(v); if (t !== v) e.setAttribute(a, t); } } },
  walk(root) {
    if (root.nodeType === 3) { i18n.node(root); return; }
    if (root.nodeType !== 1 || root.closest(i18n.SKIP)) return;
    i18n.attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 && n.matches(i18n.SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) i18n.node(n); else i18n.attrs(n); }
  },
  start() {
    if (!i18n.d) return;
    document.title = T('Dounya Explorer · The whole Earth, live and in 3D');
    i18n.walk(document.body);
    i18n.obs = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(i18n.walk);
        else if (m.type === 'characterData') i18n.node(m.target);
        else if (m.target.nodeType === 1 && !m.target.closest(i18n.SKIP)) i18n.attrs(m.target);
      }
    });
    i18n.obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: i18n.ATTRS });
  }
};
// T('Rain') gives the French word when French is on. 'Now|short' names one use of a word that needs its own translation.
const T = s => { const v = i18n.d && i18n.d[s]; return v != null ? v : (s.indexOf('|') < 0 ? s : s.slice(0, s.indexOf('|'))); };
// tf('{} above sea level', '300 m') fills the gaps in order, after translating the sentence
const tf = (s, ...a) => { let i = 0; return T(s).replace(/\{\}/g, () => a[i++]); };
const fx = (n, d) => LANG === 'fr' ? n.toFixed(d).replace('.', ',') : n.toFixed(d);
const fmtN = n => n.toLocaleString(LOC);
const clockTime = d => d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });

/* ---------- data saver: fewer effects and less data on modest phones and slow connections ---------- */
const conn = navigator.connection || {};
const LITE_AUTO = (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2) || !!conn.saveData || /^(slow-2g|2g|3g)$/.test(conn.effectiveType || '');
const LITE = LS.get('lite', null) == null ? LITE_AUTO : !!LS.get('lite', false);

/* ---------- the map library comes from a second server if the first one is down ---------- */
const CDN2 = 'https://cdn.jsdelivr.net/npm/';
const loadScript = (src, ms = 20000) => new Promise((res, rej) => {
  const s = document.createElement('script'), t = setTimeout(() => rej(new Error('slow ' + src)), ms);
  s.src = src; s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); rej(new Error('failed ' + src)); };
  document.head.appendChild(s);
});
async function ensureLibs() {
  if (!window.maplibregl) await loadScript(CDN2 + 'maplibre-gl@5.24.0/dist/maplibre-gl.js');
  if (!window.mlcontour) await loadScript(CDN2 + 'maplibre-contour@0.2.0/dist/index.min.js', 8000).catch(() => {}); // contour lines are optional
}
const isMobile = () => matchMedia('(max-width:640px)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- units & formatting ---------- */
let metric = LS.get('metric', !/^en-US$/i.test(NAVL)); // miles and °F by default only for visitors from the United States
const U = {
  t: c => c == null ? '--' : Math.round(metric ? c : c * 9 / 5 + 32) + '°',
  d: m => {
    if (m == null || isNaN(m)) return '--';
    if (metric) return m < 950 ? Math.round(m / 10) * 10 + ' m' : (m < 9950 ? fx(m / 1000, 1) : fmtN(Math.round(m / 1000))) + ' km';
    const mi = m / 1609.34; return mi < 0.19 ? Math.round(m * 3.28084 / 10) * 10 + ' ft' : (mi < 10 ? fx(mi, 1) : fmtN(Math.round(mi))) + ' mi';
  },
  h: m => m == null ? '--' : (metric ? fmtN(Math.round(m)) + ' m' : fmtN(Math.round(m * 3.28084)) + ' ft'),
  w: k => k == null ? '--' : (metric ? Math.round(k) + ' km/h' : Math.round(k / 1.609) + ' mph'),
  p: mm => mm == null ? '--' : (metric ? (mm < 10 ? fx(mm, 1) : Math.round(mm)) + ' mm' : fx(mm / 25.4, 2) + ' in'),
  vis: m => m == null ? '--' : (metric ? (m >= 10000 ? Math.round(m / 1000) + ' km' : fx(m / 1000, 1) + ' km') : fx(m / 1609.34, 1) + ' mi')
};
const dur = s => { if (s == null) return '--'; s = Math.round(s / 60); if (s < 60) return s + ' min'; const h = Math.floor(s / 60); return h + ' h ' + String(s % 60).padStart(2, '0') + ' min'; };
const FR = LANG === 'fr';
const POINTS = FR ? ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'] : ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const compass = d => POINTS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];
const WEST = FR ? 'O' : 'W';
const DAYS = FR ? ['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'] : ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS = FR ? ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'] : ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dayName = iso => DAYS[new Date(iso.slice(0, 10) + 'T12:00:00Z').getUTCDay()];
const dayLabel = iso => { const d = new Date(iso.slice(0, 10) + 'T12:00:00Z'); return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; };
const hh = iso => iso.slice(11, 16);
const ymd = d => d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
function dms(v, pos, neg) { const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), s = ((a - d) * 3600 - m * 60).toFixed(1); return `${d}°${m}′${s}″${v >= 0 ? pos : neg}`; }
const fmtLL = (lng, lat) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
function hav(a, b) { const dLat = (b[1] - a[1]) * RAD, dLon = (b[0] - a[0]) * RAD; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); }

/* ---------- weather codes ---------- */
const WMO = {0:['Clear sky','sun'],1:['Mainly clear','sun'],2:['Partly cloudy','partly'],3:['Overcast','cloud'],45:['Fog','fog'],48:['Freezing fog','fog'],51:['Light drizzle','rain'],53:['Drizzle','rain'],55:['Heavy drizzle','rain'],56:['Freezing drizzle','rain'],57:['Freezing drizzle','rain'],61:['Light rain','rain'],63:['Rain','rain'],65:['Heavy rain','rain'],66:['Freezing rain','rain'],67:['Freezing rain','rain'],71:['Light snow','snow'],73:['Snow','snow'],75:['Heavy snow','snow'],77:['Snow grains','snow'],80:['Light showers','rain'],81:['Showers','rain'],82:['Violent showers','rain'],85:['Snow showers','snow'],86:['Heavy snow showers','snow'],95:['Thunderstorm','storm'],96:['Thunderstorm, hail','storm'],99:['Severe thunderstorm, hail','storm']};
function wx(code, day = 1) { const w = WMO[code] || ['Unknown', 'cloud']; let i = w[1]; if (!day) { if (i === 'sun') i = 'moon'; else if (i === 'partly') i = 'partlyn'; } return { text: w[0], icon: i }; }
const ico = (n, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
function hexRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
function ramp(stops, v) {
  if (v <= stops[0][0]) return hexRgb(stops[0][1]);
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) {
    const [a, ca] = stops[i - 1], [b, cb] = stops[i], f = (v - a) / (b - a), A = hexRgb(ca), B = hexRgb(cb);
    return A.map((x, j) => Math.round(x + (B[j] - x) * f));
  }
  return hexRgb(stops[stops.length - 1][1]);
}

/* ---------- sources ---------- */
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const TERR = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const GIBS = (l, t, lvl, ext) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${l}/default/${t}/GoogleMapsCompatible_Level${lvl}/{z}/{y}/{x}.${ext}`;
const ISRIC = (m, l) => `https://maps.isric.org/mapserv?map=/map/${m}.map&SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${l}&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true`;
const ATTR = { nasa: 'NASA GIBS / Worldview', esri: 'Imagery © Esri, Vantor, Earthstar Geographics, GIS User Community' };
const yesterday = () => { const d = new Date(Date.now() - 86400000); return ymd(d); };

const BASES = {
  satellite: { name: 'Satellite', sw: 'linear-gradient(135deg,#1d3b2a,#6b7b4a 45%,#2b5876)' },
  map: { name: 'Map', sw: 'linear-gradient(135deg,#f2efe9,#cfe5c4 50%,#a9d3f0)' },
  topo: { name: 'Topo', sw: 'repeating-radial-gradient(circle at 30% 60%,#efe7c9 0 4px,#c2ae7e 5px 6px)' },
  dark: { name: 'Night', sw: 'radial-gradient(circle at 70% 30%,#ffd27a 0 2px,transparent 3px),linear-gradient(135deg,#0b0f1a,#1d2433)' }
};
// a shared link can carry the view: ?b=base map, ?l=layers that are on, ?p=a place to open, ?tour=a showcase to play
const QS = new URLSearchParams(location.search);
const linked = { base: BASES[QS.get('b')] ? QS.get('b') : null, on: QS.get('l') != null ? QS.get('l').split('.').filter(Boolean) : null, place: QS.get('p'), tour: QS.get('tour'), hash: location.hash.length > 1 };
if (QS.get('lang')) LS.set('lang', LANG);
if (location.search) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} }
// a new release starts every visitor on the new, simpler set of layers
if (LS.get('rev', 0) < 2) { try { ['on', 'keyOpen', 'cityMove', 'cityShadows'].forEach(k => localStorage.removeItem('wx.' + k)); } catch (e) {} LS.set('rev', 2); }
const DEFAULT_ON = { globe: true, labels: true, daynight: true, wind: !LITE, readout: true };
const state = {
  base: linked.base || LS.get('base', 'satellite'),
  on: linked.on ? Object.fromEntries(linked.on.map(k => [k, true])) : Object.assign({}, DEFAULT_ON, LS.get('on', {})),
  wxVar: LS.get('wxVar', 'temp'), soilVar: LS.get('soilVar', 'wrb'), ttKey: LS.get('tomtom', ''),
  satDate: yesterday(), spaceOp: LS.get('spaceOp', 85)
};
let HAS_VECTOR = true, vecLayers = [], ANCHOR, FIRST_SYMBOL;
let map;

/* ---------- style ---------- */
let BG_ID = null, BG_MAP = '#f8f4f0';
const bgColor = () => state.base === 'satellite' ? '#0c2238' : state.base === 'dark' ? '#0e0e10' : BG_MAP;
async function buildStyle() {
  let s = null;
  try { s = window.__style ? await Promise.race([window.__style, new Promise(r => setTimeout(r, 12000, null))]) : null; } catch (e) { s = null; }
  if (!s || !Array.isArray(s.layers)) { try { s = await getJSON('https://tiles.openfreemap.org/styles/liberty', { timeout: 12000 }); } catch (e) { s = null; } }
  if (!s || !Array.isArray(s.layers)) {
    HAS_VECTOR = false;
    s = { version: 8, glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
      sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors' } },
      layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#dfe6ee' } }, { id: 'osm', type: 'raster', source: 'osm', layout: { visibility: 'none' } }] };
  }
  vecLayers = HAS_VECTOR ? s.layers.filter(l => l.type !== 'background') : [];
  // behind the pictures: dark under the satellite and night maps, so a tile that is still loading is not a white square
  const bg = s.layers.find(l => l.type === 'background');
  if (bg) { BG_ID = bg.id; BG_MAP = (bg.paint && bg.paint['background-color']) || '#f8f4f0'; bg.paint = Object.assign({}, bg.paint, { 'background-color': bgColor() }); }
  // some buildings have no recorded height; treat those as 0 instead of failing the style check
  const b3 = s.layers.find(l => l.id === 'building-3d');
  if (b3 && b3.paint) { b3.paint['fill-extrusion-height'] = ['coalesce', ['get', 'render_height'], 0]; b3.paint['fill-extrusion-base'] = ['coalesce', ['get', 'render_min_height'], 0]; }
  const anc = s.layers.find(l => l['source-layer'] && (['transportation', 'building', 'boundary'].includes(l['source-layer']) || l.type === 'symbol'));
  ANCHOR = anc ? anc.id : undefined;
  const sym = s.layers.find(l => l.type === 'symbol'); FIRST_SYMBOL = sym ? sym.id : undefined;
  Object.assign(s.sources, {
    sat: { type: 'raster', tiles: [ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: ATTR.esri },
    topo: { type: 'raster', tiles: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 17, attribution: 'Map style © OpenTopoMap (CC-BY-SA), SRTM' },
    darkbase: { type: 'raster', tiles: ['a', 'b', 'c', 'd'].map(sd => `https://${sd}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png`), tileSize: 256, maxzoom: 19, attribution: '© CARTO © OpenStreetMap contributors' }
  });
  // the first picture drawn is already the chosen base map, so nothing is downloaded only to be hidden again
  const vis = v => v ? 'visible' : 'none', b = state.base;
  for (const l of vecLayers) {
    l.layout = Object.assign({}, l.layout, { visibility: vis(layerVis(l)) });
    if (l.type === 'line' && l['source-layer'] === 'transportation') { if (!roadOp.has(l.id)) roadOp.set(l.id, l.paint ? l.paint['line-opacity'] : undefined); l.paint = Object.assign({}, l.paint, { 'line-opacity': roadPaint(l.id, b === 'satellite') }); }
  }
  if (!HAS_VECTOR) s.layers[1].layout.visibility = vis(b === 'map');
  // mountain peaks with their names and heights, drawn under the place names
  if (HAS_VECTOR && s.sources.openmaptiles) {
    const pk = { id: 'peaks', type: 'symbol', source: 'openmaptiles', 'source-layer': 'mountain_peak', minzoom: 7,
      filter: ['all', ['has', 'name'], ['match', ['get', 'class'], ['peak', 'volcano'], true, false]],
      layout: { visibility: vis(layerVis({ id: 'peaks', type: 'symbol' })), 'icon-image': 'peak-tri', 'text-field': peakText(), 'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 7, 10.5, 12, 12.5], 'text-anchor': 'top', 'text-offset': [0, 0.6], 'text-max-width': 8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 9] },
      paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(12,22,34,.9)', 'text-halo-width': 1.5 } };
    const at = s.layers.findIndex(l => l['source-layer'] === 'place');
    s.layers.splice(at < 0 ? s.layers.length : at, 0, pk); vecLayers.push(pk);
  }
  // place names in French where the map has them
  if (FR) for (const l of vecLayers) { const f = l.layout['text-field']; if (l.id !== 'peaks' && Array.isArray(f) && JSON.stringify(f).includes('name')) l.layout['text-field'] = ['case', ['has', 'name:fr'], ['get', 'name:fr'], f]; }
  s.layers.splice(1, 0,
    { id: 'b-sat', type: 'raster', source: 'sat', layout: { visibility: vis(b === 'satellite') } },
    { id: 'b-topo', type: 'raster', source: 'topo', layout: { visibility: vis(b === 'topo') } },
    { id: 'b-dark', type: 'raster', source: 'darkbase', layout: { visibility: vis(b === 'dark') } });
  if (state.on.globe) s.projection = { type: 'globe' };
  s.sky = { 'sky-color': '#5b9be0', 'horizon-color': '#cfe4f7', 'fog-color': '#e8f1fa', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.75,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] };
  return s;
}
const peakText = () => ['format', FR ? ['coalesce', ['get', 'name:fr'], ['get', 'name']] : ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']], {},
  '\n', {}, ['case', ['has', 'ele'], metric ? ['concat', ['number-format', ['get', 'ele'], {}], ' m'] : ['concat', ['number-format', ['coalesce', ['get', 'ele_ft'], ['*', ['get', 'ele'], 3.28084]], { 'max-fraction-digits': 0 }], ' ft'], ''], { 'font-scale': 0.88 }];
function peakIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 28; const x = c.getContext('2d');
  x.beginPath(); x.moveTo(14, 5); x.lineTo(24, 22); x.lineTo(4, 22); x.closePath(); x.fillStyle = '#ffffff'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = 'rgba(12,22,34,.9)'; x.stroke();
  return x.getImageData(0, 0, 28, 28);
}
// which street-map layers show on each base map: all on the map, only lines and names over the satellite view
// Over the satellite photo, roads and railways are drawn half see-through, so the ground stays the star.
// (In 3D they are laid on the relief and look wider up close.)
const ROAD_OP = 0.5, roadOp = new Map();
function roadPaint(id, sat) {
  const o = roadOp.get(id);
  if (!sat) return o == null ? 1 : o;
  if (Array.isArray(o)) return o[0] === 'interpolate' ? o.map((v, i) => i >= 3 && i % 2 === 0 && typeof v === 'number' ? v * ROAD_OP : v) : ROAD_OP;
  return (o == null ? 1 : o) * ROAD_OP;
}
function layerVis(l) {
  const b = state.base;
  if (l.id === 'building-3d') return !!state.on.buildings;
  if (b === 'map') return true;
  if (b === 'satellite') return !(l.type === 'fill' || l.type === 'raster' || (l['source-layer'] === 'waterway' && l.type === 'line')) && !!state.on.labels;
  return false;
}
const setVis = (id, v) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); };
function addLayer(l, before) { if (map.getLayer(l.id)) return; map.addLayer(l, before && map.getLayer(before) ? before : undefined); }
function addRaster(id, tiles, maxzoom, attribution, opacity = 0.85, before = 'slot-top') {
  if (!map.getSource(id)) map.addSource(id, { type: 'raster', tiles: Array.isArray(tiles) ? tiles : [tiles], tileSize: 256, maxzoom, attribution });
  addLayer({ id, type: 'raster', source: id, layout: { visibility: 'none' }, paint: { 'raster-opacity': opacity, 'raster-fade-duration': 200 } }, before);
}

function applyBase() {
  const b = state.base;
  setVis('b-sat', b === 'satellite'); setVis('b-topo', b === 'topo'); setVis('b-dark', b === 'dark');
  if (BG_ID && map.getLayer(BG_ID)) map.setPaintProperty(BG_ID, 'background-color', bgColor());
  if (!HAS_VECTOR) { setVis('osm', b === 'map'); return; }
  for (const l of vecLayers) { setVis(l.id, layerVis(l)); if (roadOp.has(l.id) && map.getLayer(l.id)) map.setPaintProperty(l.id, 'line-opacity', roadPaint(l.id, b === 'satellite')); }
  $$('#bases .base').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.base === b)));
  if (map.getLayer('contour-lines')) {
    const light = b === 'satellite' || b === 'dark';
    map.setPaintProperty('contour-lines', 'line-color', light ? 'rgba(255,236,190,.8)' : '#8a5a2b');
    map.setPaintProperty('contour-labels', 'text-color', light ? '#fff3d6' : '#6b4320');
    map.setPaintProperty('contour-labels', 'text-halo-color', light ? 'rgba(20,20,20,.8)' : 'rgba(255,255,255,.9)');
  }
}
function setBase(b) { state.base = b; LS.set('base', b); applyBase(); layersUI.sync(); }

/* ---------- contours ---------- */
let demSource = null;
function contourUrl() {
  return demSource.contourProtocolUrl({ multiplier: metric ? 1 : 3.28084,
    thresholds: { 7: [1000, 5000], 8: [500, 2000], 9: [250, 1000], 10: [200, 1000], 11: [100, 500], 12: [50, 250], 13: [25, 100], 14: [20, 100], 15: [10, 50] },
    elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours' });
}

/* ---------- toggles ---------- */
const DEFS = [];
const def = (id, sec, label, desc, on, off, extra = '') => DEFS.push({ id, sec, label, desc, on, off, extra });
const SPACE = ['sp-photo', 'sp-night', 'sp-city', 'sp-snow', 'sp-seaice', 'sp-land', 'sp-soilm', 'sp-ndvi', 'sp-geoE', 'sp-geoW', 'sp-hima', 'soil'];
function terrainExag() { const z = map.getZoom(); return z < 8 ? 1.6 : z > 12 ? 1 : 1.6 - (z - 8) * 0.15; }
// setTerrain() rebuilds the whole 3D ground, so after the first call only the height factor is changed in place
function applyTerrain() {
  if (!state.on.terrain) return;
  const ex = Math.round(terrainExag() * 20) / 20, t = map.terrain;
  if (!t) { map.setTerrain({ source: 'dem', exaggeration: ex }); return; }
  if (Math.abs(t.exaggeration - ex) < 0.01) return;
  t.exaggeration = ex; if (t.options) t.options.exaggeration = ex; map.triggerRepaint();
}

// the twelve layers most people want are big buttons at the top of the Layers panel; the rest sit in folded groups below
def('terrain', 'ltiles', '3D relief', 'Mountains and valleys in real 3D: true scale up close, gently raised from afar',
  () => { applyTerrain(); if (map.getPitch() < 25 && !map.isMoving()) map.easeTo({ pitch: 60, duration: 1200 }); }, () => map.setTerrain(null));
def('labels', 'ltiles', 'Names & roads', 'Place names, roads, borders and mountain peaks over the satellite view', applyBase, applyBase);
def('wind', 'ltiles', 'Wind', 'Moving streaks show where the wind blows and how hard', () => wind.on(), () => wind.off());
def('wxmap', 'ltiles', 'Weather map', 'Temperature, rain, clouds and more across the area, now or up to 10 days ahead',
  () => wxField.on(), () => wxField.off(),
  `<label class="row-field" for="wxVar">Weather map shows <select id="wxVar"><option value="temp">Temperature</option><option value="hum">Humidity</option><option value="cloud">Cloud cover</option><option value="wind">Wind</option><option value="gust">Wind gusts</option><option value="rain">Rain (per 3 h)</option></select></label>`);
def('radar', 'ltiles', 'Rain radar', 'Rain and storms over the last 2 hours, animated', () => radar.start(), () => radar.stop());
def('photo', 'ltiles', 'Earth today', 'The latest photo of the whole Earth from space: clouds, storms, smoke and dust', () => setVis('sp-photo', 1), () => setVis('sp-photo', 0));
def('citylights', 'ltiles', 'Night lights', 'City lights seen from space, a cloud-free view (2016)', () => setVis('sp-city', 1), () => setVis('sp-city', 0));
def('daynight', 'ltiles', 'Day & night', 'Where the sun is up right now, with twilight', () => { dayNight.update(); setVis('night', 1); }, () => setVis('night', 0));
def('volcanoes', 'ltiles', 'Volcanoes', 'Erupting now, recently active, or dormant (Smithsonian)', () => volc.on(), () => volc.off());
def('mines', 'ltiles', 'Mines', 'Active and closed mines, plants and deposits worldwide (USGS)', () => mines.on(), () => mines.off());
def('contours', 'ltiles', 'Contour lines', 'Elevation lines with labels, zoom 8 and closer', () => { setVis('contour-lines', 1); setVis('contour-labels', 1); }, () => { setVis('contour-lines', 0); setVis('contour-labels', 0); });
def('grid', 'ltiles', 'Grid lines', 'Latitude and longitude lines, with the Equator, the tropics and the polar circles', () => grid.on(), () => grid.off());
def('hillshade', 'gRelief', 'Relief shading', 'Shadows that reveal slopes and ridges', () => setVis('hillshade', 1), () => setVis('hillshade', 0));
def('relief', 'gRelief', 'Elevation colours', 'Green lowlands through brown hills to white peaks', () => setVis('elev-color', 1), () => setVis('elev-color', 0));
def('rivers', 'gRelief', 'Rivers & streams', 'Where water flows, highlighted on any map', () => { if (!HAS_VECTOR) toast('River lines need the street map data, which did not load.'); setVis('rivers', 1); }, () => setVis('rivers', 0));
def('geo', 'gLive', 'Live satellite clouds', 'Updated every 10 min over the Americas and Asia-Pacific', () => ['sp-geoE', 'sp-geoW', 'sp-hima'].forEach(i => setVis(i, 1)), () => ['sp-geoE', 'sp-geoW', 'sp-hima'].forEach(i => setVis(i, 0)));
def('nightlights', 'gLive', 'Night lights, last night', 'Lit and dark areas from the latest night pass', () => setVis('sp-night', 1), () => setVis('sp-night', 0));
def('traffic', 'gLive', 'Live traffic', 'Green, orange and red roads (needs a free TomTom key)', () => traffic.on(), () => traffic.off());
def('landcover', 'gLand', 'Land cover', 'Forest, grassland, cropland, desert, ice, water, cities (2024)', () => setVis('sp-land', 1), () => setVis('sp-land', 0));
def('ndvi', 'gLand', 'Vegetation health', 'Green = lush crops and forest, brown = dry or bare (8-day)', () => setVis('sp-ndvi', 1), () => setVis('sp-ndvi', 0));
def('soilm', 'gLand', 'Soil moisture', 'Wet to dry topsoil from NASA SMAP, a few days old', () => setVis('sp-soilm', 1), () => setVis('sp-soilm', 0));
def('soil', 'gLand', 'Soil map', 'Soil types and make-up (ISRIC SoilGrids, 250 m)', () => setVis('soil', 1), () => setVis('soil', 0),
  `<label class="row-field sub-field" for="soilVar">Show <select id="soilVar"><option value="wrb">Soil type (WRB)</option><option value="clay">Clay %</option><option value="sand">Sand %</option><option value="soc">Organic carbon</option><option value="phh2o">pH</option></select></label>`);
def('snow', 'gIce', 'Snow cover', 'Snow on the ground from yesterday’s pass (clouds leave gaps)', () => setVis('sp-snow', 1), () => setVis('sp-snow', 0));
def('seaice', 'gIce', 'Sea ice', 'Frozen ocean, daily', () => setVis('sp-seaice', 1), () => setVis('sp-seaice', 0));
def('globe', 'gView', 'Globe view', 'See the Earth as a sphere when zoomed out', () => map.setProjection({ type: 'globe' }), () => map.setProjection({ type: 'mercator' }));
def('buildings', 'gView', 'Building blocks', 'Simple 3D blocks with real building heights from OpenStreetMap, in towns', applyBase, applyBase);
def('readout', 'gView', 'Position line', 'Coordinates, ground height, temperature and wind under your cursor (on a phone, at the centre of the screen)', () => readout.on(), () => readout.off());

const ip = (d, w = 1.8) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const TILE_ICO = {
  terrain: ip('M2.5 19.5l6-10 3.5 5.5 2.5-4 7 8.5z') + ip('M7 12.5l1.5-1 1.5 1.2', 1.5),
  labels: ip('M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z') + '<circle cx="12" cy="10.5" r="2.2" fill="currentColor"/>',
  wind: ip('M3 9h10.5a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.8 2.8 0 1 1-2.8 2.8M3 17h7'),
  wxmap: ip('M10 13.5V5a2 2 0 0 1 4 0v8.5a4 4 0 1 1-4 0z') + '<circle cx="12" cy="17" r="1.7" fill="currentColor"/>',
  radar: ip('M7 16a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 8.3 4 4 0 0 1 17.5 16z') + ip('M8.5 19l-.8 2M12.5 19l-.8 2M16.5 19l-.8 2'),
  photo: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' + ip('M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17', 1.4),
  citylights: ip('M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z') + '<circle cx="15" cy="6" r="1" fill="currentColor"/><circle cx="18.5" cy="9" r=".8" fill="currentColor"/>',
  daynight: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
  volcanoes: ip('M3 20l6-10h6l6 10z') + ip('M10.5 7.5c-.8-1.2.8-1.8 0-3.2M13.5 7.5c.8-1.2-.8-1.8 0-3.2', 1.5),
  mines: ip('M7 4.5h10l4 5.5-9 10-9-10z') + ip('M3 10h18M9.5 10L12 20l2.5-10M9.5 10L12 4.5l2.5 5.5', 1.3),
  contours: ip('M4 13.5c1.5-5 5-8.5 9-8.5s7.5 3 7 7.5-4 7.5-8.5 7.5S3 17.5 4 13.5z') + ip('M8.5 13c.7-2.3 2.3-4 4.3-4s3.4 1.5 3.2 3.5-2 3.5-4 3.5-4-1-3.5-3z', 1.5),
  grid: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' + ip('M3.5 12h17M5.5 7.5h13M5.5 16.5h13M12 3.5v17', 1.3)
};
// the Layers panel: how many layers are on in each folded group, and whether the simple view can be restored
const layersUI = {
  sync() {
    $$('.lgroup').forEach(g => { const n = DEFS.filter(d => d.sec === g.dataset.g && state.on[d.id]).length, b = g.querySelector('.lg-n'); if (b) { b.textContent = n || ''; b.hidden = !n; } });
    const r = $('#layersReset'); if (r) r.hidden = state.base === 'satellite' && DEFS.every(d => !!state.on[d.id] === !!DEFAULT_ON[d.id]);
  },
  reset() {
    for (const d of DEFS) if (!!state.on[d.id] !== !!DEFAULT_ON[d.id]) setToggle(d.id, !!DEFAULT_ON[d.id]);
    if (state.base !== 'satellite') setBase('satellite');
    state.terrainOff = false; if (map.getPitch() > 1 || Math.abs(map.getBearing()) > 1) map.easeTo({ pitch: 0, bearing: 0, duration: reduceMotion ? 0 : 800 });
    layersUI.sync(); toast('Back to the simple view.');
  }
};

function renderToggles() {
  for (const d of DEFS) {
    const box = document.getElementById(d.sec), on = !!state.on[d.id];
    if (d.sec === 'ltiles') {
      box.insertAdjacentHTML('beforeend', `<button type="button" class="ltile" data-t="${d.id}" aria-pressed="${on}" title="${esc(d.desc)}"><svg viewBox="0 0 24 24" aria-hidden="true">${TILE_ICO[d.id] || ''}</svg><span>${d.label}</span></button>`);
      if (d.extra) $('#tileExtras').insertAdjacentHTML('afterbegin', `<div data-x="${d.id}"${on ? '' : ' hidden'}>${d.extra}</div>`);
    } else box.insertAdjacentHTML('beforeend', `<label class="tg"><input type="checkbox" data-t="${d.id}" ${on ? 'checked' : ''}><span class="sw"></span><span><b>${d.label}</b><small>${d.desc}</small></span></label>${d.extra}`);
  }
  $$('input[data-t]').forEach(i => i.addEventListener('change', () => setToggle(i.dataset.t, i.checked, true)));
  $$('button[data-t]').forEach(b => b.addEventListener('click', () => setToggle(b.dataset.t, b.getAttribute('aria-pressed') !== 'true', true)));
  $$('[data-x]').forEach(x => { x.hidden = !state.on[x.dataset.x]; });
  $('#bases').innerHTML = Object.entries(BASES).map(([k, b]) => `<button type="button" class="base" data-base="${k}" aria-pressed="${k === state.base}"><i style="background:${b.sw}"></i>${b.name}</button>`).join('');
  $$('#bases .base').forEach(b => b.addEventListener('click', () => setBase(b.dataset.base)));
  layersUI.sync();
}
// from a tap, the switch moves first and the map work runs on the next frame, so the page never feels stuck
function setToggle(id, v, fromTap) {
  const d = DEFS.find(x => x.id === id); if (!d) return;
  state.on[id] = !!v; LS.set('on', state.on);
  const el = document.querySelector(`[data-t="${id}"]`);
  if (el) { if (el.type === 'checkbox') el.checked = !!v; else el.setAttribute('aria-pressed', String(!!v)); }
  const x = document.querySelector(`[data-x="${id}"]`); if (x) x.hidden = !v;
  if (fromTap && id === 'terrain') state.terrainOff = !v; // tilting the view will not switch the relief back on against the visitor's choice
  layersUI.sync();
  const run = () => {
    if (state.on[id] !== !!v) return; try { v ? d.on() : d.off(); } catch (e) { console.warn(id, e); } mapKey.render();
    if (fromTap && v && KEYS[id] && !isMobile()) mapKey.setOpen(true); // the colours of the new layer are explained straight away
  };
  if (fromTap) requestAnimationFrame(() => setTimeout(run, 0)); else run();
}

/* ---------- day / night ---------- */
function sunPos(date) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  let lon = ra / RAD - gmst * 15; lon = ((lon % 360) + 540) % 360 - 180;
  return { lat: dec / RAD, lon };
}
const dayNight = {
  timer: null,
  update() {
    const s = sunPos(new Date()), dec = s.lat * RAD, A = Math.sin(dec), feats = [];
    for (const [h, op] of [[0, 0.2], [-6, 0.17], [-12, 0.14], [-18, 0.12]]) {
      const sh = Math.sin(h * RAD), top = [], bot = [];
      for (let lon = -180; lon <= 180; lon += 2) {
        const B = Math.cos(dec) * Math.cos((lon - s.lon) * RAD);
        let lo = null, hi = null;
        for (let lat = -85; lat <= 85; lat += 1) {
          if (Math.sin(lat * RAD) * A + Math.cos(lat * RAD) * B < sh) { if (lo === null) lo = lat; hi = lat; }
        }
        if (lo === null) { lo = hi = Math.max(-85, Math.min(85, -s.lat)); }
        top.push([lon, hi]); bot.push([lon, lo]);
      }
      feats.push({ type: 'Feature', properties: { o: op }, geometry: { type: 'Polygon', coordinates: [[...top, ...bot.reverse(), top[0]]] } });
    }
    const src = map.getSource('night'); if (src) src.setData({ type: 'FeatureCollection', features: feats });
  }
};

/* ---------- weather data on a shared lattice (weather map, wind, time bar, readout) ---------- */
const WXV = {
  temp: { name: 'Temperature', key: 'temperature_2m', stops: [[-30,'#6a3fd1'],[-15,'#3b4fd8'],[0,'#4fc1c6'],[10,'#8fd16a'],[20,'#f7e463'],[28,'#f59a3b'],[35,'#e8452c'],[45,'#a01245']], fmt: v => U.t(v) },
  hum: { name: 'Humidity', key: 'relative_humidity_2m', stops: [[0,'#c8a060'],[30,'#f1e3a0'],[60,'#7fd0c0'],[80,'#3a8fd8'],[100,'#1d3fa0']], fmt: v => Math.round(v) + '%' },
  cloud: { name: 'Clouds', key: 'cloud_cover', stops: [[0,'#2a3b52'],[50,'#9fb0c2'],[100,'#ffffff']], fmt: v => Math.round(v) + '%', alpha: v => 0.1 + 0.6 * v / 100 },
  wind: { name: 'Wind', key: 'wind_speed_10m', stops: [[0,'#e6f4ff'],[10,'#9ed0ff'],[25,'#4fc1c6'],[40,'#f7e463'],[60,'#f59a3b'],[90,'#e8452c']], fmt: v => U.w(v), arrow: true },
  gust: { name: 'Gusts', key: 'wind_gusts_10m', stops: [[0,'#e6f4ff'],[20,'#9ed0ff'],[40,'#4fc1c6'],[60,'#f7e463'],[80,'#f59a3b'],[110,'#e8452c']], fmt: v => U.w(v), arrow: true },
  rain: { name: 'Rain (3 h)', key: 'precipitation', stops: [[0,'#ffffff'],[0.2,'#9ed0ff'],[1,'#3d8bff'],[4,'#1d3fa0'],[10,'#a01245']], fmt: v => U.p(v), alpha: v => v < 0.05 ? 0 : 0.7 }
};
const WX_VARS = ['temperature_2m', 'relative_humidity_2m', 'cloud_cover', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'precipitation', 'weather_code', 'is_day'];
// wind streaks and the readout need only these three; the full set is fetched when the weather map is switched on
const WX_LITE = ['temperature_2m', 'wind_speed_10m', 'wind_direction_10m'];
const STEP3 = 3 * 3600000;
// grid spacings in degrees. Weather models are no finer than about 0.1 to 0.25 degrees, so closer points would only cost requests.
const NICE = [0.25, 0.5, 1, 2.5, 5, 10, 15];
const mercY = lat => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2));
const invMercY = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / RAD;
const wrapLon = l => ((l + 540) % 360 + 360) % 360 - 180;
const wxData = {
  cache: new Map(), pending: new Set(), L: null, times: [], sel: 0, memo: {}, running: false, timer: null, blockedUntil: 0, fails: 0, retryT: null, snapAt: 0, src: '',
  needed: () => !!(state.on.wxmap || state.on.wind || state.on.readout),
  needFull: () => !!state.on.wxmap,
  start() {
    if (!wxData.running) { wxData.running = true; map.on('moveend', wxData.onMove); clearInterval(wxData.timer); wxData.timer = setInterval(() => { wxData.expire(); wxData.refresh(); }, 15 * 60000); }
    wxData.refresh();
  },
  stopIfIdle() { if (wxData.needed() || !wxData.running) return; wxData.running = false; map.off('moveend', wxData.onMove); clearInterval(wxData.timer); },
  onMove: debounce(() => wxData.refresh(), 800),
  expire() { const now = Date.now(); for (const [k, v] of wxData.cache) if (now - v.at > 60 * 60000) wxData.cache.delete(k); },
  key: (step, iy, ix) => `${step}|${iy}|${ix}`,
  lattice() {
    const z = map.getZoom(); let w, e, s, n, global = z < 2.6;
    if (!global) {
      const b = map.getBounds(); w = b.getWest(); e = b.getEast(); s = Math.max(-80, b.getSouth()); n = Math.min(84, b.getNorth());
      if (e - w >= 300) global = true; else { w = Math.max(-180, w); e = Math.min(180, e); }
    }
    if (global) { w = -180; e = 180; s = -60; n = 75; }
    let step = global ? 15 : (NICE.find(x => (e - w) / x <= (isMobile() || LITE ? 6 : 9)) || 15);
    for (;;) {
      const ix0 = global ? -Math.round(180 / step) : Math.floor(w / step), ix1 = global ? ix0 + Math.round(360 / step) - 1 : Math.ceil(e / step);
      const iy0 = Math.max(Math.floor(s / step), Math.ceil(-80 / step)), iy1 = Math.min(Math.ceil(n / step), Math.floor(84 / step));
      const nx = ix1 - ix0 + 1, ny = iy1 - iy0 + 1;
      if (nx * ny <= 200 || step >= 15) return { step, ix0, ix1, iy0, iy1, nx, ny, global };
      step = NICE[NICE.indexOf(step) + 1];
    }
  },
  // every forecast in memory shares one clock: the list of 3-hour steps and the step that is 'now'
  clock(t0, n) {
    if (wxData.times.length && t0 <= wxData.times[0]) return;
    wxData.times = Array.from({ length: n }, (_, i) => t0 + i * STEP3);
    const nowT = wxData.times[wxData.nowIdx()];
    if (!wxData.sel || wxData.sel < nowT) wxData.sel = nowT;
  },
  /* The globe view is the first thing every visitor loads. Instead of each visitor asking the weather service for
     240 points, they share one copy: first the copy this browser saved in the last hour, then the site's own copy
     (/api/wx, refreshed every hour for everybody). Only if both are missing does the browser ask the service itself. */
  // the site's copy is packed one byte per value (see api/wx.js); this unpacks it into points like the saved copy's
  unpack(d) {
    const raw = atob(d.data), nv = d.vars.length, n = d.n, nx = d.ix1 - d.ix0 + 1, pts = [];
    if (raw.length !== nx * (d.iy1 - d.iy0 + 1) * nv * n) return null;
    for (let iy = d.iy0, p = 0; iy <= d.iy1; iy++) for (let ix = d.ix0; ix <= d.ix1; ix++, p++) {
      const row = [iy, ix, d.t0];
      for (let v = 0; v < nv; v++) {
        const a = new Array(n), at = (p * nv + v) * n, [scale, off] = d.q[v];
        for (let i = 0; i < n; i++) { const b = raw.charCodeAt(at + i); a[i] = b === 255 ? null : b / scale + off; }
        row.push(a);
      }
      pts.push(row);
    }
    return pts;
  },
  async snapshot() {
    const use = (d, maxAge) => {
      if (!d || d.step !== 15 || !Array.isArray(d.vars) || !(Date.now() - d.at <= maxAge)) return false;
      const pts = d.v === 2 ? wxData.unpack(d) : d.v === 1 ? d.pts : null;
      if (!Array.isArray(pts) || !pts.length) return false;
      const full = WX_VARS.every(k => d.vars.includes(k)), now = Date.now();
      for (const p of pts) {
        const vals = {}; d.vars.forEach((k, i) => { vals[k] = p[3 + i]; });
        const k = wxData.key(15, p[0], p[1]), old = wxData.cache.get(k);
        if (!old || full || !old.full) wxData.cache.set(k, { t0: p[2], vals, at: now, full });
        wxData.clock(p[2], vals[d.vars[0]].length);
      }
      return true;
    };
    try { const c = await caches.open('dounya-wx'), r = await c.match('/wx-globe'); if (r && use(await r.json(), 60 * 60000)) { wxData.src = 'saved'; return true; } } catch (e) {}
    // the site's copy can be a few hours old when the weather service is slow to answer; a forecast that old is still right
    try { const d = await getJSON('/api/wx', { timeout: 7000 }); if (use(d, 4 * 3600000)) { wxData.src = 'shared'; wxData.keep(d); return true; } } catch (e) {}
    return false;
  },
  keep(d) { try { caches.open('dounya-wx').then(c => c.put('/wx-globe', new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } }))).catch(() => {}); } catch (e) {} },
  // after the browser fetched the globe grid itself, save it for the next visit within the hour
  keepGlobe(L, vars) {
    const pts = []; let at = Infinity;
    for (let iy = L.iy0; iy <= L.iy1; iy++) for (let ix = L.ix0; ix <= L.ix1; ix++) {
      const c = wxData.cache.get(wxData.key(15, iy, ix)); if (!c || vars.some(k => !c.vals[k])) return;
      pts.push([iy, ix, c.t0, ...vars.map(k => c.vals[k])]); at = Math.min(at, c.at);
    }
    if (Date.now() - at < 30 * 60000) wxData.keep({ v: 1, at, step: 15, vars, pts });
  },
  async refresh() {
    if (!wxData.needed()) return;
    const L = wxData.L = wxData.lattice(), full = wxData.needFull(), need = [];
    const missing = () => {
      need.length = 0;
      for (let iy = L.iy0; iy <= L.iy1; iy++) for (let ix = L.ix0; ix <= L.ix1; ix++) {
        const k = wxData.key(L.step, iy, ix), c = wxData.cache.get(k);
        if ((!c || (full && !c.full)) && !wxData.pending.has(k)) need.push([k, +(iy * L.step).toFixed(4), +wrapLon(ix * L.step).toFixed(4)]);
      }
    };
    missing(); wxData.emit();
    if (!need.length) return;
    if (L.global && Date.now() - wxData.snapAt > 20 * 60000) {
      wxData.snapAt = Date.now(); need.forEach(b => wxData.pending.add(b[0]));
      const ok = await wxData.snapshot(); need.forEach(b => wxData.pending.delete(b[0]));
      if (ok) { ui.feed(); missing(); wxData.emit(); if (!need.length) return; }
    }
    if (Date.now() < wxData.blockedUntil) return;
    setStatus('Loading weather…');
    const vars = full ? WX_VARS : WX_LITE; let failed = false;
    for (let i = 0; i < need.length; i += 100) {
      const batch = need.slice(i, i + 100); batch.forEach(b => wxData.pending.add(b[0]));
      try {
        let d = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${batch.map(b => b[1])}&longitude=${batch.map(b => b[2])}&hourly=${vars}&forecast_days=10&temporal_resolution=hourly_3&timezone=GMT`, { timeout: 30000 });
        if (!Array.isArray(d)) d = [d];
        const now = Date.now();
        d.forEach((x, j) => {
          const h = x && x.hourly; if (!h || !batch[j]) return;
          const t0 = Date.parse(h.time[0] + 'Z'), old = wxData.cache.get(batch[j][0]), vals = old && !full ? old.vals : {}; vars.forEach(k => { vals[k] = h[k]; });
          wxData.cache.set(batch[j][0], { t0, vals, at: now, full: full || !!(old && old.full) });
          wxData.clock(t0, h.time.length);
        });
        setStatus(''); wxData.fails = 0;
      } catch (err) {
        failed = true;
        // The free weather service allows each internet address a share of requests. When it says "too many" (or does not
        // answer at all, which is how a refusal often looks to a browser), wait longer each time instead of asking again at once.
        const busy = /HTTP 429/.test(String(err && err.message)), wait = busy ? 10 * 60000 : [20000, 60000, 5 * 60000, 10 * 60000][Math.min(wxData.fails++, 3)];
        wxData.blockedUntil = Date.now() + wait;
        clearTimeout(wxData.retryT); wxData.retryT = setTimeout(() => wxData.refresh(), wait + 1000);
        setStatus(busy ? 'Live weather is very busy right now. It will come back by itself in a few minutes.' : 'Weather unavailable right now, retrying soon');
        batch.forEach(b => wxData.pending.delete(b[0])); wxData.emit(); break;
      }
      finally { batch.forEach(b => wxData.pending.delete(b[0])); }
      wxData.emit();
    }
    if (L.global && !failed) { wxData.keepGlobe(L, vars); if (!wxData.src) { wxData.src = 'direct'; ui.feed(); } }
  },
  nowIdx() { const ts = wxData.times; if (!ts.length) return 0; return Math.max(0, Math.min(ts.length - 1, Math.floor((Date.now() - ts[0]) / STEP3))); },
  idx() { return wxData.times.length ? Math.round((wxData.sel - wxData.times[0]) / STEP3) : 0; },
  point(step, iy, ix, k) {
    const c = wxData.cache.get(wxData.key(step, iy, ix)); if (!c) return null;
    const i = Math.round((wxData.sel - c.t0) / STEP3), a = c.vals[k];
    return a && i >= 0 && i < a.length ? a[i] : null;
  },
  grid(k) {
    if (wxData.memo[k]) return wxData.memo[k];
    const L = wxData.L; if (!L || !wxData.times.length) return null;
    const A = new Float32Array(L.nx * L.ny); let any = false;
    for (let y = 0; y < L.ny; y++) for (let x = 0; x < L.nx; x++) {
      const iy = L.iy0 + y, ix = L.ix0 + x; let v;
      if (k === 'u' || k === 'v') {
        const sp = wxData.point(L.step, iy, ix, 'wind_speed_10m'), dr = wxData.point(L.step, iy, ix, 'wind_direction_10m');
        v = sp == null || dr == null ? NaN : (k === 'u' ? -sp * Math.sin(dr * RAD) : -sp * Math.cos(dr * RAD));
      } else { const p = wxData.point(L.step, iy, ix, k); v = p == null ? NaN : p; }
      A[y * L.nx + x] = v; if (!isNaN(v)) any = true;
    }
    return (wxData.memo[k] = any ? { L, A } : null);
  },
  interp(k, lng, lat) {
    const G = wxData.grid(k); if (!G) return null; const { L, A } = G;
    let fx = wrapLon(lng) / L.step - L.ix0; if (L.global) fx = ((fx % L.nx) + L.nx) % L.nx;
    const fy = lat / L.step - L.iy0, x0 = Math.floor(fx), y0 = Math.floor(fy);
    if (y0 < 0 || y0 >= L.ny - 1 || (!L.global && (x0 < 0 || x0 >= L.nx - 1))) return null;
    const x1 = L.global ? (x0 + 1) % L.nx : x0 + 1, tx = fx - x0, ty = fy - y0;
    const a = A[y0 * L.nx + x0], b = A[y0 * L.nx + x1], c = A[(y0 + 1) * L.nx + x0], d = A[(y0 + 1) * L.nx + x1];
    if (isNaN(a) || isNaN(b) || isNaN(c) || isNaN(d)) return null;
    return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
  },
  emit() { wxData.memo = {}; wxField.draw(); wind.fieldChanged(); timeBar.render(); readout.again(); mapKey.render(); }
};

/* weather map: coloured field + value markers */
const wxField = {
  mk: new Map(),
  on() { wxData.start(); wxField.draw(); },
  off() {
    wxField.clear(); setVis('wxfield', 0);
    if (wxData.times.length) { const nowT = wxData.times[wxData.nowIdx()]; if (wxData.sel !== nowT) { wxData.sel = nowT; wxData.emit(); } }
    timeBar.render(); wxData.stopIfIdle();
  },
  clear() { wxField.mk.forEach(m => m.remove()); wxField.mk.clear(); },
  draw() {
    if (!state.on.wxmap || !map.getSource('wxfield')) return;
    const L = wxData.L, v = WXV[state.wxVar]; if (!L || !wxData.grid(v.key)) return;
    const w = L.global ? -180 : L.ix0 * L.step, e = L.global ? 180 : L.ix1 * L.step, s = L.iy0 * L.step, n = L.iy1 * L.step;
    const W = L.global ? 240 : 180, H = L.global ? 110 : 130, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), ys = mercY(Math.max(-84, s)), yn = mercY(Math.min(84, n));
    for (let y = 0; y < H; y++) {
      const lat = invMercY(yn + (ys - yn) * y / (H - 1));
      for (let x = 0; x < W; x++) {
        const val = wxData.interp(v.key, w + (e - w) * x / (W - 1), lat), i = (y * W + x) * 4;
        if (val == null) { img.data[i + 3] = 0; continue; }
        const col = ramp(v.stops, val);
        img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = Math.round(255 * (v.alpha ? v.alpha(val) : 0.42));
      }
    }
    ctx.putImageData(img, 0, 0);
    map.getSource('wxfield').updateImage({ url: cv.toDataURL(), coordinates: [[w, Math.min(84, n)], [e, Math.min(84, n)], [e, Math.max(-84, s)], [w, Math.max(-84, s)]] });
    setVis('wxfield', 1);
    const stride = Math.max(1, Math.ceil(Math.sqrt(L.nx * L.ny / (isMobile() ? 18 : 36)))), keep = new Set();
    for (let iy = L.iy0; iy <= L.iy1; iy++) for (let ix = L.ix0; ix <= L.ix1; ix++) {
      if (((iy % stride) + stride) % stride || ((ix % stride) + stride) % stride) continue;
      const val = wxData.point(L.step, iy, ix, v.key); if (val == null || (state.wxVar === 'rain' && val < 0.05)) continue;
      const k = wxData.key(L.step, iy, ix); keep.add(k);
      let m = wxField.mk.get(k);
      if (!m) { const el = document.createElement('div'); el.className = 'tmark'; m = new maplibregl.Marker({ element: el }).setLngLat([wrapLon(ix * L.step), iy * L.step]).addTo(map); wxField.mk.set(k, m); }
      const col = ramp(v.stops, val), lum = (col[0] * 0.299 + col[1] * 0.587 + col[2] * 0.114) / 255, el = m.getElement();
      el.style.background = `rgb(${col})`; el.style.color = lum > 0.55 ? '#0d1b2a' : '#fff';
      const dir = wxData.point(L.step, iy, ix, 'wind_direction_10m') || 0;
      const icon = state.wxVar === 'temp' ? ico(wx(wxData.point(L.step, iy, ix, 'weather_code'), wxData.point(L.step, iy, ix, 'is_day')).icon) : v.arrow ? `<svg viewBox="0 0 24 24" style="transform:rotate(${dir + 180}deg)"><path d="M12 3l6 9h-4v9h-4v-9H6z" fill="currentColor"/></svg>` : '';
      el.innerHTML = icon + esc(v.fmt(val));
    }
    for (const [k, m] of wxField.mk) if (!keep.has(k)) { m.remove(); wxField.mk.delete(k); }
  }
};

/* forecast time bar: scrub or play the next 10 days on the map */
const timeBar = {
  play: null, label: '',
  render() {
    const bar = $('#wxBar'), ts = wxData.times, show = state.on.wxmap && ts.length > 0;
    bar.hidden = !show; if (!show) { if (timeBar.play) timeBar.toggle(); return; }
    const sl = $('#wxSlider'), ni = wxData.nowIdx(), i = wxData.idx();
    sl.min = ni; sl.max = ts.length - 1; sl.value = i;
    const d = new Date(ts[i]);
    timeBar.label = i === ni ? T('Now') : `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    $('#wxTime').textContent = timeBar.label;
    $('#wxLbl').textContent = WXV[state.wxVar].name;
  },
  set(i) { const ts = wxData.times; if (!ts.length) return; wxData.sel = ts[Math.max(0, Math.min(ts.length - 1, i))]; wxData.emit(); },
  toggle() {
    if (timeBar.play) { clearInterval(timeBar.play); timeBar.play = null; $('#wxPlayIcon').setAttribute('d', 'M7 5l12 7-12 7z'); $('#wxPlay').setAttribute('aria-label', 'Play forecast'); return; }
    $('#wxPlayIcon').setAttribute('d', 'M6 5h4v14H6zM14 5h4v14h-4z'); $('#wxPlay').setAttribute('aria-label', 'Pause forecast');
    timeBar.play = setInterval(() => { const i = wxData.idx() + 1; timeBar.set(i >= wxData.times.length ? wxData.nowIdx() : i); }, 700);
  }
};

/* animated wind particles drawn on a canvas over the map */
const WIND_MAXZ = 9.5; // closer than this the weather grid is too coarse for streaks to mean much
// the streaks are a picture of the wind seen from above: they step aside in a close or tilted 3D view, where they would float in front of the mountains
const windHidden = () => map.getZoom() > WIND_MAXZ || map.getPitch() > 30;
const WIND_COL = [[10, 'rgba(255,255,255,.5)'], [20, 'rgba(225,240,255,.75)'], [35, 'rgba(158,208,255,.9)'], [50, 'rgba(247,228,99,.95)'], [70, 'rgba(245,154,59,.95)'], [1e9, 'rgba(232,69,44,.95)']];
const wind = {
  cv: null, ctx: null, parts: [], raf: 0, dirty: true, W: 0, H: 0, active: false,
  on() {
    if (!wind.cv) {
      wind.cv = document.createElement('canvas'); wind.cv.id = 'windCanvas'; wind.cv.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(wind.cv, $('#map').nextSibling); wind.ctx = wind.cv.getContext('2d');
    }
    wind.active = true; wind.cv.hidden = false; wind.resize();
    map.on('move', wind.onMove); map.on('resize', wind.resize); map.on('moveend', wind.onEnd);
    wxData.start();
    if (!reduceMotion) { cancelAnimationFrame(wind.raf); wind.raf = requestAnimationFrame(wind.frame); } else wind.still();
  },
  off() {
    wind.active = false; cancelAnimationFrame(wind.raf); wind.raf = 0;
    map.off('move', wind.onMove); map.off('resize', wind.resize); map.off('moveend', wind.onEnd);
    if (wind.cv) { wind.ctx.clearRect(0, 0, wind.W, wind.H); wind.cv.hidden = true; }
    timeBar.render(); wxData.stopIfIdle();
  },
  resize() {
    if (!wind.cv) return; const dpr = Math.min(2, devicePixelRatio || 1), c = map.getContainer();
    wind.W = c.clientWidth; wind.H = c.clientHeight; wind.cv.width = wind.W * dpr; wind.cv.height = wind.H * dpr;
    wind.cv.style.width = wind.W + 'px'; wind.cv.style.height = wind.H + 'px'; wind.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(isMobile() ? 700 : 2000, wind.W * wind.H / (isMobile() ? 480 : 420)) * (LITE ? 0.5 : 1));
    wind.parts = Array.from({ length: n }, () => ({ x: null, age: 0, max: 0 })); wind.dirty = true;
  },
  // streaks pause while the camera moves (redrawing thousands of them per frame made 3D slow) and come back when it stops
  moved: 0,
  onMove() { wind.dirty = true; wind.moved = performance.now(); },
  // with 3D terrain tilted, streaks must follow the ground; otherwise the flat projection is much cheaper
  proj(ll) { return wind.useT ? map.project(ll) : map.transform.locationToScreenPoint(ll instanceof maplibregl.LngLat ? ll : maplibregl.LngLat.convert(ll)); },
  useT: false,
  onEnd() { if (reduceMotion && wind.active) wind.still(); },
  fieldChanged() { if (wind.active && reduceMotion) wind.still(); },
  occluded(ll) { const t = map.transform; return map.getProjection && map.getProjection() && map.getProjection().type === 'globe' && t.isLocationOccluded ? t.isLocationOccluded(ll) : false; },
  spawn(p) {
    for (let k = 0; k < 6; k++) {
      const x = Math.random() * wind.W, y = Math.random() * wind.H, ll = map.unproject([x, y]);
      if (!ll || !isFinite(ll.lat) || Math.abs(ll.lat) > 84) continue;
      const q = wind.proj(ll); if (Math.abs(q.x - x) > 2 || Math.abs(q.y - y) > 2) continue;
      if (wxData.interp('u', ll.lng, ll.lat) == null || wind.occluded(ll)) continue;
      p.lng = ll.lng; p.lat = ll.lat; p.x = x; p.y = y; p.age = 0; p.max = 25 + Math.random() * 75; return;
    }
    p.x = null; p.age = 0; p.max = 0;
  },
  advance(segs, checkOcc) {
    const mpp0 = 40075016.686 / (512 * Math.pow(2, map.getZoom())), k = 0.04;
    for (const p of wind.parts) {
      if (p.x == null || p.age >= p.max) { wind.spawn(p); continue; }
      const u = wxData.interp('u', p.lng, p.lat), v = wxData.interp('v', p.lng, p.lat);
      if (u == null || v == null) { p.age = p.max; continue; }
      const sp = Math.hypot(u, v), mpp = mpp0 * Math.max(0.05, Math.cos(p.lat * RAD));
      p.lat += v * k * mpp / 111320; p.lng = wrapLon(p.lng + u * k * mpp / (111320 * Math.max(0.05, Math.cos(p.lat * RAD))));
      if (Math.abs(p.lat) > 84) { p.age = p.max; continue; }
      const ll = new maplibregl.LngLat(p.lng, p.lat), q = wind.proj(ll);
      if (q.x < -20 || q.y < -20 || q.x > wind.W + 20 || q.y > wind.H + 20 || (checkOcc && wind.occluded(ll))) { p.age = p.max; continue; }
      let b = 0; while (sp > WIND_COL[b][0]) b++;
      segs[b].push(p.x, p.y, q.x, q.y); p.x = q.x; p.y = q.y; p.age++;
    }
  },
  stroke(segs) {
    const c = wind.ctx; c.lineWidth = isMobile() ? 1.15 : 1.3; c.lineCap = 'round';
    segs.forEach((a, b) => { if (!a.length) return; c.strokeStyle = WIND_COL[b][1]; c.beginPath(); for (let i = 0; i < a.length; i += 4) { c.moveTo(a[i], a[i + 1]); c.lineTo(a[i + 2], a[i + 3]); } c.stroke(); });
  },
  frame() {
    wind.raf = requestAnimationFrame(wind.frame);
    if (document.hidden || !wind.active) return;
    const c = wind.ctx;
    if (!wxData.grid('u') || windHidden()) { if (!wind.blank) { c.clearRect(0, 0, wind.W, wind.H); wind.blank = true; } return; }
    if (performance.now() - wind.moved < 220) { if (!wind.blank) { c.clearRect(0, 0, wind.W, wind.H); wind.blank = true; } return; }
    wind.blank = false;
    if (wind.dirty) {
      c.clearRect(0, 0, wind.W, wind.H);
      wind.useT = !!map.terrain && map.getPitch() > 15 && map.getZoom() > 6;
      for (const p of wind.parts) if (p.x != null) { const q = wind.proj([p.lng, p.lat]); p.x = q.x; p.y = q.y; }
      wind.dirty = false;
    } else {
      c.globalCompositeOperation = 'destination-in'; c.fillStyle = isMobile() ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.9)'; c.fillRect(0, 0, wind.W, wind.H); c.globalCompositeOperation = 'source-over';
    }
    const segs = WIND_COL.map(() => []), globe = map.getZoom() < 6;
    wind.advance(segs, globe); wind.stroke(segs);
  },
  still() {
    if (!wind.active || !wind.ctx) return; const c = wind.ctx; c.clearRect(0, 0, wind.W, wind.H);
    if (!wxData.grid('u') || windHidden()) return;
    wind.useT = !!map.terrain && map.getPitch() > 15 && map.getZoom() > 6;
    wind.parts.forEach(p => { p.x = null; });
    for (let i = 0; i < 18; i++) { const segs = WIND_COL.map(() => []); wind.advance(segs, true); wind.stroke(segs); }
  }
};

/* elevation from the terrain tiles, for the readout */
const dem = {
  tiles: new Map(),
  load(z, x, y) {
    const k = z + '/' + x + '/' + y; if (dem.tiles.has(k)) return dem.tiles.get(k);
    const pr = new Promise(res => {
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 256; const x2 = c.getContext('2d', { willReadFrequently: true }); x2.drawImage(im, 0, 0); res(x2.getImageData(0, 0, 256, 256).data); } catch (e) { res(null); } };
      im.onerror = () => res(null);
      im.src = TERR.replace('{z}', z).replace('{x}', x).replace('{y}', y);
    });
    dem.tiles.set(k, pr); if (dem.tiles.size > 40) dem.tiles.delete(dem.tiles.keys().next().value);
    return pr;
  },
  async at(lng, lat) {
    const z = Math.max(3, Math.min(12, Math.round(map.getZoom()) + 1)), n = 2 ** z, la = Math.max(-85, Math.min(85, lat));
    const xt = (wrapLon(lng) + 180) / 360 * n, yt = (1 - Math.log(Math.tan(la * RAD) + 1 / Math.cos(la * RAD)) / Math.PI) / 2 * n;
    const tx = Math.min(n - 1, Math.floor(xt)), ty = Math.min(n - 1, Math.floor(yt)), d = await dem.load(z, tx, ty); if (!d) return null;
    const i = (Math.min(255, Math.floor((yt - ty) * 256)) * 256 + Math.min(255, Math.floor((xt - tx) * 256))) * 4;
    return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;
  }
};

/* position line along the bottom edge: the coordinates, ground height and weather under the cursor (on a phone, at the
   centre of the screen), then where the view is looking from */
const PB_ICO = {
  c: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  m: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l14 8-6.2 1.6L10.4 19z" fill="currentColor"/></svg>'
};
const readout = {
  el: null, ret: null, touch: matchMedia('(hover: none)').matches, ll: null, over: false, queued: false, active: false, armed: false, retT: 0, hTxt: '', hKey: '', eleT: 0, eleNext: null, obs: null,
  on() {
    readout.el = $('#posBar');
    if (!readout.ret) { readout.ret = document.createElement('div'); readout.ret.className = 'reticle'; readout.ret.setAttribute('aria-hidden', 'true'); document.body.appendChild(readout.ret); }
    // the map's corner buttons sit just above the line, however tall it is
    if (!readout.obs && window.ResizeObserver) { readout.obs = new ResizeObserver(readout.size); readout.obs.observe(readout.el); }
    readout.active = true; readout.el.hidden = false; wxData.start();
    map.on('move', readout.onMove);
    if (!readout.touch) { map.getCanvas().addEventListener('mousemove', readout.onMouse); map.getCanvas().addEventListener('mouseleave', readout.onLeave); }
    readout.onMove(); readout.size();
  },
  off() {
    readout.active = false; map.off('move', readout.onMove);
    map.getCanvas().removeEventListener('mousemove', readout.onMouse); map.getCanvas().removeEventListener('mouseleave', readout.onLeave);
    if (readout.el) readout.el.hidden = true; if (readout.ret) readout.ret.classList.remove('show');
    readout.size(); wxData.stopIfIdle();
  },
  size() { const h = readout.active && readout.el ? readout.el.offsetHeight : 0; document.documentElement.style.setProperty('--posh', h + 'px'); },
  onMouse(e) {
    const r = map.getCanvas().getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const ll = map.unproject([x, y]), q = map.project(ll);
    readout.over = Math.abs(q.x - x) <= 3 && Math.abs(q.y - y) <= 3; // beyond the edge of the globe there is no place under the cursor
    readout.ll = readout.over ? ll : map.getCenter(); readout.queue();
  },
  onLeave() { readout.over = false; readout.ll = map.getCenter(); readout.queue(); },
  // on a phone a small crosshair marks the centre while the map moves, then fades away
  onMove() {
    if (!readout.active) return;
    if (!readout.over) readout.ll = map.getCenter();
    if (readout.touch && readout.armed && !flight.on) { readout.ret.classList.add('show'); clearTimeout(readout.retT); readout.retT = setTimeout(() => readout.ret.classList.remove('show'), 1500); }
    readout.queue();
  },
  again() { if (readout.active) readout.queue(); },
  queue() { if (readout.queued) return; readout.queued = true; requestAnimationFrame(() => { readout.queued = false; readout.render(); }); },
  render() {
    const el = readout.el; if (!el || !readout.active) return;
    const ll = readout.ll || map.getCenter(), lat = ll.lat, lng = wrapLon(ll.lng), z = map.getZoom(), dp = z < 6 ? 2 : z < 11 ? 3 : 4;
    const key = lat.toFixed(4) + ',' + lng.toFixed(4);
    const it = (h, cls = '') => `<span class="pb-i${cls}">${h}</span>`;
    const pt = [it(`${fx(Math.abs(lat), dp)}° ${lat >= 0 ? 'N' : 'S'}, ${fx(Math.abs(lng), dp)}° ${lng >= 0 ? 'E' : WEST}`), it(esc(readout.hTxt || '…'), key === readout.hKey ? '' : ' stale')];
    const t = wxData.interp('temperature_2m', ll.lng, ll.lat), u = wxData.interp('u', ll.lng, ll.lat), v = wxData.interp('v', ll.lng, ll.lat);
    if (t != null) pt.push(it(`<b>${U.t(t)}</b>`));
    if (u != null && v != null) { const sp = Math.hypot(u, v), from = (Math.atan2(-u, -v) / RAD + 360) % 360; pt.push(it(`<svg viewBox="0 0 24 24" style="transform:rotate(${from + 180}deg)"><path d="M12 3l6 9h-4v9h-4v-9H6z" fill="currentColor"/></svg>${compass(from)} ${U.w(sp)}`, ' pb-x pb-wind')); }
    const xv = WXV[state.wxVar];
    if (state.on.wxmap && !['temp', 'wind'].includes(state.wxVar)) { const val = wxData.interp(xv.key, ll.lng, ll.lat); if (val != null) pt.push(it(`${T(xv.name)} ${esc(xv.fmt(val))}`)); }
    if (wxData.times.length && wxData.idx() !== wxData.nowIdx()) pt.push(it(esc(timeBar.label), ' ro-mute'));
    const view = [], alt = camAlt(), b = ((map.getBearing() % 360) + 360) % 360, ex = map.terrain ? map.terrain.exaggeration : 1;
    const turned = b > 0.5 && b < 359.5, plain = !turned && map.getPitch() < 5;
    if (isFinite(alt) && alt > 0) view.push(it(tf('seen from {} up', U.d(alt))));
    view.push(it(tf('facing {}', compass(b)) + (turned ? ` ${Math.round(b)}°` : '')));
    if (ex > 1.01) view.push(it(tf('relief ×{}', fx(ex, 1))));
    el.innerHTML = `<span class="pb-pt">${readout.over ? PB_ICO.m : PB_ICO.c}${pt.join('')}</span><span class="pb-view${plain ? ' pb-plain' : ''}">${view.join('')}</span>`;
    if (key !== readout.hKey) readout.ele(key);
  },
  // the height comes from an elevation tile; it is looked up at most four times a second while the cursor or the map moves
  ele(key) {
    if (readout.eleT) { readout.eleNext = key; return; }
    readout.eleT = setTimeout(() => { readout.eleT = 0; const k = readout.eleNext; readout.eleNext = null; if (k && k !== readout.hKey) readout.ele(k); }, 250);
    const [la, lo] = key.split(',').map(Number);
    dem.at(lo, la).then(h => {
      readout.hTxt = h == null ? '' : h < -5 ? tf('sea depth {}', U.h(-h)) : tf('height {}', U.h(Math.max(0, h))); readout.hKey = key;
      readout.again();
    });
  }
};

/* ---------- grid lines: latitude and longitude, with the Equator, the tropics and the polar circles named ---------- */
const TROPIC = 23.4364, POLAR = 66.5636, GRID_STEPS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30];
const grid = {
  key: '',
  on() { setVis('grid-line', 1); setVis('grid-label', 1); map.on('moveend', grid.update); grid.key = ''; grid.update(); },
  off() { setVis('grid-line', 0); setVis('grid-label', 0); map.off('moveend', grid.update); },
  label(v, step, pos, neg) { const d = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3; return fx(Math.abs(v), d) + '°' + (Math.abs(v) < 1e-9 ? '' : ' ' + (v > 0 ? pos : neg)); },
  // the lines get closer together as the view zooms in; only the ones in view are drawn
  update() {
    const src = map.getSource('grid'); if (!src) return;
    // from afar the step follows the zoom; closer in, about four to eight lines cross the screen, on a phone as on a wide monitor
    const z = map.getZoom(), fit = 360 / (512 * 2 ** z) * map.getCanvas().clientWidth / 4;
    let step = z < 2.2 ? 30 : z < 3.6 ? 15 : z < 5 ? 10 : [...GRID_STEPS].reverse().find(v => v <= Math.min(5, fit)) || 0.001;
    let w = -180, e = 180, lo = -80, hi = 80;
    if (step < 5) {
      const b = map.getBounds(); w = b.getWest(); e = b.getEast(); lo = b.getSouth(); hi = b.getNorth();
      const mx = (e - w) * 0.25, my = (hi - lo) * 0.25; w = Math.max(-180, w - mx); e = Math.min(180, e + mx); lo = Math.max(-85, lo - my); hi = Math.min(85, hi + my);
      while (((e - w) / step > 48 || (hi - lo) / step > 48) && step < 30) step = GRID_STEPS[GRID_STEPS.indexOf(step) + 1];
      if (step >= 5) { w = -180; e = 180; lo = -80; hi = 80; }
    }
    const i0 = Math.ceil(w / step - 1e-9), i1 = Math.floor(e / step + 1e-9), j0 = Math.ceil(lo / step - 1e-9), j1 = Math.floor(hi / step + 1e-9);
    const key = [step, i0, i1, j0, j1].join('|'); if (key === grid.key) return; grid.key = key;
    const f = [], seg = (a, b2, fn) => { const k = Math.max(2, Math.ceil(Math.abs(b2 - a) / 3)); return Array.from({ length: k + 1 }, (_, i) => fn(a + (b2 - a) * i / k)); };
    const line = (coords, name, k) => f.push({ type: 'Feature', properties: { n: name, k }, geometry: { type: 'LineString', coordinates: coords } });
    for (let i = i0; i <= i1; i++) { const x = +(i * step).toFixed(4); if (Math.abs(x) < 1e-9 || Math.abs(Math.abs(x) - 180) < 1e-9) continue; line(seg(lo, hi, y => [x, y]), grid.label(x, step, 'E', WEST), 0); }
    for (let j = j0; j <= j1; j++) { const y = +(j * step).toFixed(4); if (Math.abs(y) < 1e-9) continue; line(seg(w, e, x => [x, y]), grid.label(y, step, 'N', 'S'), 0); }
    [[0, 'Equator'], [TROPIC, 'Tropic of Cancer'], [-TROPIC, 'Tropic of Capricorn'], [POLAR, 'Arctic Circle'], [-POLAR, 'Antarctic Circle']].forEach(([y, name]) => line(seg(-180, 180, x => [x, y]), T(name), 1));
    line(seg(-85, 85, y => [0, y]), T('Prime meridian'), 1); line(seg(-85, 85, y => [180, y]), T('180° meridian'), 1);
    src.setData({ type: 'FeatureCollection', features: f });
  }
};

/* ---------- locator: a small globe that shows where the view is on the Earth; a tap returns to the whole planet ---------- */
const locator = {
  el: null, cv: null, land: null, loading: null, shown: false, at: 0,
  init() {
    locator.el = $('#locator'); locator.cv = locator.el.querySelector('canvas');
    locator.el.addEventListener('click', locator.home);
    map.on('move', locator.queue); map.on('moveend', locator.draw); locator.draw();
  },
  home() {
    cine.token++; camera.orbit(false); if (flight.on) flight.stop();
    const o = { center: map.getCenter(), zoom: isMobile() ? 1.1 : 1.7, pitch: 0, bearing: 0 };
    if (reduceMotion) map.jumpTo(o); else map.flyTo(Object.assign(o, { speed: 1.2, curve: 1.4, essential: true }));
  },
  // while the map moves, the little globe is redrawn at most eight times a second
  queue() { const now = performance.now(); if (now - locator.at < 120) return; locator.at = now; locator.draw(); },
  draw() {
    const show = map.getZoom() >= 4.3 && !flight.on, el = locator.el; if (!el) return;
    if (show !== locator.shown) { locator.shown = show; el.hidden = !show; }
    if (!show) return;
    if (!locator.land && !locator.loading) locator.loading = getJSON('/world/data/land.json?v=' + V).then(d => { locator.land = d.rings || []; locator.draw(); }).catch(() => { locator.land = []; });
    const cv = locator.cv, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round((cv.clientWidth || 84) * dpr);
    if (cv.width !== W) cv.width = cv.height = W;
    const x = cv.getContext('2d'), R = W / 2 - 1.5 * dpr, c = map.getCenter(), l0 = c.lng * RAD, p0 = c.lat * 0.6 * RAD, sp = Math.sin(p0), cp = Math.cos(p0);
    // the Earth seen from far above the place; points on the far side are moved to the rim
    const proj = (lng, lat) => {
      const l = lng * RAD - l0, p = lat * RAD, cl = Math.cos(l), cph = Math.cos(p), sph = Math.sin(p), back = sp * sph + cp * cph * cl < 0;
      let px = cph * Math.sin(l), py = cp * sph - sp * cph * cl;
      if (back) { const m = Math.hypot(px, py) || 1; px /= m; py /= m; }
      return [W / 2 + px * R, W / 2 - py * R, back];
    };
    x.clearRect(0, 0, W, W);
    const g = x.createRadialGradient(W * 0.38, W * 0.34, R * 0.1, W / 2, W / 2, R); g.addColorStop(0, '#2f6fae'); g.addColorStop(1, '#0d2b4d');
    x.beginPath(); x.arc(W / 2, W / 2, R, 0, 7); x.fillStyle = g; x.fill();
    x.save(); x.clip(); x.fillStyle = '#86b274'; x.beginPath();
    for (const r of locator.land || []) {
      const pts = []; let seen = false;
      for (let i = 0; i < r.length; i += 2) { const q = proj(r[i] / 10, r[i + 1] / 10); pts.push(q); if (!q[2]) seen = true; }
      if (!seen) continue;
      pts.forEach((q, i) => { if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); x.closePath();
    }
    x.fill(); x.restore();
    x.beginPath(); x.arc(W / 2, W / 2, R, 0, 7); x.lineWidth = 1.5 * dpr; x.strokeStyle = 'rgba(255,255,255,.6)'; x.stroke();
    // the place in view, and the direction the view looks in
    const q = proj(c.lng, c.lat), b = map.getBearing() * RAD - Math.PI / 2;
    if (map.getPitch() > 15) { x.beginPath(); x.moveTo(q[0], q[1]); x.arc(q[0], q[1], R * 0.46, b - 0.45, b + 0.45); x.closePath(); x.fillStyle = 'rgba(255,135,48,.5)'; x.fill(); }
    x.beginPath(); x.arc(q[0], q[1], 3.2 * dpr, 0, 7); x.fillStyle = '#FF8730'; x.fill(); x.lineWidth = 1.5 * dpr; x.strokeStyle = '#fff'; x.stroke();
  }
};

/* ---------- UTM grid reference (WGS 84): the coordinates used on topographic maps, in surveying and in mining ---------- */
function utm(lat, lng) {
  if (lat < -80 || lat > 84) return null;
  let zone = Math.min(60, Math.floor((lng + 180) / 6) + 1);
  if (lat >= 56 && lat < 64 && lng >= 3 && lng < 12) zone = 32; // south-west Norway
  if (lat >= 72) { if (lng >= 0 && lng < 9) zone = 31; else if (lng >= 9 && lng < 21) zone = 33; else if (lng >= 21 && lng < 33) zone = 35; else if (lng >= 33 && lng < 42) zone = 37; } // Svalbard
  const band = 'CDEFGHJKLMNPQRSTUVWXX'[Math.floor((lat + 80) / 8)];
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const ph = lat * RAD, dl = (lng - ((zone - 1) * 6 - 177)) * RAD, sn = Math.sin(ph), cs = Math.cos(ph), tn = Math.tan(ph);
  const N = a / Math.sqrt(1 - e2 * sn * sn), t2 = tn * tn, C = ep2 * cs * cs, A = cs * dl;
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * ph - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * ph)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * ph) - (35 * e2 ** 3 / 3072) * Math.sin(6 * ph));
  const east = k0 * N * (A + (1 - t2 + C) * A ** 3 / 6 + (5 - 18 * t2 + t2 * t2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let north = k0 * (M + N * tn * (A * A / 2 + (5 - t2 + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * t2 + t2 * t2 + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) north += 10000000;
  return { zone, band, e: Math.round(east), n: Math.round(north) };
}
const gridRef = (lat, lng) => { const u = utm(lat, wrapLon(lng)); return `<span>${lat.toFixed(5)}, ${wrapLon(lng).toFixed(5)}</span>` + (u ? ` <span>UTM ${u.zone}${u.band} ${fmtN(u.e)} E ${fmtN(u.n)} N</span>` : ''); };

/* ---------- radar ---------- */
const radar = {
  frames: [], i: 0, play: null, timer: null, host: '',
  async start() {
    try { const d = await getJSON('https://api.rainviewer.com/public/weather-maps.json'); radar.host = d.host; radar.frames = (d.radar && d.radar.past) || []; }
    catch (e) { toast('Rain radar is unavailable right now.'); setToggle('radar', false); return; }
    if (!state.on.radar) return;
    radar.clear();
    // every frame gets a layer, but only the one on screen (and the next one while playing) is switched on,
    // so the browser downloads one set of radar tiles instead of all 13 at once
    radar.frames.forEach((f, i) => {
      const id = 'rv' + i;
      map.addSource(id, { type: 'raster', tiles: [radar.host + f.path + '/256/{z}/{x}/{y}/2/1_1.png'], tileSize: 256, maxzoom: 7, attribution: 'Radar © RainViewer' });
      addLayer({ id, type: 'raster', source: id, layout: { visibility: 'none' }, paint: { 'raster-opacity': 0, 'raster-fade-duration': 0 } }, 'slot-radar');
    });
    const sl = $('#radarSlider'); sl.max = Math.max(0, radar.frames.length - 1); radar.show(radar.frames.length - 1);
    $('#radarBar').hidden = false;
    clearInterval(radar.timer); radar.timer = setInterval(() => { if (state.on.radar) radar.start(); }, 10 * 60000);
  },
  // radar pixels are about 1 km wide; past zoom 7 they are only stretched, so the layer fades as you get closer
  OPAC: ['interpolate', ['linear'], ['zoom'], 6, 0.75, 9, 0.5, 12, 0.25],
  show(i) {
    if (!radar.frames.length) return;
    const n = radar.frames.length, next = (i + 1) % n;
    for (let k = 0; k < n; k++) {
      const id = 'rv' + k; if (!map.getLayer(id)) continue;
      const vis = k === i || (radar.play && k === next);
      map.setLayoutProperty(id, 'visibility', vis ? 'visible' : 'none');
      map.setPaintProperty(id, 'raster-opacity', k === i ? radar.OPAC : 0);
    }
    radar.i = i;
    $('#radarSlider').value = i;
    const t = new Date(radar.frames[i].time * 1000);
    $('#radarTime').textContent = clockTime(t) + (i === radar.frames.length - 1 ? T(' (latest)') : '');
  },
  toggle() {
    if (radar.play) { clearInterval(radar.play); radar.play = null; $('#radarPlayIcon').setAttribute('d', 'M7 5l12 7-12 7z'); return; }
    $('#radarPlayIcon').setAttribute('d', 'M6 5h4v14H6zM14 5h4v14h-4z');
    radar.play = setInterval(() => radar.show((radar.i + 1) % radar.frames.length), 650); radar.show(radar.i);
  },
  clear() { for (let i = 0; i < 30; i++) { if (map.getLayer('rv' + i)) map.removeLayer('rv' + i); if (map.getSource('rv' + i)) map.removeSource('rv' + i); } },
  stop() { if (radar.play) radar.toggle(); clearInterval(radar.timer); radar.clear(); $('#radarBar').hidden = true; mapKey.render(); }
};

/* ---------- traffic ---------- */
const traffic = {
  on() {
    if (!state.ttKey) { toast('Paste a free TomTom key below to see live traffic.'); setToggle('traffic', false); openPanel('layers'); $('#ttKey').focus(); return; }
    if (map.getLayer('traffic')) map.removeLayer('traffic'); if (map.getSource('traffic')) map.removeSource('traffic');
    map.addSource('traffic', { type: 'raster', tiles: [`https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(state.ttKey)}&tileSize=256&thickness=8`], tileSize: 256, minzoom: 4, maxzoom: 22, attribution: 'Traffic © TomTom' });
    addLayer({ id: 'traffic', type: 'raster', source: 'traffic', paint: { 'raster-opacity': 0.9 } }, 'slot-traffic');
    clearInterval(traffic.timer); traffic.timer = setInterval(() => { const s = map.getSource('traffic'); if (s) s.setTiles([s.tiles[0].replace(/&r=\d+/, '') + '&r=' + Date.now()]); }, 120000);
  },
  off() { clearInterval(traffic.timer); if (map.getLayer('traffic')) map.removeLayer('traffic'); if (map.getSource('traffic')) map.removeSource('traffic'); }
};

/* ---------- mines ---------- */
const GROUP_COL = { 'Gold': '#f2c200', 'Silver': '#c9d3dd', 'Copper': '#e0732e', 'Iron': '#9b3b2a', 'Aluminum': '#e48fb4', 'Lead & zinc': '#6b7b8c', 'Nickel & cobalt': '#2a9d8f', 'Lithium': '#9b6cff', 'Manganese': '#7a4b9c', 'Chromium': '#2f7fd0', 'Uranium': '#8be04e', 'Platinum group': '#b9c4ff', 'Tin, tungsten & tantalum': '#3e8d74', 'Rare earths': '#ff5fa2', 'Other metals': '#b08d5e', 'Phosphate & potash': '#ff9e3d', 'Diamonds & gems': '#39d0ff', 'Coal': '#3a3a3a', 'Cement & industrial minerals': '#d8c7a3', 'Construction materials': '#a7a795', 'Other': '#8a8a8a' };
const MSTAT = { A: ['Active / producing', '#ffffff'], I: ['Inactive or closed', '#202020'], D: ['Development or exploration', '#4fc1c6'], O: ['Mineral occurrence', '#bbbbbb'], U: ['Status unknown', '#888888'] };
const MKIND = { M: 'Mine or quarry', P: 'Processing plant', X: 'Deposit or prospect' };
const mines = {
  data: null, loading: null, stat: LS.get('mineStat', ['A', 'I', 'D']), group: '', buckets: {},
  async load() {
    if (mines.data) return mines.data;
    if (!mines.loading) mines.loading = (async () => {
      const r = await fetch('/world/data/mines.json'); if (!r.ok) throw new Error('HTTP ' + r.status);
      const rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; setStatus(tf('Loading mines… {} MB', fx(n / 1e6, 1))); }
      const txt = new TextDecoder().decode(await new Blob(parts).arrayBuffer());
      mines.data = JSON.parse(txt); setStatus('');
      const sel = $('#mineGroup'); sel.insertAdjacentHTML('beforeend', mines.data.groups.map((g, i) => `<option value="${i}">${esc(g)}</option>`).join(''));
      return mines.data;
    })();
    return mines.loading;
  },
  async on() {
    $('#mineFilters').hidden = false;
    try { await mines.load(); } catch (e) { toast('Could not load the mines data.'); setToggle('mines', false); return; }
    if (!state.on.mines) return;
    mines.apply(); ['mines-cl', 'mines-cl-n', 'mines-pt', 'mines-lb'].forEach(i => setVis(i, 1));
  },
  off() { $('#mineFilters').hidden = true; ['mines-cl', 'mines-cl-n', 'mines-pt', 'mines-lb'].forEach(i => setVis(i, 0)); },
  apply() {
    const D = mines.data; if (!D) return;
    const g = mines.group === '' ? null : +mines.group, st = new Set(mines.stat), feats = [];
    for (const r of D.rows) {
      if (!st.has(r[4])) continue;
      const gi = r[3].length ? D.commodities[r[3][0]].g : D.groups.length - 1;
      if (g !== null && !r[3].some(c => D.commodities[c].g === g)) continue;
      feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [r[0], r[1]] }, properties: { k: r[7], n: r[2], c: GROUP_COL[D.groups[gi]] || '#8a8a8a', s: r[4], kd: r[5] } });
    }
    map.getSource('mines').setData({ type: 'FeatureCollection', features: feats });
    $('#mineCount').textContent = tf('{} sites shown. Source: USGS mineral facilities (2018–2024) and MRDS (historic, last updated ~2011).', fmtN(feats.length));
  },
  async details(k) {
    const b = Math.floor(k / 1000);
    if (!mines.buckets[b]) mines.buckets[b] = getJSON(`/world/data/mines-d/${b}.json`).catch(() => ({}));
    return (await mines.buckets[b])[k] || {};
  }
};
function renderStatusChips() {
  $('#mineStatus').innerHTML = Object.entries(MSTAT).map(([k, [l, c]]) => `<button type="button" data-ms="${k}" aria-pressed="${mines.stat.includes(k)}"><i style="background:${c};border:1px solid #888"></i>${l}</button>`).join('');
  $$('[data-ms]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.ms; mines.stat = mines.stat.includes(k) ? mines.stat.filter(x => x !== k) : [...mines.stat, k];
    LS.set('mineStat', mines.stat); b.setAttribute('aria-pressed', String(mines.stat.includes(k))); mines.apply();
  }));
}

/* ---------- volcanoes ---------- */
const VSTAT = { E: ['Erupting now', '#ff3b1f'], R: ['Erupted since 1900', '#ff9a2e'], H: ['Older eruptions', '#a0683c'], U: ['No dated eruption', '#8a8f98'] };
const volc = {
  data: null, det: null,
  async on() {
    if (!volc.data) { try { volc.data = await getJSON('/world/data/volcanoes.json'); } catch (e) { toast('Could not load volcano data.'); setToggle('volcanoes', false); return; } }
    if (!state.on.volcanoes) return;
    map.getSource('volc').setData({ type: 'FeatureCollection', features: volc.data.rows.map(r => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [r[0], r[1]] }, properties: { n: r[2], t: r[3], y: r[4], co: r[5], el: r[6], s: r[7], id: r[8] } })) });
    setVis('volc', 1); setVis('volc-lb', 1);
  },
  off() { setVis('volc', 0); setVis('volc-lb', 0); },
  async details(id) { if (!volc.det) volc.det = getJSON('/world/data/volcanoes-d.json').catch(() => ({})); return (await volc.det)[id] || {}; }
};
function volcIcons() {
  for (const [k, [, col]] of Object.entries(VSTAT)) {
    const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d');
    if (k === 'E') { x.fillStyle = 'rgba(255,80,30,.35)'; x.beginPath(); x.arc(20, 22, 18, 0, 7); x.fill(); }
    x.beginPath(); x.moveTo(20, 6); x.lineTo(35, 33); x.lineTo(5, 33); x.closePath(); x.fillStyle = col; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke();
    if (k === 'E' || k === 'R') { x.fillStyle = '#fff3c0'; x.beginPath(); x.arc(20, 11, 3, 0, 7); x.fill(); }
    map.addImage('vol-' + k, x.getImageData(0, 0, 40, 40), { pixelRatio: 2 });
  }
}

/* ---------- time travel ---------- */
const LANDSAT = ['1983-12-01', '1984-12-01', '1985-12-01', '1988-12-01', '1989-12-01', '1990-12-01', '1998-12-01', '1999-12-01', '2000-12-01'];
const timeTravel = {
  active: false, src: 'esri', releases: [], idx: 0,
  async open() {
    openPanel('time');
    if (!timeTravel.releases.length) {
      try {
        const d = await getJSON('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json');
        timeTravel.releases = Object.entries(d).map(([k, v]) => ({ id: k, date: (v.itemTitle.match(/\d{4}-\d{2}-\d{2}/) || [''])[0], url: v.itemURL })).filter(r => r.date).sort((a, b) => a.date.localeCompare(b.date));
      } catch (e) { timeTravel.releases = []; }
    }
    timeTravel.setSrc(timeTravel.src);
  },
  setSrc(src) {
    timeTravel.src = src;
    $$('[data-tsrc]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tsrc === src)));
    const sl = $('#timeSlider');
    if (src === 'esri') { sl.min = 0; sl.max = Math.max(0, timeTravel.releases.length - 1); sl.value = Math.max(0, timeTravel.releases.length - 13); $('#timeNote').textContent = 'Sharp imagery (down to ~0.5 m in many places), 2014 to now. Each step is an Esri imagery update; not every update changes every place.'; }
    else if (src === 'landsat') { sl.min = 0; sl.max = LANDSAT.length - 1; sl.value = 0; $('#timeNote').textContent = 'Landsat yearly composites at 30 m (NASA WELD), available for 1984–86, 1989–91 and 1999–2001. Best coverage over the USA; elsewhere there can be gaps.'; }
    else { const days = Math.floor((Date.now() - Date.UTC(2000, 1, 24)) / 86400000); sl.min = 0; sl.max = days - 2; sl.value = days - 2 - 365 * 5; $('#timeNote').textContent = 'NASA daily satellite photo at 250 m, any day since 24 Feb 2000. Good for floods, fires, lakes, forests and big changes.'; }
    timeTravel.show();
  },
  show() {
    const v = +$('#timeSlider').value; let tiles, max, label;
    if (timeTravel.src === 'esri') {
      const r = timeTravel.releases[v]; if (!r) { $('#timeDate').textContent = T('Archive unavailable right now'); return; }
      tiles = r.url.replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}'); max = 19; label = r.date;
    } else if (timeTravel.src === 'landsat') { const d = LANDSAT[v]; tiles = GIBS('Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual', d, 12, 'jpg'); max = 12; label = tf('Year to Nov {}', +d.slice(0, 4) + 1); }
    else { const d = new Date(Date.UTC(2000, 1, 24) + v * 86400000); label = ymd(d); tiles = GIBS('MODIS_Terra_CorrectedReflectance_TrueColor', label, 9, 'jpg'); max = 9; }
    $('#timeDate').textContent = label;
    if (map.getLayer('b-hist')) map.removeLayer('b-hist'); if (map.getSource('hist')) map.removeSource('hist');
    map.addSource('hist', { type: 'raster', tiles: [tiles], tileSize: 256, maxzoom: max, attribution: timeTravel.src === 'esri' ? ATTR.esri + ' (Wayback)' : ATTR.nasa });
    addLayer({ id: 'b-hist', type: 'raster', source: 'hist', paint: { 'raster-opacity': 1 - +$('#timeFade').value / 100, 'raster-fade-duration': 150 } }, 'slot-hist');
    timeTravel.active = true; if (state.base !== 'satellite') setBase('satellite'); toolState();
  },
  close() { timeTravel.active = false; if (map.getLayer('b-hist')) map.removeLayer('b-hist'); if (map.getSource('hist')) map.removeSource('hist'); toolState(); }
};

/* ---------- map setup ---------- */
async function init() {
  const sd = $('#satDate'); for (let i = 1; i <= 10; i++) { const d = ymd(new Date(Date.now() - i * 86400000)); sd.insertAdjacentHTML('beforeend', `<option value="${d}">${i === 1 ? 'Yesterday' : dayLabel(d)}</option>`); }
  $('#wxVar').value = state.wxVar; $('#soilVar').value = state.soilVar; $('#spaceOpacity').value = state.spaceOp; $('#ttKey').value = state.ttKey;
  const style = await buildStyle();
  $('#bootMsg').textContent = T('Drawing the Earth…');
  // speed: no multisample antialiasing (costly with 3D terrain) and at most 2 screen pixels per map pixel (phones can be 3x)
  const mopt = { container: 'map', style, center: [8, 16], zoom: isMobile() ? 1.1 : 1.7, hash: true, maxPitch: 80, fadeDuration: LITE ? 0 : 150,
    pixelRatio: Math.min(devicePixelRatio || 1, LITE ? 1.25 : 2), attributionControl: { compact: true } };
  if (i18n.mod && i18n.mod.maplibre) mopt.locale = i18n.mod.maplibre;
  map = new maplibregl.Map(mopt);
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showZoom: !isMobile() }), 'bottom-right');
  geo = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true, showUserHeading: true, fitBoundsOptions: { maxZoom: 16 } });
  map.addControl(geo, 'bottom-right');
  map.addControl(camera.control, 'bottom-right');
  geo.on('geolocate', e => { me = { lng: e.coords.longitude, lat: e.coords.latitude, acc: e.coords.accuracy }; });
  geo.on('error', () => toast('Location is off or not allowed. Turn on location for this site in your browser settings.'));
  scale = new maplibregl.ScaleControl({ unit: metric ? 'metric' : 'imperial' }); map.addControl(scale, 'bottom-left');
  map.on('styleimagemissing', e => { if (map.hasImage(e.id)) return; if (e.id === 'peak-tri') map.addImage(e.id, peakIcon(), { pixelRatio: 2 }); else map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });
  // layers are added as soon as the style is known, without waiting for the first tiles
  let started = false; const go = () => { if (started) return; started = true; setupLayers(); };
  map.once('style.load', go); map.once('load', go); window.worldMap = map;
  map.on('error', e => { if (e && e.error && !/tile|Failed to fetch|AbortError|404/i.test(String(e.error.message))) console.warn(e.error); });
}
let geo, scale, me = null;
function setupLayers() {
  map.addSource('empty', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const slot = id => addLayer({ id, type: 'line', source: 'empty', layout: { visibility: 'none' } }, ANCHOR);
  ['slot-hist', 'slot-space', 'slot-radar', 'slot-traffic', 'slot-top'].forEach(slot);
  // history imagery sits just above the satellite base
  map.moveLayer('slot-hist', 'b-topo');
  // terrain sources
  // zoom 14 elevation is about 10 m per pixel, as fine as the source data in most places; deeper zooms reuse it
  map.addSource('dem', { type: 'raster-dem', tiles: [TERR], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Elevation: AWS Terrain Tiles (Mapzen)' });
  map.addSource('demv', { type: 'raster-dem', tiles: [TERR], encoding: 'terrarium', tileSize: 256, maxzoom: 14 });
  addLayer({ id: 'elev-color', type: 'color-relief', source: 'demv', layout: { visibility: 'none' }, paint: { 'color-relief-opacity': 0.55,
    'color-relief-color': ['interpolate', ['linear'], ['elevation'], -500, '#1b4f8f', 0, '#2f7d4a', 150, '#5f9e4f', 400, '#a9b966', 800, '#d4c482', 1500, '#b98b55', 2500, '#8e6a4c', 3500, '#9c948c', 4500, '#e9e9e9', 6000, '#ffffff'] } }, 'slot-space');
  addLayer({ id: 'hillshade', type: 'hillshade', source: 'demv', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.4, 'hillshade-shadow-color': '#1f2d3a', 'hillshade-highlight-color': '#fffdf5' } }, 'slot-space');
  // space & farming layers
  addRaster('sp-land', GIBS('MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual', '2024-01-01', 8, 'png'), 8, ATTR.nasa, 0.7, 'slot-space');
  addRaster('soil', ISRIC(...soilArgs()), 18, 'Soil © ISRIC SoilGrids (CC-BY 4.0)', 0.7, 'slot-space');
  addRaster('sp-ndvi', GIBS('VIIRS_NOAA20_NDVI_8Day', 'default', 8, 'png'), 8, ATTR.nasa, 0.75, 'slot-space');
  addRaster('sp-soilm', GIBS('SMAP_L4_Analyzed_Surface_Soil_Moisture', 'default', 6, 'png'), 6, ATTR.nasa, 0.7, 'slot-space');
  addRaster('sp-snow', GIBS('VIIRS_NOAA20_NDSI_Snow_Cover', yesterday(), 8, 'png'), 8, ATTR.nasa, 0.85, 'slot-space');
  addRaster('sp-seaice', GIBS('GHRSST_L4_MUR_Sea_Ice_Concentration', 'default', 7, 'png'), 7, ATTR.nasa, 0.85, 'slot-space');
  addRaster('sp-photo', GIBS('VIIRS_NOAA20_CorrectedReflectance_TrueColor', state.satDate, 9, 'jpg'), 9, ATTR.nasa, 0.9, 'slot-space');
  addRaster('sp-city', GIBS('VIIRS_Black_Marble', '2016-01-01', 8, 'png'), 8, ATTR.nasa, 0.9, 'slot-space');
  addRaster('sp-night', GIBS('VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance', 'default', 8, 'png'), 8, ATTR.nasa, 0.9, 'slot-space');
  addRaster('sp-geoE', GIBS('GOES-East_ABI_GeoColor', 'default', 7, 'png'), 7, ATTR.nasa, 0.85, 'slot-space');
  addRaster('sp-geoW', GIBS('GOES-West_ABI_GeoColor', 'default', 7, 'png'), 7, ATTR.nasa, 0.85, 'slot-space');
  addRaster('sp-hima', GIBS('Himawari_AHI_Band13_Clean_Infrared', 'default', 6, 'png'), 6, ATTR.nasa, 0.7, 'slot-space');
  map.addSource('wxfield', { type: 'image', url: blankPng(), coordinates: [[-180, 75], [180, 75], [180, -65], [-180, -65]] });
  addLayer({ id: 'wxfield', type: 'raster', source: 'wxfield', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear', 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 8, 1, 12, 0.25] } }, 'slot-radar');
  if (HAS_VECTOR) addLayer({ id: 'rivers', type: 'line', source: 'openmaptiles', 'source-layer': 'waterway', minzoom: 5, layout: { visibility: 'none', 'line-cap': 'round' },
    paint: { 'line-color': '#29a3ff', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, ['match', ['get', 'class'], 'river', 1.4, 0.4], 14, ['match', ['get', 'class'], 'river', 5, 2]] } }, 'slot-traffic');
  map.addSource('night', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  addLayer({ id: 'night', type: 'fill', source: 'night', layout: { visibility: 'none' }, paint: { 'fill-color': '#04122a', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, ['get', 'o'], 8, 0], 'fill-antialias': false } }, 'slot-top');
  // contours on top of everything but labels
  try {
    demSource = new mlcontour.DemSource({ url: TERR, encoding: 'terrarium', maxzoom: 13, worker: true });
    demSource.setupMaplibre(maplibregl);
    map.addSource('contours', { type: 'vector', tiles: [contourUrl()], maxzoom: 15 });
    addLayer({ id: 'contour-lines', type: 'line', source: 'contours', 'source-layer': 'contours', minzoom: 7, layout: { visibility: 'none' }, paint: { 'line-color': '#8a5a2b', 'line-width': ['match', ['get', 'level'], 1, 1.3, 0.55], 'line-opacity': 0.85 } }, FIRST_SYMBOL);
    addLayer({ id: 'contour-labels', type: 'symbol', source: 'contours', 'source-layer': 'contours', minzoom: 9, filter: ['>', ['get', 'level'], 0],
      layout: { visibility: 'none', 'symbol-placement': 'line', 'text-field': ['concat', ['number-format', ['get', 'ele'], {}], metric ? ' m' : ' ft'], 'text-font': ['Noto Sans Regular'], 'text-size': 11 },
      paint: { 'text-color': '#6b4320', 'text-halo-color': 'rgba(255,255,255,.9)', 'text-halo-width': 1.4 } }, FIRST_SYMBOL);
  } catch (e) { console.warn('contours', e); }
  // resources
  map.addSource('mines', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterMaxZoom: 7, clusterRadius: 42 });
  addLayer({ id: 'mines-cl', type: 'circle', source: 'mines', filter: ['has', 'point_count'], layout: { visibility: 'none' }, paint: { 'circle-color': '#c9a227', 'circle-opacity': 0.88, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2, 'circle-radius': ['step', ['get', 'point_count'], 13, 50, 17, 500, 22, 3000, 28] } });
  addLayer({ id: 'mines-cl-n', type: 'symbol', source: 'mines', filter: ['has', 'point_count'], layout: { visibility: 'none', 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true }, paint: { 'text-color': '#241a00' } });
  addLayer({ id: 'mines-pt', type: 'circle', source: 'mines', filter: ['!', ['has', 'point_count']], layout: { visibility: 'none' }, paint: {
    'circle-color': ['get', 'c'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, ['match', ['get', 'kd'], 'P', 3, 4], 12, ['match', ['get', 'kd'], 'P', 6, 8]],
    'circle-stroke-color': ['match', ['get', 's'], 'A', '#ffffff', 'I', '#1a1a1a', 'D', '#4fc1c6', '#9a9a9a'], 'circle-stroke-width': ['match', ['get', 's'], 'A', 2, 1.5], 'circle-opacity': ['match', ['get', 's'], 'I', 0.75, 0.95] } });
  addLayer({ id: 'mines-lb', type: 'symbol', source: 'mines', filter: ['!', ['has', 'point_count']], minzoom: 9, layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#fff', 'text-halo-color': '#111', 'text-halo-width': 1.4 } });
  volcIcons();
  map.addSource('volc', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  addLayer({ id: 'volc', type: 'symbol', source: 'volc', layout: { visibility: 'none', 'icon-image': ['concat', 'vol-', ['get', 's']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 6, 1, 12, 1.3], 'icon-allow-overlap': true, 'symbol-sort-key': ['match', ['get', 's'], 'E', 0, 'R', 1, 'H', 2, 3] } });
  addLayer({ id: 'volc-lb', type: 'symbol', source: 'volc', minzoom: 5, layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#fff', 'text-halo-color': '#3a1500', 'text-halo-width': 1.5 } });
  // mine 3D features, route, measure
  map.addSource('m3d', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  addLayer({ id: 'm3d-fill', type: 'fill', source: 'm3d', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['get', 'col'], 'fill-opacity': 0.22 } });
  addLayer({ id: 'm3d-ext', type: 'fill-extrusion', source: 'm3d', filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['==', ['get', 'k'], 'dump']], paint: { 'fill-extrusion-color': '#b07040', 'fill-extrusion-height': 18, 'fill-extrusion-opacity': 0.55 } });
  addLayer({ id: 'm3d-line', type: 'line', source: 'm3d', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': ['get', 'col'], 'line-width': 2.5 } });
  addLayer({ id: 'm3d-pt', type: 'circle', source: 'm3d', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': ['get', 'col'], 'circle-radius': 7, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
  addLayer({ id: 'm3d-lb', type: 'symbol', source: 'm3d', layout: { 'text-field': ['get', 'lb'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 1.5 } });
  map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addSource('routejam', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  addLayer({ id: 'route-alt', type: 'line', source: 'route', filter: ['==', ['get', 'sel'], false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#7c8da3', 'line-width': 6, 'line-opacity': 0.8 } });
  addLayer({ id: 'route-case', type: 'line', source: 'route', filter: ['==', ['get', 'sel'], true], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0a3f99', 'line-width': 10 } });
  addLayer({ id: 'route-line', type: 'line', source: 'route', filter: ['==', ['get', 'sel'], true], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1f8bff', 'line-width': 6 } });
  addLayer({ id: 'route-jam', type: 'line', source: 'routejam', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'col'], 'line-width': 6 } });
  map.addSource('measure', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  addLayer({ id: 'measure-line', type: 'line', source: 'measure', paint: { 'line-color': '#ffd23f', 'line-width': 3, 'line-dasharray': [2, 1.5] } });
  addLayer({ id: 'measure-pt', type: 'circle', source: 'measure', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#ffd23f', 'circle-radius': 5, 'circle-stroke-color': '#000', 'circle-stroke-width': 1.5 } });

  // grid lines of latitude and longitude
  map.addSource('grid', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  addLayer({ id: 'grid-line', type: 'line', source: 'grid', layout: { visibility: 'none' }, paint: { 'line-color': ['case', ['==', ['get', 'k'], 1], '#ffd27a', '#ffffff'],
    'line-opacity': ['case', ['==', ['get', 'k'], 1], 0.9, 0.38], 'line-width': ['case', ['==', ['get', 'k'], 1], 1.5, 0.8] } });
  addLayer({ id: 'grid-label', type: 'symbol', source: 'grid', layout: { visibility: 'none', 'symbol-placement': 'line', 'symbol-spacing': 340, 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'],
    'text-size': ['case', ['==', ['get', 'k'], 1], 12, 10.5], 'text-padding': 6 }, paint: { 'text-color': ['case', ['==', ['get', 'k'], 1], '#ffe2a8', '#ffffff'], 'text-halo-color': 'rgba(8,14,22,.85)', 'text-halo-width': 1.4 } });

  applyBase();
  for (const d of DEFS) if (state.on[d.id] && !['globe', 'buildings', 'labels'].includes(d.id)) setToggle(d.id, true);
  if (!state.on.globe) map.setProjection({ type: 'mercator' });
  applySpaceOpacity();
  dayNight.update(); setInterval(() => { if (state.on.daynight) dayNight.update(); }, 60000);
  setInterval(refreshLive, 10 * 60000);
  map.on('zoomend', () => { if (state.on.terrain) applyTerrain(); });
  map.on('moveend', groundCheck); map.on('idle', groundCheck);
  bindMap(); camera.bind(); mapKey.bind(); mapKey.render(); flight.bind(); locator.init();
  $$('.maplibregl-ctrl-attrib.maplibregl-compact-show').forEach(e => { e.classList.toggle('maplibregl-compact-show', false); e.open = false; });
  setStatus('Tap anywhere for address, weather and more', 9000);
  // the loading screen lifts when the base map has arrived (or after 8 seconds on a slow line), not when every extra is in
  const src = { satellite: 'sat', topo: 'topo', dark: 'darkbase', map: HAS_VECTOR ? 'openmaptiles' : 'osm' }[state.base];
  const bootDone = () => {
    const b = $('#boot'); if (!b || b.classList.contains('gone')) return;
    map.off('sourcedata', onData); b.classList.add('gone'); setTimeout(() => b.remove(), 800); ui.first();
    setTimeout(foldCredits, 2500);
  };
  const onData = e => { if (e.sourceId === src && e.isSourceLoaded && map.isSourceLoaded(src)) bootDone(); };
  map.on('sourcedata', onData); map.once('load', bootDone); setTimeout(bootDone, 8000);
  if (!linked.hash && !linked.tour && !linked.place && !reduceMotion) spin();
}
function foldCredits() { $$('.maplibregl-ctrl-attrib').forEach(e => { e.classList.remove('maplibregl-compact-show'); e.removeAttribute('open'); }); }
// After a fly-in on the globe with 3D terrain, MapLibre can stop with the camera still thinking the ground is at 0 m.
// The camera then sits inside the mountain and the map draws nothing. A jump to the same spot makes it measure again.
let groundFixedAt = '';
function groundCheck() {
  const t = map.terrain; if (!t || flight.on || map.isMoving() || map.getZoom() < 8) return;
  const c = map.getCenter(), key = `${c.lng.toFixed(5)},${c.lat.toFixed(5)},${map.getZoom().toFixed(2)}`;
  if (key === groundFixedAt) return;
  let g; try { g = t.getElevationForLngLatZoom(c, map.transform.tileZoom); } catch (e) { return; }
  if (g == null || Math.abs((map.transform.elevation || 0) - g) < 30) return;
  groundFixedAt = key; map.jumpTo({ center: c });
}
function blankPng() { const c = document.createElement('canvas'); c.width = c.height = 2; return c.toDataURL(); }
function soilArgs() { return { wrb: ['wrb', 'MostProbable'], clay: ['clay', 'clay_0-5cm_mean'], sand: ['sand', 'sand_0-5cm_mean'], soc: ['soc', 'soc_0-5cm_mean'], phh2o: ['phh2o', 'phh2o_0-5cm_mean'] }[state.soilVar]; }
function applySpaceOpacity() { const v = state.spaceOp / 100; SPACE.forEach(id => { if (map.getLayer(id)) map.setPaintProperty(id, 'raster-opacity', v); }); }
function refreshLive() {
  const bump = id => { const s = map.getSource(id); if (s && s.tiles) s.setTiles([s.tiles[0].replace(/\?r=\d+$/, '') + '?r=' + Math.floor(Date.now() / 600000)]); };
  if (state.on.geo) ['sp-geoE', 'sp-geoW', 'sp-hima'].forEach(bump);
  if (state.on.nightlights) bump('sp-night');
  if (state.on.ndvi) bump('sp-ndvi');
  const sn = map.getSource('sp-snow'); if (sn && sn.tiles && !sn.tiles[0].includes(yesterday())) sn.setTiles([GIBS('VIIRS_NOAA20_NDSI_Snow_Cover', yesterday(), 8, 'png')]);
}
function spin() {
  let on = true, last = performance.now();
  const stop = () => { on = false; };
  ['mousedown', 'touchstart', 'wheel', 'keydown'].forEach(ev => window.addEventListener(ev, stop, { once: true, capture: true }));
  const step = t => { if (!on) return; const c = map.getCenter(); c.lng -= (t - last) * 0.004; last = t; map.jumpTo({ center: c }); requestAnimationFrame(step); };
  setTimeout(() => requestAnimationFrame(t => { last = t; step(t); }), 600);
  setTimeout(stop, 40000);
}

/* ---------- panels ---------- */
const PANELS = ['info', 'route', 'measure', 'discover', 'layers', 'fc', 'time', 'more'];
const LEFTP = ['info', 'route', 'measure', 'discover'], RIGHTP = ['layers', 'fc', 'time', 'more'];
function toolState() {
  $('#discoverBtn').setAttribute('aria-expanded', String(!$('#discover').hidden));
  $('#moreBtn').setAttribute('aria-expanded', String(!$('#more').hidden));
  // on a phone the globe moves up while the welcome sheet covers the lower half
  if (map) {
    const up = isMobile() && !$('#discover').hidden && map.getZoom() < 3.5;
    if (up !== ui.padded) { ui.padded = up; map.setPadding({ top: 0, left: 0, right: 0, bottom: up ? Math.round($('#discover').offsetHeight * 0.85) : 0 }); }
  }
  $('#layersBtn').setAttribute('aria-expanded', String(!$('#layers').hidden));
  $('#timeBtn').setAttribute('aria-expanded', String(!$('#time').hidden || timeTravel.active));
  // the map key moves aside when a side panel opens
  document.body.classList.toggle('rp', RIGHTP.some(p => !document.getElementById(p).hidden));
  document.body.classList.toggle('lp', LEFTP.some(p => !document.getElementById(p).hidden));
  if (map) mapKey.fit();
  readout.again();
}
function openPanel(id) {
  for (const p of PANELS) {
    if (p === id || document.getElementById(p).hidden) continue;
    if (isMobile() || (LEFTP.includes(id) && LEFTP.includes(p)) || (RIGHTP.includes(id) && RIGHTP.includes(p))) closePanel(p, true);
  }
  const el = document.getElementById(id); el.hidden = false; el.classList.remove('peek');
  toolState();
}
function closePanel(id, auto) {
  const el = document.getElementById(id); if (el.hidden) return; el.hidden = true;
  if (id === 'measure') measure.stop();
  if (id === 'info' && pin && !auto) { pin.remove(); pin = null; }
  if (id === 'time' && !auto) timeTravel.close();
  toolState();
}

/* ---------- search ---------- */
const PH_LANG = '&lang=' + LANG;
// the kind of place ("city", "restaurant") comes from the map data in English; French visitors get the common ones in French
const kindT = k => { const m = i18n.mod && i18n.mod.kinds; return (m && m[k]) || k; };
function parseCoords(q) {
  let m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (m) { const a = +m[1], b = +m[2]; if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { lat: a, lng: b }; }
  const re = /(\d+(?:\.\d+)?)\s*°\s*(?:(\d+(?:\.\d+)?)\s*['′]\s*)?(?:(\d+(?:\.\d+)?)\s*["″]\s*)?([NSEWO])/gi; const parts = [...q.matchAll(re)];
  if (parts.length === 2) {
    const v = p => (+p[1] + (+p[2] || 0) / 60 + (+p[3] || 0) / 3600) * (/[SWO]/i.test(p[4]) ? -1 : 1);
    const a = parts.find(p => /[NS]/i.test(p[4])), b = parts.find(p => /[EWO]/i.test(p[4])); if (a && b) return { lat: v(a), lng: v(b) };
  }
  return null;
}
function photonItem(f) {
  const p = f.properties, [lng, lat] = f.geometry.coordinates;
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const title = p.name || street || p.city || p.state || p.country || T('Place');
  const sub = [p.name && street ? street : '', [p.postcode, p.city !== title ? p.city : ''].filter(Boolean).join(' '), p.state !== title ? p.state : '', p.country !== title ? p.country : ''].filter(Boolean).join(', ');
  return { title, sub, kind: kindT((p.osm_value || p.type || '').replace(/_/g, ' ')), lng, lat, extent: p.extent, address: photonAddress(p) };
}
const nomItem = r => ({ title: r.name || r.display_name.split(',')[0], sub: r.display_name, kind: kindT((r.type || '').replace(/_/g, ' ')), lng: +r.lon, lat: +r.lat, address: nomAddress(r.address || {}), bbox: r.boundingbox });
// search suggestions: Photon first, Nominatim if Photon does not answer; answers are remembered so a retyped word costs nothing
const sugCache = new Map();
async function suggest(q, bias) {
  const key = q.toLowerCase() + bias; if (sugCache.has(key)) return sugCache.get(key);
  let res;
  try { res = (await getJSON(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=7${bias}${PH_LANG}`, { timeout: 7000 })).features.map(photonItem); }
  catch (e) { res = await nomSearch(q, 5); }
  if (sugCache.size > 150) sugCache.clear(); sugCache.set(key, res); return res;
}
async function nomSearch(q, limit) {
  await nomGate();
  return (await getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=${limit}&accept-language=${LANG}&q=${encodeURIComponent(q)}`, { timeout: 10000 })).map(nomItem);
}
function photonAddress(p) {
  return { line1: [p.housenumber, p.street].filter(Boolean).join(' '), line2: p.district || p.locality || '', city: [p.postcode, p.city || p.county].filter(Boolean).join(' '), state: p.state || '', country: p.country || '' };
}
function attachAC(input, list, onPick) {
  let items = [], sel = -1, seq = 0;
  const hide = () => { if (list.dataset.owner === input.id) list.hidden = true; sel = -1; };
  const render = () => {
    if (!items.length) { hide(); return; }
    list.dataset.owner = input.id;
    list.innerHTML = items.map((it, i) => `<li role="option" data-i="${i}" aria-selected="${i === sel}"><b>${esc(it.title)}</b><small>${esc([it.kind, it.sub].filter(Boolean).join(' · '))}</small></li>`).join('');
    list.hidden = false;
  };
  const run = debounce(async () => {
    const q = input.value.trim(), my = ++seq;
    if (q.length < 3) { items = []; hide(); return; }
    const c = parseCoords(q), res = c ? [{ title: fmtLL(c.lng, c.lat), sub: T('Coordinates'), kind: '', lng: c.lng, lat: c.lat }] : [];
    try {
      const ctr = map.getCenter(), bias = map.getZoom() > 4 ? `&lat=${ctr.lat.toFixed(1)}&lon=${ctr.lng.toFixed(1)}` : '';
      const found = c ? [] : await suggest(q, bias);
      if (my !== seq) return; res.push(...found);
    } catch (e) { if (my !== seq) return; }
    items = res; sel = -1; render();
  }, 320);
  input.addEventListener('input', run);
  input.addEventListener('focus', () => { if (items.length && input.value.trim().length > 1) render(); });
  input.addEventListener('blur', () => setTimeout(hide, 180));
  input.addEventListener('keydown', async e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; render(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[sel >= 0 ? sel : 0]) { pick(items[sel >= 0 ? sel : 0]); return; }
      const q = input.value.trim(); if (!q) return;
      const c = parseCoords(q); if (c) { pick({ title: fmtLL(c.lng, c.lat), sub: T('Coordinates'), kind: '', lng: c.lng, lat: c.lat }); return; }
      try {
        let r = []; try { r = await suggest(q, ''); } catch (e2) { r = []; }
        if (!r.length) r = await nomSearch(q, 1);
        if (r[0]) pick(r[0]); else toast(tf('No place found for “{}”.', q));
      } catch (err) { toast('Search is very busy right now. Please try again in a moment.'); }
    } else if (e.key === 'Escape') hide();
  });
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('click', e => { if (list.dataset.owner !== input.id) return; const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); e.stopPropagation(); pick(items[+li.dataset.i]); } });
  function pick(it) { hide(); if (it) onPick(it); }
}
/* cinematic camera: arc over the globe, tilt down on arrival, optional slow orbit */
const cine = { token: 0 };
function viewPad() {
  if (isMobile()) {
    const open = PANELS.map(p => document.getElementById(p)).filter(el => !el.hidden);
    return { top: 90, bottom: !open.length ? 90 : open.every(el => el.classList.contains('peek')) ? 230 : Math.round(innerHeight * 0.58), left: 30, right: 30 };
  }
  const left = LEFTP.some(p => !document.getElementById(p).hidden), right = RIGHTP.some(p => !document.getElementById(p).hidden);
  return { top: 120, bottom: 70, left: left ? 440 : 60, right: right ? 380 : 70 };
}
function padOffset() { const p = viewPad(); return [(p.left - p.right) / 2, (p.top - p.bottom) / 2]; }
function flyCine(o, orbit) {
  const tk = ++cine.token; camera.orbit(false);
  if (reduceMotion) { map.jumpTo({ center: o.center, zoom: o.zoom, pitch: o.pitch, bearing: o.bearing }); return; }
  map.flyTo({ center: o.center, zoom: o.zoom, pitch: o.pitch, bearing: o.bearing, offset: o.offset || [0, 0], speed: 0.75, curve: 1.55, essential: true });
  if (orbit) map.once('moveend', () => { if (tk === cine.token) camera.orbit(true, true); });
}
function goTo(it) {
  const b = it.extent ? [[it.extent[0], it.extent[3]], [it.extent[2], it.extent[1]]] : it.bbox ? [[+it.bbox[2], +it.bbox[0]], [+it.bbox[3], +it.bbox[1]]] : null;
  let cam = null;
  if (b) { try { cam = map.cameraForBounds(b, { padding: viewPad(), maxZoom: 16 }); } catch (e) { cam = null; } }
  const zoom = cam && isFinite(cam.zoom) ? Math.min(16, cam.zoom) : 15.5;
  const pitch = zoom >= 13 ? 55 : zoom >= 8 ? 35 : 0, bearing = zoom >= 13 ? map.getBearing() - 25 : 0;
  if (cam && cam.center) flyCine({ center: cam.center, zoom, pitch, bearing });
  else flyCine({ center: [it.lng, it.lat], zoom, pitch, bearing, offset: padOffset() });
}

/* ---------- place panel ---------- */
let pin = null, placeSeq = 0, place = null, lastWx = null;
function dropPin(ll) {
  if (pin) pin.remove();
  const el = document.createElement('div'); el.className = 'pin';
  el.innerHTML = '<svg viewBox="0 0 30 40" width="30" height="40"><path d="M15 39C15 39 2 23 2 14a13 13 0 0 1 26 0c0 9-13 25-13 25z" fill="#e8452c" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="#fff"/></svg>';
  pin = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(ll).addTo(map);
}
// Nominatim asks for at most one request a second, so calls from this page queue up behind this gate
let nomLast = 0;
async function nomGate() { const wait = Math.max(0, nomLast + 1100 - Date.now()); nomLast = Date.now() + wait; if (wait) await new Promise(r => setTimeout(r, wait)); }
async function nominatimReverse(lng, lat) {
  await nomGate();
  return getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=${LANG}&lat=${lat}&lon=${lng}`, { timeout: 10000 });
}
/* What is at this spot: Photon answers first (it is built for many visitors); Nominatim only where Photon knows
   nothing, such as open sea or desert. Each spot is asked once. */
const revCache = new Map();
async function reverseGeo(lng, lat) {
  const key = lat.toFixed(4) + ',' + lng.toFixed(4); if (revCache.has(key)) return revCache.get(key);
  let out = null;
  try {
    const d = await getJSON(`https://photon.komoot.io/reverse?lon=${lng.toFixed(6)}&lat=${lat.toFixed(6)}&lang=${LANG}`, { timeout: 7000 });
    const f = d.features && d.features[0];
    if (f) {
      const p = f.properties, street = [p.housenumber, p.street].filter(Boolean).join(' ');
      // a shop or office is used as the name only when the tap is right on it; otherwise the street is the honest answer
      const named = p.name && (p.type !== 'house' || hav([lng, lat], f.geometry.coordinates) < 40);
      const title = (named ? p.name : '') || street || p.district || p.locality || p.city || p.county || p.state || p.country || '';
      const kind = named && p.osm_value && p.osm_value !== 'yes' ? kindT(p.osm_value.replace(/_/g, ' ')) : '';
      out = { title, kind, address: photonAddress(p) };
    }
  } catch (e) {}
  if (!out) {
    try {
      const r = await nominatimReverse(lng, lat);
      if (r && !r.error) { const a = r.address || {};
        out = { title: r.name || [a.house_number, a.road].filter(Boolean).join(' ') || a.road || a.village || a.town || a.city || (r.display_name || '').split(',')[0] || '',
          kind: [r.category, r.type].filter(x => x && x !== 'yes').map(x => kindT(x.replace(/_/g, ' '))).join(' · '), address: nomAddress(a) }; }
    } catch (e) {}
  }
  if (out) { if (revCache.size > 300) revCache.clear(); revCache.set(key, out); }
  return out;
}
function nomAddress(a) {
  return { line1: [a.house_number, a.road || a.pedestrian || a.footway || a.path].filter(Boolean).join(' '), line2: a.neighbourhood || a.suburb || a.quarter || a.hamlet || '',
    city: [a.postcode, a.city || a.town || a.village || a.municipality || a.county].filter(Boolean).join(' '), state: [a.state_district, a.state].filter(Boolean).join(', '), country: a.country || '' };
}
function renderAddress(a) {
  $('#addr').innerHTML = a ? [a.line1, a.line2, a.city, a.state].filter(Boolean).map(l => `<span>${esc(l)}</span>`).join('') + (a.country ? `<span class="co">${esc(a.country)}</span>` : '') : '';
}
async function openPlace(ll, opt = {}) {
  const seq = ++placeSeq; const lng = ll.lng ?? ll[0], lat = ll.lat ?? ll[1];
  place = { lng, lat, title: opt.title || '' };
  dropPin([lng, lat]); openPanel('info'); $('#info').scrollTop = 0;
  $('#placeName').textContent = opt.title || T('Dropped pin');
  $('#placeSub').textContent = [opt.kind, `${dms(lat, 'N', 'S')} ${dms(lng, 'E', WEST)}`].filter(Boolean).join(' · ');
  $('#mineCard').hidden = true; $('#mineCard').innerHTML = ''; $('#placeGrid').innerHTML = gridRef(lat, lng);
  $('#soilBox').innerHTML = ''; $('#farm').innerHTML = '';
  renderAddress(opt.address || null);
  if (opt.mine) mineCard(opt.mine, [lng, lat]);
  if (opt.volcano) volcCard(opt.volcano);
  if (!opt.address) reverseGeo(lng, lat).then(r => {
    if (seq !== placeSeq || !r) return;
    if (!opt.title && r.title) { $('#placeName').textContent = r.title; place.title = r.title; }
    if (!opt.kind && r.kind && !opt.mine && !opt.volcano) $('#placeSub').textContent = r.kind + ' · ' + `${dms(lat, 'N', 'S')} ${dms(lng, 'E', WEST)}`;
    renderAddress(r.address);
  }).catch(() => {});
  loadWeather(lng, lat, seq); loadSoil(lng, lat, seq);
}
const HOURLY = 'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,pressure_msl,is_day,snowfall,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_temperature_6cm,vapour_pressure_deficit,et0_fao_evapotranspiration';
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,precipitation_hours,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max,sunrise,sunset,daylight_duration,et0_fao_evapotranspiration';
async function loadWeather(lng, lat, seq) {
  $('#nowTemp').textContent = '--'; $('#nowSky').textContent = 'Fetching live weather…'; $('#facts').innerHTML = ''; $('#hours').innerHTML = ''; $('#days').innerHTML = '';
  try {
    // the same spot asked again within a quarter of an hour is answered from memory
    const key = lat.toFixed(3) + ',' + lng.toFixed(3), hit = wxPlace.get(key);
    let d = hit && Date.now() - hit.at < 15 * 60000 ? hit.d : null;
    if (!d) {
      d = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m,visibility&hourly=${HOURLY}&daily=${DAILY}&timezone=auto&forecast_days=16&past_days=7`);
      if (wxPlace.size > 40) wxPlace.clear(); wxPlace.set(key, { d, at: Date.now() });
    }
    if (seq !== placeSeq) return;
    lastWx = d; renderWeather(d);
    getJSON(`https://flood-api.open-meteo.com/v1/flood?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&daily=river_discharge&forecast_days=1`, { timeout: 10000 }).then(f => {
      if (seq !== placeSeq) return; const q = f.daily && f.daily.river_discharge && f.daily.river_discharge[0];
      if (q != null && q >= 0.5) $('#facts').insertAdjacentHTML('beforeend', `<div><dt>River flow nearby</dt><dd>${q < 100 ? fx(q, 1) : fmtN(Math.round(q))} m³/s</dd></div>`);
    }).catch(() => {});
  } catch (e) { if (seq === placeSeq) $('#nowSky').textContent = /HTTP 429/.test(String(e && e.message)) ? 'Live weather is very busy right now. Please try again in a few minutes.' : 'Live weather unavailable right now.'; }
}
const wxPlace = new Map();
function nowIndex(d) { const t = d.current.time.slice(0, 13); const i = d.hourly.time.findIndex(x => x.slice(0, 13) === t); return i < 0 ? 0 : i; }
function ceilingEst(h, i) {
  const low = h.cloud_cover_low[i], mid = h.cloud_cover_mid[i], ta = h.temperature_2m[i], td = h.dew_point_2m[i];
  if (low >= 50 && ta != null && td != null) return U.h(Math.min(3000, Math.max(100, 125 * (ta - td))));
  if (mid >= 50) return metric ? '2–6 km' : '7k–20k ft';
  return 'Unlimited';
}
function renderWeather(d) {
  const c = d.current, w = wx(c.weather_code, c.is_day), i0 = nowIndex(d), h = d.hourly, dl = d.daily;
  const ti = dl.time.findIndex(t => t === c.time.slice(0, 10));
  $('#nowIcon').innerHTML = `<use href="#i-${w.icon}"/>`; $('#nowTemp').textContent = U.t(c.temperature_2m);
  $('#nowSky').textContent = `${T(w.text)} · ${tf('feels like {}', U.t(c.apparent_temperature))}` + (ti >= 0 ? ' · ' + tf('H {} L {}', U.t(dl.temperature_2m_max[ti]), U.t(dl.temperature_2m_min[ti])) : '');
  const local = new Date(Date.now() + d.utc_offset_seconds * 1000);
  const facts = [
    ['Local time', String(local.getUTCHours()).padStart(2, '0') + ':' + String(local.getUTCMinutes()).padStart(2, '0') + ' ' + (d.timezone_abbreviation || '')],
    ['Elevation', U.h(d.elevation)], ['Humidity', Math.round(c.relative_humidity_2m) + '%'], ['Dew point', U.t(c.dew_point_2m)],
    ['Wind', `${U.w(c.wind_speed_10m)} ${compass(c.wind_direction_10m)}`], ['Gusts', U.w(c.wind_gusts_10m)],
    ['Clouds', Math.round(c.cloud_cover) + '%'], ['Ceiling (est.)', ceilingEst(h, i0)], ['Visibility', U.vis(c.visibility)],
    ['Rain now', U.p(c.precipitation)], ['Pressure', Math.round(c.pressure_msl) + ' hPa'], ['UV today', ti >= 0 && dl.uv_index_max[ti] != null ? dl.uv_index_max[ti].toFixed(0) : '--'],
    ['Sunrise', ti >= 0 ? hh(dl.sunrise[ti]) : '--'], ['Sunset', ti >= 0 ? hh(dl.sunset[ti]) : '--']
  ];
  $('#facts').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  $('#hours').innerHTML = h.time.slice(i0, i0 + 24).map((t, k) => { const i = i0 + k, ww = wx(h.weather_code[i], h.is_day[i]);
    return `<div class="hour">${k ? hh(t) : T('Now|short')}${ico(ww.icon)}<b>${U.t(h.temperature_2m[i])}</b><div class="p">${h.precipitation_probability[i] ? h.precipitation_probability[i] + '%' : ''}</div></div>`; }).join('');
  const days = dl.time.map((t, i) => i).filter(i => i >= Math.max(0, ti)).slice(0, 7);
  const lo = Math.min(...days.map(i => dl.temperature_2m_min[i])), hi = Math.max(...days.map(i => dl.temperature_2m_max[i])), sp = Math.max(1, hi - lo);
  $('#days').innerHTML = days.map(i => { const ww = wx(dl.weather_code[i], 1);
    return `<li><span>${i === ti ? 'Today' : dayName(dl.time[i])}</span>${ico(ww.icon)}<span class="rng"><i style="left:${(dl.temperature_2m_min[i] - lo) / sp * 100}%;right:${(hi - dl.temperature_2m_max[i]) / sp * 100}%"></i></span><span class="t">${U.t(dl.temperature_2m_max[i])} <span>${U.t(dl.temperature_2m_min[i])}</span></span></li>`; }).join('');
  renderFarm(d, i0, ti);
}
function renderFarm(d, i0, ti) {
  const h = d.hourly, dl = d.daily, sm = k => h[k][i0] == null ? '--' : Math.round(h[k][i0] * 100) + '%';
  const past = dl.precipitation_sum.slice(Math.max(0, ti - 7), ti).reduce((a, b) => a + (b || 0), 0);
  const next = dl.precipitation_sum.slice(ti, ti + 7).reduce((a, b) => a + (b || 0), 0);
  const et = dl.et0_fao_evapotranspiration.slice(ti, ti + 7).reduce((a, b) => a + (b || 0), 0);
  const bal = next - et, frost = dl.temperature_2m_min.slice(ti, ti + 7).some(t => t != null && t <= 2);
  const vpd = h.vapour_pressure_deficit[i0];
  const verdict = bal < -15 ? ['Dry week ahead: crops will need water', 'bad'] : bal < 0 ? ['Slightly dry: soil will lose more water than rain adds', 'slow'] : ['Rain should cover crop water needs this week', 'ok'];
  $('#farm').innerHTML = `<h3>Ground & farming</h3><p class="traffic-note ${verdict[1]}">${T(verdict[0])}${frost ? T('. Frost risk in the next 7 days.') : ''}</p>
  <dl class="facts">${[
    ['Soil moisture 0–1 cm', sm('soil_moisture_0_to_1cm')], ['1–3 cm', sm('soil_moisture_1_to_3cm')], ['3–9 cm', sm('soil_moisture_3_to_9cm')], ['9–27 cm', sm('soil_moisture_9_to_27cm')],
    ['Soil temp (6 cm)', U.t(h.soil_temperature_6cm[i0])], ['Air dryness (VPD)', vpd == null ? '--' : fx(vpd, 1) + ' kPa'],
    ['Rain, past 7 days', U.p(past)], ['Rain, next 7 days', U.p(next)], ['Water loss next 7 d (ET₀)', U.p(et)], ['Water balance', (bal >= 0 ? '+' : '') + U.p(bal)]
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
  <p class="fine">Soil moisture is the share of soil volume that is water (above ~30% is moist for most soils). ET₀ is how much water soil and short grass lose to the air.</p>`;
}
function texture(S, Si, C) {
  const t = S + Si + C; S = S / t * 100; Si = Si / t * 100; C = C / t * 100;
  if (Si + 1.5 * C < 15) return 'Sand';
  if (Si + 2 * C < 30) return 'Loamy sand';
  if ((C >= 7 && C < 20 && S > 52) || (C < 7 && Si < 50)) return 'Sandy loam';
  if (C >= 7 && C < 27 && Si >= 28 && Si < 50 && S <= 52) return 'Loam';
  if (Si >= 80 && C < 12) return 'Silt';
  if (Si >= 50 && C < 27) return 'Silt loam';
  if (C >= 20 && C < 35 && Si < 28 && S > 45) return 'Sandy clay loam';
  if (C >= 27 && C < 40 && S > 20) return 'Clay loam';
  if (C >= 27 && C < 40) return 'Silty clay loam';
  if (C >= 35 && S > 45) return 'Sandy clay';
  if (C >= 40 && Si >= 40) return 'Silty clay';
  return 'Clay';
}
async function loadSoil(lng, lat, seq) {
  const x = lng * 20037508.34 / 180, y = Math.log(Math.tan((90 + lat) * Math.PI / 360)) / RAD * 20037508.34 / 180;
  const q = (m, l) => getText(`https://maps.isric.org/mapserv?map=/map/${m}.map&SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=${l}&QUERY_LAYERS=${l}&STYLES=&CRS=EPSG:3857&BBOX=${x - 60},${y - 60},${x + 60},${y + 60}&WIDTH=3&HEIGHT=3&I=1&J=1&INFO_FORMAT=text/html&FEATURE_COUNT=1`, 15000)
    .then(t => { const m2 = t.match(/id="value">\s*(-?[\d.]+)/); return m2 ? +m2[1] : null; }).catch(() => null);
  const [clay, sand, silt, soc, ph] = await Promise.all([q('clay', 'clay_0-5cm_mean'), q('sand', 'sand_0-5cm_mean'), q('silt', 'silt_0-5cm_mean'), q('soc', 'soc_0-5cm_mean'), q('phh2o', 'phh2o_0-5cm_mean')]);
  if (seq !== placeSeq) return;
  if (clay == null || sand == null || silt == null || clay + sand + silt === 0) { $('#soilBox').innerHTML = '<h3>Soil here</h3><p class="fine">No soil estimate at this exact spot. Built-up areas, water and ice are left out of the soil map; try a field or open land nearby.</p>'; return; }
  const C = clay / 10, S = sand / 10, Si = silt / 10;
  $('#soilBox').innerHTML = `<h3>Soil here (top 5 cm)</h3><p class="soil-tex"><b>${texture(S, Si, C)}</b></p>
  <div class="soilbar" role="img" aria-label="${tf('Sand {}%, silt {}%, clay {}%', S.toFixed(0), Si.toFixed(0), C.toFixed(0))}"><i style="flex:${S};background:#e2c27a">${tf('Sand {}%', S.toFixed(0))}</i><i style="flex:${Si};background:#b99a6b">${tf('Silt {}%', Si.toFixed(0))}</i><i style="flex:${C};background:#8a5a3c">${tf('Clay {}%', C.toFixed(0))}</i></div>
  <dl class="facts">${soc != null ? `<div><dt>Organic carbon</dt><dd>${fx(soc / 10, 1)} g/kg</dd></div>` : ''}${ph != null ? `<div><dt>pH (water)</dt><dd>${fx(ph / 10, 1)} ${T(ph / 10 < 5.5 ? 'acidic' : ph / 10 > 7.5 ? 'alkaline' : 'neutral')}</dd></div>` : ''}</dl>
  <p class="fine">Modelled estimate at 250 m (ISRIC SoilGrids), not a field test.</p>`;
}

/* ---------- mine & volcano cards ---------- */
async function mineCard(p, ll) {
  const D = mines.data, r = D && D.rows[p.k]; if (!r) return;
  const gi = r[3].length ? D.commodities[r[3][0]].g : D.groups.length - 1;
  const box = $('#mineCard'); box.hidden = false; box.style.setProperty('--mc', GROUP_COL[D.groups[gi]] || '#c9a227');
  const coms = r[3].map(c => D.commodities[c].n);
  box.innerHTML = `<h4 data-notr>${esc(r[2])}</h4><div class="tags"><span>${esc(MSTAT[r[4]] ? MSTAT[r[4]][0] : r[4])}</span><span>${esc(MKIND[r[5]] || '')}</span>${coms.map(c => `<span>${esc(c)}</span>`).join('')}</div><p class="sub">Loading details…</p>`;
  $('#placeName').textContent = r[2]; $('#placeSub').textContent = T(MKIND[r[5]] || 'Mine') + ' · ' + `${dms(r[1], 'N', 'S')} ${dms(r[0], 'E', WEST)}`;
  const d = await mines.details(p.k);
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd data-notr>${Array.isArray(v) ? (v.length > 1 ? '<ul>' + v.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' : esc(v[0])) : esc(v)}</dd></div>` : '';
  box.querySelector('.sub').outerHTML = `<dl>${row('Operator', d.operator)}${row('Owners', d.owners)}${row('Status', d.status)}${row('Production capacity', d.capacity)}${row('Resources & grade', d.resources)}${row('Production history', d.production)}
    ${row('Workings', d.workings)}${row('Mining method', d.miningMethod)}${row('Processing', d.milling)}${row('Deposit type', d.depositType)}${row('Ore minerals', d.ore)}${row('Host rock', d.hostRock)}${row('Commodities', d.commodityDetail)}${row('Years', d.years)}
    ${row('Location', [d.locality, d.admin1, d.country].filter(Boolean).join(', '))}${row('Notes', d.notes)}${row('Information from', d.updated)}</dl>
    <div class="actions"><button type="button" class="chip primary" id="mine3dBtn">View mine in 3D</button>${d.url ? `<a class="chip linkchip" href="${esc(d.url)}" target="_blank" rel="noopener">Source record</a>` : ''}</div>`;
  $('#mine3dBtn').addEventListener('click', () => mine3D(ll));
}
async function volcCard(p) {
  const box = $('#mineCard'); box.hidden = false; box.style.setProperty('--mc', VSTAT[p.s][1]);
  const y = p.y == null || p.y === '' ? T('Unknown') : (p.y < 0 ? tf('{} BCE', -p.y) : String(p.y));
  $('#placeName').textContent = p.n; $('#placeSub').textContent = `${T(p.t || 'Volcano')} · ${p.co}`;
  box.innerHTML = `<h4 data-notr>${esc(p.n)}</h4><div class="tags"><span>${esc(VSTAT[p.s][0])}</span><span>${esc(p.t)}</span></div><p class="sub">Loading details…</p>`;
  const d = await volc.details(p.id);
  box.querySelector('.sub').outerHTML = `<dl><div><dt>Last known eruption</dt><dd>${esc(d.erupting || y)}</dd></div><div><dt>Summit</dt><dd>${esc(U.h(p.el))}</dd></div>
    ${d.vei ? `<div><dt>Largest explosion since 1960 (VEI 0–8)</dt><dd>${esc(d.vei)}</dd></div>` : ''}${d.region ? `<div><dt>Region</dt><dd>${esc(d.region)}</dd></div>` : ''}
    ${d.setting ? `<div><dt>Tectonic setting</dt><dd>${esc(d.setting)}</dd></div>` : ''}${d.rock ? `<div><dt>Main rock</dt><dd>${esc(d.rock)}</dd></div>` : ''}
    ${d.summary ? `<div><dt>About</dt><dd>${esc(d.summary)}</dd></div>` : ''}</dl><div class="actions"><button type="button" class="chip primary" id="volc3d">View in 3D</button><a class="chip linkchip" href="${esc(d.url || 'https://volcano.si.edu/')}" target="_blank" rel="noopener">Smithsonian record</a></div>`;
  $('#volc3d').addEventListener('click', () => view3D([place.lng, place.lat], 12.5));
}
// fly in low over the place in 3D, over the satellite photos and the real relief, then turn slowly around it
function view3D(ll, zoom = 14.5) {
  if (state.base !== 'satellite') setBase('satellite');
  if (!state.on.terrain) setToggle('terrain', true);
  if (isMobile()) PANELS.forEach(p => { const el = document.getElementById(p); if (!el.hidden) el.classList.add('peek'); });
  flyCine({ center: ll, zoom, pitch: 62, bearing: map.getBearing() - 35, offset: padOffset() }, true);
}
const M3D = { pit: ['Open pit', '#ff8a1a'], dump: ['Waste dump', '#c0824a'], tailings: ['Tailings', '#39c0c0'], plant: ['Plant / mine buildings', '#ffd23f'], shaft: ['Shaft', '#ff3b30'], portal: ['Adit / portal', '#ff3b30'], old: ['Old workings', '#c879ff'] };
async function mine3D(ll) {
  view3D(ll, 15);
  const [lng, lat] = ll, d = 0.035, bb = `${(lat - d).toFixed(5)},${(lng - d * 1.3).toFixed(5)},${(lat + d).toFixed(5)},${(lng + d * 1.3).toFixed(5)}`;
  const q = `[out:json][timeout:25];(way["landuse"="quarry"](${bb});relation["landuse"="quarry"](${bb});way["man_made"="spoil_heap"](${bb});way["landuse"="landfill"](${bb});nwr["man_made"~"^(mineshaft|adit)$"](${bb});nwr["disused:man_made"~"^(mineshaft|adit)$"](${bb});nwr["abandoned:man_made"~"^(mineshaft|adit)$"](${bb});nwr["historic"~"^(mine|mine_shaft|mine_adit)$"](${bb});way["reservoir_type"="tailings"](${bb});way["man_made"="tailings_pond"](${bb});way["landuse"="industrial"]["industrial"~"mine|mining"](${bb});way["man_made"="works"](${bb}););out geom;`;
  toast('Looking for mapped pits, dumps, tailings, shafts and plants…', 6000);
  let r = null;
  for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']) {
    try { r = await getJSON(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 30000 }); break; } catch (e) { r = null; }
  }
  if (!r) { toast('Mine features are unavailable right now. The 3D satellite view still shows the pit and dumps.'); return; }
  const cls = t => t.landuse === 'quarry' ? 'pit' : (t.man_made === 'spoil_heap' || t.landuse === 'landfill') ? 'dump' : (t.reservoir_type === 'tailings' || t.man_made === 'tailings_pond') ? 'tailings'
    : /mineshaft|mine_shaft/.test([t.man_made, t['disused:man_made'], t['abandoned:man_made'], t.historic].join()) ? 'shaft' : /adit/.test([t.man_made, t['disused:man_made'], t['abandoned:man_made'], t.historic].join()) ? 'portal'
    : t.historic === 'mine' ? 'old' : 'plant';
  const feats = [], count = {};
  for (const el of r.elements || []) {
    const t = el.tags || {}, k = cls(t), lb = (t.name ? t.name + ' · ' : '') + T(M3D[k][0]) + (t['disused:man_made'] || t['abandoned:man_made'] ? T(' (abandoned)') : '');
    const props = { k, col: M3D[k][1], lb };
    if (el.type === 'node') feats.push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [el.lon, el.lat] } });
    const rings = el.type === 'way' ? [el.geometry] : el.type === 'relation' ? (el.members || []).filter(m => m.role === 'outer' && m.geometry).map(m => m.geometry) : [];
    for (const g of rings) { if (!g || g.length < 2) continue; const cs = g.map(p => [p.lon, p.lat]); const closed = cs.length > 3 && cs[0][0] === cs[cs.length - 1][0] && cs[0][1] === cs[cs.length - 1][1];
      feats.push({ type: 'Feature', properties: props, geometry: closed ? { type: 'Polygon', coordinates: [cs] } : { type: 'LineString', coordinates: cs } }); }
    count[k] = (count[k] || 0) + 1;
  }
  map.getSource('m3d').setData({ type: 'FeatureCollection', features: feats });
  m3dInfo.kinds = Object.keys(count); mapKey.render();
  const summary = Object.entries(count).map(([k, n]) => FR ? `${n} × ${T(M3D[k][0]).toLowerCase()}` : `${n} ${M3D[k][0].toLowerCase()}${n > 1 ? 's' : ''}`).join(', ');
  toast(summary ? tf('Mapped in OpenStreetMap: {}', summary) : 'No pits, dumps or shafts are mapped here in OpenStreetMap yet. The 3D satellite view still shows the site.', 7000);
}

/* ---------- forecast panel ---------- */
let fcTab = 'hourly';
function openForecast() {
  if (!lastWx) { toast('The forecast has not loaded yet. Check your connection and try again in a moment.'); return; }
  openPanel('fc'); $('#fcName').textContent = $('#placeName').textContent; renderForecast();
}
function renderForecast() {
  const d = lastWx; if (!d) return;
  $$('[data-fct]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fct === fcTab)));
  const h = d.hourly, dl = d.daily, i0 = nowIndex(d), ti = dl.time.findIndex(t => t === d.current.time.slice(0, 10));
  let idx;
  if (fcTab === 'hourly') idx = Array.from({ length: 48 }, (_, k) => i0 + k).filter(i => i < h.time.length);
  else if (fcTab === 'tomorrow') { const tm = dl.time[ti + 1]; idx = h.time.map((t, i) => i).filter(i => h.time[i].startsWith(tm)); }
  if (idx) {
    fcChart(idx.map(i => ({ x: hh(h.time[i]), t: h.temperature_2m[i], f: h.apparent_temperature[i], p: h.precipitation_probability[i] || 0 })), 'hour');
    $('#fcTable').innerHTML = `<table class="fct"><thead><tr><th>Time</th><th>Sky</th><th>Temp</th><th>Feels</th><th>Rain</th><th>Amount</th><th>Wind</th><th>Gust</th><th>Humid.</th><th>Dew pt</th><th>Clouds L/M/H</th><th>Ceiling</th><th>Visib.</th><th>UV</th><th>Pressure</th></tr></thead><tbody>${idx.map(i => { const w = wx(h.weather_code[i], h.is_day[i]);
      return `<tr><td>${(fcTab === 'hourly' && h.time[i].slice(11, 13) === '00') || i === idx[0] ? dayName(h.time[i]) + ' ' : ''}${hh(h.time[i])}</td><td title="${esc(w.text)}">${ico(w.icon)}</td><td><b>${U.t(h.temperature_2m[i])}</b></td><td>${U.t(h.apparent_temperature[i])}</td><td>${h.precipitation_probability[i] ?? '--'}%</td><td>${U.p(h.precipitation[i])}</td><td>${U.w(h.wind_speed_10m[i])} ${compass(h.wind_direction_10m[i])}</td><td>${U.w(h.wind_gusts_10m[i])}</td><td>${h.relative_humidity_2m[i]}%</td><td>${U.t(h.dew_point_2m[i])}</td><td>${h.cloud_cover_low[i]}/${h.cloud_cover_mid[i]}/${h.cloud_cover_high[i]}%</td><td>${ceilingEst(h, i)}</td><td>${U.vis(h.visibility[i])}</td><td>${h.uv_index[i] == null ? '--' : h.uv_index[i].toFixed(0)}</td><td>${Math.round(h.pressure_msl[i])}</td></tr>`; }).join('')}</tbody></table>`;
  } else {
    const n = fcTab === 'week' ? 7 : 14, di = Array.from({ length: n }, (_, k) => ti + k).filter(i => i >= 0 && i < dl.time.length);
    fcChart(di.map(i => ({ x: dayName(dl.time[i]), t: dl.temperature_2m_max[i], f: dl.temperature_2m_min[i], p: dl.precipitation_probability_max[i] || 0 })), 'day');
    $('#fcTable').innerHTML = `<table class="fct"><thead><tr><th>Day</th><th>Sky</th><th>High / low</th><th>Feels</th><th>Rain</th><th>Amount</th><th>Wind</th><th>Gust</th><th>UV</th><th>Sunrise</th><th>Sunset</th><th>Day length</th></tr></thead><tbody>${di.map(i => { const w = wx(dl.weather_code[i], 1);
      return `<tr><td>${i === ti ? 'Today' : dayLabel(dl.time[i])}</td><td title="${esc(w.text)}">${ico(w.icon)}</td><td><b>${U.t(dl.temperature_2m_max[i])}</b> / ${U.t(dl.temperature_2m_min[i])}</td><td>${U.t(dl.apparent_temperature_max[i])} / ${U.t(dl.apparent_temperature_min[i])}</td><td>${dl.precipitation_probability_max[i] ?? '--'}%</td><td>${U.p(dl.precipitation_sum[i])}</td><td>${U.w(dl.wind_speed_10m_max[i])} ${compass(dl.wind_direction_10m_dominant[i])}</td><td>${U.w(dl.wind_gusts_10m_max[i])}</td><td>${dl.uv_index_max[i] == null ? '--' : dl.uv_index_max[i].toFixed(0)}</td><td>${hh(dl.sunrise[i])}</td><td>${hh(dl.sunset[i])}</td><td>${dur(dl.daylight_duration[i])}</td></tr>`; }).join('')}</tbody></table>
      <p class="fine">Days 8–14 are less certain than the first week.</p>`;
  }
}
let fcObs;
function fcChart(pts, mode) {
  const s = $('#fcSvg');
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W || !H) return;
    const L = 34, R = 10, TOP = 16, B = 26, pw = W - L - R, ph = H - TOP - B, n = pts.length;
    const vals = pts.flatMap(p => [p.t, p.f]).filter(v => v != null).map(v => metric ? v : v * 9 / 5 + 32);
    let lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1); if (hi - lo < 4) { hi += 2; lo -= 2; }
    const X = i => L + (n === 1 ? pw / 2 : i * pw / (n - 1)), Y = v => TOP + ph - ((metric ? v : v * 9 / 5 + 32) - lo) / (hi - lo) * ph;
    const bw = Math.max(2, pw / n * 0.6), every = Math.ceil(n / (W < 520 ? 6 : 12));
    let out = pts.map((p, i) => `<rect x="${X(i) - bw / 2}" y="${TOP + ph - p.p / 100 * ph * 0.5}" width="${bw}" height="${p.p / 100 * ph * 0.5}" fill="#3d8bff" opacity=".35"/>`).join('');
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = TOP + ph - k / 4 * ph; out += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="currentColor" opacity=".12"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".7">${Math.round(v)}°</text>`; }
    const path = k => pts.map((p, i) => p[k] == null ? '' : `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[k]).toFixed(1)}`).join('');
    out += `<path d="${path('f')}" fill="none" stroke="${mode === 'day' ? '#4fc1c6' : '#f59a3b'}" stroke-width="2" ${mode === 'day' ? '' : 'stroke-dasharray="4 4"'}/>`;
    out += `<path d="${path('t')}" fill="none" stroke="#e8452c" stroke-width="2.6"/>`;
    out += pts.map((p, i) => i % every ? '' : `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="currentColor" opacity=".75">${esc(p.x)}</text>`).join('');
    s.innerHTML = out;
  };
  if (fcObs) fcObs.disconnect(); fcObs = new ResizeObserver(draw); fcObs.observe(s); draw();
  $('#fcKey').innerHTML = mode === 'day' ? '<span><i style="background:#e8452c"></i>High</span><span><i style="background:#4fc1c6"></i>Low</span><span><i style="background:#3d8bff;opacity:.5"></i>Chance of rain</span>' : '<span><i style="background:#e8452c"></i>Temperature</span><span><i style="background:#f59a3b"></i>Feels like</span><span><i style="background:#3d8bff;opacity:.5"></i>Chance of rain</span>';
}

/* ---------- directions ---------- */
const rt = { mode: 'auto', from: null, to: null, routes: [], sel: 0, mA: null, mB: null, pick: 'from', seq: 0 };
function wpMarker(which, ll) {
  const k = which === 'from' ? 'mA' : 'mB'; if (rt[k]) rt[k].remove();
  const el = document.createElement('div'); el.className = 'wpm ' + (which === 'from' ? 'a' : 'b');
  rt[k] = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(ll).addTo(map);
  rt[k].on('dragend', () => { const p = rt[k].getLngLat(); rt[which] = { lng: p.lng, lat: p.lat, label: fmtLL(p.lng, p.lat) }; $('#' + which).value = rt[which].label; computeRoute(); });
}
function setWp(which, p) {
  rt[which] = p; $('#' + which).value = p.label; wpMarker(which, [p.lng, p.lat]);
  rt.pick = which === 'from' ? 'to' : 'from'; computeRoute();
}
function decode6(s) { let i = 0, lat = 0, lng = 0; const out = []; while (i < s.length) { for (const k of [0, 1]) { let b, sh = 0, r = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); const d = r & 1 ? ~(r >> 1) : r >> 1; if (k) lng += d; else lat += d; } out.push([lng / 1e6, lat / 1e6]); } return out; }
function routeLang() { return FR ? 'fr-FR' : 'en-US'; }
async function routeValhalla(a, b) {
  const req = { locations: [{ lat: a.lat, lon: a.lng }, { lat: b.lat, lon: b.lng }], costing: rt.mode, alternates: 2, directions_options: { units: 'kilometers', language: routeLang() } };
  const d = await getJSON('https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(req)), { timeout: 25000 });
  return [d.trip, ...(d.alternates || []).map(x => x.trip)].filter(Boolean).map(t => {
    const coords = t.legs.flatMap(l => decode6(l.shape)); let off = 0; const steps = [];
    t.legs.forEach(l => { const shape = decode6(l.shape); l.maneuvers.forEach(m => steps.push({ text: m.instruction, dist: m.length * 1000, idx: off + m.begin_shape_index })); off += shape.length; });
    return { coords, dist: t.summary.length * 1000, time: t.summary.time, delay: null, steps, src: 'valhalla' };
  });
}
const HEAD = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
function osrmText(st) {
  if (i18n.mod && i18n.mod.osrmText) return i18n.mod.osrmText(st);
  const m = st.maneuver, t = m.type, mod = m.modifier || '', name = st.name || st.ref || '', onto = name ? ` onto ${name}` : '';
  switch (t) {
    case 'depart': return `Head ${HEAD[Math.round((m.bearing_after || 0) / 45) % 8]}${name ? ' on ' + name : ''}`;
    case 'arrive': return 'Arrive at your destination' + (mod === 'left' || mod === 'right' ? `, on the ${mod}` : '');
    case 'roundabout': case 'rotary': return `At the roundabout, take exit ${m.exit || 1}${onto}`;
    case 'exit roundabout': case 'exit rotary': return `Leave the roundabout${onto}`;
    case 'merge': return `Merge${mod && mod !== 'straight' ? ' ' + mod : ''}${onto}`;
    case 'on ramp': return `Take the ramp${mod && mod !== 'straight' ? ' on the ' + mod.replace('slight ', '') : ''}${onto}`;
    case 'off ramp': return `Take the exit${mod && mod !== 'straight' ? ' on the ' + mod.replace('slight ', '') : ''}${onto}`;
    case 'fork': return `Keep ${mod.includes('left') ? 'left' : mod.includes('right') ? 'right' : 'straight'} at the fork${onto}`;
    case 'end of road': return `At the end of the road, turn ${mod.replace('slight ', '')}${onto}`;
    case 'new name': case 'continue': case 'notification': return !mod || mod === 'straight' ? `Continue${name ? ' on ' + name : ''}` : mod === 'uturn' ? 'Make a U-turn' : `Continue ${mod}${onto}`;
    default: return mod === 'straight' || !mod ? `Go straight${onto}` : mod === 'uturn' ? 'Make a U-turn' : `Turn ${mod}${onto}`;
  }
}
async function routeOSRM(a, b) {
  const d = await getJSON(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson&steps=true&alternatives=true`, { timeout: 20000 });
  if (d.code !== 'Ok' || !d.routes || !d.routes.length) throw new Error(d.code || 'no route');
  return d.routes.map(r => {
    const coords = r.geometry.coordinates, steps = []; let k = 0;
    for (const leg of r.legs) for (const st of leg.steps) {
      const [x, y] = st.maneuver.location; let best = Infinity, bi = k;
      for (let i = k; i < coords.length; i++) { const dd = Math.abs(coords[i][0] - x) + Math.abs(coords[i][1] - y); if (dd < best) { best = dd; bi = i; if (dd < 1e-6) break; } }
      k = bi; steps.push({ text: osrmText(st), dist: st.distance, idx: bi });
    }
    return { coords, dist: r.distance, time: r.duration, delay: null, steps, src: 'osrm' };
  });
}
async function routeTomTom(a, b) {
  const tm = { auto: 'car', bicycle: 'bicycle', pedestrian: 'pedestrian' }[rt.mode];
  const d = await getJSON(`https://api.tomtom.com/routing/1/calculateRoute/${a.lat},${a.lng}:${b.lat},${b.lng}/json?key=${encodeURIComponent(state.ttKey)}&traffic=true&travelMode=${tm}&maxAlternatives=2&instructionsType=text&language=${routeLang() === 'en-US' ? 'en-GB' : routeLang()}&computeTravelTimeFor=all&sectionType=traffic`, { timeout: 25000 });
  return d.routes.map(r => {
    const coords = r.legs.flatMap(l => l.points.map(p => [p.longitude, p.latitude]));
    const ins = (r.guidance && r.guidance.instructions) || [];
    const steps = ins.map((s, i) => ({ text: s.message || s.street || T('Continue'), dist: (ins[i + 1] ? ins[i + 1].routeOffsetInMeters : r.summary.lengthInMeters) - s.routeOffsetInMeters, idx: s.pointIndex || 0 }));
    const jams = (r.sections || []).filter(s => s.sectionType === 'TRAFFIC').map(s => ({ a: s.startPointIndex, b: s.endPointIndex, mag: s.magnitudeOfDelay || 1 }));
    return { coords, dist: r.summary.lengthInMeters, time: r.summary.travelTimeInSeconds, delay: r.summary.trafficDelayInSeconds || 0, noTraffic: r.summary.noTrafficTravelTimeInSeconds, steps, jams, src: 'tomtom' };
  });
}
async function computeRoute(keepView) {
  if (!rt.from || !rt.to) return;
  const my = ++rt.seq; $('#routeHint').textContent = 'Finding the best route…';
  const tries = [];
  if (state.ttKey) tries.push(routeTomTom);
  if (rt.mode === 'auto') tries.push(routeOSRM);
  tries.push(routeValhalla);
  let routes = null, busy = 0;
  for (const f of tries) {
    try { routes = await f(rt.from, rt.to); if (routes && routes.length) break; }
    // "busy" means the free route service did not answer or said "too many requests"; anything else means it found no way through
    catch (e) { routes = null; if (!/^HTTP 4(?!29)|no route|NoRoute|NoSegment/i.test(String(e && e.message))) busy++; }
  }
  if (my !== rt.seq) return;
  if (!routes || !routes.length) { $('#routeHint').textContent = busy === tries.length ? 'Directions are very busy right now. Please try again in a minute.' : 'No route found between these places for this travel mode.'; $('#routeOut').hidden = true; return; }
  routes.forEach(r => { r.cum = [0]; for (let i = 1; i < r.coords.length; i++) r.cum.push(r.cum[i - 1] + hav(r.coords[i - 1], r.coords[i])); });
  rt.routes = routes; rt.sel = 0; $('#routeHint').textContent = 'Drag the A and B markers to adjust. Tap a grey line to pick another route.';
  drawRoutes();
  if (!keepView) { const b = new maplibregl.LngLatBounds(); routes[0].coords.forEach(c => b.extend(c)); map.fitBounds(b, { padding: isMobile() ? { top: 90, bottom: 260, left: 30, right: 30 } : { top: 80, bottom: 80, left: 440, right: 80 }, duration: 1500 }); }
}
function drawRoutes() {
  const R = rt.routes; if (!R.length) return;
  map.getSource('route').setData({ type: 'FeatureCollection', features: R.map((r, i) => ({ type: 'Feature', properties: { i, sel: i === rt.sel }, geometry: { type: 'LineString', coordinates: r.coords } })).sort((a, b) => a.properties.sel - b.properties.sel) });
  const r = R[rt.sel];
  map.getSource('routejam').setData({ type: 'FeatureCollection', features: (r.jams || []).map(j => ({ type: 'Feature', properties: { col: j.mag >= 3 ? '#c4001a' : j.mag === 2 ? '#e8452c' : '#f59a3b' }, geometry: { type: 'LineString', coordinates: r.coords.slice(j.a, j.b + 1) } })) });
  $('#routeOut').hidden = false;
  $('#rTime').textContent = dur(r.time);
  const arr = clockTime(new Date(Date.now() + r.time * 1000));
  $('#rMeta').textContent = tf('{} · arrive about {}', U.d(r.dist), arr);
  const tn = $('#rTraffic');
  if (r.src === 'tomtom' && rt.mode === 'auto') { const m = Math.round(r.delay / 60); tn.className = 'traffic-note ' + (m < 3 ? 'ok' : m < 15 ? 'slow' : 'bad'); tn.textContent = m < 1 ? 'Live traffic: roads are clear' : tf('Live traffic: {} of delays included', dur(r.delay)); }
  else { tn.className = 'traffic-note off'; tn.textContent = rt.mode === 'auto' ? 'Typical travel time without live traffic. Add a free TomTom key in Layers for live traffic.' : rt.mode === 'bicycle' ? 'Travel time for cycling at a steady pace.' : 'Travel time for walking at a steady pace.'; }
  $('#rAlts').innerHTML = R.length > 1 ? R.map((x, i) => `<li><button type="button" data-ri="${i}" aria-pressed="${i === rt.sel}"><span>${tf('Route {}', i + 1)}${i === 0 ? ' · ' + T('fastest') : ''}</span><b>${dur(x.time)} · ${U.d(x.dist)}</b></button></li>`).join('') : '';
  $$('[data-ri]').forEach(b => b.addEventListener('click', () => { rt.sel = +b.dataset.ri; drawRoutes(); }));
  $('#steps').innerHTML = r.steps.map((s, i) => `<li data-si="${i}"><span>${esc(s.text)}</span><span>${s.dist > 0 ? U.d(s.dist) : ''}</span></li>`).join('');
  $$('[data-si]').forEach(li => li.addEventListener('click', () => { const s = r.steps[+li.dataset.si], c = r.coords[Math.min(s.idx, r.coords.length - 1)]; map.flyTo({ center: c, zoom: 17, pitch: 50, duration: 1200 }); }));
}
function clearRoute() {
  rt.routes = []; rt.from = rt.to = null; ['mA', 'mB'].forEach(k => { if (rt[k]) { rt[k].remove(); rt[k] = null; } });
  map.getSource('route').setData({ type: 'FeatureCollection', features: [] }); map.getSource('routejam').setData({ type: 'FeatureCollection', features: [] });
  $('#from').value = ''; $('#to').value = ''; $('#routeOut').hidden = true; rt.pick = 'from';
  $('#routeHint').textContent = 'Type two places, or tap the map to set the start and then the destination.';
}
function myLocation() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) { rej(new Error('no gps')); return; }
    navigator.geolocation.getCurrentPosition(p => res({ lng: p.coords.longitude, lat: p.coords.latitude, label: T('My location') }), rej, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  });
}

/* ---------- live navigation ---------- */
const nav = {
  on: false, watch: null, mk: null, idx: 0, off: 0, last: 0, wake: null,
  async start() {
    if (!rt.routes.length) return;
    if (!navigator.geolocation) { toast('This device cannot share its location.'); return; }
    nav.on = true; nav.idx = 0; nav.off = 0; $('#nav').hidden = false;
    if (isMobile()) $('#route').classList.add('peek');
    try { nav.wake = await navigator.wakeLock.request('screen'); } catch (e) {}
    nav.watch = navigator.geolocation.watchPosition(nav.fix, () => toast('Waiting for GPS… make sure location is on.'), { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    $('#navInstr').textContent = T('Waiting for GPS…');
  },
  stop() {
    nav.on = false; if (nav.watch != null) navigator.geolocation.clearWatch(nav.watch); nav.watch = null;
    if (nav.mk) { nav.mk.remove(); nav.mk = null; } $('#nav').hidden = true; if (nav.wake) { nav.wake.release().catch(() => {}); nav.wake = null; }
    map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
  },
  fix(p) {
    if (!nav.on) return;
    const r = rt.routes[rt.sel], pos = [p.coords.longitude, p.coords.latitude], hd = p.coords.heading, spd = p.coords.speed;
    if (!nav.mk) { const el = document.createElement('div'); el.className = 'me-dot'; nav.mk = new maplibregl.Marker({ element: el, rotationAlignment: 'map' }).addTo(map); }
    nav.mk.setLngLat(pos); if (hd != null && !isNaN(hd)) nav.mk.setRotation(hd);
    let best = Infinity, bi = nav.idx; const from = Math.max(0, nav.idx - 50), to = Math.min(r.coords.length, nav.idx + 600);
    for (let i = from; i < to; i++) { const dd = hav(pos, r.coords[i]); if (dd < best) { best = dd; bi = i; } }
    if (best > 300) for (let i = 0; i < r.coords.length; i++) { const dd = hav(pos, r.coords[i]); if (dd < best) { best = dd; bi = i; } }
    nav.idx = bi;
    if (best > 70) nav.off++; else nav.off = 0;
    if (nav.off >= 3 && Date.now() - nav.last > 15000) {
      nav.last = Date.now(); nav.off = 0; toast('Off route, finding a new way…');
      rt.from = { lng: pos[0], lat: pos[1], label: T('My location') }; $('#from').value = T('My location'); computeRoute(true).then(() => { nav.idx = 0; }); return;
    }
    const total = r.cum[r.cum.length - 1], left = total - r.cum[bi];
    if (left < 30) { $('#navDist').textContent = ''; $('#navInstr').textContent = T('You have arrived'); $('#navLeft').textContent = ''; setTimeout(() => { if (nav.on) nav.stop(); }, 6000); return; }
    const next = r.steps.find(s => s.idx > bi) || r.steps[r.steps.length - 1];
    $('#navDist').textContent = U.d(Math.max(0, r.cum[Math.min(next.idx, r.cum.length - 1)] - r.cum[bi]));
    $('#navInstr').textContent = next.text;
    const tLeft = r.time * left / total;
    $('#navLeft').textContent = tf('{} · {} · arrive {}', dur(tLeft), U.d(left), clockTime(new Date(Date.now() + tLeft * 1000)));
    map.easeTo({ center: pos, bearing: hd != null && !isNaN(hd) && spd > 1 ? hd : map.getBearing(), pitch: 55, zoom: spd > 20 ? 15.5 : 17, duration: 900 });
  }
};

/* ---------- measure ---------- */
const measure = {
  on: false, pts: [],
  start() { measure.on = true; measure.pts = []; measure.draw(); openPanel('measure'); map.getCanvas().style.cursor = 'crosshair'; },
  stop() { measure.on = false; measure.pts = []; measure.draw(); map.getCanvas().style.cursor = ''; },
  add(ll) { measure.pts.push([ll.lng, ll.lat]); measure.draw(); },
  draw() {
    const p = measure.pts, f = p.map(c => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }));
    if (p.length > 1) f.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: p } });
    if (map.getSource('measure')) map.getSource('measure').setData({ type: 'FeatureCollection', features: f });
    let t = 0; for (let i = 1; i < p.length; i++) t += hav(p[i - 1], p[i]);
    $('#measureTotal').textContent = U.d(t);
    $('#measureHint').textContent = p.length < 2 ? 'Tap the map to add points.' : tf('{} points. Keep tapping to extend the line.', p.length);
  }
};

/* ---------- camera tools: flat or 3D, rotate, tilt, move, zoom, orbit ---------- */
const CAM_SVG = {
  rotL: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 4.5V9H9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  rotR: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M19.5 4.5V9H15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  pad: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  fly: '<path d="M21 15.5v-1.7l-7.5-4.6V4.5a1.5 1.5 0 0 0-3 0v4.7L3 13.8v1.7l7.5-2.3v4.6l-2 1.5v1.4l3.5-1 3.5 1v-1.4l-2-1.5v-4.6z" fill="currentColor"/>'
};
const camera = {
  holdRaf: 0, orbiting: false, orbLeft: 0, orbTk: -1, btn3d: null, padBtn: null,
  // a MapLibre control so the buttons sit with the compass and location buttons
  control: {
    onAdd() {
      const g = document.createElement('div'); g.className = 'maplibregl-ctrl maplibregl-ctrl-group cam-ctl plain';
      g.innerHTML = `<button type="button" class="cam3d" id="cam3d" title="Switch to 3D view" aria-label="Switch to 3D view">3D</button>
        <button type="button" data-cam="rotL" title="Rotate left (hold to keep turning)" aria-label="Rotate left"><svg viewBox="0 0 24 24" aria-hidden="true">${CAM_SVG.rotL}</svg></button>
        <button type="button" data-cam="rotR" title="Rotate right (hold to keep turning)" aria-label="Rotate right"><svg viewBox="0 0 24 24" aria-hidden="true">${CAM_SVG.rotR}</svg></button>
        <button type="button" id="camPadBtn" title="Move, tilt, zoom and orbit" aria-label="More camera controls" aria-expanded="false" aria-controls="camPad"><svg viewBox="0 0 24 24" aria-hidden="true">${CAM_SVG.pad}</svg></button>
        <button type="button" id="camFly" title="Flight mode: fly freely over the area" aria-label="Flight mode" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">${CAM_SVG.fly}</svg></button>`;
      camera.el = g; return g;
    },
    onRemove() { if (camera.el) camera.el.remove(); }
  },
  bind() {
    camera.btn3d = $('#cam3d'); camera.padBtn = $('#camPadBtn');
    camera.btn3d.addEventListener('click', camera.toggle3D);
    camera.padBtn.addEventListener('click', () => camera.pad(!!$('#camPad').hidden));
    $('#camPadClose').addEventListener('click', () => { camera.pad(false); camera.padBtn.focus(); });
    $$('[data-cam]').forEach(camera.press);
    $('#camHint').textContent = readout.touch ? 'Hold a button to keep moving. With two fingers: twist to turn, slide up or down to tilt.'
      : 'Hold a button to keep moving. Or right-drag the map to turn and tilt (Ctrl + drag on a trackpad); Shift + arrow keys work too.';
    map.on('moveend', camera.sync); map.on('pitchend', camera.sync);
    map.on('moveend', camera.orbitNext);
    // any touch, click, scroll or key on the map itself stops an orbit and hands the camera back
    const grab = () => { if (camera.orbiting) { cine.token++; camera.orbit(false); } };
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(ev => map.getCanvasContainer().addEventListener(ev, grab, { capture: true, passive: true }));
    addEventListener('resize', () => { if (!$('#camPad').hidden) camera.place(); });
    camera.sync();
  },
  sync() {
    const b = camera.btn3d; if (!b) return; const flat = map.getPitch() < 5;
    b.textContent = flat ? '3D' : '2D';
    const l = flat ? 'Switch to 3D view' : 'Back to flat, north-up view'; b.title = l; b.setAttribute('aria-label', l);
    // the turn and move buttons only appear once the view is tilted or turned
    const plain = flat && Math.abs(map.getBearing()) < 1; camera.el.classList.toggle('plain', plain);
    if (plain && !$('#camPad').hidden) camera.pad(false);
    // tilting the view brings in the real relief (unless the visitor switched it off, or data saver is on)
    if (map.getPitch() >= 25 && !state.on.terrain && !state.terrainOff && !LITE && !nav.on && !flight.on) setToggle('terrain', true);
  },
  toggle3D() {
    cine.token++; camera.orbit(false);
    if (map.getPitch() >= 5) { map.easeTo({ pitch: 0, bearing: 0, duration: reduceMotion ? 0 : 900 }); return; }
    state.terrainOff = false; if (!state.on.terrain) setToggle('terrain', true);
    map.easeTo({ pitch: 60, duration: reduceMotion ? 0 : 1000 });
  },
  // a tap makes one step; holding keeps the camera moving until the finger or mouse lets go
  press(btn) {
    const act = btn.dataset.cam; let timer = 0, held = false;
    btn.addEventListener('pointerdown', e => {
      if (e.button > 0) return; held = false; clearTimeout(timer);
      if (act === 'orbit') return;
      timer = setTimeout(() => { held = true; camera.hold(act); }, 250);
    });
    const end = () => { clearTimeout(timer); camera.release(); };
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, end));
    btn.addEventListener('click', () => { if (held) { held = false; return; } camera.step(act); });
    btn.addEventListener('contextmenu', e => e.preventDefault());
  },
  stopOthers() { cine.token++; if (camera.orbiting) camera.orbit(false); },
  step(act) {
    if (act === 'orbit') { camera.orbit(!camera.orbiting); return; }
    camera.stopOthers();
    const d = reduceMotion ? 0 : 350, c = map.getContainer(), px = Math.min(c.clientWidth, c.clientHeight) * 0.3;
    const pitch = v => Math.max(0, Math.min(80, map.getPitch() + v));
    ({
      rotL: () => map.easeTo({ bearing: map.getBearing() + 22.5, duration: d }),
      rotR: () => map.easeTo({ bearing: map.getBearing() - 22.5, duration: d }),
      tiltUp: () => { if (!state.on.terrain && map.getPitch() < 5) setToggle('terrain', true); map.easeTo({ pitch: pitch(15), duration: d }); },
      tiltDown: () => map.easeTo({ pitch: pitch(-15), duration: d }),
      up: () => map.panBy([0, -px], { duration: d }), down: () => map.panBy([0, px], { duration: d }),
      left: () => map.panBy([-px, 0], { duration: d }), right: () => map.panBy([px, 0], { duration: d }),
      zoomIn: () => map.zoomIn({ duration: d }), zoomOut: () => map.zoomOut({ duration: d })
    })[act]();
  },
  hold(act) {
    camera.stopOthers(); map.stop(); cancelAnimationFrame(camera.holdRaf);
    if (act === 'tiltUp' && !state.on.terrain && map.getPitch() < 5) setToggle('terrain', true);
    const c = map.getContainer(), v = Math.min(c.clientWidth, c.clientHeight) * 0.7;
    let last = 0;
    const f = t => {
      if (!last) last = t;
      const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t;
      const p = map.getPitch();
      ({
        rotL: () => map.jumpTo({ bearing: map.getBearing() + 60 * dt }), rotR: () => map.jumpTo({ bearing: map.getBearing() - 60 * dt }),
        tiltUp: () => map.jumpTo({ pitch: Math.min(80, p + 35 * dt) }), tiltDown: () => map.jumpTo({ pitch: Math.max(0, p - 35 * dt) }),
        up: () => map.panBy([0, -v * dt], { animate: false }), down: () => map.panBy([0, v * dt], { animate: false }),
        left: () => map.panBy([-v * dt, 0], { animate: false }), right: () => map.panBy([v * dt, 0], { animate: false }),
        zoomIn: () => map.jumpTo({ zoom: map.getZoom() + 1.3 * dt }), zoomOut: () => map.jumpTo({ zoom: map.getZoom() - 1.3 * dt })
      })[act]();
      camera.holdRaf = requestAnimationFrame(f);
    };
    camera.holdRaf = requestAnimationFrame(f);
  },
  release() { if (camera.holdRaf) { cancelAnimationFrame(camera.holdRaf); camera.holdRaf = 0; } },
  // slow turn around the centre of the view; 'auto' turns a third of the way round after a fly-in, then stops
  orbit(on, auto) {
    camera.orbiting = !!on && !reduceMotion; const b = $('#camOrbit'); if (b) b.setAttribute('aria-pressed', String(camera.orbiting));
    if (!camera.orbiting) { if (camera.orbStepping) { camera.orbStepping = false; map.stop(); } return; }
    camera.orbLeft = auto ? 4 : Infinity; camera.orbTk = cine.token; camera.orbitStep();
  },
  orbitStep() {
    if (!camera.orbiting || camera.orbTk !== cine.token || camera.orbLeft-- <= 0) { camera.orbiting = false; camera.orbStepping = false; const b = $('#camOrbit'); if (b) b.setAttribute('aria-pressed', 'false'); return; }
    camera.orbStepping = true;
    map.easeTo({ bearing: map.getBearing() - 30, duration: 5000, easing: t => t });
  },
  orbitNext(e) { if (camera.orbStepping && !(e && e.originalEvent)) { camera.orbStepping = false; requestAnimationFrame(camera.orbitStep); } },
  pad(open) {
    const p = $('#camPad'); p.hidden = !open; camera.padBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('pad-open', open);
    if (open) { camera.place(); if (isMobile()) mapKey.setOpen(false); }
  },
  place() {
    const r = camera.padBtn.getBoundingClientRect(), p = $('#camPad');
    p.style.right = Math.round(innerWidth - r.left + 10) + 'px';
    p.style.bottom = Math.max(8, Math.min(Math.round(innerHeight - r.bottom), innerHeight - p.offsetHeight - 8)) + 'px';
  }
};

/* ---------- flight mode: fly freely over the real relief ---------- */
// camera height above sea level in metres (getCameraAltitude can be NaN in some MapLibre builds)
function camAlt() {
  const tr = map.transform; let a = tr.getCameraAltitude ? tr.getCameraAltitude() : NaN;
  if (!Number.isFinite(a)) a = Math.cos(tr.pitch * RAD) * tr.cameraToCenterDistance * 40075016.686 * Math.cos(tr.center.lat * RAD) / tr.worldSize + (tr.elevation || 0);
  return a;
}
const flight = {
  on: false, raf: 0, keys: new Set(), pos: null, bearing: 0, pitch: 80, mul: 1, joy: { mx: 0, my: 0, lx: 0, ly: 0 }, climb: 0, last: 0, hudAt: 0, saved: null, drag: null,
  bind() {
    $('#camFly').addEventListener('click', () => flight.on ? flight.stop() : flight.start());
    $('#fhExit').addEventListener('click', () => flight.stop());
    const hold = (id, v) => { const b = $(id); const up = () => { flight.climb = 0; }; b.addEventListener('pointerdown', e => { e.preventDefault(); flight.climb = v; b.setPointerCapture(e.pointerId); }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, up)); };
    hold('#fhUp', 1); hold('#fhDown', -1);
    $('#fhSlow').addEventListener('click', () => flight.setMul(flight.mul / 2)); $('#fhFast').addEventListener('click', () => flight.setMul(flight.mul * 2));
    flight.stick('#joyMove', (x, y) => { flight.joy.mx = x; flight.joy.my = y; });
    flight.stick('#joyLook', (x, y) => { flight.joy.lx = x; flight.joy.ly = y; });
    addEventListener('keydown', e => {
      if (!flight.on || e.target.closest('input,select,textarea')) return;
      if (e.key === 'Escape') { flight.stop(); return; }
      flight.keys.add(e.code); if (/^(Arrow|Space|Page)/.test(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => flight.keys.delete(e.code));
    addEventListener('blur', () => flight.keys.clear());
    const c = map.getCanvasContainer();
    c.addEventListener('pointerdown', e => { if (!flight.on || e.button > 0) return; flight.drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    addEventListener('pointermove', e => { const d = flight.drag; if (!flight.on || !d || d.id !== e.pointerId) return; flight.bearing += (e.clientX - d.x) * 0.18; flight.pitch = Math.max(20, Math.min(100, flight.pitch - (e.clientY - d.y) * 0.14)); d.x = e.clientX; d.y = e.clientY; });
    addEventListener('pointerup', () => { flight.drag = null; });
    c.addEventListener('wheel', e => { if (!flight.on) return; e.preventDefault(); flight.setMul(flight.mul * (e.deltaY < 0 ? 1.25 : 0.8)); }, { passive: false });
  },
  stick(sel, cb) {
    const el = $(sel), knob = el.querySelector('i'); let id = null;
    const set = e => { const r = el.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; cb(x, -y); };
    el.addEventListener('pointerdown', e => { id = e.pointerId; el.setPointerCapture(id); set(e); e.preventDefault(); });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
    const end = e => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; cb(0, 0); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => el.addEventListener(ev, end));
  },
  setMul(v) { flight.mul = Math.max(0.125, Math.min(8, v)); $('#fhMul').textContent = (flight.mul < 1 ? flight.mul.toFixed(flight.mul < 0.25 ? 3 : 2).replace(/0+$/, '') : Math.round(flight.mul)) + '×'; },
  ground(lng, lat) { const t = map.terrain; if (!t) return 0; try { return t.getElevationForLngLatZoom(new maplibregl.LngLat(lng, lat), Math.min(14, Math.max(0, Math.floor(map.getZoom())))) || 0; } catch (e) { return 0; } },
  start() {
    if (flight.on) return;
    cine.token++; camera.orbit(false); camera.release(); map.stop();
    const hadTerrain = !!map.terrain;
    if (!state.on.terrain) setToggle('terrain', true);
    const tr = map.transform, cl = tr.getCameraLngLat();
    flight.pos = { lng: cl.lng, lat: cl.lat, alt: camAlt() };
    // fly at a height above the ground, smoothed over hills and valleys (the terrain may still be loading)
    const g0 = hadTerrain ? flight.ground(cl.lng, cl.lat) : 0;
    flight.agl = Math.max(12, flight.pos.alt - (hadTerrain ? g0 : (tr.elevation || 0))); flight.gS = g0;
    flight.agl = Math.min(flight.agl, 6000);
    flight.bearing = map.getBearing(); flight.pitch = Math.max(70, Math.min(88, map.getPitch() || 75));
    const h = map; flight.saved = { maxPitch: h.getMaxPitch(), handlers: ['dragPan', 'dragRotate', 'scrollZoom', 'touchZoomRotate', 'touchPitch', 'keyboard', 'doubleClickZoom', 'boxZoom'].filter(k => h[k] && h[k].isEnabled()) };
    flight.saved.handlers.forEach(k => h[k].disable());
    map.setMaxPitch(100); if (map.setCenterClampedToGround) map.setCenterClampedToGround(false);
    flight.on = true; flight.keys.clear(); flight.last = 0; flight.setMul(1);
    locator.draw(); if (readout.ret) readout.ret.classList.remove('show');
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); // Space must climb, not press a button
    document.body.classList.add('flying'); $('#flightHud').hidden = false; $('#camFly').setAttribute('aria-pressed', 'true');
    $('#fhHelp').textContent = readout.touch ? 'Left stick: fly and turn. Right stick: look around. Arrows on the right: climb and descend.'
      : 'W or ↑ forward, S or ↓ back, A D or ← → turn, Q E slide sideways, R and F (or Space and C) climb and descend, Shift for speed. Drag to look around, scroll to change speed. Esc to land.';
    $('#fhHelp').classList.remove('gone'); clearTimeout(flight.helpT); flight.helpT = setTimeout(() => $('#fhHelp').classList.add('gone'), 9000);
    if (isMobile()) { PANELS.forEach(p => closePanel(p, true)); camera.pad(false); mapKey.setOpen(false); }
    flight.raf = requestAnimationFrame(flight.frame);
  },
  stop() {
    if (!flight.on) return;
    flight.on = false; cancelAnimationFrame(flight.raf); flight.keys.clear(); flight.drag = null; flight.climb = 0; Object.assign(flight.joy, { mx: 0, my: 0, lx: 0, ly: 0 });
    document.body.classList.remove('flying'); $('#flightHud').hidden = true; $('#camFly').setAttribute('aria-pressed', 'false');
    const s = flight.saved; s.handlers.forEach(k => map[k].enable()); if (map.setCenterClampedToGround) map.setCenterClampedToGround(true);
    // back to a normal tilted view of what is ahead, then restore the usual tilt limit
    const tr = map.transform, cl = tr.getCameraLngLat(), alt = camAlt(), p = Math.min(70, flight.pitch);
    try { map.jumpTo(map.calculateCameraOptionsFromCameraLngLatAltRotation(cl, alt, flight.bearing, p, 0)); } catch (e) { map.jumpTo({ pitch: p }); }
    map.setMaxPitch(s.maxPitch); groundFixedAt = ''; groundCheck(); locator.draw();
  },
  frame(t) {
    if (!flight.on) return;
    const dt = flight.last ? Math.min(0.1, (t - flight.last) / 1000) : 0; flight.last = t;
    const K = flight.keys, has = (...c) => c.some(x => K.has(x)), j = flight.joy, P = flight.pos;
    const fwd = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) + j.my;
    const turn = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + j.mx;
    const side = (has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0);
    const up = (has('KeyR', 'Space', 'PageUp') ? 1 : 0) - (has('KeyF', 'KeyC', 'PageDown') ? 1 : 0) + flight.climb;
    flight.bearing += (turn * 55 + j.lx * 70) * dt; flight.pitch = Math.max(20, Math.min(100, flight.pitch + j.ly * 45 * dt));
    const agl = flight.agl;
    const v = Math.max(18, Math.min(1200, agl * 0.55)) * flight.mul * (has('ShiftLeft', 'ShiftRight') ? 3 : 1);
    const b = flight.bearing * RAD, n = (Math.cos(b) * fwd - Math.sin(b) * side) * v * dt, e2 = (Math.sin(b) * fwd + Math.cos(b) * side) * v * dt;
    P.lat = Math.max(-84, Math.min(84, P.lat + n / 111320)); P.lng = wrapLon(P.lng + e2 / (111320 * Math.cos(P.lat * RAD)));
    const g2 = flight.ground(P.lng, P.lat);
    flight.agl = Math.max(12, Math.min(40000, flight.agl + up * Math.max(12, v * 0.6) * dt));
    flight.gS += (g2 - flight.gS) * (1 - Math.exp(-dt / 1.2));
    P.alt = Math.max(g2 + 12, flight.gS + flight.agl);
    try { map.jumpTo(map.calculateCameraOptionsFromCameraLngLatAltRotation(new maplibregl.LngLat(P.lng, P.lat), P.alt, flight.bearing, flight.pitch, 0)); } catch (err) { console.warn(err); }
    if (t - flight.hudAt > 150) {
      flight.hudAt = t; const moving = Math.abs(fwd) + Math.abs(side) > 0.05;
      $('#fhAlt').textContent = tf('{} above ground · {} above sea', U.h(P.alt - g2), U.h(P.alt));
      $('#fhSpd').textContent = moving ? U.w(v * 3.6 * Math.min(1, Math.abs(fwd) + Math.abs(side))) : T('Hovering');
      $('#fhHdg').textContent = `${Math.round(((flight.bearing % 360) + 360) % 360)}° ${compass(flight.bearing)}`;
    }
    flight.raf = requestAnimationFrame(flight.frame);
  }
};

/* ---------- map key: what the colours mean, for every layer that is on ---------- */
const kBar = (cols, labels) => `<div class="kbar" style="background:linear-gradient(90deg,${cols.join(',')})"></div><div class="klab">${labels.map(l => `<span>${esc(l)}</span>`).join('')}</div>`;
const kChips = (items, cls = '') => `<ul class="kchips ${cls}">${items.map(([c, l, st]) => `<li><i style="background:${c};${st || ''}"></i>${esc(l)}</li>`).join('')}</ul>`;
const kNote = t => `<p class="knote">${esc(t)}</p>`;
const LANDCOVER = [['#218a21', 'Evergreen needleleaf forest'], ['#31cc31', 'Evergreen broadleaf forest'], ['#98cc31', 'Deciduous needleleaf forest'], ['#96fa96', 'Deciduous broadleaf forest'], ['#8dba8d', 'Mixed forest'], ['#ba8d8d', 'Closed shrubland'], ['#f5deb3', 'Open shrubland'], ['#daeb9d', 'Woody savanna'], ['#ffd500', 'Savanna'], ['#f0b967', 'Grassland'], ['#4783b5', 'Permanent wetland'], ['#faef73', 'Cropland'], ['#ff0000', 'Urban, built-up'], ['#999356', 'Cropland and natural mix'], ['#ffffff', 'Snow and ice'], ['#bfbfbd', 'Barren, desert'], ['#86cae3', 'Water']];
const WRB = [['#f7991d', 'Acrisols'], ['#9b9d57', 'Albeluvisols'], ['#faf7c0', 'Alisols'], ['#ed3a33', 'Andosols'], ['#f7d8ac', 'Arenosols'], ['#ffee00', 'Calcisols'], ['#fecd67', 'Cambisols'], ['#e2c837', 'Chernozems'], ['#756a92', 'Cryosols'], ['#efe6bf', 'Durisols'], ['#f6872d', 'Ferralsols'], ['#01b0ef', 'Fluvisols'], ['#9291b9', 'Gleysols'], ['#fbf6a5', 'Gypsisols'], ['#8b898a', 'Histosols'], ['#c99580', 'Kastanozems'], ['#d5d6d8', 'Leptosols'], ['#f9bdbf', 'Lixisols'], ['#f48385', 'Luvisols'], ['#f7a082', 'Nitisols'], ['#ba6850', 'Phaeozems'], ['#f59354', 'Planosols'], ['#6f0e41', 'Plinthosols'], ['#0daf63', 'Podzols'], ['#ffe2ae', 'Regosols'], ['#ed3994', 'Solonchaks'], ['#f4cde2', 'Solonetz'], ['#40c1eb', 'Stagnosols'], ['#618f82', 'Umbrisols'], ['#9e567c', 'Vertisols']];
const IR_COLS = ['#8c0d87', '#e566bc', '#9b9b9b', '#1a0000', '#cc0000', '#ff8000', '#ccff00', '#1aff00', '#00803a', '#000073', '#004c9d', '#00a6ce', '#00ffff', '#b5b5b5', '#a3a3a3', '#919191', '#7f7f7f', '#707070', '#5b5b5b', '#4b4b4b', '#393939', '#272727', '#151515', '#030303'];
const CONTOUR_STEPS = { 7: [1000, 5000], 8: [500, 2000], 9: [250, 1000], 10: [200, 1000], 11: [100, 500], 12: [50, 250], 13: [25, 100], 14: [20, 100], 15: [10, 50] };
const m3dInfo = { kinds: [] };
const night = a => `linear-gradient(rgba(4,18,42,${a}),rgba(4,18,42,${a})),#6f8f63`;
const tri = c => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1l5 9.5H1z" fill="${c}" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
const KEYS = {
  wind: () => {
    const n = k => metric ? k : Math.round(k / 1.609), u = metric ? 'km/h' : 'mph', b = WIND_COL.map(x => x[0]);
    const labels = b.map((v, i) => i === 0 ? tf('under {}', n(v)) : i === b.length - 1 ? tf('over {}', n(b[i - 1])) : `${n(b[i - 1])}–${n(v)}`);
    return { t: tf('Wind speed ({})', u), h: kChips(WIND_COL.map((x, i) => [x[1], labels[i]]), 'lines'), n: windHidden() ? 'Zoom out and look straight down to see the moving streaks.' : 'Streaks pause while the map moves.' };
  },
  wxmap: () => {
    const v = WXV[state.wxVar], st = v.stops, mid = st[Math.floor(st.length / 2)][0];
    const when = wxData.times.length && wxData.idx() !== wxData.nowIdx() ? ' · ' + timeBar.label : '';
    return { t: tf('Weather map: {}', T(v.name)) + when, h: kBar(st.map(x => x[1]), [v.fmt(st[0][0]), v.fmt(mid), v.fmt(st[st.length - 1][0])]) };
  },
  radar: () => ({ t: 'Rain radar', h: kBar(['#9fe3ff', '#34a5ff', '#0a52d6', '#ffe24a', '#ff8a1f', '#e8261d', '#c41fc4'], ['Light', 'Heavy', 'Storm, hail']),
    n: 'Each radar dot is about 1 km wide, so it looks soft up close. It fades as you zoom in.' }),
  traffic: () => ({ t: 'Live traffic', h: kChips([['#36b84a', 'Flowing'], ['#f5a623', 'Slow'], ['#e8452c', 'Very slow'], ['#8b0d0d', 'Stopped or closed']], 'lines') }),
  daynight: () => ({ t: 'Day & night', h: kChips([[night(0), 'Daylight'], [night(0.2), 'Twilight'], [night(0.37), 'Deep twilight'], [night(0.5), 'Night']]), n: 'Shown when zoomed out; it fades as you zoom in.' }),
  geo: () => ({ t: 'Live satellite clouds', h: kBar(IR_COLS, [tf('{} cold, high tops', U.t(-92)), tf('{} warm ground', U.t(57))]),
    n: 'Americas: true colour by day, lights at night. Asia-Pacific: infrared, where coloured clouds are the coldest and highest storm tops.' }),
  terrain: () => { const ex = map.terrain ? map.terrain.exaggeration : terrainExag();
    return { t: '3D terrain', h: kNote(ex > 1.01 ? tf('Heights are raised ×{} at this distance so hills stay readable. Zoom in past level 12 for true scale.', fx(ex, 1)) : 'Heights are at true scale.') }; },
  contours: () => {
    const z = Math.floor(map.getZoom()), s = CONTOUR_STEPS[Math.min(15, Math.max(7, z))], u = metric ? 'm' : 'ft';
    return { t: 'Contour lines', h: z < 7 ? kNote('Zoom in closer to see them.') : kChips([['rgba(255,236,190,.9)', tf('every {} {}', fmtN(s[0]), u), 'height:1.5px'], ['rgba(255,236,190,.9)', tf('thick: every {} {}', fmtN(s[1]), u), 'height:3px']], 'lines') };
  },
  relief: () => ({ t: 'Elevation colours', h: kBar(['#2f7d4a 0%', '#5f9e4f 10%', '#a9b966 22%', '#d4c482 33%', '#b98b55 50%', '#8e6a4c 67%', '#9c948c 80%', '#e9e9e9 90%', '#ffffff 100%'], [U.h(0), U.h(800), U.h(2500), U.h(6000)]) }),
  rivers: () => ({ t: 'Rivers & streams', h: kChips([['#29a3ff', 'River', 'height:4px'], ['#29a3ff', 'Stream', 'height:2px']], 'lines') }),
  nightlights: () => ({ t: 'Night lights, last night', h: kBar(['#131313', '#6d6d6d', '#949494', '#b7b7b7', '#dbdbdb', '#fefefe'], ['Dark', 'Bright']), n: 'Moonlit clouds, fires and gas flares also glow.' }),
  citylights: () => ({ t: 'City lights (2016)', h: kBar(['#05070d', '#3a2c12', '#a07a32', '#f3d58e', '#fffbe8'], ['No lights', 'Brightest cities']) }),
  ndvi: () => ({ t: 'Vegetation health (NDVI)', h: kBar(['#f1eced', '#c8b5a6', '#9a6e59', '#96ba20', '#5da300', '#1d7501', '#001801'], ['Bare or dry', 'Some plants', 'Dense, green']) }),
  soilm: () => ({ t: 'Soil moisture (top 5 cm)', h: kBar(['#ffaa00', '#ffe500', '#bede00', '#2a9400', '#00b770', '#00fdff', '#006bff', '#0000e6', '#00008c'], ['Dry 0%', '35%', 'Wet 70%']), n: 'Share of the soil that is water, by volume.' }),
  snow: () => ({ t: 'Snow cover', h: kBar(['#f0f081', '#f0d281', '#f0b480', '#f09680', '#f08081', '#ff0000'], ['A little', 'Half', 'Full']), n: 'Blank where clouds hid the ground.' }),
  seaice: () => ({ t: 'Sea ice', h: kBar(['#a300a3', '#bf00ff', '#2a00ff', '#0084ff', '#00f1d4', '#00bd39', '#62cb00', '#f8fd00', '#ff6300', '#ff4444', '#ffffff'], ['Thin, broken', '50%', 'Solid 100%']) }),
  landcover: () => ({ t: 'Land cover (2024)', h: kChips(LANDCOVER) }),
  mines: () => {
    const D = mines.data, groups = D ? D.groups : Object.keys(GROUP_COL);
    return { t: 'Mines & minerals', h: kChips(groups.map(g => [GROUP_COL[g] || '#8a8a8a', g])) +
      kChips([['transparent', 'Active', 'border-radius:50%;box-shadow:inset 0 0 0 2px #fff'], ['transparent', 'Closed or idle', 'border-radius:50%;box-shadow:inset 0 0 0 2px #1a1a1a,0 0 0 1px #777'], ['transparent', 'Being developed', 'border-radius:50%;box-shadow:inset 0 0 0 2px #4fc1c6'], ['#c9a227', 'Group of sites, tap to open', 'border-radius:50%']], 'rings'),
      n: 'Fill colour is the main mineral; the ring is the status.' };
  },
  volcanoes: () => ({ t: 'Volcanoes', h: `<ul class="kchips">${Object.values(VSTAT).map(([l, c]) => `<li>${tri(c)}${esc(l)}</li>`).join('')}</ul>` }),
  soil: () => {
    const v = state.soilVar;
    if (v === 'wrb') return { t: 'Soil type (WRB)', h: kChips(WRB, 'three'), n: 'Tap the map for the soil at a spot.' };
    if (v === 'clay' || v === 'sand') return { t: v === 'clay' ? 'Clay in topsoil' : 'Sand in topsoil', h: kBar(['#f2dac1', '#dcae80', '#c5894d', '#9f6832', '#764615'], ['0%', '40%', '80%']) };
    if (v === 'soc') return { t: 'Organic carbon in topsoil', h: kBar(['#fbf9f9', '#dbceca', '#b69d95', '#926b60', '#724032'], ['None', '30 g/kg', '450 g/kg']), n: 'The scale is uneven: most farmland is in the lighter half.' };
    return { t: 'Soil pH', h: kBar(['#f0f63d', '#e0e41b', '#a5db36', '#54b93a', '#36ad31', '#2c9840', '#34b07a', '#1bc1c7', '#0fccd9'], ['3.5 acid', '7 neutral', '9 alkaline']) };
  },
  m3d: () => ({ t: 'Mine features (OpenStreetMap)', h: kChips(Object.entries(M3D).filter(([k]) => m3dInfo.kinds.includes(k)).map(([, [l, c]]) => [c, l])) + '<button type="button" class="chip kclear" data-kclear>Hide mine features</button>' })
};
const mapKey = {
  open: false, html: '',
  render() {
    const box = $('#mapKey'); if (!box || !map) return;
    const items = DEFS.filter(d => state.on[d.id] && KEYS[d.id]).map(d => KEYS[d.id]());
    if (m3dInfo.kinds.length) items.push(KEYS.m3d());
    box.hidden = !items.length; if (!items.length) { mapKey.html = ''; return; }
    const html = items.map(k => `<div class="ke"><b>${esc(k.t)}</b>${k.h}${k.n ? kNote(k.n) : ''}</div>`).join('');
    $('#mapKeyN').textContent = items.length;
    if (html !== mapKey.html) { mapKey.html = html; $('#mapKeyBody').innerHTML = html; }
    mapKey.setOpen(mapKey.open, true); mapKey.fit();
  },
  // on a wide screen the open key stops above the camera buttons, however many layers are listed
  fit() {
    const box = $('#mapKey'); if (!box) return;
    if (isMobile() || document.body.classList.contains('rp')) { box.style.maxHeight = ''; return; }
    const ctl = document.querySelector('.maplibregl-ctrl-bottom-right'); if (!ctl || !ctl.children.length) return;
    const top = Math.min(...[...ctl.children].map(c => c.getBoundingClientRect().top).filter(v => v > 0));
    if (isFinite(top)) box.style.maxHeight = Math.max(110, Math.round(top - box.getBoundingClientRect().top - 10)) + 'px';
  },
  setOpen(v, quiet) {
    mapKey.open = !!v;
    $('#mapKey').classList.toggle('open', mapKey.open); $('#mapKeyHead').setAttribute('aria-expanded', String(mapKey.open));
    if (mapKey.open && isMobile() && !quiet && !$('#camPad').hidden) camera.pad(false);
  },
  bind() {
    $('#mapKeyHead').addEventListener('click', () => mapKey.setOpen(!mapKey.open));
    $('#mapKeyBody').addEventListener('click', e => { if (e.target.closest('[data-kclear]')) { map.getSource('m3d').setData({ type: 'FeatureCollection', features: [] }); m3dInfo.kinds = []; mapKey.render(); } });
    map.on('zoomend', mapKey.render);
    addEventListener('resize', mapKey.fit);
  }
};

/* ---------- map interaction ---------- */
function bindMap() {
  map.on('movestart', e => {
    if (!e.originalEvent) return; cine.token++;
    // the first time the visitor moves the map: the welcome sheet steps aside and the live readout appears
    readout.armed = true;
    if (ui.auto) { ui.auto = false; if (isMobile()) closePanel('discover'); }
  });
  map.on('click', e => {
    if (flight.on) return;
    if (measure.on) { measure.add(e.lngLat); return; }
    const layers = ['mines-cl', 'mines-pt', 'volc', 'route-alt'].filter(id => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
    const hit = layers.length ? map.queryRenderedFeatures(e.point, { layers }) : [];
    const f = hit[0];
    if (f && f.layer.id === 'route-alt') { rt.sel = f.properties.i; drawRoutes(); return; }
    if (f && f.layer.id === 'mines-cl') { map.getSource('mines').getClusterExpansionZoom(f.properties.cluster_id).then(z => map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.5 })); return; }
    if (f && f.layer.id === 'mines-pt') { openPlace({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }, { mine: f.properties, title: f.properties.n }); return; }
    if (f && f.layer.id === 'volc') { openPlace({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }, { volcano: f.properties, title: f.properties.n }); return; }
    if (!$('#route').hidden && !nav.on && (!rt.from || !rt.to)) { setWp(rt.from ? 'to' : 'from', { lng: e.lngLat.lng, lat: e.lngLat.lat, label: fmtLL(e.lngLat.lng, e.lngLat.lat) }); return; }
    readout.armed = true; openPlace(e.lngLat);
  });
  ['mines-cl', 'mines-pt', 'volc', 'route-alt'].forEach(id => { map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, () => { map.getCanvas().style.cursor = measure.on ? 'crosshair' : ''; }); });
}

/* ---------- UI wiring ---------- */
/* ---------- wonders: one tap from the Explore sheet to the great sights of the Earth, in real 3D ---------- */
const TOUR_GROUPS = [['africa', 'Africa'], ['world', 'Around the world'], ['planet', 'The living planet']];
const TOURS = [
  { id: 'kili', g: 'africa', t: 'Kilimanjaro', s: () => tf('Tanzania · {}, the roof of Africa', U.h(5895)), cam: { center: [37.355, -3.066], zoom: 11.4, pitch: 62, bearing: -155 } },
  { id: 'banfora', g: 'africa', t: 'The Banfora cliffs', s: () => 'Burkina Faso · sandstone cliffs, waterfalls and domes above the sugar cane fields', cam: { center: [-4.7972, 10.733], zoom: 12.6, pitch: 62, bearing: -45 } },
  { id: 'vicfalls', g: 'africa', t: 'Victoria Falls', s: () => tf('Zambia and Zimbabwe · {} high, {} wide', U.h(108), U.d(1700)), cam: { center: [25.857, -17.927], zoom: 13.7, pitch: 56, bearing: -8 } },
  { id: 'richat', g: 'africa', t: 'The Eye of the Sahara', s: () => tf('Mauritania · rings of rock {} across', U.d(40000)), cam: { center: [-11.401, 21.124], zoom: 9.6, pitch: 38, bearing: 0 } },
  { id: 'tablemtn', g: 'africa', t: 'Table Mountain', s: () => tf('South Africa · {} above Cape Town', U.h(1085)), cam: { center: [18.413, -33.953], zoom: 12.5, pitch: 66, bearing: 172 } },
  { id: 'ngoro', g: 'africa', t: 'Ngorongoro Crater', s: () => tf('Tanzania · an old volcano {} across, full of wildlife', U.d(19000)), cam: { center: [35.588, -3.175], zoom: 10.9, pitch: 54, bearing: 20 } },
  { id: 'everest', g: 'world', t: 'Mount Everest', s: () => tf('Nepal and China · {}, the top of the world', U.h(8849)), cam: { center: [86.925, 27.988], zoom: 12, pitch: 68, bearing: 35 } },
  { id: 'canyon', g: 'world', t: 'The Grand Canyon', s: () => tf('United States · up to {} deep', U.h(1800)), cam: { center: [-112.1, 36.1], zoom: 12.2, pitch: 66, bearing: 12 } },
  { id: 'matterhorn', g: 'world', t: 'The Matterhorn', s: () => tf('Switzerland and Italy · {}', U.h(4478)), cam: { center: [7.6585, 45.9766], zoom: 12.6, pitch: 68, bearing: 235 } },
  { id: 'fuji', g: 'world', t: 'Mount Fuji', s: () => tf('Japan · {}, a sleeping volcano', U.h(3776)), cam: { center: [138.7274, 35.3606], zoom: 11.6, pitch: 64, bearing: 180 } },
  { id: 'etna', g: 'world', t: 'Etna', s: () => 'Italy · the most active volcano in Europe', cam: { center: [14.995, 37.751], zoom: 11.8, pitch: 62, bearing: -35 }, on: ['volcanoes'] },
  { id: 'fjord', g: 'world', t: 'Geirangerfjord', s: () => tf('Norway · sea water between walls {} high', U.h(1400)), cam: { center: [7.115, 62.105], zoom: 12.1, pitch: 63, bearing: 98 } },
  { id: 'uluru', g: 'world', t: 'Uluru', s: () => tf('Australia · one rock, {} above the desert', U.h(348)), cam: { center: [131.0369, -25.3444], zoom: 13.4, pitch: 62, bearing: -30 } },
  { id: 'mine', g: 'world', t: 'Bingham Canyon mine', s: () => tf('United States · a pit {} wide and {} deep', U.d(4000), U.h(1200)), cam: { center: [-112.15, 40.523], zoom: 12.8, pitch: 62, bearing: -35 } },
  { id: 'wind', g: 'planet', t: 'Wind and weather, live', s: () => 'The whole planet, right now', cam: { center: [-4, 14], zoom: [1.2, 2.1], pitch: 0, bearing: 0 }, on: ['globe', 'wind', 'wxmap'], off: ['citylights', 'nightlights', 'photo'], wxVar: 'temp' },
  { id: 'night', g: 'planet', t: 'The Earth at night', s: () => 'City lights seen from space', cam: { center: [12, 30], zoom: [1.4, 2.4], pitch: 0, bearing: 0 }, on: ['globe', 'citylights'], off: ['wind', 'wxmap', 'daynight', 'photo'] }
];
// layers that would hide the ground are switched off before flying to a place
const COVERS = ['wxmap', 'radar', 'photo', 'citylights', 'nightlights', 'geo', 'landcover', 'ndvi', 'soilm', 'soil', 'snow', 'seaice', 'relief'];
function runTour(id) {
  const t = TOURS.find(x => x.id === id); if (!t) return;
  ui.auto = false; readout.armed = true;
  if (flight.on) flight.stop();
  PANELS.forEach(p => { if (isMobile() || p === 'info') closePanel(p, p !== 'info'); });
  const place3d = t.g !== 'planet';
  (place3d ? COVERS : t.off || []).forEach(k => { if (state.on[k]) setToggle(k, false); });
  (t.on || []).forEach(k => { if (!state.on[k]) setToggle(k, true); });
  if (t.wxVar && state.wxVar !== t.wxVar) { state.wxVar = t.wxVar; LS.set('wxVar', t.wxVar); $('#wxVar').value = t.wxVar; wxData.emit(); }
  if (place3d) { if (state.base !== 'satellite') setBase('satellite'); state.terrainOff = false; if (!state.on.terrain) setToggle('terrain', true); }
  const c = t.cam, zoom = Array.isArray(c.zoom) ? c.zoom[isMobile() ? 0 : 1] : c.zoom - (isMobile() ? 0.5 : 0);
  flyCine({ center: c.center, zoom, pitch: c.pitch, bearing: c.bearing }, place3d);
  toast(`${T(t.t)} · ${T(t.s())}`, 7000);
}
/* ---------- share: a link that reopens this exact view (base map, layers, camera, and the place if one is open) ---------- */
function shareUrl(what) {
  const page = location.origin + location.pathname.replace(/\/index\.html$/, '');
  if (what === 'site') return page;
  const q = new URLSearchParams({ b: state.base, l: DEFS.filter(d => state.on[d.id]).map(d => d.id).join('.') });
  if (what === 'place' && place) q.set('p', place.lat.toFixed(5) + ',' + place.lng.toFixed(5));
  const c = map.getCenter();
  return page + '?' + q + (location.hash || `#${map.getZoom().toFixed(2)}/${c.lat.toFixed(5)}/${c.lng.toFixed(5)}`);
}
async function share(what) {
  const url = shareUrl(what), text = what === 'place' && place && place.title ? place.title : T('The whole Earth, live and in 3D');
  if (navigator.share) { try { await navigator.share({ title: 'Dounya Explorer', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it in a message to share.'); }
  catch (e) { window.prompt(T('Copy this link to share:'), url); }
}
const ui = {
  auto: false, padded: false,
  // which copy of the globe weather is in use, shown under More, About
  feed() { const el = $('#feedNote'), s = wxData.src; if (!el || !s) return; el.hidden = false; el.textContent = s === 'shared' ? 'Globe weather: shared copy, refreshed every hour.' : s === 'saved' ? 'Globe weather: the copy saved on this device less than an hour ago.' : 'Globe weather: fetched directly from the weather service.'; },
  units() { $$('[data-units]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.units === 'm') === metric))); },
  setUnits(m) {
    if (m === metric) return;
    metric = m; LS.set('metric', metric); ui.units(); if (scale) scale.setUnit(metric ? 'metric' : 'imperial');
    if (lastWx && !$('#info').hidden) renderWeather(lastWx); if (!$('#fc').hidden) renderForecast();
    wxData.emit(); if (rt.routes.length) drawRoutes(); measure.draw(); mapKey.render();
    if (map.getLayer('peaks')) map.setLayoutProperty('peaks', 'text-field', peakText());
    readout.hTxt = ''; readout.hKey = ''; readout.again(); $('#tours').innerHTML = ''; if (!$('#discover').hidden) ui.tours();
    if (map.getSource('contours')) { map.getSource('contours').setTiles([contourUrl()]); map.setLayoutProperty('contour-labels', 'text-field', ['concat', ['number-format', ['get', 'ele'], {}], metric ? ' m' : ' ft']); }
  },
  setLang(l) { if (l === LANG) return; LS.set('lang', l); location.reload(); },
  tours() {
    const box = $('#tours'); if (box.childElementCount) return;
    const card = t => `<button type="button" class="tour" data-tour="${t.id}"><img src="/world/img/${t.id}.webp?v=2" alt="" width="320" height="200" loading="lazy" decoding="async"><b>${esc(T(t.t))}</b><small>${esc(T(t.s()))}</small></button>`;
    box.innerHTML = TOUR_GROUPS.map(([g, name]) => `<h3>${name}</h3><div class="tours">${TOURS.filter(t => t.g === g).map(card).join('')}</div>`).join('');
  },
  discover(open) { if (open) { ui.tours(); openPanel('discover'); $('#discover').scrollTop = 0; } else closePanel('discover'); },
  // after the loading screen: follow a shared link, or greet a first-time visitor
  first() {
    if (linked.tour) { runTour(linked.tour); }
    else if (linked.place) { const [la, lo] = linked.place.split(',').map(Number); if (isFinite(la) && isFinite(lo) && Math.abs(la) <= 90) { readout.armed = true; openPlace({ lng: lo, lat: la }); } }
    else if (!LS.get('seen', 0) && !linked.hash) setTimeout(() => { if (!flight.on && PANELS.every(p => document.getElementById(p).hidden)) { ui.auto = true; ui.discover(true); } }, 700);
    LS.set('seen', 1);
  }
};
function bindUI() {
  $('#discoverBtn').addEventListener('click', () => { ui.auto = false; ui.discover(!!$('#discover').hidden); });
  $('#brandBtn').addEventListener('click', () => { ui.auto = false; ui.discover(!!$('#discover').hidden); });
  $('#tours').addEventListener('click', e => { const b = e.target.closest('[data-tour]'); if (b) runTour(b.dataset.tour); });
  $('#whereAmI').addEventListener('click', () => { ui.auto = false; readout.armed = true; if (isMobile()) closePanel('discover'); if (geo) geo.trigger(); });
  $('#discShare').addEventListener('click', () => share('site'));
  $('#moreBtn').addEventListener('click', () => $('#more').hidden ? openPanel('more') : closePanel('more'));
  $$('[data-lang]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.lang === LANG)); b.addEventListener('click', () => ui.setLang(b.dataset.lang)); });
  $$('[data-units]').forEach(b => b.addEventListener('click', () => ui.setUnits(b.dataset.units === 'm')));
  $('#shareBtn').addEventListener('click', () => share('view'));
  $('#sharePlace').addEventListener('click', () => share('place'));
  $('#moreMeasure').addEventListener('click', () => { closePanel('more'); measure.start(); });
  $('#moreRoute').addEventListener('click', () => { closePanel('more'); openPanel('route'); if (!rt.from) myLocation().then(p => { if (!rt.from) setWp('from', p); }).catch(() => {}); });
  $('#layersReset').addEventListener('click', layersUI.reset);
  $('#liteTg').checked = LITE;
  $('#liteTg').addEventListener('change', e => {
    LS.set('lite', e.target.checked);
    if (e.target.checked) { state.on.wind = false; LS.set('on', state.on); }
    location.reload();
  });
  attachAC($('#q'), $('#results'), it => { $('#q').value = it.title; $('#clearQ').hidden = false; openPlace({ lng: it.lng, lat: it.lat }, { title: it.title, address: it.address, kind: it.kind }); goTo(it); });
  $('#q').addEventListener('input', () => { $('#clearQ').hidden = !$('#q').value; });
  $('#clearQ').addEventListener('click', () => { $('#q').value = ''; $('#clearQ').hidden = true; $('#q').focus(); });
  $('#searchForm').addEventListener('submit', e => e.preventDefault());
  attachAC($('#from'), $('#wpResults'), it => setWp('from', { lng: it.lng, lat: it.lat, label: it.title }));
  attachAC($('#to'), $('#wpResults'), it => setWp('to', { lng: it.lng, lat: it.lat, label: it.title }));
  $('#fromMe').addEventListener('click', async () => {
    $('#from').value = T('Finding your location…');
    try { setWp('from', await myLocation()); } catch (e) { $('#from').value = ''; toast('Location is off or not allowed. Turn on location for this site in your browser settings.'); }
  });
  $('#swap').addEventListener('click', () => { const a = rt.from, b = rt.to; rt.from = b; rt.to = a; $('#from').value = b ? b.label : ''; $('#to').value = a ? a.label : ''; if (b) wpMarker('from', [b.lng, b.lat]); if (a) wpMarker('to', [a.lng, a.lat]); computeRoute(); });
  $$('[data-mode]').forEach(b => b.addEventListener('click', () => { rt.mode = b.dataset.mode; $$('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); computeRoute(true); }));
  $('#navStart').addEventListener('click', () => nav.start()); $('#navStop').addEventListener('click', () => nav.stop());
  $('#routeClear').addEventListener('click', clearRoute);
  $('#goHere').addEventListener('click', async () => {
    openPanel('route'); setWp('to', { lng: place.lng, lat: place.lat, label: place.title || fmtLL(place.lng, place.lat) });
    if (!rt.from) { try { setWp('from', await myLocation()); } catch (e) { $('#from').focus(); } }
  });
  $('#fromHere').addEventListener('click', () => { openPanel('route'); setWp('from', { lng: place.lng, lat: place.lat, label: place.title || fmtLL(place.lng, place.lat) }); $('#to').focus(); });
  $('#copyCoords').addEventListener('click', async () => { try { await navigator.clipboard.writeText(fmtLL(place.lng, place.lat)); toast(tf('Coordinates copied: {}', fmtLL(place.lng, place.lat))); } catch (e) { toast(fmtLL(place.lng, place.lat)); } });
  $('#flyTerrain').addEventListener('click', () => view3D([place.lng, place.lat]));
  $('#fullFc').addEventListener('click', openForecast);
  $$('[data-fct]').forEach(b => b.addEventListener('click', () => { fcTab = b.dataset.fct; renderForecast(); }));
  $('#layersBtn').addEventListener('click', () => $('#layers').hidden ? openPanel('layers') : closePanel('layers'));
  $('#timeBtn').addEventListener('click', () => $('#time').hidden ? timeTravel.open() : closePanel('time'));
  $$('[data-tsrc]').forEach(b => b.addEventListener('click', () => timeTravel.setSrc(b.dataset.tsrc)));
  $('#timeSlider').addEventListener('input', debounce(timeTravel.show, 120));
  $('#timeFade').addEventListener('input', () => { if (map.getLayer('b-hist')) map.setPaintProperty('b-hist', 'raster-opacity', 1 - +$('#timeFade').value / 100); });
  $('#measureUndo').addEventListener('click', () => { measure.pts.pop(); measure.draw(); });
  $('#measureClear').addEventListener('click', () => { measure.pts = []; measure.draw(); });
  $$('[data-close]').forEach(b => b.addEventListener('click', () => closePanel(b.dataset.close)));
  $$('[data-grab]').forEach(g => g.addEventListener('click', () => document.getElementById(g.dataset.grab).classList.toggle('peek')));
  $('#radarPlay').addEventListener('click', radar.toggle);
  $('#radarSlider').addEventListener('input', e => radar.show(+e.target.value));
  $('#wxVar').addEventListener('change', e => { state.wxVar = e.target.value; LS.set('wxVar', state.wxVar); wxData.emit(); });
  $('#wxPlay').addEventListener('click', timeBar.toggle);
  $('#wxSlider').addEventListener('input', e => timeBar.set(+e.target.value));
  $('#soilVar').addEventListener('change', e => { state.soilVar = e.target.value; LS.set('soilVar', state.soilVar); const s = map.getSource('soil'); if (s) s.setTiles([ISRIC(...soilArgs())]); mapKey.render(); });
  $('#mineGroup').addEventListener('change', e => { mines.group = e.target.value; mines.apply(); });
  $('#satDate').addEventListener('change', e => { state.satDate = e.target.value; const s = map.getSource('sp-photo'); if (s) s.setTiles([GIBS('VIIRS_NOAA20_CorrectedReflectance_TrueColor', state.satDate, 9, 'jpg')]); });
  $('#spaceOpacity').addEventListener('input', e => { state.spaceOp = +e.target.value; LS.set('spaceOp', state.spaceOp); applySpaceOpacity(); });
  $('#ttSave').addEventListener('click', () => {
    state.ttKey = $('#ttKey').value.trim(); LS.set('tomtom', state.ttKey);
    toast(state.ttKey ? 'Key saved. Live traffic is on.' : 'Key removed.');
    if (state.ttKey) setToggle('traffic', true); else setToggle('traffic', false);
    if (rt.routes.length) computeRoute(true);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || flight.on) return;
    const open = PANELS.filter(p => !document.getElementById(p).hidden);
    if (open.length) closePanel(open[open.length - 1]); else if (!$('#camPad').hidden) camera.pad(false);
  });
}

/* ---------- start: language first, then the page controls, then the map ---------- */
(async () => {
  document.body.classList.toggle('lite', LITE);
  await i18n.load(); i18n.start();
  renderToggles(); renderStatusChips(); bindUI(); ui.units();
  await ensureLibs();
  await init();
})().catch(e => { console.error(e); const m = $('#bootMsg'); if (m) m.textContent = T('The map could not start. Check your connection and reload.'); });
}
