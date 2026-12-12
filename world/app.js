/* World explorer: globe, maps, terrain, live weather, space layers, mines, volcanoes,
   search, directions with GPS navigation, time travel and forecasts. */
{
'use strict';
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
const setStatus = m => { $('#statusMsg').textContent = m || ''; };
const RAD = Math.PI / 180;
const isMobile = () => matchMedia('(max-width:640px)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- units & formatting ---------- */
let metric = LS.get('metric', true);
const U = {
  t: c => c == null ? '--' : Math.round(metric ? c : c * 9 / 5 + 32) + '°',
  d: m => {
    if (m == null || isNaN(m)) return '--';
    if (metric) return m < 950 ? Math.round(m / 10) * 10 + ' m' : (m < 9950 ? (m / 1000).toFixed(1) : Math.round(m / 1000).toLocaleString()) + ' km';
    const mi = m / 1609.34; return mi < 0.19 ? Math.round(m * 3.28084 / 10) * 10 + ' ft' : (mi < 10 ? mi.toFixed(1) : Math.round(mi).toLocaleString()) + ' mi';
  },
  h: m => m == null ? '--' : (metric ? Math.round(m).toLocaleString() + ' m' : Math.round(m * 3.28084).toLocaleString() + ' ft'),
  w: k => k == null ? '--' : (metric ? Math.round(k) + ' km/h' : Math.round(k / 1.609) + ' mph'),
  p: mm => mm == null ? '--' : (metric ? (mm < 10 ? mm.toFixed(1) : Math.round(mm)) + ' mm' : (mm / 25.4).toFixed(2) + ' in'),
  vis: m => m == null ? '--' : (metric ? (m >= 10000 ? Math.round(m / 1000) + ' km' : (m / 1000).toFixed(1) + ' km') : (m / 1609.34).toFixed(1) + ' mi')
};
const dur = s => { if (s == null) return '--'; s = Math.round(s / 60); if (s < 60) return s + ' min'; const h = Math.floor(s / 60); return h + ' h ' + String(s % 60).padStart(2, '0') + ' min'; };
const compass = d => ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round((((d % 360) + 360) % 360) / 22.5) % 16];
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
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
const state = {
  base: LS.get('base', 'satellite'),
  on: Object.assign({ globe: true, buildings: true, city: true, labels: true, daynight: true, wind: true, readout: true }, LS.get('on', {})),
  cityMove: LS.get('cityMove', true), cityShadows: LS.get('cityShadows', !matchMedia('(max-width:640px)').matches),
  wxVar: LS.get('wxVar', 'temp'), soilVar: LS.get('soilVar', 'wrb'), ttKey: LS.get('tomtom', ''),
  satDate: yesterday(), spaceOp: LS.get('spaceOp', 85)
};
let HAS_VECTOR = true, vecLayers = [], ANCHOR, FIRST_SYMBOL;
let map;

/* ---------- style ---------- */
async function buildStyle() {
  let s = null;
  try { s = await getJSON('https://tiles.openfreemap.org/styles/liberty', { timeout: 12000 }); } catch (e) { s = null; }
  if (!s || !Array.isArray(s.layers)) {
    HAS_VECTOR = false;
    s = { version: 8, glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
      sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors' } },
      layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#dfe6ee' } }, { id: 'osm', type: 'raster', source: 'osm', layout: { visibility: 'none' } }] };
  }
  vecLayers = HAS_VECTOR ? s.layers.filter(l => l.type !== 'background') : [];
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
  s.layers.splice(1, 0,
    { id: 'b-sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } },
    { id: 'b-topo', type: 'raster', source: 'topo', layout: { visibility: 'none' } },
    { id: 'b-dark', type: 'raster', source: 'darkbase', layout: { visibility: 'none' } });
  if (state.on.globe) s.projection = { type: 'globe' };
  s.sky = { 'sky-color': '#5b9be0', 'horizon-color': '#cfe4f7', 'fog-color': '#e8f1fa', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.75,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] };
  return s;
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
  if (!HAS_VECTOR) { setVis('osm', b === 'map'); return; }
  for (const l of vecLayers) {
    let v;
    if (l.id === 'building-3d') v = !!state.on.buildings;
    else if (b === 'map') v = true;
    else if (b === 'satellite') v = !(l.type === 'fill' || l.type === 'raster' || (l['source-layer'] === 'waterway' && l.type === 'line')) && !!state.on.labels;
    else v = false;
    setVis(l.id, v);
  }
  $$('#bases .base').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.base === b)));
  if (map.getLayer('contour-lines')) {
    const light = b === 'satellite' || b === 'dark';
    map.setPaintProperty('contour-lines', 'line-color', light ? 'rgba(255,236,190,.8)' : '#8a5a2b');
    map.setPaintProperty('contour-labels', 'text-color', light ? '#fff3d6' : '#6b4320');
    map.setPaintProperty('contour-labels', 'text-halo-color', light ? 'rgba(20,20,20,.8)' : 'rgba(255,255,255,.9)');
  }
}
function setBase(b) { state.base = b; LS.set('base', b); applyBase(); }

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

def('globe', 'viewToggles', 'Globe view', 'See the Earth as a sphere when zoomed out', () => map.setProjection({ type: 'globe' }), () => map.setProjection({ type: 'mercator' }));
def('buildings', 'viewToggles', '3D buildings', 'Real building heights from OpenStreetMap, zoom in to a town', applyBase, applyBase);
def('city', 'viewToggles', 'Living 3D city', 'Zoom in to street level: detailed buildings with roofs and windows, trees, moving cars, trains and boats, ports with cranes and ships. Tap a building for its height.',
  () => city.on(), () => city.off(),
  `<div class="sub-field sub-checks"><label><input type="checkbox" id="cityMove"> Moving traffic, trains and ships</label><label><input type="checkbox" id="cityShadow"> Sun shadows (slower on older devices)</label></div>`);
def('labels', 'viewToggles', 'Roads & place names', 'Shown over the satellite view', applyBase, applyBase);
def('readout', 'viewToggles', 'Live readout', 'Temperature, wind and height under your cursor (on a phone, at the centre crosshair)', () => readout.on(), () => readout.off());
def('terrain', 'terrainToggles', '3D terrain', 'Mountains and valleys at true scale up close, gently raised from afar',
  () => { applyTerrain(); if (map.getPitch() < 25 && !map.isMoving()) map.easeTo({ pitch: 60, duration: 1200 }); }, () => map.setTerrain(null));
def('contours', 'terrainToggles', 'Contour lines', 'Elevation lines with labels, zoom 8 and closer', () => { setVis('contour-lines', 1); setVis('contour-labels', 1); }, () => { setVis('contour-lines', 0); setVis('contour-labels', 0); });
def('hillshade', 'terrainToggles', 'Relief shading', 'Shadows that reveal slopes and ridges', () => setVis('hillshade', 1), () => setVis('hillshade', 0));
def('relief', 'terrainToggles', 'Elevation colours', 'Green lowlands through brown hills to white peaks', () => setVis('elev-color', 1), () => setVis('elev-color', 0));
def('rivers', 'terrainToggles', 'Rivers & streams', 'Where water flows, highlighted on any map', () => { if (!HAS_VECTOR) toast('River lines need the street map data, which did not load.'); setVis('rivers', 1); }, () => setVis('rivers', 0));
def('wind', 'liveToggles', 'Animated wind', 'Moving streaks show where the wind blows and how hard', () => wind.on(), () => wind.off());
def('wxmap', 'liveToggles', 'Weather map', 'Temperature, rain, clouds and more across the area, now or up to 10 days ahead',
  () => wxField.on(), () => wxField.off(),
  `<label class="row-field sub-field" for="wxVar">Show <select id="wxVar"><option value="temp">Temperature</option><option value="hum">Humidity</option><option value="cloud">Cloud cover</option><option value="wind">Wind</option><option value="gust">Wind gusts</option><option value="rain">Rain (per 3 h)</option></select></label>`);
