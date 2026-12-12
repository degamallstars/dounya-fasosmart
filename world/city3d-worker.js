/* Dounya Explorer, living 3D city: background worker.
   Reads one OpenFreeMap vector tile (zoom 14) and the matching elevation tile, then builds
   buildings with roofs and window data, bridge decks, trees, and the road, rail and water paths
   that the traffic simulation drives on. It also lays out ports (quays, cranes, container yards,
   ships) and airport aprons (parked aircraft). Everything is in metres, east = +x, north = +y,
   measured from the tile's north-west corner. */
'use strict';
try { importScripts('https://unpkg.com/earcut@2.2.4/dist/earcut.min.js'); } catch (e) { importScripts('https://cdn.jsdelivr.net/npm/earcut@2.2.4/dist/earcut.min.js'); }

const EXT = 4096, CS = 3;
const td = new TextDecoder();
const C_EARTH = 40075016.686;

/* ---------- vector tile reader (Mapbox Vector Tile 2.1) ---------- */
function readTile(buf, want) {
  const b = new Uint8Array(buf), dv = new DataView(buf);
  let p = 0;
  const vi = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; };
  const skip = w => { if (w === 0) vi(); else if (w === 1) p += 8; else if (w === 2) { const l = vi(); p += l; } else if (w === 5) p += 4; else throw new Error('bad wire type'); };
  const layers = [];
  while (p < b.length) {
    const tag = vi(), f = tag >> 3, w = tag & 7;
    if (f !== 3 || w !== 2) { skip(w); continue; }
    const end = vi() + p, L = { name: '', extent: 4096, keys: [], vals: [], feats: [] };
    while (p < end) {
      const t2 = vi(), f2 = t2 >> 3, w2 = t2 & 7;
      if (f2 === 1 && w2 === 2) { const l = vi(); L.name = td.decode(b.subarray(p, p + l)); p += l; }
      else if (f2 === 2 && w2 === 2) { const l = vi(); L.feats.push(p, p + l); p += l; }
      else if (f2 === 3 && w2 === 2) { const l = vi(); L.keys.push(td.decode(b.subarray(p, p + l))); p += l; }
      else if (f2 === 4 && w2 === 2) {
        const e = vi() + p; let v = null;
        while (p < e) {
          const t3 = vi(), f3 = t3 >> 3, w3 = t3 & 7;
          if (f3 === 1 && w3 === 2) { const l3 = vi(); v = td.decode(b.subarray(p, p + l3)); p += l3; }
          else if (f3 === 2 && w3 === 5) { v = dv.getFloat32(p, true); p += 4; }
          else if (f3 === 3 && w3 === 1) { v = dv.getFloat64(p, true); p += 8; }
          else if ((f3 === 4 || f3 === 5) && w3 === 0) v = vi();
          else if (f3 === 6 && w3 === 0) { const n = vi(); v = n % 2 ? -(n + 1) / 2 : n / 2; }
          else if (f3 === 7 && w3 === 0) v = !!vi();
          else skip(w3);
        }
        L.vals.push(v);
      }
      else if (f2 === 5 && w2 === 0) L.extent = vi();
      else skip(w2);
    }
    if (want.includes(L.name)) layers.push(L);
  }
  const out = {};
  for (const L of layers) {
    const sc = EXT / L.extent, arr = [];
    for (let i = 0; i < L.feats.length; i += 2) {
      p = L.feats[i]; const e = L.feats[i + 1]; let type = 0, gs = 0, ge = 0; const props = {};
      while (p < e) {
        const t = vi(), f = t >> 3, w = t & 7;
        if (f === 2 && w === 2) { const te = vi() + p; while (p < te) { const k = vi(), v = vi(); props[L.keys[k]] = L.vals[v]; } }
        else if (f === 3 && w === 0) type = vi();
        else if (f === 4 && w === 2) { const l = vi(); gs = p; ge = p + l; p += l; }
        else skip(w);
      }
      const rings = []; let cur = null, x = 0, y = 0; p = gs;
      while (p < ge) {
        const ci = vi(), cmd = ci & 7; let n = ci >> 3;
        if (cmd === 1 || cmd === 2) {
          while (n--) { const dx = vi(), dy = vi(); x += (dx >>> 1) ^ -(dx & 1); y += (dy >>> 1) ^ -(dy & 1); if (cmd === 1 || !cur) { cur = []; rings.push(cur); } cur.push(x * sc, y * sc); }
        }
      }
      arr.push({ type, props, rings });
    }
    out[L.name] = arr;
  }
  return out;
}