def('radar', 'liveToggles', 'Rain radar', 'Rain and storms over the last 2 hours, animated', () => radar.start(), () => radar.stop());
def('geo', 'liveToggles', 'Live satellite clouds', 'Updated every 10 min over the Americas and Asia-Pacific', () => ['sp-geoE', 'sp-geoW', 'sp-hima'].forEach(i => setVis(i, 1)), () => ['sp-geoE', 'sp-geoW', 'sp-hima'].forEach(i => setVis(i, 0)));
def('daynight', 'liveToggles', 'Day & night', 'Where the sun is up right now, with twilight', () => { dayNight.update(); setVis('night', 1); }, () => setVis('night', 0));
def('traffic', 'liveToggles', 'Live traffic', 'Green, orange and red roads (needs a free TomTom key)', () => traffic.on(), () => traffic.off());
def('photo', 'spaceToggles', 'Satellite photo of the day', 'Whole Earth, clouds, storms, smoke, 375 m detail', () => setVis('sp-photo', 1), () => setVis('sp-photo', 0));
def('nightlights', 'spaceToggles', 'Night lights, last night', 'Lit and dark areas from the latest night pass', () => setVis('sp-night', 1), () => setVis('sp-night', 0));
def('citylights', 'spaceToggles', 'City lights, clear view', 'Cloud-free night lights composite (2016)', () => setVis('sp-city', 1), () => setVis('sp-city', 0));
def('ndvi', 'spaceToggles', 'Vegetation health', 'Green = lush crops and forest, brown = dry or bare (8-day)', () => setVis('sp-ndvi', 1), () => setVis('sp-ndvi', 0));
def('soilm', 'spaceToggles', 'Soil moisture', 'Wet to dry topsoil from NASA SMAP, a few days old', () => setVis('sp-soilm', 1), () => setVis('sp-soilm', 0));
def('snow', 'spaceToggles', 'Snow cover', 'Snow on the ground from yesterday’s pass (clouds leave gaps)', () => setVis('sp-snow', 1), () => setVis('sp-snow', 0));
def('seaice', 'spaceToggles', 'Sea ice', 'Frozen ocean, daily', () => setVis('sp-seaice', 1), () => setVis('sp-seaice', 0));
def('landcover', 'spaceToggles', 'Land cover', 'Forest, grassland, cropland, desert, ice, water, cities (2024)', () => setVis('sp-land', 1), () => setVis('sp-land', 0));
def('mines', 'resToggles', 'Mines & minerals', 'Active and closed mines, plants and deposits worldwide (USGS)', () => mines.on(), () => mines.off());
def('volcanoes', 'resToggles', 'Volcanoes', 'Erupting now, recently active, or dormant (Smithsonian)', () => volc.on(), () => volc.off());
def('soil', 'resToggles', 'Soil map', 'Soil types and make-up (ISRIC SoilGrids, 250 m)', () => setVis('soil', 1), () => setVis('soil', 0),
  `<label class="row-field sub-field" for="soilVar">Show <select id="soilVar"><option value="wrb">Soil type (WRB)</option><option value="clay">Clay %</option><option value="sand">Sand %</option><option value="soc">Organic carbon</option><option value="phh2o">pH</option></select></label>`);

function renderToggles() {
  for (const d of DEFS) {
    const box = document.getElementById(d.sec);
    box.insertAdjacentHTML('beforeend', `<label class="tg"><input type="checkbox" data-t="${d.id}" ${state.on[d.id] ? 'checked' : ''}><span class="sw"></span><span><b>${d.label}</b><small>${d.desc}</small></span></label>${d.extra}`);
  }
  $$('[data-t]').forEach(i => i.addEventListener('change', () => setToggle(i.dataset.t, i.checked, true)));
  $('#bases').innerHTML = Object.entries(BASES).map(([k, b]) => `<button type="button" class="base" data-base="${k}" aria-pressed="${k === state.base}"><i style="background:${b.sw}"></i>${b.name}</button>`).join('');
  $$('#bases .base').forEach(b => b.addEventListener('click', () => setBase(b.dataset.base)));
}
// from a tap, the switch moves first and the map work runs on the next frame, so the page never feels stuck
function setToggle(id, v, fromTap) {
  const d = DEFS.find(x => x.id === id); if (!d) return;
  state.on[id] = !!v; LS.set('on', state.on);
  const cb = document.querySelector(`[data-t="${id}"]`); if (cb) cb.checked = !!v;
  const run = () => { if (state.on[id] !== !!v) return; try { v ? d.on() : d.off(); } catch (e) { console.warn(id, e); } mapKey.render(); };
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
const STEP3 = 3 * 3600000;
const NICE = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 7.5, 10, 15];
const mercY = lat => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2));
const invMercY = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / RAD;
const wrapLon = l => ((l + 540) % 360 + 360) % 360 - 180;
const wxData = {
  cache: new Map(), pending: new Set(), L: null, times: [], sel: 0, memo: {}, running: false, timer: null,
  needed: () => !!(state.on.wxmap || state.on.wind || state.on.readout),
  start() {
    if (!wxData.running) { wxData.running = true; map.on('moveend', wxData.onMove); clearInterval(wxData.timer); wxData.timer = setInterval(() => { wxData.expire(); wxData.refresh(); }, 15 * 60000); }
    wxData.refresh();
  },
  stopIfIdle() { if (wxData.needed() || !wxData.running) return; wxData.running = false; map.off('moveend', wxData.onMove); clearInterval(wxData.timer); },
  onMove: debounce(() => wxData.refresh(), 500),
  expire() { const now = Date.now(); for (const [k, v] of wxData.cache) if (now - v.at > 60 * 60000) wxData.cache.delete(k); },
  key: (step, iy, ix) => `${step}|${iy}|${ix}`,
  lattice() {
    const z = map.getZoom(); let w, e, s, n, global = z < 2.6;
    if (!global) {
      const b = map.getBounds(); w = b.getWest(); e = b.getEast(); s = Math.max(-80, b.getSouth()); n = Math.min(84, b.getNorth());
      if (e - w >= 300) global = true; else { w = Math.max(-180, w); e = Math.min(180, e); }
    }
    if (global) { w = -180; e = 180; s = -60; n = 75; }
    let step = global ? 15 : (NICE.find(x => (e - w) / x <= (isMobile() ? 7 : 10)) || 15);
    for (;;) {
      const ix0 = global ? -Math.round(180 / step) : Math.floor(w / step), ix1 = global ? ix0 + Math.round(360 / step) - 1 : Math.ceil(e / step);
      const iy0 = Math.max(Math.floor(s / step), Math.ceil(-80 / step)), iy1 = Math.min(Math.ceil(n / step), Math.floor(84 / step));
      const nx = ix1 - ix0 + 1, ny = iy1 - iy0 + 1;
      if (nx * ny <= 260 || step >= 15) return { step, ix0, ix1, iy0, iy1, nx, ny, global };
      step = NICE[NICE.indexOf(step) + 1];
    }
  },
  async refresh() {
    if (!wxData.needed()) return;
    const L = wxData.L = wxData.lattice(), need = [];
    for (let iy = L.iy0; iy <= L.iy1; iy++) for (let ix = L.ix0; ix <= L.ix1; ix++) {
      const k = wxData.key(L.step, iy, ix);
      if (!wxData.cache.has(k) && !wxData.pending.has(k)) need.push([k, +(iy * L.step).toFixed(4), +wrapLon(ix * L.step).toFixed(4)]);
    }
    wxData.emit();
    if (!need.length) return;
    setStatus('Loading weather…');
    for (let i = 0; i < need.length; i += 100) {
      const batch = need.slice(i, i + 100); batch.forEach(b => wxData.pending.add(b[0]));
      try {
        let d = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${batch.map(b => b[1])}&longitude=${batch.map(b => b[2])}&hourly=${WX_VARS}&forecast_days=10&temporal_resolution=hourly_3&timezone=GMT`, { timeout: 30000 });
        if (!Array.isArray(d)) d = [d];
        const now = Date.now();
        d.forEach((x, j) => {
          const h = x && x.hourly; if (!h || !batch[j]) return;
          const t0 = Date.parse(h.time[0] + 'Z'), vals = {}; WX_VARS.forEach(k => { vals[k] = h[k]; });
          wxData.cache.set(batch[j][0], { t0, vals, at: now });
          if (!wxData.times.length || t0 > wxData.times[0]) {
            wxData.times = h.time.map(t => Date.parse(t + 'Z'));
            const nowSlot = wxData.nowIdx();
            if (!wxData.sel || wxData.sel < wxData.times[nowSlot]) wxData.sel = wxData.times[nowSlot];
          }
        });
        setStatus('');
      } catch (err) { setStatus('Weather unavailable right now, retrying soon'); }
      finally { batch.forEach(b => wxData.pending.delete(b[0])); }
      wxData.emit();
    }
  },
  nowIdx() { const T = wxData.times; if (!T.length) return 0; return Math.max(0, Math.min(T.length - 1, Math.floor((Date.now() - T[0]) / STEP3))); },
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
  off() { wxField.clear(); setVis('wxfield', 0); timeBar.render(); wxData.stopIfIdle(); },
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
  play: null,
  render() {
    const bar = $('#wxBar'), T = wxData.times, show = (state.on.wxmap || state.on.wind) && T.length > 0;
    bar.hidden = !show; if (!show) { if (timeBar.play) timeBar.toggle(); return; }
    const sl = $('#wxSlider'), ni = wxData.nowIdx(), i = wxData.idx();
    sl.min = ni; sl.max = T.length - 1; sl.value = i;
    const d = new Date(T[i]);
    $('#wxTime').textContent = i === ni ? 'Now' : `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },
  set(i) { const T = wxData.times; if (!T.length) return; wxData.sel = T[Math.max(0, Math.min(T.length - 1, i))]; wxData.emit(); },
  toggle() {
    if (timeBar.play) { clearInterval(timeBar.play); timeBar.play = null; $('#wxPlayIcon').setAttribute('d', 'M7 5l12 7-12 7z'); $('#wxPlay').setAttribute('aria-label', 'Play forecast'); return; }
    $('#wxPlayIcon').setAttribute('d', 'M6 5h4v14H6zM14 5h4v14h-4z'); $('#wxPlay').setAttribute('aria-label', 'Pause forecast');
    timeBar.play = setInterval(() => { const i = wxData.idx() + 1; timeBar.set(i >= wxData.times.length ? wxData.nowIdx() : i); }, 700);
  }
};

/* animated wind particles drawn on a canvas over the map */
const WIND_MAXZ = 12; // closer than this the weather grid is too coarse for streaks to mean much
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
    const n = Math.round(Math.min(isMobile() ? 700 : 2000, wind.W * wind.H / (isMobile() ? 480 : 420)));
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
    if (!wxData.grid('u') || map.getZoom() > WIND_MAXZ) { if (!wind.blank) { c.clearRect(0, 0, wind.W, wind.H); wind.blank = true; } return; }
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
    if (!wxData.grid('u') || map.getZoom() > WIND_MAXZ) return;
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

/* live readout under the cursor (computer) or at a centre crosshair (phone) */
const readout = {
  el: null, ret: null, touch: matchMedia('(hover: none)').matches, ll: null, pt: null, queued: false, seq: 0, active: false,
  on() {
    if (!readout.el) {
      readout.el = document.createElement('div'); readout.el.className = 'readout'; readout.el.setAttribute('aria-live', 'off'); readout.el.hidden = true; document.body.appendChild(readout.el);
      readout.ret = document.createElement('div'); readout.ret.className = 'reticle'; readout.ret.hidden = true; readout.ret.setAttribute('aria-hidden', 'true'); document.body.appendChild(readout.ret);
    }
    readout.active = true; wxData.start();
    if (readout.touch) { map.on('move', readout.onCenter); readout.onCenter(); }
    else { map.getCanvas().addEventListener('mousemove', readout.onMouse); map.getCanvas().addEventListener('mouseleave', readout.hide); }
  },
  off() {
    readout.active = false; map.off('move', readout.onCenter);
    map.getCanvas().removeEventListener('mousemove', readout.onMouse); map.getCanvas().removeEventListener('mouseleave', readout.hide);
    readout.hide(); if (readout.ret) readout.ret.hidden = true; wxData.stopIfIdle();
  },
  hide() { if (readout.el) readout.el.hidden = true; readout.ll = null; },
  panelOpen: () => PANELS.some(p => !document.getElementById(p).hidden),
  onMouse(e) {
    const r = map.getCanvas().getBoundingClientRect(); readout.pt = [e.clientX, e.clientY];
    const ll = map.unproject([e.clientX - r.left, e.clientY - r.top]), q = map.project(ll);
    if (Math.abs(q.x - (e.clientX - r.left)) > 3 || Math.abs(q.y - (e.clientY - r.top)) > 3) { readout.hide(); return; }
    readout.ll = ll; readout.queue();
  },
  onCenter() {
    if (!readout.active) return;
    const open = isMobile() && readout.panelOpen(); readout.ret.hidden = open;
    if (open) { readout.hide(); return; }
    const c = map.getContainer(); readout.pt = [c.clientWidth / 2, c.clientHeight / 2];
    readout.ll = map.getCenter(); readout.queue();
  },
  again() { if (readout.active && readout.ll) readout.queue(); },
  queue() { if (readout.queued) return; readout.queued = true; requestAnimationFrame(() => { readout.queued = false; readout.render(); }); },
  render() {
    const ll = readout.ll, el = readout.el; if (!ll || !el) return;
    const t = wxData.interp('temperature_2m', ll.lng, ll.lat), u = wxData.interp('u', ll.lng, ll.lat), v = wxData.interp('v', ll.lng, ll.lat);
    const parts = [];
    if (t != null) parts.push(`<b>${U.t(t)}</b>`);
    if (u != null && v != null) { const sp = Math.hypot(u, v), from = (Math.atan2(-u, -v) / RAD + 360) % 360; parts.push(`<span class="ro-wind"><svg viewBox="0 0 24 24" style="transform:rotate(${from + 180}deg)"><path d="M12 3l6 9h-4v9h-4v-9H6z" fill="currentColor"/></svg>${compass(from)} ${U.w(sp)}</span>`); }
    const xv = WXV[state.wxVar];
    if (state.on.wxmap && !['temp', 'wind'].includes(state.wxVar)) { const val = wxData.interp(xv.key, ll.lng, ll.lat); if (val != null) parts.push(`${xv.name} ${esc(xv.fmt(val))}`); }
    if (wxData.times.length && wxData.idx() !== wxData.nowIdx()) parts.push(`<span class="ro-mute">${esc($('#wxTime').textContent)}</span>`);
    const my = ++readout.seq;
    el.innerHTML = `<div>${parts.join(' · ') || '<span class="ro-mute">Weather loading…</span>'}</div><div class="ro-mute"><span class="ro-ele">…</span> · ${ll.lat.toFixed(4)}, ${wrapLon(ll.lng).toFixed(4)}</div>`;
    el.hidden = false;
    readout.place();
    readout.ele(my);
  },
  // the height lookup downloads an elevation tile, so it waits until the cursor or the map rests for a moment
  ele: debounce(my => {
    const ll = readout.ll, el = readout.el; if (!ll || my !== readout.seq) return;
    dem.at(ll.lng, ll.lat).then(h => { if (my !== readout.seq) return; const s2 = el.querySelector('.ro-ele'); if (s2) s2.textContent = h == null ? '' : h < -5 ? `sea depth ${U.h(-h)}` : `height ${U.h(Math.max(0, h))}`; });
  }, 180),
  place() {
    const el = readout.el, [x, y] = readout.pt || [0, 0], w = el.offsetWidth, h = el.offsetHeight;
    if (readout.touch) { el.style.left = Math.round(x - w / 2) + 'px'; el.style.top = Math.round(y + 26) + 'px'; return; }
    el.style.left = Math.round(x + 18 + w > innerWidth - 8 ? x - w - 14 : x + 18) + 'px';
    el.style.top = Math.round(y + 18 + h > innerHeight - 8 ? y - h - 12 : y + 18) + 'px';
  }
};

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
    $('#radarTime').textContent = t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + (i === radar.frames.length - 1 ? ' (latest)' : '');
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
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; setStatus(`Loading mines… ${(n / 1e6).toFixed(1)} MB`); }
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
    $('#mineCount').textContent = `${feats.length.toLocaleString()} sites shown. Source: USGS mineral facilities (2018–2024) and MRDS (historic, last updated ~2011).`;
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
      const r = timeTravel.releases[v]; if (!r) { $('#timeDate').textContent = 'Archive unavailable right now'; return; }
      tiles = r.url.replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}'); max = 19; label = r.date;
    } else if (timeTravel.src === 'landsat') { const d = LANDSAT[v]; tiles = GIBS('Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual', d, 12, 'jpg'); max = 12; label = 'Year to Nov ' + (+d.slice(0, 4) + 1); }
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
  $('#bootMsg').textContent = 'Drawing the Earth…';
  // speed: no multisample antialiasing (costly with 3D terrain) and at most 2 screen pixels per map pixel (phones can be 3x)
  map = new maplibregl.Map({ container: 'map', style, center: [8, 16], zoom: isMobile() ? 1.1 : 1.7, hash: true, maxPitch: 80, fadeDuration: 150,
    pixelRatio: Math.min(devicePixelRatio || 1, 2), attributionControl: { compact: true } });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showZoom: !isMobile() }), 'bottom-right');
  geo = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true, showUserHeading: true, fitBoundsOptions: { maxZoom: 16 } });
  map.addControl(geo, 'bottom-right');
  map.addControl(camera.control, 'bottom-right');
  geo.on('geolocate', e => { me = { lng: e.coords.longitude, lat: e.coords.latitude, acc: e.coords.accuracy }; });
  geo.on('error', () => toast('Location is off or not allowed. Turn on location for this site in your browser settings.'));
  scale = new maplibregl.ScaleControl({ unit: metric ? 'metric' : 'imperial' }); map.addControl(scale, 'bottom-left');
  map.on('styleimagemissing', e => { if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });
  map.on('load', setupLayers); window.worldMap = map;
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

  applyBase();
  for (const d of DEFS) if (state.on[d.id] && !['globe', 'buildings', 'labels'].includes(d.id)) setToggle(d.id, true);
  if (!state.on.globe) map.setProjection({ type: 'mercator' });
  applySpaceOpacity();
  dayNight.update(); setInterval(() => { if (state.on.daynight) dayNight.update(); }, 60000);
  setInterval(refreshLive, 10 * 60000);
  map.on('zoomend', () => { if (state.on.terrain) applyTerrain(); });
  map.on('moveend', groundCheck);
  bindMap(); camera.bind(); mapKey.bind(); mapKey.render(); flight.bind();
  map.on('zoomend', () => { if (state.on.city && !city.api && map.getZoom() >= 12.5) city.load(); });
  if (state.on.city && map.getZoom() >= 12.5) city.load();
  $$('.maplibregl-ctrl-attrib.maplibregl-compact-show').forEach(e => { e.classList.toggle('maplibregl-compact-show', false); e.open = false; });
  $('#boot').classList.add('gone'); setTimeout(() => $('#boot').remove(), 800);
  setStatus('Tap anywhere for address, weather and more');
  if (!location.hash && !reduceMotion) spin();
}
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
const PANELS = ['info', 'route', 'measure', 'layers', 'fc', 'time'];
const LEFTP = ['info', 'route', 'measure'], RIGHTP = ['layers', 'fc', 'time'];
function toolState() {
  $('#layersBtn').setAttribute('aria-expanded', String(!$('#layers').hidden));
  $('#routeBtn').setAttribute('aria-expanded', String(!$('#route').hidden));
  $('#timeBtn').setAttribute('aria-expanded', String(!$('#time').hidden || timeTravel.active));
  // the map key moves aside when a side panel opens
  document.body.classList.toggle('rp', RIGHTP.some(p => !document.getElementById(p).hidden));
  document.body.classList.toggle('lp', LEFTP.some(p => !document.getElementById(p).hidden));
  if (readout.active && readout.touch) readout.onCenter();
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
  if (id === 'info' && city.api) city.api.clearSel();
  if (id === 'time' && !auto) timeTravel.close();
  toolState();
}