/* ---------- geometry helpers (tile pixels unless noted) ---------- */
function ringArea(r) { let a = 0; for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n; a += r[i] * r[j + 1] - r[j] * r[i + 1]; } return a / 2; }
function polygons(rings) { // MVT: outer rings have positive area (y down), holes negative
  const out = []; let cur = null;
  for (const r of rings) { if (r.length < 6) continue; const a = ringArea(r); if (a === 0) continue; if (a > 0) { cur = [r]; out.push(cur); } else if (cur) cur.push(r); }
  return out;
}
function clipRing(r, lo, hi) {
  let pts = r;
  for (let k = 0; k < 4; k++) {
    const axis = k & 1, keepLow = k >= 2, lim = keepLow ? hi : lo, out = [], n = pts.length;
    if (!n) return out;
    const inside = (x, y) => { const v = axis ? y : x; return keepLow ? v <= lim : v >= lim; };
    for (let i = 0; i < n; i += 2) {
      const x1 = pts[i], y1 = pts[i + 1], j = (i + 2) % n, x2 = pts[j], y2 = pts[j + 1];
      const in1 = inside(x1, y1), in2 = inside(x2, y2);
      if (in1) out.push(x1, y1);
      if (in1 !== in2) { const v1 = axis ? y1 : x1, v2 = axis ? y2 : x2, t = (lim - v1) / (v2 - v1); out.push(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t); }
    }
    pts = out;
  }
  return pts;
}
function clipLine(l, lo, hi) { // returns pieces of a polyline inside the box
  const pieces = []; let cur = null;
  const ins = (x, y) => x >= lo && x <= hi && y >= lo && y <= hi;
  for (let i = 0; i + 3 < l.length; i += 2) {
    let x1 = l[i], y1 = l[i + 1], x2 = l[i + 2], y2 = l[i + 3];
    // Liang-Barsky
    let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
    const P = [-dx, dx, -dy, dy], Q = [x1 - lo, hi - x1, y1 - lo, hi - y1]; let ok = true;
    for (let k = 0; k < 4; k++) { if (P[k] === 0) { if (Q[k] < 0) { ok = false; break; } } else { const t = Q[k] / P[k]; if (P[k] < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; } } }
    if (!ok) { cur = null; continue; }
    const ax = x1 + dx * t0, ay = y1 + dy * t0, bx = x1 + dx * t1, by = y1 + dy * t1;
    if (!cur || t0 > 0) { cur = [ax, ay]; pieces.push(cur); }
    cur.push(bx, by);
    if (t1 < 1) cur = null;
  }
  return pieces.filter(p => p.length >= 4);
}
function hash2(a, b) { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (arr, r) => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
function hexLin(h) { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }

/* ---------- regional looks ---------- */
function region(lat, lng) {
  if (lng > 95 && lng < 150 && lat > 18 && lat < 50) return 'ea';
  if (lng > -170 && lng < -50 && lat > 23) return 'na';
  if (lat > 42.3 && lat < 50.2 && lng > -4.8 && lng < 7.6) return 'weu'; // France, Belgium: pale stone and slate
  if (lat > 44 && lng > -25 && lng < 45) return 'eun';
  if (lat > 30 && lat <= 44 && lng > -25 && lng < 60) return 'med';
  if (lat > 10 && lat <= 30 && lng > -20 && lng < 60) return 'arid';
  if (lat < -10 && lng > 110) return 'na';
  if (Math.abs(lat) < 23.5) return 'trop';
  return 'med';
}
const WALLS = {
  eun: ['#d8cfc0', '#e6dfd2', '#c9b8a0', '#a8664c', '#9c5a43', '#e3d6b8', '#bfc3c4', '#efe9dc', '#c4a582'],
  weu: ['#e8dcc4', '#efe6d4', '#dccdb0', '#f3ecdf', '#d9c9a8', '#e4d7bf', '#cbbfa8', '#b98a6a'],
  med: ['#eadcc2', '#f1e7d3', '#e0c79a', '#d9b38a', '#f4efe6', '#cdb79c', '#e8d2b0'],
  na: ['#e9e4da', '#d6d0c4', '#b9a48c', '#9b5b45', '#f2efe9', '#c7c2b8', '#a7a29a'],
  arid: ['#d9b48a', '#e3c9a3', '#c99a6b', '#efe3cf', '#b97e55', '#e8d8bd', '#f2ede3', '#d4a77c'],
  trop: ['#f0ece3', '#e6d8b8', '#f3e2c7', '#d7e3e8', '#ecd9c6', '#c9d6c2', '#f2e6d9'],
  ea: ['#e8e6e1', '#d5d3cf', '#c9c3b8', '#f0eee9', '#b9b6b0', '#dcd8cf']
};
const PITCH = {
  eun: { p: 0.85, deg: 40, cols: ['#5a3a30', '#4a4d52', '#6b3b2e', '#3d3f44', '#7a4535'] },
  weu: { p: 0.8, deg: 38, cols: ['#4a4f56', '#5a5f66', '#3f444b', '#8a5a45', '#6d7178'] },
  med: { p: 0.6, deg: 24, cols: ['#b5583a', '#c0643f', '#a94f35', '#cc7550', '#9e4a33'] },
  na: { p: 0.85, deg: 30, cols: ['#4f4f52', '#6b625b', '#3e3e40', '#7a6e64', '#5b5550'] },
  arid: { p: 0.35, deg: 12, cols: ['#9aa1a6', '#8c5a3c', '#a4a9ab', '#7d8a91', '#b2866a'] },
  trop: { p: 0.6, deg: 18, cols: ['#9aa1a6', '#7d8a91', '#8c5a3c', '#a4a9ab', '#b5583a', '#6d7880'] },
  ea: { p: 0.5, deg: 28, cols: ['#4b5560', '#5f6b78', '#3b4652', '#7d8790'] }
};
const FLAT_ROOF = ['#8d8f91', '#a3a19c', '#6f7275', '#b4b0a8', '#7d7a75', '#9a958c'];
const GLASS = ['#6f8aa3', '#5a7189', '#8aa0b3', '#4e6478', '#9cb0c0', '#71858f'];
const INDUS = ['#c8c8c4', '#b8bcc0', '#d6d3cb', '#9fa7ad', '#c9c1b2'];
// window spacing per wall type: [floor height, column width]
const WIN = { 1: [3.0, 3.2], 2: [3.7, 1.6], 3: [3.6, 2.8], 4: [6.0, 6.0], 5: [2.9, 3.4] };

/* ---------- elevation (Terrarium tiles, same source as the map's 3D terrain) ---------- */
async function loadDem(url) {
  try {
    if (typeof OffscreenCanvas === 'undefined') return null;
    const r = await fetch(url); if (!r.ok) return null;
    const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0); const d = g.getImageData(0, 0, bmp.width, bmp.height).data, n = bmp.width, e = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) e[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
    return { n, e };
  } catch (err) { return null; }
}