/* ---------- search ---------- */
const PH_LANG = (() => { const l = (navigator.language || 'en').slice(0, 2); return ['en', 'fr', 'de', 'it'].includes(l) ? '&lang=' + l : ''; })();
function parseCoords(q) {
  let m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (m) { const a = +m[1], b = +m[2]; if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { lat: a, lng: b }; }
  const re = /(\d+(?:\.\d+)?)\s*°\s*(?:(\d+(?:\.\d+)?)\s*['′]\s*)?(?:(\d+(?:\.\d+)?)\s*["″]\s*)?([NSEW])/gi; const parts = [...q.matchAll(re)];
  if (parts.length === 2) {
    const v = p => (+p[1] + (+p[2] || 0) / 60 + (+p[3] || 0) / 3600) * (/[SW]/i.test(p[4]) ? -1 : 1);
    const a = parts.find(p => /[NS]/i.test(p[4])), b = parts.find(p => /[EW]/i.test(p[4])); if (a && b) return { lat: v(a), lng: v(b) };
  }
  return null;
}
function photonItem(f) {
  const p = f.properties, [lng, lat] = f.geometry.coordinates;
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const title = p.name || street || p.city || p.state || p.country || 'Place';
  const sub = [p.name && street ? street : '', [p.postcode, p.city !== title ? p.city : ''].filter(Boolean).join(' '), p.state !== title ? p.state : '', p.country !== title ? p.country : ''].filter(Boolean).join(', ');
  return { title, sub, kind: (p.osm_value || p.type || '').replace(/_/g, ' '), lng, lat, extent: p.extent, address: photonAddress(p) };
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
    if (q.length < 2) { items = []; hide(); return; }
    const c = parseCoords(q), res = c ? [{ title: fmtLL(c.lng, c.lat), sub: 'Coordinates', kind: '', lng: c.lng, lat: c.lat }] : [];
    try {
      const ctr = map.getCenter(), bias = map.getZoom() > 4 ? `&lat=${ctr.lat.toFixed(3)}&lon=${ctr.lng.toFixed(3)}` : '';
      const d = await getJSON(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=7${bias}${PH_LANG}`, { timeout: 8000 });
      if (my !== seq) return; res.push(...d.features.map(photonItem));
    } catch (e) { if (my !== seq) return; }
    items = res; sel = -1; render();
  }, 250);
  input.addEventListener('input', run);
  input.addEventListener('focus', () => { if (items.length && input.value.trim().length > 1) render(); });
  input.addEventListener('blur', () => setTimeout(hide, 180));
  input.addEventListener('keydown', async e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; render(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[sel >= 0 ? sel : 0]) { pick(items[sel >= 0 ? sel : 0]); return; }
      const q = input.value.trim(); if (!q) return;
      try {
        const r = await getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(q)}`, { timeout: 10000 });
        if (r[0]) pick({ title: r[0].name || r[0].display_name.split(',')[0], sub: r[0].display_name, lng: +r[0].lon, lat: +r[0].lat, address: nomAddress(r[0].address || {}), bbox: r[0].boundingbox });
        else toast('No place found for “' + q + '”.');
      } catch (err) { toast('Search is unavailable right now.'); }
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
  const left = ['info', 'route', 'measure'].some(p => !document.getElementById(p).hidden), right = ['layers', 'fc', 'time'].some(p => !document.getElementById(p).hidden);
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
let nomLast = 0;
async function nominatimReverse(lng, lat) {
  const wait = Math.max(0, nomLast + 1100 - Date.now()); nomLast = Date.now() + wait; if (wait) await new Promise(r => setTimeout(r, wait));
  return getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}`, { timeout: 10000 });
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
  $('#placeName').textContent = opt.title || 'Dropped pin';
  $('#placeSub').textContent = [opt.kind, `${dms(lat, 'N', 'S')} ${dms(lng, 'E', 'W')}`].filter(Boolean).join(' · ');
  $('#mineCard').hidden = true; $('#mineCard').innerHTML = ''; $('#bldCard').hidden = true; $('#bldCard').innerHTML = '';
  if (!opt.building && city.api) city.api.clearSel();
  $('#soilBox').innerHTML = ''; $('#farm').innerHTML = '';
  renderAddress(opt.address || null);
  if (opt.mine) mineCard(opt.mine, [lng, lat]);
  if (opt.volcano) volcCard(opt.volcano);
  if (opt.building) buildingCard(opt.building);
  if (!opt.address) nominatimReverse(lng, lat).then(r => {
    if (seq !== placeSeq || !r || r.error) return;
    if (!opt.title) { const a = r.address || {}; $('#placeName').textContent = r.name || [a.house_number, a.road].filter(Boolean).join(' ') || a.road || a.village || a.town || a.city || (r.display_name || '').split(',')[0] || 'Dropped pin'; place.title = $('#placeName').textContent; }
    const kind = [r.category, r.type].filter(x => x && x !== 'yes').map(x => x.replace(/_/g, ' ')).join(' · ');
    if (!opt.kind && kind) $('#placeSub').textContent = kind + ' · ' + `${dms(lat, 'N', 'S')} ${dms(lng, 'E', 'W')}`;
    renderAddress(nomAddress(r.address || {}));
  }).catch(() => {});
  loadWeather(lng, lat, seq); loadSoil(lng, lat, seq);
}
const HOURLY = 'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,pressure_msl,is_day,snowfall,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_temperature_6cm,vapour_pressure_deficit,et0_fao_evapotranspiration';
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,precipitation_hours,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max,sunrise,sunset,daylight_duration,et0_fao_evapotranspiration';
async function loadWeather(lng, lat, seq) {
  $('#nowTemp').textContent = '--'; $('#nowSky').textContent = 'Fetching live weather…'; $('#facts').innerHTML = ''; $('#hours').innerHTML = ''; $('#days').innerHTML = '';
  try {
    const d = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m,visibility&hourly=${HOURLY}&daily=${DAILY}&timezone=auto&forecast_days=16&past_days=7`);
    if (seq !== placeSeq) return;
    lastWx = d; renderWeather(d);
    getJSON(`https://flood-api.open-meteo.com/v1/flood?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&daily=river_discharge&forecast_days=1`, { timeout: 10000 }).then(f => {
      if (seq !== placeSeq) return; const q = f.daily && f.daily.river_discharge && f.daily.river_discharge[0];
      if (q != null && q >= 0.5) $('#facts').insertAdjacentHTML('beforeend', `<div><dt>River flow nearby</dt><dd>${q < 100 ? q.toFixed(1) : Math.round(q).toLocaleString()} m³/s</dd></div>`);
    }).catch(() => {});
  } catch (e) { if (seq === placeSeq) $('#nowSky').textContent = 'Live weather unavailable right now.'; }
}
function nowIndex(d) { const t = d.current.time.slice(0, 13); const i = d.hourly.time.findIndex(x => x.slice(0, 13) === t); return i < 0 ? 0 : i; }
function ceilingEst(h, i) {
  const low = h.cloud_cover_low[i], mid = h.cloud_cover_mid[i], T = h.temperature_2m[i], Td = h.dew_point_2m[i];
  if (low >= 50 && T != null && Td != null) return U.h(Math.min(3000, Math.max(100, 125 * (T - Td))));
  if (mid >= 50) return metric ? '2–6 km' : '7k–20k ft';
  return 'Unlimited';
}
function renderWeather(d) {
  const c = d.current, w = wx(c.weather_code, c.is_day), i0 = nowIndex(d), h = d.hourly, dl = d.daily;
  const ti = dl.time.findIndex(t => t === c.time.slice(0, 10));
  $('#nowIcon').innerHTML = `<use href="#i-${w.icon}"/>`; $('#nowTemp').textContent = U.t(c.temperature_2m);
  $('#nowSky').textContent = `${w.text} · feels like ${U.t(c.apparent_temperature)}` + (ti >= 0 ? ` · H ${U.t(dl.temperature_2m_max[ti])} L ${U.t(dl.temperature_2m_min[ti])}` : '');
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
    return `<div class="hour">${k ? hh(t) : 'Now'}${ico(ww.icon)}<b>${U.t(h.temperature_2m[i])}</b><div class="p">${h.precipitation_probability[i] ? h.precipitation_probability[i] + '%' : ''}</div></div>`; }).join('');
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
  $('#farm').innerHTML = `<h3>Ground & farming</h3><p class="traffic-note ${verdict[1]}">${verdict[0]}${frost ? '. Frost risk in the next 7 days.' : ''}</p>
  <dl class="facts">${[
    ['Soil moisture 0–1 cm', sm('soil_moisture_0_to_1cm')], ['1–3 cm', sm('soil_moisture_1_to_3cm')], ['3–9 cm', sm('soil_moisture_3_to_9cm')], ['9–27 cm', sm('soil_moisture_9_to_27cm')],
    ['Soil temp (6 cm)', U.t(h.soil_temperature_6cm[i0])], ['Air dryness (VPD)', vpd == null ? '--' : vpd.toFixed(1) + ' kPa'],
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
  <div class="soilbar" role="img" aria-label="Sand ${S.toFixed(0)}%, silt ${Si.toFixed(0)}%, clay ${C.toFixed(0)}%"><i style="flex:${S};background:#e2c27a">Sand ${S.toFixed(0)}%</i><i style="flex:${Si};background:#b99a6b">Silt ${Si.toFixed(0)}%</i><i style="flex:${C};background:#8a5a3c">Clay ${C.toFixed(0)}%</i></div>
  <dl class="facts">${soc != null ? `<div><dt>Organic carbon</dt><dd>${(soc / 10).toFixed(1)} g/kg</dd></div>` : ''}${ph != null ? `<div><dt>pH (water)</dt><dd>${(ph / 10).toFixed(1)} ${ph / 10 < 5.5 ? 'acidic' : ph / 10 > 7.5 ? 'alkaline' : 'neutral'}</dd></div>` : ''}</dl>
  <p class="fine">Modelled estimate at 250 m (ISRIC SoilGrids), not a field test.</p>`;
}

/* ---------- mine & volcano cards ---------- */
async function mineCard(p, ll) {
  const D = mines.data, r = D && D.rows[p.k]; if (!r) return;
  const gi = r[3].length ? D.commodities[r[3][0]].g : D.groups.length - 1;
  const box = $('#mineCard'); box.hidden = false; box.style.setProperty('--mc', GROUP_COL[D.groups[gi]] || '#c9a227');
  const coms = r[3].map(c => D.commodities[c].n);
  box.innerHTML = `<h4>${esc(r[2])}</h4><div class="tags"><span>${esc(MSTAT[r[4]] ? MSTAT[r[4]][0] : r[4])}</span><span>${esc(MKIND[r[5]] || '')}</span>${coms.map(c => `<span>${esc(c)}</span>`).join('')}</div><p class="sub">Loading details…</p>`;
  $('#placeName').textContent = r[2]; $('#placeSub').textContent = (MKIND[r[5]] || 'Mine') + ' · ' + `${dms(r[1], 'N', 'S')} ${dms(r[0], 'E', 'W')}`;
  const d = await mines.details(p.k);
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${Array.isArray(v) ? (v.length > 1 ? '<ul>' + v.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' : esc(v[0])) : esc(v)}</dd></div>` : '';
  box.querySelector('.sub').outerHTML = `<dl>${row('Operator', d.operator)}${row('Owners', d.owners)}${row('Status', d.status)}${row('Production capacity', d.capacity)}${row('Resources & grade', d.resources)}${row('Production history', d.production)}
    ${row('Workings', d.workings)}${row('Mining method', d.miningMethod)}${row('Processing', d.milling)}${row('Deposit type', d.depositType)}${row('Ore minerals', d.ore)}${row('Host rock', d.hostRock)}${row('Commodities', d.commodityDetail)}${row('Years', d.years)}
    ${row('Location', [d.locality, d.admin1, d.country].filter(Boolean).join(', '))}${row('Notes', d.notes)}${row('Information from', d.updated)}</dl>
    <div class="actions"><button type="button" class="chip primary" id="mine3dBtn">View mine in 3D</button>${d.url ? `<a class="chip linkchip" href="${esc(d.url)}" target="_blank" rel="noopener">Source record</a>` : ''}</div>`;
  $('#mine3dBtn').addEventListener('click', () => mine3D(ll));
}
async function volcCard(p) {
  const box = $('#mineCard'); box.hidden = false; box.style.setProperty('--mc', VSTAT[p.s][1]);
  const y = p.y == null || p.y === '' ? 'Unknown' : (p.y < 0 ? `${-p.y} BCE` : String(p.y));
  $('#placeName').textContent = p.n; $('#placeSub').textContent = `${p.t || 'Volcano'} · ${p.co}`;
  box.innerHTML = `<h4>${esc(p.n)}</h4><div class="tags"><span>${esc(VSTAT[p.s][0])}</span><span>${esc(p.t)}</span></div><p class="sub">Loading details…</p>`;
  const d = await volc.details(p.id);
  box.querySelector('.sub').outerHTML = `<dl><div><dt>Last known eruption</dt><dd>${esc(d.erupting || y)}</dd></div><div><dt>Summit</dt><dd>${esc(U.h(p.el))}</dd></div>
    ${d.vei ? `<div><dt>Largest explosion since 1960 (VEI 0–8)</dt><dd>${esc(d.vei)}</dd></div>` : ''}${d.region ? `<div><dt>Region</dt><dd>${esc(d.region)}</dd></div>` : ''}
    ${d.setting ? `<div><dt>Tectonic setting</dt><dd>${esc(d.setting)}</dd></div>` : ''}${d.rock ? `<div><dt>Main rock</dt><dd>${esc(d.rock)}</dd></div>` : ''}
    ${d.summary ? `<div><dt>About</dt><dd>${esc(d.summary)}</dd></div>` : ''}</dl><div class="actions"><button type="button" class="chip primary" id="volc3d">View in 3D</button><a class="chip linkchip" href="${esc(d.url || 'https://volcano.si.edu/')}" target="_blank" rel="noopener">Smithsonian record</a></div>`;
  $('#volc3d').addEventListener('click', () => view3D([place.lng, place.lat], 12.5));
}
// fly in low over the place in 3D, then show the camera pad so the view can be turned, tilted and moved
function view3D(ll, zoom = 14.5) {
  if (state.base !== 'satellite') setBase('satellite');
  if (!state.on.terrain) setToggle('terrain', true);
  if (isMobile()) PANELS.forEach(p => { const el = document.getElementById(p); if (!el.hidden) el.classList.add('peek'); });
  flyCine({ center: ll, zoom, pitch: 62, bearing: map.getBearing() - 35, offset: padOffset() }, true);
  camera.pad(true);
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
    const t = el.tags || {}, k = cls(t), lb = (t.name ? t.name + ' · ' : '') + M3D[k][0] + (t['disused:man_made'] || t['abandoned:man_made'] ? ' (abandoned)' : '');
    const props = { k, col: M3D[k][1], lb };
    if (el.type === 'node') feats.push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [el.lon, el.lat] } });
    const rings = el.type === 'way' ? [el.geometry] : el.type === 'relation' ? (el.members || []).filter(m => m.role === 'outer' && m.geometry).map(m => m.geometry) : [];
    for (const g of rings) { if (!g || g.length < 2) continue; const cs = g.map(p => [p.lon, p.lat]); const closed = cs.length > 3 && cs[0][0] === cs[cs.length - 1][0] && cs[0][1] === cs[cs.length - 1][1];
      feats.push({ type: 'Feature', properties: props, geometry: closed ? { type: 'Polygon', coordinates: [cs] } : { type: 'LineString', coordinates: cs } }); }
    count[k] = (count[k] || 0) + 1;
  }
  map.getSource('m3d').setData({ type: 'FeatureCollection', features: feats });
  m3dInfo.kinds = Object.keys(count); mapKey.render();
  const summary = Object.entries(count).map(([k, n]) => `${n} ${M3D[k][0].toLowerCase()}${n > 1 ? 's' : ''}`).join(', ');
  toast(summary ? 'Mapped in OpenStreetMap: ' + summary : 'No pits, dumps or shafts are mapped here in OpenStreetMap yet. The 3D satellite view still shows the site.', 7000);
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
    $('#fcTable').innerHTML = `<table class="fct"><thead><tr><th>Day</th><th>Sky</th><th>High / low</th><th>Feels</th><th>Rain</th><th>Amount</th><th>Wind</th><th>Gust</th><th>UV</th><th>Sunrise</th><th>Sunset</th><th>Daylight</th></tr></thead><tbody>${di.map(i => { const w = wx(dl.weather_code[i], 1);
      return `<tr><td>${i === ti ? 'Today' : dayLabel(dl.time[i])}</td><td title="${esc(w.text)}">${ico(w.icon)}</td><td><b>${U.t(dl.temperature_2m_max[i])}</b> / ${U.t(dl.temperature_2m_min[i])}</td><td>${U.t(dl.apparent_temperature_max[i])} / ${U.t(dl.apparent_temperature_min[i])}</td><td>${dl.precipitation_probability_max[i] ?? '--'}%</td><td>${U.p(dl.precipitation_sum[i])}</td><td>${U.w(dl.wind_speed_10m_max[i])} ${compass(dl.wind_direction_10m_dominant[i])}</td><td>${U.w(dl.wind_gusts_10m_max[i])}</td><td>${dl.uv_index_max[i] == null ? '--' : dl.uv_index_max[i].toFixed(0)}</td><td>${hh(dl.sunrise[i])}</td><td>${hh(dl.sunset[i])}</td><td>${dur(dl.daylight_duration[i])}</td></tr>`; }).join('')}</tbody></table>
      <p class="fine">Days 8–14 are less certain than the first week.</p>`;
  }
}
let fcObs;
function fcChart(pts, mode) {
  const s = $('#fcSvg');
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W || !H) return;
    const L = 34, R = 10, T = 16, B = 26, pw = W - L - R, ph = H - T - B, n = pts.length;
    const vals = pts.flatMap(p => [p.t, p.f]).filter(v => v != null).map(v => metric ? v : v * 9 / 5 + 32);
    let lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1); if (hi - lo < 4) { hi += 2; lo -= 2; }
    const X = i => L + (n === 1 ? pw / 2 : i * pw / (n - 1)), Y = v => T + ph - ((metric ? v : v * 9 / 5 + 32) - lo) / (hi - lo) * ph;
    const bw = Math.max(2, pw / n * 0.6), every = Math.ceil(n / (W < 520 ? 6 : 12));
    let out = pts.map((p, i) => `<rect x="${X(i) - bw / 2}" y="${T + ph - p.p / 100 * ph * 0.5}" width="${bw}" height="${p.p / 100 * ph * 0.5}" fill="#3d8bff" opacity=".35"/>`).join('');
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = T + ph - k / 4 * ph; out += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="currentColor" opacity=".12"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".7">${Math.round(v)}°</text>`; }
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
function routeLang() { const l = (navigator.language || 'en').slice(0, 2); return { fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT', pt: 'pt-BR', nl: 'nl-NL' }[l] || 'en-US'; }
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
    const steps = ins.map((s, i) => ({ text: s.message || s.street || 'Continue', dist: (ins[i + 1] ? ins[i + 1].routeOffsetInMeters : r.summary.lengthInMeters) - s.routeOffsetInMeters, idx: s.pointIndex || 0 }));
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
  let routes = null;
  for (const f of tries) { try { routes = await f(rt.from, rt.to); if (routes && routes.length) break; } catch (e) { routes = null; } }
  if (my !== rt.seq) return;
  if (!routes || !routes.length) { $('#routeHint').textContent = 'No route found between these places for this travel mode.'; $('#routeOut').hidden = true; return; }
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
  const arr = new Date(Date.now() + r.time * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('#rMeta').textContent = `${U.d(r.dist)} · arrive about ${arr}`;
  const tn = $('#rTraffic');
  if (r.src === 'tomtom' && rt.mode === 'auto') { const m = Math.round(r.delay / 60); tn.className = 'traffic-note ' + (m < 3 ? 'ok' : m < 15 ? 'slow' : 'bad'); tn.textContent = m < 1 ? 'Live traffic: roads are clear' : `Live traffic: ${dur(r.delay)} of delays included`; }
  else { tn.className = 'traffic-note off'; tn.textContent = rt.mode === 'auto' ? 'Typical travel time without live traffic. Add a free TomTom key in Layers for live traffic.' : 'Travel time for ' + (rt.mode === 'bicycle' ? 'cycling' : 'walking') + ' at a steady pace.'; }
  $('#rAlts').innerHTML = R.length > 1 ? R.map((x, i) => `<li><button type="button" data-ri="${i}" aria-pressed="${i === rt.sel}"><span>Route ${i + 1}${i === 0 ? ' · fastest' : ''}</span><b>${dur(x.time)} · ${U.d(x.dist)}</b></button></li>`).join('') : '';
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
    navigator.geolocation.getCurrentPosition(p => res({ lng: p.coords.longitude, lat: p.coords.latitude, label: 'My location' }), rej, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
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
    $('#navInstr').textContent = 'Waiting for GPS…';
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
      rt.from = { lng: pos[0], lat: pos[1], label: 'My location' }; $('#from').value = 'My location'; computeRoute(true).then(() => { nav.idx = 0; }); return;
    }
    const total = r.cum[r.cum.length - 1], left = total - r.cum[bi];
    if (left < 30) { $('#navDist').textContent = ''; $('#navInstr').textContent = 'You have arrived'; $('#navLeft').textContent = ''; setTimeout(() => { if (nav.on) nav.stop(); }, 6000); return; }
    const next = r.steps.find(s => s.idx > bi) || r.steps[r.steps.length - 1];
    $('#navDist').textContent = U.d(Math.max(0, r.cum[Math.min(next.idx, r.cum.length - 1)] - r.cum[bi]));
    $('#navInstr').textContent = next.text;
    const tLeft = r.time * left / total;
    $('#navLeft').textContent = `${dur(tLeft)} · ${U.d(left)} · arrive ${new Date(Date.now() + tLeft * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    map.easeTo({ center: pos, bearing: hd != null && !isNaN(hd) && spd > 1 ? hd : map.getBearing(), pitch: 55, zoom: spd > 20 ? 15.5 : 17, duration: 900 });
  }
};