/* ---------- main job ---------- */
self.onmessage = async ev => {
  const m = ev.data;
  try {
    const [buf, dem] = await Promise.all([fetch(m.url).then(r => { if (!r.ok) throw new Error('tile ' + r.status); return r.arrayBuffer(); }), loadDem(m.demUrl)]);
    const res = build(m, readTile(buf, ['building', 'transportation', 'landcover', 'landuse', 'water', 'aeroway', 'park']), dem);
    self.postMessage({ id: m.id, ok: true, res }, res.transfer);
  } catch (e) { self.postMessage({ id: m.id, ok: false, err: String(e && e.message || e) }); }
};

function build(m, T, dem) {
  const { z, x, y } = m, n2 = 2 ** z;
  const latC = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / n2))) * 180 / Math.PI, lngC = (x + 0.5) / n2 * 360 - 180;
  const tileM = C_EARTH * Math.cos(latC * Math.PI / 180) / n2, mu = tileM / EXT;
  const reg = region(latC, lngC), absLat = Math.abs(latC), q = m.quality || 1;
  const R = rng((x * 73856093) ^ (y * 19349663));
  const X = px => px * mu, Y = py => -py * mu;
  // ground height (metres above sea level) at a point in metres
  const ground = (mx, my) => {
    if (!dem) return 0;
    const n = dem.n, fx = Math.min(n - 1, Math.max(0, mx / tileM * n - 0.5)), fy = Math.min(n - 1, Math.max(0, -my / tileM * n - 0.5));
    const ix = Math.min(n - 2, Math.floor(fx)), iy = Math.min(n - 2, Math.floor(fy)), tx = fx - ix, ty = fy - iy, e = dem.e;
    const a = e[iy * n + ix], b = e[iy * n + ix + 1], c = e[(iy + 1) * n + ix], d = e[(iy + 1) * n + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };

  /* --- occupancy grid, 3 m cells --- */
  const G = Math.ceil(tileM / CS), mask = new Uint8Array(G * G);
  const B_BLD = 1, B_ROAD = 2, B_WATER = 4, B_IND = 8, B_APRON = 16, B_WOOD = 32, B_PARK = 64, B_RES = 128;
  const fillPoly = (rings, bit) => { // rings in metres; even-odd scanline fill
    let minY = Infinity, maxY = -Infinity;
    for (const r of rings) for (let i = 1; i < r.length; i += 2) { const v = -r[i]; if (v < minY) minY = v; if (v > maxY) maxY = v; }
    const r0 = Math.max(0, Math.floor(minY / CS)), r1 = Math.min(G - 1, Math.floor(maxY / CS)), xs = [];
    for (let row = r0; row <= r1; row++) {
      const cy = -(row + 0.5) * CS; xs.length = 0;
      for (const r of rings) for (let i = 0, n = r.length; i < n; i += 2) {
        const j = (i + 2) % n, y1 = r[i + 1], y2 = r[j + 1];
        if ((y1 > cy) !== (y2 > cy)) xs.push(r[i] + (cy - y1) / (y2 - y1) * (r[j] - r[i]));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil(xs[k] / CS - 0.5)), c1 = Math.min(G - 1, Math.floor(xs[k + 1] / CS - 0.5));
        for (let c = c0; c <= c1; c++) mask[row * G + c] |= bit;
      }
    }
  };
  const stampLine = (l, w, bit) => { // l in metres [x,y,...]
    const h = w / 2;
    for (let i = 0; i + 3 < l.length; i += 2) {
      const x1 = l[i], y1 = -l[i + 1], x2 = l[i + 2], y2 = -l[i + 3], len = Math.hypot(x2 - x1, y2 - y1), steps = Math.max(1, Math.ceil(len / (CS * 0.7)));
      for (let s = 0; s <= steps; s++) {
        const px = x1 + (x2 - x1) * s / steps, py = y1 + (y2 - y1) * s / steps;
        const c0 = Math.max(0, Math.floor((px - h) / CS)), c1 = Math.min(G - 1, Math.floor((px + h) / CS)), r0 = Math.max(0, Math.floor((py - h) / CS)), r1 = Math.min(G - 1, Math.floor((py + h) / CS));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) mask[r * G + c] |= bit;
      }
    }
  };
  const at = (mx, my) => { const c = Math.floor(mx / CS), r = Math.floor(-my / CS); return c < 0 || r < 0 || c >= G || r >= G ? 0 : mask[r * G + c]; };
  const toM = r => { const o = new Array(r.length); for (let i = 0; i < r.length; i += 2) { o[i] = X(r[i]); o[i + 1] = Y(r[i + 1]); } return o; };

  /* --- land use, water, aprons into the grid --- */
  for (const f of T.water || []) { if (f.props.class === 'swimming_pool') continue; for (const poly of polygons(f.rings)) fillPoly(poly.map(r => toM(clipRing(r, 0, EXT))).filter(r => r.length >= 6), B_WATER); }
  for (const f of T.landuse || []) {
    const c = f.props.class, bit = c === 'industrial' ? B_IND : c === 'residential' ? B_RES : 0; if (!bit) continue;
    for (const poly of polygons(f.rings)) fillPoly(poly.map(r => toM(clipRing(r, 0, EXT))).filter(r => r.length >= 6), bit);
  }
  for (const f of T.landcover || []) {
    const c = f.props.class, s = f.props.subclass;
    const bit = c === 'wood' ? B_WOOD : (c === 'grass' && /park|garden|village_green|recreation_ground|cemetery/.test(s || '')) ? B_PARK : 0; if (!bit) continue;
    for (const poly of polygons(f.rings)) fillPoly(poly.map(r => toM(clipRing(r, 0, EXT))).filter(r => r.length >= 6), bit);
  }
  for (const f of T.park || []) for (const poly of polygons(f.rings)) fillPoly(poly.map(r => toM(clipRing(r, 0, EXT))).filter(r => r.length >= 6), B_PARK);
  for (const f of T.aeroway || []) { if (f.props.class !== 'apron' || f.type !== 3) continue; for (const poly of polygons(f.rings)) fillPoly(poly.map(r => toM(clipRing(r, 0, EXT))).filter(r => r.length >= 6), B_APRON); }

  /* --- roads, rails, ferries --- */
  const ROADC = { motorway: 1, trunk: 2, primary: 3, secondary: 4, tertiary: 5, minor: 6, service: 7, busway: 3 };
  const ROADW = [0, 24, 18, 14, 12, 10, 8, 6], RAILW = 8;
  const lines = { road: [], rail: [], ferry: [] }, bridges = [];
  const densify = (l, maxLen) => { const o = [l[0], l[1]]; for (let i = 2; i < l.length; i += 2) { const x0 = o[o.length - 2], y0 = o[o.length - 1], x1 = l[i], y1 = l[i + 1], d = Math.hypot(x1 - x0, y1 - y0), k = Math.ceil(d / maxLen); for (let s = 1; s <= k; s++) o.push(x0 + (x1 - x0) * s / k, y0 + (y1 - y0) * s / k); } return o; };
  const withGround = (l, bridge) => { // [x,y,...] -> Float32 [x,y,g,...]; bridges run straight between their ends
    const n = l.length / 2, o = new Float32Array(n * 3);
    let tot = 0; const cum = [0]; for (let i = 1; i < n; i++) { tot += Math.hypot(l[i * 2] - l[i * 2 - 2], l[i * 2 + 1] - l[i * 2 - 1]); cum.push(tot); }
    let ga = ground(l[0], l[1]), gb = ground(l[l.length - 2], l[l.length - 1]);
    const edge = (px, py) => px < 1 || py > -1 || px > tileM - 1 || py < -tileM + 1;
    if (bridge) { if (edge(l[0], l[1])) ga = gb; else if (edge(l[l.length - 2], l[l.length - 1])) gb = ga; }
    for (let i = 0; i < n; i++) { o[i * 3] = l[i * 2]; o[i * 3 + 1] = l[i * 2 + 1]; o[i * 3 + 2] = bridge ? ga + (gb - ga) * (tot ? cum[i] / tot : 0) : ground(l[i * 2], l[i * 2 + 1]); }
    return o;
  };
  for (const f of T.transportation || []) {
    if (f.type !== 2) continue;
    const p = f.props, cls = p.class, br = p.brunnel;
    if (br === 'tunnel') continue;
    let kind = null, code = 0;
    if (ROADC[cls]) { if (cls === 'service' && p.service && p.service !== 'alley') continue; kind = 'road'; code = ROADC[cls]; }
    else if ((cls === 'rail' || cls === 'transit') && /^(rail|light_rail|tram|narrow_gauge|subway|monorail)$/.test(p.subclass || '') && !p.service) { kind = 'rail'; code = p.subclass === 'tram' ? 2 : p.subclass === 'rail' ? 1 : 3; }
    else if (cls === 'ferry') { kind = 'ferry'; code = 1; }
    else if (cls === 'path' && br === 'bridge') { kind = 'foot'; }
    else continue;
    for (const ring of f.rings) for (const piece of clipLine(ring, 0, EXT)) {
      const l = densify(toM(piece), kind === 'ferry' ? 60 : 20);
      const bridge = br === 'bridge';
      const pts = withGround(l, bridge);
      if (kind !== 'foot' && kind !== 'ferry') stampLine(l, kind === 'rail' ? RAILW : ROADW[code], B_ROAD);
      if (bridge) bridges.push({ pts, w: kind === 'rail' ? RAILW : kind === 'foot' ? 3.5 : ROADW[code] });
      if (kind === 'foot') continue;
      lines[kind].push({ c: code, o: p.oneway === 1 ? 1 : p.oneway === -1 ? -1 : 0, b: bridge ? 1 : 0, pts });
    }
  }

  /* --- buildings --- */
  const P = [], CO = [], UVG = [], WI = [], IDX = [], picks = [];
  let nv = 0;
  const vert = (x, y, zr, col, u, v, span, g, type, seed) => { P.push(x, y, zr); CO.push(col[0], col[1], col[2]); UVG.push(u, v, span, g); WI.push(type, seed); return nv++; };
  const quad = (a, b, c, d) => { IDX.push(a, b, c, a, c, d); }; // counter-clockwise seen from the front
  const tri = (a, b, c) => IDX.push(a, b, c);
  const pitchCfg = PITCH[reg], walls = WALLS[reg];
  const hullOf = pts => {
    const P2 = []; for (let i = 0; i < pts.length; i += 2) P2.push([pts[i], pts[i + 1]]);
    P2.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of P2) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = P2.length - 1; i >= 0; i--) { const p = P2[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  };
  const obb = pts => {
    const h = hullOf(pts); let best = null;
    for (let i = 0; i < h.length; i++) {
      const a = h[i], b = h[(i + 1) % h.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const p of h) { const u = p[0] * ux + p[1] * uy, v = -p[0] * uy + p[1] * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const area = (u1 - u0) * (v1 - v0);
      if (!best || area < best.area) { const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; best = { area, ux, uy, cx: cu * ux - cv * uy, cy: cu * uy + cv * ux, hu: (u1 - u0) / 2, hv: (v1 - v0) / 2 }; }
    }
    if (best && best.hu < best.hv) { const t = best.hu; best.hu = best.hv; best.hv = t; const ux = best.ux; best.ux = -best.uy; best.uy = ux; }
    return best;
  };
  const triN = (ax, ay, az, bx, by, bz, cx, cy, cz) => [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)];
  let nb = 0;
  for (const f of T.building || []) if (!f.props.hide_3d) for (const poly of polygons(f.rings)) fillPoly(poly.map(r => toM(clipRing(r, 0, EXT))).filter(r => r.length >= 6), B_BLD);
  // a house joined to its neighbours (terraces, city blocks) keeps a flat roof
  const attached = r => { let hits = 0; const n = r.length / 2;
    for (let i = 0; i < n; i++) { const ax = r[i * 2], ay = r[i * 2 + 1], bx = r[((i + 1) % n) * 2], by = r[((i + 1) % n) * 2 + 1], L = Math.hypot(bx - ax, by - ay); if (L < 3) continue;
      const mx = (ax + bx) / 2 + (by - ay) / L * 2.2, my = (ay + by) / 2 - (bx - ax) / L * 2.2; if (at(mx, my) & B_BLD) hits++; }
    return hits > 0; };
  for (const f of T.building || []) {
    if (f.props.hide_3d) continue;
    const H0 = +f.props.render_height || 0, MH = +f.props.render_min_height || 0, colour = f.props.colour;
    for (const polyPx of polygons(f.rings)) {
      const clipped = polyPx.map(r => clipRing(r, 0, EXT));
      if (clipped[0].length < 6) continue;
      const wasClipped = clipped[0].length !== polyPx[0].length || clipped[0].some((v, i) => v !== polyPx[0][i]);
      let rings = clipped.filter(r => r.length >= 6).map(toM);
      // tidy: drop points closer than 0.25 m; outer ring counter-clockwise (area > 0) in metres, holes clockwise
      rings = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) { const k = o.length; if (k && Math.hypot(r[i] - o[k - 2], r[i + 1] - o[k - 1]) < 0.25) continue; o.push(r[i], r[i + 1]); } if (o.length > 4 && Math.hypot(o[0] - o[o.length - 2], o[1] - o[o.length - 1]) < 0.25) o.length -= 2; return o; }).filter(r => r.length >= 6);
      if (!rings.length) continue;
      const rev = r => { const o = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o; };
      rings = rings.map((r, i) => { const a = ringArea(r); return (i === 0) === (a > 0) ? r : rev(r); });
      const A = rings.reduce((s, r) => s + ringArea(r), 0);
      if (A < 4) continue;
      const outer = rings[0];
      let cx = 0, cy = 0; for (let i = 0; i < outer.length; i += 2) { cx += outer[i]; cy += outer[i + 1]; } cx /= outer.length / 2; cy /= outer.length / 2;
      const hs = hash2(Math.round((x * tileM + cx) * 10), Math.round((y * tileM - cy) * 10)), hs2 = hash2(Math.round(cx * 7), Math.round(cy * 13));
      const gC = ground(cx, cy); let gMin = gC; for (let i = 0; i < outer.length; i += 2) { const g = ground(outer[i], outer[i + 1]); if (g < gMin) gMin = g; }
      // height: OpenStreetMap height, or estimated from footprint when it is the 5 m default
      const est = (H0 <= 0 || Math.abs(H0 - 5) < 0.01) && MH === 0;
      let H = H0 > 0 ? H0 : 5;
      if (est) {
        const low = reg === 'arid' || reg === 'trop';
        H = A < 25 ? 2.8 : A < 200 ? (low ? 3.4 + hs * 1.4 + (hs2 > 0.85 ? 3 : 0) : 5.6 + hs * 2.4) : A < 1000 ? (low ? 4 + hs * 5 : 7 + hs * 5) : A < 4000 ? 8 + hs * 4 : 10 + hs * 4;
      }
      // look of the building
      const tall = H >= 28, glass = H >= 40 && hs2 < 0.6, indus = A > 2500 && H <= 16;
      let type = tall ? (glass ? 2 : 3) : indus ? 4 : A > 600 ? 3 : (A < 25 ? 0 : (H < 4.5 ? 5 : 1));
      let wall = colour && /^#[0-9a-f]{6}$/i.test(colour) && !/^#c4b9a7$/i.test(colour) ? colour : glass ? pick(GLASS, hs) : indus ? pick(INDUS, hs) : pick(walls, hs);
      const wc = hexLin(wall);
      const box = rings.length === 1 && !wasClipped && MH === 0 && A >= 30 && A <= 450 && H <= 14 ? obb(outer) : null;
      const pitched = box && A / box.area > 0.82 && hs2 < pitchCfg.p && box.hv > 2 && !(H0 > 10 && !est) && !attached(outer);
      let roofH = 0, eave = H;
      if (pitched) { roofH = Math.min(box.hv * Math.tan(pitchCfg.deg * Math.PI / 180), H * 0.55); if (est) { H += roofH * 0.6; } eave = Math.max(2.4, H - roofH); roofH = H - eave; }
      const roofCol = hexLin(pitched ? pick(pitchCfg.cols, hs2 * 7 % 1) : pick(FLAT_ROOF, hs2 * 5 % 1));
      const zb = MH > 0 ? MH : -(gC - gMin) - 1.5, seed = Math.floor(hs * 255);
      const i0 = IDX.length;
      // walls
      for (const r of rings) {
        const n = r.length / 2;
        for (let i = 0; i < n; i++) {
          const ax = r[i * 2], ay = r[i * 2 + 1], bx = r[((i + 1) % n) * 2], by = r[((i + 1) % n) * 2 + 1], L = Math.hypot(bx - ax, by - ay);
          if (L < 0.05) continue;
          const [, cw] = WIN[type] || [3, 3], cells = type ? Math.floor(L / cw) : 0, span = cells * cw, m0 = (L - span) / 2, wt = L < 2.2 ? 0 : type;
          const a = vert(ax, ay, zb, wc, -m0, zb, span, gC, wt, seed), b = vert(bx, by, zb, wc, L - m0, zb, span, gC, wt, seed);
          const c = vert(bx, by, eave, wc, L - m0, eave, span, gC, wt, seed), d = vert(ax, ay, eave, wc, -m0, eave, span, gC, wt, seed);
          quad(a, b, c, d);
        }
      }
      // underside of raised parts (bridges between towers, overhangs)
      const capFace = (zz, colr, up) => {
        const flat = [].concat(...rings), holes = []; let k = rings[0].length / 2; for (let i = 1; i < rings.length; i++) { holes.push(k); k += rings[i].length / 2; }
        const t = earcut(flat, holes.length ? holes : null, 2), base = nv;
        for (let i = 0; i < flat.length; i += 2) vert(flat[i], flat[i + 1], zz, colr, 0, 999, 0, gC, 0, 0);
        for (let i = 0; i < t.length; i += 3) {
          const a = t[i], b = t[i + 1], c = t[i + 2];
          const nz = (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[b * 2 + 1] - flat[a * 2 + 1]) * (flat[c * 2] - flat[a * 2]);
          if ((nz >= 0) === up) tri(base + a, base + b, base + c); else tri(base + a, base + c, base + b);
        }
      };
      if (MH > 0) capFace(MH, wc, false);
      if (!pitched) capFace(H, roofCol, true);
      else {
        const o = 0.35, { ux, uy, cx: ox, cy: oy, hu, hv } = box, vx = -uy, vy = ux, hip = hs2 * 13 % 1 < 0.4;
        const P2 = (su, sv, zz) => [ox + ux * su + vx * sv, oy + uy * su + vy * sv, zz];
        const a1 = hu + o, b1 = hv + o, r1 = hip ? Math.max(0, a1 - b1) : a1;
        const E1 = P2(a1, b1, eave), E2 = P2(a1, -b1, eave), E3 = P2(-a1, -b1, eave), E4 = P2(-a1, b1, eave), R1 = P2(r1, 0, H), R2 = P2(-r1, 0, H);
        const face = (pts, col, wt) => {
          const N = triN(...pts[0], ...pts[1], ...pts[2]);
          let up = N[2] > 1e-6 || (Math.abs(N[2]) <= 1e-6 && ((pts[0][0] - ox) * N[0] + (pts[0][1] - oy) * N[1]) > 0);
          const ids = pts.map(p => vert(p[0], p[1], p[2], col, 0, 999, 0, gC, wt, seed));
          if (!up) ids.reverse();
          if (ids.length === 3) tri(ids[0], ids[1], ids[2]); else { tri(ids[0], ids[1], ids[2]); tri(ids[0], ids[2], ids[3]); }
        };
        face([E4, E1, R1, R2], roofCol); face([E2, E3, R2, R1], roofCol);
        if (hip) { face([E1, E2, R1], roofCol); face([E3, E4, R2], roofCol); }
        else { // gable ends, in the wall colour
          face([P2(hu, hv, eave), P2(hu, -hv, eave), P2(hu, 0, H)], wc); face([P2(-hu, -hv, eave), P2(-hu, hv, eave), P2(-hu, 0, H)], wc);
          face([E1, E2, R1], roofCol); face([E3, E4, R2], roofCol); // thin overhang caps so the roof is closed from any side
        }
      }
      // picks: centre, height, info for the place card
      picks.push(cx, cy, gC, H, MH, est ? 1 : 0, A, pitched ? 1 : 0, i0, IDX.length - i0);
      nb++;
    }
  }

  /* --- bridge decks (drawn with the buildings, no windows) --- */
  const deck = hexLin('#8a8d90');
  for (const b of bridges) {
    const p = b.pts, n = p.length / 3, h = b.w / 2; if (n < 2) continue;
    let prev = null;
    for (let i = 0; i < n; i++) {
      const j0 = Math.max(0, i - 1), j1 = Math.min(n - 1, i + 1);
      let dx = p[j1 * 3] - p[j0 * 3], dy = p[j1 * 3 + 1] - p[j0 * 3 + 1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const nx = -dy * h, ny = dx * h, g = p[i * 3 + 2], px0 = p[i * 3], py0 = p[i * 3 + 1];
      const v = [vert(px0 + nx, py0 + ny, 0.15, deck, 0, 999, 0, g, 0, 0), vert(px0 - nx, py0 - ny, 0.15, deck, 0, 999, 0, g, 0, 0), vert(px0 + nx, py0 + ny, -1.3, deck, 0, 999, 0, g, 0, 0), vert(px0 - nx, py0 - ny, -1.3, deck, 0, 999, 0, g, 0, 0)];
      if (prev) { quad(prev[1], v[1], v[0], prev[0]); quad(prev[0], v[0], v[2], prev[2]); quad(prev[3], v[3], v[1], prev[1]); quad(prev[2], v[2], v[3], prev[3]); }
      prev = v;
    }
  }

  /* --- port: quays, container yards, cranes, ships --- */
  const berths = [], containers = [], cranes = [], ships = [], boats = [], lanes = [];
  const isW = (mx, my) => (at(mx, my) & B_WATER) !== 0;
  const free = (mx, my) => { const v = at(mx, my); return v && (v & B_IND) && !(v & (B_BLD | B_ROAD | B_WATER)); };
  for (const f of T.water || []) {
    if (f.props.class === 'swimming_pool') continue;
    for (const poly of polygons(f.rings)) for (const rp0 of poly) {
      const rpx = clipRing(rp0, 0, EXT), r = toM(rpx), n = r.length / 2; if (n < 3) continue;
      const onEdge = (px, py) => px <= 0.5 || py <= 0.5 || px >= EXT - 0.5 || py >= EXT - 0.5;
      let i = 0;
      while (i < n) {
        // grow a straight run of edges
        const sx = r[i * 2], sy = r[i * 2 + 1]; let j = i + 1, ex = sx, ey = sy, len = 0;
        if (onEdge(rpx[i * 2], rpx[i * 2 + 1])) { i++; continue; }
        let dirx = 0, diry = 0;
        while (j <= n) {
          const k = j % n, tx = r[k * 2], ty = r[k * 2 + 1];
          if (onEdge(rpx[k * 2], rpx[k * 2 + 1])) break;
          const dl = Math.hypot(tx - sx, ty - sy); if (dl < 1) { j++; continue; }
          const ux = (tx - sx) / dl, uy = (ty - sy) / dl;
          if (len > 30) { const dot = ux * dirx + uy * diry; if (dot < 0.992) break; // ~7 degrees
            // every point so far stays close to the line
          }
          dirx = ux; diry = uy; ex = tx; ey = ty; len = dl; j++;
        }
        i = Math.max(i + 1, j - 1);
        if (len < 140) continue;
        let nx = diry, ny = -dirx; // try one side, check with the grid
        const mx = (sx + ex) / 2, my = (sy + ey) / 2;
        if (!isW(mx + nx * 15, my + ny * 15)) { nx = -nx; ny = -ny; }
        if (!isW(mx + nx * 15, my + ny * 15) || isW(mx - nx * 30, my - ny * 30)) continue;
        let ind = 0; for (let s = 0.15; s < 1; s += 0.14) if (at(sx + (ex - sx) * s - nx * 45, sy + (ey - sy) * s - ny * 45) & B_IND) ind++;
        if (ind < 4) continue;
        berths.push({ sx, sy, ex, ey, ux: dirx, uy: diry, nx, ny, len });
      }
    }
  }
  const CONT = 12.19, CW = 2.44, CH = 2.59;
  for (const b of berths) {
    let blocks = 0;
    // container blocks: 3 bays of 40 ft along the quay, 6 rows deep, stacked 1 to 5 high
    for (let d = 42; d < 330; d += 26) {
      let rowOk = 0;
      for (let s = 20; s + 37 < b.len - 10; s += 41) {
        const cxm = b.sx + b.ux * (s + 18.3) - b.nx * (d + 7.5), cym = b.sy + b.uy * (s + 18.3) - b.ny * (d + 7.5);
        let ok = true;
        for (const [du, dv] of [[-19, -8], [19, -8], [-19, 8], [19, 8], [0, 0], [0, -8], [0, 8]]) if (!free(cxm + b.ux * du - b.nx * dv, cym + b.uy * du - b.ny * dv)) { ok = false; break; }
        if (!ok) continue;
        rowOk++; blocks++;
        const fill = 0.35 + R() * 0.65, g = ground(cxm, cym), ang = Math.atan2(b.uy, b.ux);
        for (let bay = 0; bay < 3; bay++) for (let row = 0; row < 6; row++) {
          const hgt = Math.max(0, Math.min(5, Math.round(fill * 5 * (0.5 + R() * 0.7))));
          const u = (bay - 1) * (CONT + 0.3), v = (row - 2.5) * (CW + 0.15);
          for (let lv = 0; lv < hgt; lv++) containers.push(cxm + b.ux * u - b.nx * v, cym + b.uy * u - b.ny * v, g, ang, lv, Math.floor(R() * 8));
        }
        stampLine([cxm - b.ux * 19, cym - b.uy * 19, cxm + b.ux * 19, cym + b.uy * 19], 16, B_BLD);
      }
      if (rowOk) lanes.push(new Float32Array([b.sx + b.ux * 15 - b.nx * (d - 5), b.sy + b.uy * 15 - b.ny * (d - 5), ground(b.sx, b.sy), b.ex - b.ux * 15 - b.nx * (d - 5), b.ey - b.uy * 15 - b.ny * (d - 5), ground(b.ex, b.ey)]));
      if (!rowOk && d > 120) break;
    }
    const yard = blocks >= 2;
    if (yard) lanes.push(new Float32Array([b.sx + b.ux * 10 - b.nx * 24, b.sy + b.uy * 10 - b.ny * 24, ground(b.sx, b.sy), b.ex - b.ux * 10 - b.nx * 24, b.ey - b.uy * 10 - b.ny * 24, ground(b.ex, b.ey)]));
    // ship alongside
    let shipL = 0;
    if (b.len >= 150) {
      const L = Math.min(b.len - 30, 330), Bm = Math.max(20, Math.min(48, L * 0.14)), mx = (b.sx + b.ex) / 2 + b.nx * (Bm / 2 + 3), my = (b.sy + b.ey) / 2 + b.ny * (Bm / 2 + 3);
      let ok = true;
      for (const [du, dv] of [[-L / 2, -Bm / 2], [L / 2, -Bm / 2], [-L / 2, Bm / 2], [L / 2, Bm / 2], [0, Bm / 2 + 25]]) if (!isW(mx + b.ux * du + b.nx * dv, my + b.uy * du + b.ny * dv)) { ok = false; break; }
      if (ok) { ships.push(mx, my, ground(mx, my), Math.atan2(b.uy, b.ux), L, Bm, yard ? 0 : (R() < 0.5 ? 1 : 2)); shipL = L; }
      // a small boat working along the quay further out
      const off = Bm + 45 + R() * 40, ax = b.sx + b.ux * 20 + b.nx * off, ay = b.sy + b.uy * 20 + b.ny * off, bx = b.ex - b.ux * 20 + b.nx * off, by = b.ey - b.uy * 20 + b.ny * off;
      let wOk = true; for (let s = 0; s <= 1; s += 0.1) if (!isW(ax + (bx - ax) * s, ay + (by - ay) * s)) { wOk = false; break; }
      if (wOk && R() < 0.8) boats.push(new Float32Array([ax, ay, ground(ax, ay), bx, by, ground(bx, by)]));
    }
    if (yard || shipL) {
      const nC = Math.min(8, Math.floor((b.len - 40) / 95));
      for (let k = 0; k < nC; k++) {
        const s = 40 + k * 95 + (b.len - 40 - nC * 95) / 2, cxm = b.sx + b.ux * s - b.nx * 20, cym = b.sy + b.uy * s - b.ny * 20;
        if (at(cxm, cym) & (B_WATER | B_BLD)) continue;
        cranes.push(cxm, cym, ground(cxm, cym), Math.atan2(b.ny, b.nx), R());
      }
    }
  }

  /* --- parked aircraft on aprons --- */
  const planes = [];
  for (let gy = 0; gy < tileM; gy += 80) for (let gx = 0; gx < tileM; gx += 80) {
    const mx = gx + 40, my = -(gy + 40);
    if (!(at(mx, my) & B_APRON) || (at(mx, my) & B_BLD)) continue;
    let fit = 0; for (let a = 0; a < 8; a++) { const ca = Math.cos(a * Math.PI / 4), sa = Math.sin(a * Math.PI / 4); if ((at(mx + ca * 32, my + sa * 32) & (B_APRON | B_BLD)) === B_APRON) fit++; }
    if (fit < 7 || R() > 0.6) continue;
    let ang = R() * Math.PI * 2, best = 1e9;
    for (let a = 0; a < 16; a++) { const ca = Math.cos(a * Math.PI / 8), sa = Math.sin(a * Math.PI / 8); for (let d = 30; d < 200; d += 10) if (at(mx + ca * d, my + sa * d) & B_BLD) { if (d < best) { best = d; ang = a * Math.PI / 8; } break; } }
    planes.push(mx, my, ground(mx, my), ang, R() < 0.25 ? 1 : 0);
  }

  /* --- trees: woods, parks, gardens and along streets --- */
  const trees = [], cap = Math.round((q >= 1 ? 4500 : 1600));
  const climate = absLat < 23.5 ? (reg === 'arid' ? 'arid' : 'trop') : absLat < 57 ? 'temp' : 'bor';
  // woods mix in conifers; parks and streets are mostly broadleaf (plane trees, limes, mango, neem)
  const tType = (r, wood) => climate === 'trop' ? (r < 0.25 ? 2 : r < 0.35 ? 3 : 0) : climate === 'arid' ? (r < 0.45 ? 3 : r < 0.6 ? 2 : 0) : climate === 'temp' ? (r < (wood ? 0.3 : 0.06) ? 1 : 0) : (r < (wood ? 0.6 : 0.25) ? 1 : 0);
  let woodN = 0, parkN = 0, resN = 0;
  for (let i = 0; i < mask.length; i++) { const v = mask[i]; if (v & (B_BLD | B_ROAD | B_WATER)) continue; if (v & B_WOOD) woodN++; else if (v & B_PARK) parkN++; else if (v & B_RES) resN++; }
  const want = woodN * CS * CS / 110 + parkN * CS * CS / 260 + resN * CS * CS / 1500;
  const thin = Math.min(1, cap * 0.8 / Math.max(1, want));
  const pW = CS * CS / 110 * thin, pP = CS * CS / 260 * thin, pR = CS * CS / 1500 * thin;
  const addTree = (mx, my, big) => { const r = R(), t = tType(R(), big), h = (t === 1 ? 9 + r * 12 : t === 2 ? 8 + r * 8 : t === 3 ? 5 + r * 5 : 6 + r * 9) * (big ? 1.15 : 1); trees.push(mx, my, ground(mx, my), h, t, R() * 6.283); };
  for (let row = 0; row < G && trees.length / 6 < cap; row++) for (let c = 0; c < G; c++) {
    const v = mask[row * G + c]; if (!v || (v & (B_BLD | B_ROAD | B_WATER))) continue;
    const p = v & B_WOOD ? pW : v & B_PARK ? pP : v & B_RES ? pR : 0;
    if (p && R() < p) addTree((c + R()) * CS, -(row + R()) * CS, v & B_WOOD);
  }
  const streetP = { weu: 0.45, eun: 0.4, na: 0.35, med: 0.3, arid: 0.22, trop: 0.4, ea: 0.3 }[reg];
  for (const l of lines.road) {
    if (l.c < 4 || l.c > 6 || trees.length / 6 >= cap) continue;
    const p = l.pts, w = ROADW[l.c] / 2 + 3.5;
    let acc = 0;
    for (let i = 3; i < p.length; i += 3) {
      const dx = p[i] - p[i - 3], dy = p[i + 1] - p[i - 2], L = Math.hypot(dx, dy); if (!L) continue;
      acc += L; if (acc < 13) continue; acc = 0;
      for (const sd of [1, -1]) {
        if (R() > streetP) continue;
        const mx = p[i] - dy / L * w * sd, my = p[i + 1] + dx / L * w * sd, v = at(mx, my);
        if (v & (B_BLD | B_ROAD | B_WATER | B_IND)) continue;
        if (!(v & (B_RES | B_PARK))) continue;
        addTree(mx, my, false);
      }
    }
  }

  /* --- pack --- */
  const transfer = [];
  const F = a => { const t = new Float32Array(a); transfer.push(t.buffer); return t; };
  const pos = F(P), uvg = F(UVG), col = new Uint8Array(CO), win = new Uint8Array(WI), idx = nv > 65535 ? new Uint32Array(IDX) : new Uint16Array(IDX);
  transfer.push(col.buffer, win.buffer, idx.buffer);
  const packLines = arr => arr.map(l => { transfer.push(l.pts.buffer); return l; });
  const res = {
    z, x, y, latC, tileM, n: nb,
    bld: { pos, col, uvg, win, idx },
    picks: F(picks), trees: F(trees), containers: F(containers), cranes: F(cranes), ships: F(ships), planes: F(planes),
    roads: packLines(lines.road), rails: packLines(lines.rail), ferries: packLines(lines.ferry),
    boats: boats.map(b => { transfer.push(b.buffer); return b; }), lanes: lanes.map(b => { transfer.push(b.buffer); return b; }),
    hasDem: !!dem, berths: berths.length, transfer
  };
  return res;
}