/* ---------- measure ---------- */
const measure = {
  on: false, pts: [],
  start() { measure.on = true; measure.pts = []; measure.draw(); openPanel('measure'); $('#measureBtn').setAttribute('aria-pressed', 'true'); map.getCanvas().style.cursor = 'crosshair'; },
  stop() { measure.on = false; measure.pts = []; measure.draw(); $('#measureBtn').setAttribute('aria-pressed', 'false'); map.getCanvas().style.cursor = ''; },
  add(ll) { measure.pts.push([ll.lng, ll.lat]); measure.draw(); },
  draw() {
    const p = measure.pts, f = p.map(c => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }));
    if (p.length > 1) f.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: p } });
    if (map.getSource('measure')) map.getSource('measure').setData({ type: 'FeatureCollection', features: f });
    let t = 0; for (let i = 1; i < p.length; i++) t += hav(p[i - 1], p[i]);
    $('#measureTotal').textContent = U.d(t);
    $('#measureHint').textContent = p.length < 2 ? 'Tap the map to add points.' : `${p.length} points. Keep tapping to extend the line.`;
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
      const g = document.createElement('div'); g.className = 'maplibregl-ctrl maplibregl-ctrl-group cam-ctl';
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
  },
  toggle3D() {
    cine.token++; camera.orbit(false);
    if (map.getPitch() >= 5) { map.easeTo({ pitch: 0, bearing: 0, duration: reduceMotion ? 0 : 900 }); return; }
    if (!state.on.terrain) setToggle('terrain', true);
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

/* ---------- living 3D city (loaded only when zoomed in close) ---------- */
const city = {
  api: null, loading: null, bMin: null,
  load() {
    if (city.api || city.loading) return city.loading;
    setStatus('Loading the 3D city…');
    city.loading = import('/world/city3d.js?v=20261212').then(m => {
      city.api = m.createCity(map, {
        mobile: isMobile(), workerUrl: '/world/city3d-worker.js?v=20261212', demUrl: TERR, LngLat: maplibregl.LngLat, beforeId: FIRST_SYMBOL,
        tileUrl: () => { const s = map.getSource('openmaptiles'); return s && s.tiles && s.tiles[0]; },
        onStatus: t => { if (t) setStatus(t); else if (/3D city/.test($('#statusMsg').textContent)) setStatus(''); },
        onActive: on => { city.syncLayers(on); mapKey.render(); }
      });
      window.worldCity = city.api; city.api.setAnimate(state.cityMove); city.api.setShadows(state.cityShadows);
      if (state.on.city) city.api.enable();
      if (/Loading the 3D city/.test($('#statusMsg').textContent)) setStatus('');
      return city.api;
    }).catch(e => {
      console.warn('3D city', e); city.loading = null; setStatus('');
      toast('The detailed 3D city could not load. Simple 3D buildings are shown instead.');
    });
    return city.loading;
  },
  on() { if (city.api) city.api.enable(); else if (map.getZoom() >= 12.5) city.load(); },
  off() { if (city.api) city.api.disable(); city.syncLayers(false); },
  // the plain block buildings step aside where the detailed city is drawn
  syncLayers(active) {
    const l = map.getLayer('building-3d'); if (!l) return;
    if (city.bMin == null) city.bMin = l.minzoom || 0;
    map.setLayerZoomRange('building-3d', city.bMin, active ? 14 : 24);
  }
};
function buildingCard(b) {
  const box = $('#bldCard'); box.hidden = false; box.style.setProperty('--mc', '#ffd23f');
  const floors = Math.max(1, Math.round((b.height - b.minHeight) / 3.2)), dist = me ? hav([me.lng, me.lat], [b.lng, b.lat]) : null;
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  $('#placeName').textContent = 'Building';
  box.innerHTML = `<h4>About ${U.h(b.height)} tall</h4><div class="tags"><span>${b.estimated ? 'Height estimated' : 'Height from OpenStreetMap'}</span><span>${b.pitched ? 'Pitched roof' : 'Flat roof'}</span></div><dl>
    ${row('Floors', `about ${floors}`)}${b.minHeight > 0 ? row('Starts at', `${U.h(b.minHeight)} above the ground`) : ''}
    ${row('Footprint', metric ? `${Math.round(b.area).toLocaleString()} m²` : `${Math.round(b.area * 10.764).toLocaleString()} sq ft`)}
    ${row('Ground level', `${U.h(b.ground)} above sea level`)}${dist != null ? row('From you', U.d(dist)) : ''}</dl>
    ${b.estimated ? '<p class="fine">No height is recorded for this building in OpenStreetMap, so it is estimated from its size. Anyone can add it at openstreetmap.org.</p>' : ''}`;
}

/* ---------- flight mode: fly freely over the land and the 3D city ---------- */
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
    if (city.api) city.api.setFlight(true);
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
    if (city.api) city.api.setFlight(false);
    document.body.classList.remove('flying'); $('#flightHud').hidden = true; $('#camFly').setAttribute('aria-pressed', 'false');
    const s = flight.saved; s.handlers.forEach(k => map[k].enable()); if (map.setCenterClampedToGround) map.setCenterClampedToGround(true);
    // back to a normal tilted view of what is ahead, then restore the usual tilt limit
    const tr = map.transform, cl = tr.getCameraLngLat(), alt = camAlt(), p = Math.min(70, flight.pitch);
    try { map.jumpTo(map.calculateCameraOptionsFromCameraLngLatAltRotation(cl, alt, flight.bearing, p, 0)); } catch (e) { map.jumpTo({ pitch: p }); }
    map.setMaxPitch(s.maxPitch); groundFixedAt = ''; groundCheck();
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
      $('#fhAlt').textContent = `${U.h(P.alt - g2)} above ground · ${U.h(P.alt)} above sea`;
      $('#fhSpd').textContent = moving ? U.w(v * 3.6 * Math.min(1, Math.abs(fwd) + Math.abs(side))) : 'Hovering';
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
    const labels = b.map((v, i) => i === 0 ? `under ${n(v)}` : i === b.length - 1 ? `over ${n(b[i - 1])}` : `${n(b[i - 1])}–${n(v)}`);
    return { t: `Wind speed (${u})`, h: kChips(WIND_COL.map((x, i) => [x[1], labels[i]]), 'lines'), n: map.getZoom() > WIND_MAXZ ? 'Zoom out to see the moving streaks.' : 'Streaks pause while the map moves.' };
  },
  wxmap: () => {
    const v = WXV[state.wxVar], st = v.stops, mid = st[Math.floor(st.length / 2)][0];
    const when = wxData.times.length && wxData.idx() !== wxData.nowIdx() ? ' · ' + $('#wxTime').textContent : '';
    return { t: `Weather map: ${v.name}${when}`, h: kBar(st.map(x => x[1]), [v.fmt(st[0][0]), v.fmt(mid), v.fmt(st[st.length - 1][0])]) };
  },
  radar: () => ({ t: 'Rain radar', h: kBar(['#9fe3ff', '#34a5ff', '#0a52d6', '#ffe24a', '#ff8a1f', '#e8261d', '#c41fc4'], ['Light', 'Heavy', 'Storm, hail']),
    n: 'Each radar dot is about 1 km wide, so it looks soft up close. It fades as you zoom in.' }),
  traffic: () => ({ t: 'Live traffic', h: kChips([['#36b84a', 'Flowing'], ['#f5a623', 'Slow'], ['#e8452c', 'Very slow'], ['#8b0d0d', 'Stopped or closed']], 'lines') }),
  daynight: () => ({ t: 'Day & night', h: kChips([[night(0), 'Daylight'], [night(0.2), 'Twilight'], [night(0.37), 'Deep twilight'], [night(0.5), 'Night']]), n: 'Shown when zoomed out; it fades as you zoom in.' }),
  geo: () => ({ t: 'Live satellite clouds', h: kBar(IR_COLS, [U.t(-92) + ' cold, high tops', U.t(57) + ' warm ground']),
    n: 'Americas: true colour by day, lights at night. Asia-Pacific: infrared, where coloured clouds are the coldest and highest storm tops.' }),
  terrain: () => { const ex = map.terrain ? map.terrain.exaggeration : terrainExag();
    return { t: '3D terrain', h: kNote(ex > 1.01 ? `Heights are raised ×${ex.toFixed(1)} at this distance so hills stay readable. Zoom in past level 12 for true scale.` : 'Heights are at true scale.') }; },
  contours: () => {
    const z = Math.floor(map.getZoom()), s = CONTOUR_STEPS[Math.min(15, Math.max(7, z))], u = metric ? 'm' : 'ft';
    return { t: 'Contour lines', h: z < 7 ? kNote('Zoom in closer to see them.') : kChips([['rgba(255,236,190,.9)', `every ${s[0].toLocaleString()} ${u}`, 'height:1.5px'], ['rgba(255,236,190,.9)', `thick: every ${s[1].toLocaleString()} ${u}`, 'height:3px']], 'lines') };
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
  city: () => ({ t: 'Living 3D city', h: kChips([['#e3d6b8', 'Buildings: real shapes and heights from OpenStreetMap, estimated where none is recorded'], ['#4f7a3a', 'Trees: woods, parks and streets on the map'], ['#2456a6', 'Cars, buses, trucks, trains, trams and boats: simulated, not live positions'], ['#2b6cb0', 'Cranes, containers and ships: drawn where the map shows a quay beside industry']], 'wide'),
    n: 'Light, shadows and lit windows follow the real sun right now. Tap a building for its height, or press the plane button to fly.' }),
  m3d: () => ({ t: 'Mine features (OpenStreetMap)', h: kChips(Object.entries(M3D).filter(([k]) => m3dInfo.kinds.includes(k)).map(([, [l, c]]) => [c, l])) + '<button type="button" class="chip kclear" data-kclear>Hide mine features</button>' })
};
const mapKey = {
  open: LS.get('keyOpen', !isMobile()), html: '',
  render() {
    const box = $('#mapKey'); if (!box || !map) return;
    const items = DEFS.filter(d => state.on[d.id] && KEYS[d.id] && (d.id !== 'city' || (city.api && city.api.active))).map(d => KEYS[d.id]());
    if (m3dInfo.kinds.length) items.push(KEYS.m3d());
    box.hidden = !items.length; if (!items.length) { mapKey.html = ''; return; }
    const html = items.map(k => `<div class="ke"><b>${esc(k.t)}</b>${k.h}${k.n ? kNote(k.n) : ''}</div>`).join('');
    $('#mapKeyN').textContent = items.length;
    if (html !== mapKey.html) { mapKey.html = html; $('#mapKeyBody').innerHTML = html; }
    mapKey.setOpen(mapKey.open, true);
  },
  setOpen(v, quiet) {
    mapKey.open = !!v; if (!quiet) LS.set('keyOpen', mapKey.open);
    $('#mapKey').classList.toggle('open', mapKey.open); $('#mapKeyHead').setAttribute('aria-expanded', String(mapKey.open));
    if (mapKey.open && isMobile() && !quiet && !$('#camPad').hidden) camera.pad(false);
  },
  bind() {
    $('#mapKeyHead').addEventListener('click', () => mapKey.setOpen(!mapKey.open));
    $('#mapKeyBody').addEventListener('click', e => { if (e.target.closest('[data-kclear]')) { map.getSource('m3d').setData({ type: 'FeatureCollection', features: [] }); m3dInfo.kinds = []; mapKey.render(); } });
    map.on('zoomend', mapKey.render);
  }
};

/* ---------- map interaction ---------- */
function bindMap() {
  map.on('movestart', e => { if (e.originalEvent) cine.token++; });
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
    const b = city.api && city.api.active ? city.api.pick(e.point) : null;
    if (b) { openPlace({ lng: b.lng, lat: b.lat }, { building: b }); return; }
    openPlace(e.lngLat);
  });
  ['mines-cl', 'mines-pt', 'volc', 'route-alt'].forEach(id => { map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, () => { map.getCanvas().style.cursor = measure.on ? 'crosshair' : ''; }); });
}

/* ---------- UI wiring ---------- */
function unitsLabel() { $('#unitsLbl').textContent = metric ? '°C · km' : '°F · mi'; }
function bindUI() {
  attachAC($('#q'), $('#results'), it => { $('#q').value = it.title; $('#clearQ').hidden = false; openPlace({ lng: it.lng, lat: it.lat }, { title: it.title, address: it.address, kind: it.kind }); goTo(it); });
  $('#q').addEventListener('input', () => { $('#clearQ').hidden = !$('#q').value; });
  $('#clearQ').addEventListener('click', () => { $('#q').value = ''; $('#clearQ').hidden = true; $('#q').focus(); });
  $('#searchForm').addEventListener('submit', e => e.preventDefault());
  attachAC($('#from'), $('#wpResults'), it => setWp('from', { lng: it.lng, lat: it.lat, label: it.title }));
  attachAC($('#to'), $('#wpResults'), it => setWp('to', { lng: it.lng, lat: it.lat, label: it.title }));
  $('#fromMe').addEventListener('click', async () => {
    $('#from').value = 'Finding your location…';
    try { setWp('from', await myLocation()); } catch (e) { $('#from').value = ''; toast('Location is off or not allowed. Turn on location for this site in your browser settings.'); }
  });
  $('#swap').addEventListener('click', () => { const a = rt.from, b = rt.to; rt.from = b; rt.to = a; $('#from').value = b ? b.label : ''; $('#to').value = a ? a.label : ''; if (b) wpMarker('from', [b.lng, b.lat]); if (a) wpMarker('to', [a.lng, a.lat]); computeRoute(); });
  $$('[data-mode]').forEach(b => b.addEventListener('click', () => { rt.mode = b.dataset.mode; $$('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); computeRoute(true); }));
  $('#navStart').addEventListener('click', () => nav.start()); $('#navStop').addEventListener('click', () => nav.stop());
  $('#routeClear').addEventListener('click', clearRoute);
  $('#routeBtn').addEventListener('click', () => { if ($('#route').hidden) { openPanel('route'); if (!rt.from) myLocation().then(p => { if (!rt.from) setWp('from', p); }).catch(() => {}); } else closePanel('route'); });
  $('#goHere').addEventListener('click', async () => {
    openPanel('route'); setWp('to', { lng: place.lng, lat: place.lat, label: place.title || fmtLL(place.lng, place.lat) });
    if (!rt.from) { try { setWp('from', await myLocation()); } catch (e) { $('#from').focus(); } }
  });
  $('#fromHere').addEventListener('click', () => { openPanel('route'); setWp('from', { lng: place.lng, lat: place.lat, label: place.title || fmtLL(place.lng, place.lat) }); $('#to').focus(); });
  $('#copyCoords').addEventListener('click', async () => { try { await navigator.clipboard.writeText(fmtLL(place.lng, place.lat)); toast('Coordinates copied: ' + fmtLL(place.lng, place.lat)); } catch (e) { toast(fmtLL(place.lng, place.lat)); } });
  $('#flyTerrain').addEventListener('click', () => view3D([place.lng, place.lat]));
  $('#fullFc').addEventListener('click', openForecast);
  $$('[data-fct]').forEach(b => b.addEventListener('click', () => { fcTab = b.dataset.fct; renderForecast(); }));
  $('#layersBtn').addEventListener('click', () => $('#layers').hidden ? openPanel('layers') : closePanel('layers'));
  $('#timeBtn').addEventListener('click', () => $('#time').hidden ? timeTravel.open() : closePanel('time'));
  $$('[data-tsrc]').forEach(b => b.addEventListener('click', () => timeTravel.setSrc(b.dataset.tsrc)));
  $('#timeSlider').addEventListener('input', debounce(timeTravel.show, 120));
  $('#timeFade').addEventListener('input', () => { if (map.getLayer('b-hist')) map.setPaintProperty('b-hist', 'raster-opacity', 1 - +$('#timeFade').value / 100); });
  $('#measureBtn').addEventListener('click', () => measure.on ? closePanel('measure') : measure.start());
  $('#measureUndo').addEventListener('click', () => { measure.pts.pop(); measure.draw(); });
  $('#measureClear').addEventListener('click', () => { measure.pts = []; measure.draw(); });
  $$('[data-close]').forEach(b => b.addEventListener('click', () => closePanel(b.dataset.close)));
  $$('[data-grab]').forEach(g => g.addEventListener('click', () => document.getElementById(g.dataset.grab).classList.toggle('peek')));
  $('#unitsBtn').addEventListener('click', () => {
    metric = !metric; LS.set('metric', metric); unitsLabel(); if (scale) scale.setUnit(metric ? 'metric' : 'imperial');
    if (lastWx && !$('#info').hidden) renderWeather(lastWx); if (!$('#fc').hidden) renderForecast();
    wxData.emit(); if (rt.routes.length) drawRoutes(); measure.draw(); mapKey.render();
    if (map.getSource('contours')) { map.getSource('contours').setTiles([contourUrl()]); map.setLayoutProperty('contour-labels', 'text-field', ['concat', ['number-format', ['get', 'ele'], {}], metric ? ' m' : ' ft']); }
  });
  $('#cityMove').checked = state.cityMove; $('#cityShadow').checked = state.cityShadows;
  $('#cityMove').addEventListener('change', e => { state.cityMove = e.target.checked; LS.set('cityMove', state.cityMove); if (city.api) city.api.setAnimate(state.cityMove); });
  $('#cityShadow').addEventListener('change', e => { state.cityShadows = e.target.checked; LS.set('cityShadows', state.cityShadows); if (city.api) city.api.setShadows(state.cityShadows); });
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
  const tick = () => { const n = new Date(); $('#clock').textContent = n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' local · ' + String(n.getUTCHours()).padStart(2, '0') + ':' + String(n.getUTCMinutes()).padStart(2, '0') + ' UTC'; };
  tick(); setInterval(tick, 30000);
}

renderToggles(); renderStatusChips(); unitsLabel();
bindUI();
init().catch(e => { console.error(e); $('#bootMsg').textContent = 'The map could not start. Check your connection and reload.'; });
}
