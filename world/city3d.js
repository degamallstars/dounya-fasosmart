/* Dounya Explorer: living 3D city.
   Detailed buildings (roofs, windows, lit at night), trees, bridges, moving cars, buses, trucks,
   trains, trams and boats, plus ports (quays, cranes at work, container yards, ships) and parked
   aircraft, drawn with three.js inside the MapLibre map from OpenStreetMap data (OpenFreeMap tiles).
   Building shapes and heights are real map data (estimated where no height is recorded). Vehicles,
   ships, cranes and planes are a simulation of how the place works, not live positions. */
// three.js is loaded by app.js (from a second server if the first one is down) and handed over here
const THREE = window.__THREE;

const Z = 14, C = 40075016.686, RAD = Math.PI / 180;
const mercX = lng => (lng + 180) / 360;
const mercY = lat => (1 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / Math.PI) / 2;
const lngOf = mx => mx * 360 - 180;
const latOf = my => Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) / RAD;
// camera height above sea level in metres (getCameraAltitude can be NaN in some MapLibre builds)
export function cameraAltitude(map) {
  const tr = map.transform; let a = tr.getCameraAltitude ? tr.getCameraAltitude() : NaN;
  if (!Number.isFinite(a)) a = Math.cos(tr.pitch * RAD) * tr.cameraToCenterDistance * C * Math.cos(tr.center.lat * RAD) / tr.worldSize + (tr.elevation || 0);
  return a;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// local metres (x east, y north, z up) -> MapLibre model space (x east, y up, z south)
const AXIS = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
// countries that drive on the left (rough boxes)
const LHT = [[-10.7, 49.8, 1.9, 60.9], [128.5, 30, 146, 46], [60.5, 5.5, 92.5, 37], [97.3, 5.6, 105.7, 20.5], [95, -11, 141.5, 7.2], [112, -44, 154, -10], [166, -47.5, 179, -34], [11.6, -35, 41, -16], [29.3, -11.8, 42, 4.6], [-61.9, 10, -60.4, 17.6]];

export function createCity(map, opt) {
  const mobile = !!opt.mobile;
  const Q = { maxTiles: mobile ? 4 : 9, radius: mobile ? 2300 : 3600, cars: mobile ? 220 : 650, simR: mobile ? 1300 : 2300, shadowHalf: mobile ? 350 : 650 };
  const st = { enabled: false, active: false, animate: true, shadows: !mobile, tiles: new Map(), origin: null, k: -1, focus: null, last: 0, sunAt: 0, tilesAt: 0, flight: false, sel: null, status: '' };
  const U = { uK: { value: 0 }, uNight: { value: 0 }, uFadeC: { value: new THREE.Vector2() }, uFadeR: { value: new THREE.Vector2(1e7, 2e7) } };
  let renderer = null, scene = null, cam = null, sun = null, hemi = null, catcher = null, layerAdded = false;

  /* ---------- workers ---------- */
  const NW = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)), workers = [], jobs = new Map(); let jobId = 0;
  function runJob(msg) {
    const id = ++jobId, i = id % NW;
    if (!workers[i]) {
      const w = new Worker(opt.workerUrl);
      w.onmessage = e => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); e.data.ok ? j.res(e.data.res) : j.rej(new Error(e.data.err)); };
      w.onerror = e => { for (const [k, j] of jobs) if (j.w === w) { jobs.delete(k); j.rej(new Error(e.message || 'worker')); } };
      workers[i] = w;
    }
    return new Promise((res, rej) => { jobs.set(id, { res, rej, w: workers[i] }); workers[i].postMessage(Object.assign({ id }, msg)); });
  }

  /* ---------- materials ---------- */
  const FRAG_HEAD = `
uniform float uNight; uniform vec2 uFadeC; uniform vec2 uFadeR; varying vec2 vFadeXY;
#ifdef CITY_BLD
varying vec4 vUvg; varying vec2 vWin;
#endif
#ifdef CITY_EMIT
varying float vEmit;
#endif
float cityBayer(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y * 4;
  float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.); return (m[i] + 0.5) / 16.0; }
void cityFade() { float d = distance(vFadeXY, uFadeC); if (d > uFadeR.x) { float a = 1.0 - (d - uFadeR.x) / max(1.0, uFadeR.y - uFadeR.x); if (a <= cityBayer(gl_FragCoord.xy)) discard; } }
#ifdef CITY_BLD
float cityRnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void cityWindows(inout vec3 col, inout vec3 em) {
  if (vUvg.y > 900.0) return;
  col *= mix(0.62, 1.0, smoothstep(-1.0, 3.5, vUvg.y)); // darker where the wall meets the ground
  float wt = floor(vWin.x + 0.5); if (wt < 0.5 || vUvg.y < 0.3 || vUvg.x < 0.0 || vUvg.x > vUvg.z) return;
  float fh = 3.0, cw = 3.2, ww = 0.42, wh = 0.48, sill = 0.32;
  if (wt > 4.5) { fh = 2.9; cw = 3.4; ww = 0.34; wh = 0.45; sill = 0.33; }
  else if (wt > 3.5) { fh = 6.0; cw = 6.0; ww = 0.82; wh = 0.16; sill = 0.72; }
  else if (wt > 2.5) { fh = 3.6; cw = 2.8; ww = 0.7; wh = 0.55; sill = 0.28; }
  else if (wt > 1.5) { fh = 3.7; cw = 1.6; ww = 0.9; wh = 0.82; sill = 0.1; }
  vec2 cell = vec2(vUvg.x / cw, vUvg.y / fh), f = fract(cell), id = floor(cell), fw = fwidth(cell);
  float mx = smoothstep(0.5 - ww * 0.5 - fw.x, 0.5 - ww * 0.5 + fw.x, f.x) * (1.0 - smoothstep(0.5 + ww * 0.5 - fw.x, 0.5 + ww * 0.5 + fw.x, f.x));
  float my = smoothstep(sill - fw.y, sill + fw.y, f.y) * (1.0 - smoothstep(sill + wh - fw.y, sill + wh + fw.y, f.y));
  float win = mx * my, far = clamp(max(fw.x, fw.y) * 2.2 - 0.4, 0.0, 1.0);
  win = mix(win, ww * wh * 0.75, far);
  float r = cityRnd(id + floor(vWin.y) * 1.7);
  vec3 glass = wt > 1.5 && wt < 2.5 ? mix(vec3(0.16, 0.24, 0.32), vec3(0.38, 0.5, 0.6), r * 0.5) : mix(vec3(0.07, 0.09, 0.12), vec3(0.24, 0.3, 0.38), r * 0.6);
  col = mix(col, glass, win);
  em += vec3(1.0, 0.74, 0.42) * step(0.58, r) * win * uNight * (0.7 + 0.5 * cityRnd(id.yx));
}
#endif
`;
  function patch(mat, defs) {
    mat.defines = Object.assign(mat.defines || {}, defs);
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
uniform float uK; varying vec2 vFadeXY;
#ifdef CITY_BLD
attribute vec4 aUvg; attribute vec2 aWin; varying vec4 vUvg; varying vec2 vWin;
#endif
#ifdef CITY_EMIT
attribute float aEmit; varying float vEmit;
#endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef CITY_BLD
transformed.z = uK > 0.0 ? transformed.z + aUvg.w * uK : max(transformed.z, 0.0);
vUvg = aUvg; vWin = aWin;
#endif
#ifdef CITY_EMIT
vEmit = aEmit;
#endif`)
        .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 fw = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
fw = instanceMatrix * fw;
#endif
fw = modelMatrix * fw; vFadeXY = fw.xy; }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
        .replace('void main() {', 'void main() {\ncityFade();')
        .replace('#include <color_fragment>', `#include <color_fragment>
vec3 cityEm = vec3(0.0);
#ifdef CITY_BLD
diffuseColor.rgb = pow(diffuseColor.rgb, vec3(2.2)); // building colours arrive as sRGB bytes
cityWindows(diffuseColor.rgb, cityEm);
#endif
#ifdef CITY_EMIT
if (vEmit > 0.5) cityEm += (vEmit > 1.5 ? vec3(2.4, 0.12, 0.08) : vec3(2.6, 2.4, 2.0)) * uNight;
#endif`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cityEm;');
    };
    mat.customProgramCacheKey = () => 'city' + JSON.stringify(defs);
    return mat;
  }
  const MAT = {};
  function makeMaterials() {
    MAT.bld = patch(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { CITY_BLD: '' });
    MAT.bldDepth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), { CITY_BLD: '' });
    MAT.obj = patch(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { CITY_EMIT: '' });
    MAT.sel = patch(new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { CITY_BLD: '' });
  }

  /* ---------- models (metres; +x forward, +z up) ---------- */
  const tmpC = new THREE.Color();
  function model(parts) {
    const pos = [], col = [], em = [];
    for (const [g0, hex, e] of parts) {
      const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array; tmpC.set(hex);
      for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); col.push(tmpC.r, tmpC.g, tmpC.b); em.push(e || 0); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aEmit', new THREE.Float32BufferAttribute(em, 1));
    geo.computeBoundingSphere();
    return geo;
  }
  const box = (sx, sy, sz, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z + sz / 2);
  const cyl = (r1, r2, h, seg, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r1, r2, h, seg).rotateX(Math.PI / 2).translate(x, y, z + h / 2);
  const cylX = (r1, r2, len, seg, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r1, r2, len, seg).rotateZ(-Math.PI / 2).translate(x, y, z);
  const beam = (a, b, w) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); const g = new THREE.BoxGeometry(w, w, L); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize())); return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
  const MODELS = {};
  function makeModels() {
    const W = '#ffffff', GL = '#26313c', TY = '#151515';
    const lights = (len, w, z) => [[box(0.15, 0.35, 0.25, len / 2, w / 2 - 0.35, z), '#fff8e0', 1], [box(0.15, 0.35, 0.25, len / 2, -w / 2 + 0.35, z), '#fff8e0', 1], [box(0.12, 0.3, 0.22, -len / 2, w / 2 - 0.3, z), '#b01010', 2], [box(0.12, 0.3, 0.22, -len / 2, -w / 2 + 0.3, z), '#b01010', 2]];
    const wheels = (xs, w) => xs.flatMap(x => [[box(0.7, 0.25, 0.7, x, w / 2 - 0.1, 0), TY], [box(0.7, 0.25, 0.7, x, -w / 2 + 0.1, 0), TY]]);
    MODELS.car = model([[box(4.4, 1.8, 0.75, 0, 0, 0.3), W], [box(2.3, 1.62, 0.62, -0.25, 0, 1.05), GL], [box(2.1, 1.5, 0.08, -0.25, 0, 1.67), W], ...wheels([1.35, -1.35], 1.8), ...lights(4.4, 1.8, 0.75)]);
    MODELS.bus = model([[box(12, 2.5, 2.3, 0, 0, 0.35), W], [box(11.6, 2.54, 0.95, 0.1, 0, 1.45), GL], [box(11.8, 2.3, 0.25, 0, 0, 2.65), '#d8dde2'], ...wheels([4, -3.6], 2.5), ...lights(12, 2.5, 0.8)]);
    MODELS.truck = model([[box(2.3, 2.45, 2.5, 5.7, 0, 0.5), W], [box(0.1, 2.2, 0.9, 6.86, 0, 1.75), GL], [box(13, 1.2, 0.5, -0.6, 0, 0.55), '#333333'], [box(12.2, 2.44, 2.59, -1.2, 0, 1.05), W], ...wheels([5.6, -3, -6], 2.45), ...lights(13.8, 2.45, 0.9)]);
    MODELS.train = model([[box(24.5, 3, 3.2, 0, 0, 0.7), W], [box(23.5, 3.05, 0.85, 0, 0, 2.15), GL], [box(24, 2.6, 0.45, 0, 0, 3.9), '#9aa0a6'], [box(20, 2.2, 0.7, 0, 0, 0), '#2a2a2a'], [box(0.1, 1.4, 0.5, 12.3, 0, 1.2), '#fff8e0', 1]]);
    MODELS.tram = model([[box(10, 2.5, 2.7, 0, 0, 0.4), W], [box(9.6, 2.55, 1.1, 0, 0, 1.6), GL], [box(9.4, 2.2, 0.35, 0, 0, 3.1), '#c9ced3'], [beam([0, 0, 3.45], [1.5, 0, 4.6], 0.12), '#333333'], [box(0.1, 1.2, 0.4, 5.05, 0, 0.9), '#fff8e0', 1]]);
    MODELS.tug = model([[box(15, 5.5, 2.6, 0, 0, -1.2), '#8b1e1e'], [box(13, 5, 0.3, 0, 0, 1.4), '#5b5b5b'], [box(5, 4, 2.8, -0.5, 0, 1.7), '#f2f2f2'], [box(3, 3.6, 2, 0.5, 0, 4.5), '#f2f2f2'], [box(2.9, 3.7, 0.8, 0.5, 0, 5.3), GL], [box(1.2, 1.4, 2.6, -2.8, 0, 4.4), '#222222'], [box(0.3, 0.3, 0.3, 7.6, 0, 1.4), '#fff8e0', 1]]);
    MODELS.ferry = model([[box(52, 13, 4.5, 0, 0, -2), '#1d4e89'], [box(50, 12.6, 3, 0, 0, 2.5), '#f4f4f4'], [box(46, 12.7, 0.9, 0, 0, 3.4), GL], [box(34, 11, 2.8, -3, 0, 5.5), '#f4f4f4'], [box(32, 11.1, 0.8, -3, 0, 6.6), GL], [box(8, 10, 2.4, 9, 0, 8.3), '#f4f4f4'], [box(3, 2.5, 4, -10, 0, 8.3), '#c0392b']]);
    // ship hulls: unit length and beam (scaled per ship), heights in metres; waterline at 0
    const hs = new THREE.Shape(); hs.moveTo(-0.5, -0.5); hs.lineTo(0.3, -0.5); hs.quadraticCurveTo(0.5, -0.28, 0.5, 0); hs.quadraticCurveTo(0.5, 0.28, 0.3, 0.5); hs.lineTo(-0.5, 0.5); hs.closePath();
    const hull = (col, deck) => [[new THREE.ExtrudeGeometry(hs, { depth: 12, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -3.5), col], [new THREE.ShapeGeometry(hs, 3).translate(0, 0, 8.55), deck]];
    MODELS.ship = [
      model([...hull('#23384f', '#5a5f63'), [box(0.07, 0.82, 22, -0.41, 0, 8.5), '#f2f2f2'], [box(0.072, 0.84, 1.2, -0.41, 0, 27), GL], [box(0.08, 1.0, 1.2, -0.41, 0, 28.5), '#f2f2f2'], [box(0.03, 0.16, 7, -0.465, 0, 24), '#c0392b']]),
      model([...hull('#7b2a1e', '#5a5f63'), ...[-0.3, -0.18, -0.06, 0.06, 0.18, 0.3].map(x => [box(0.08, 0.6, 1.6, x, 0, 8.5), '#2f5d50']), [box(0.08, 0.82, 16, -0.42, 0, 8.5), '#f2f2f2'], [box(0.03, 0.15, 6, -0.47, 0, 21), '#222222']]),
      model([...hull('#1f2a33', '#8e3b2b'), [box(0.75, 0.04, 1.2, 0.02, 0, 8.6), '#c8c8c8'], [box(0.04, 0.6, 1.4, 0.05, 0, 8.6), '#c8c8c8'], [box(0.08, 0.82, 17, -0.42, 0, 8.5), '#f2f2f2'], [box(0.03, 0.15, 6, -0.47, 0, 22), '#c0392b']])
    ];
    MODELS.container = model([[box(12.19, 2.44, 2.59, 0, 0, 0), W], [box(12.25, 2.3, 0.12, 0, 0, 2.5), '#d0d0d0']]);
    // ship-to-shore gantry crane: +x points over the water
    const cr = [], CB = '#ffffff';
    for (const lx of [-8, 8]) for (const ly of [-8, 8]) cr.push([box(1.3, 1.3, 40, lx, ly, 0), CB]);
    cr.push([box(1.6, 18, 2.2, -8, 0, 38), CB], [box(1.6, 18, 2.2, 8, 0, 38), CB], [box(18, 1.6, 1.6, 0, -8, 20), CB], [box(18, 1.6, 1.6, 0, 8, 20), CB]);
    cr.push([box(80, 1.2, 2.6, 12, -2.6, 40), CB], [box(80, 1.2, 2.6, 12, 2.6, 40), CB], [box(10, 8, 6, -23, 0, 42.6), '#f4f4f4']);
    cr.push([beam([-6, -4, 42], [-2, 0, 66], 1.2), CB], [beam([-6, 4, 42], [-2, 0, 66], 1.2), CB], [beam([4, -4, 42], [-2, 0, 66], 1.2), CB], [beam([4, 4, 42], [-2, 0, 66], 1.2), CB]);
    cr.push([beam([-2, 0, 66], [50, 0, 42.5], 0.5), '#888888'], [beam([-2, 0, 66], [-27, 0, 43], 0.5), '#888888']);
    MODELS.crane = model(cr);
    MODELS.trolley = model([[box(7, 9, 2.5, 0, 0, 0), '#d9d9d9']]);
    MODELS.cable = model([[box(0.25, 4, 1, 0, 0, 0), '#222222']]);
    MODELS.spreader = model([[box(12.2, 2.6, 0.6, 0, 0, 0), '#f1c40f']]);
    MODELS.plane = [0, 1].map(wide => model([
      [cylX(2, 2, 30, 10, 0, 0, 3.2), '#f2f4f6'], [cylX(0.4, 2, 5, 10, 17.5, 0, 3.2), '#f2f4f6'], [cylX(2, 0.5, 6, 10, -18, 0, 3.6), '#f2f4f6'],
      [box(6, 34, 0.5, 1, 0, 2.2), '#c9cdd2'], [cylX(1.1, 1.1, 4, 8, 3.5, -6.5, 1.6), '#b8bec5'], [cylX(1.1, 1.1, 4, 8, 3.5, 6.5, 1.6), '#b8bec5'],
      [box(5, 0.5, 7, -17, 0, 4.5), wide ? '#b22222' : '#1e4f9c'], [box(3.2, 12, 0.35, -18, 0, 3.8), '#c9cdd2'],
      [box(0.6, 0.6, 1.2, 12, 0, 0), TY], [box(0.8, 0.8, 1.4, 0, 3, 0), TY], [box(0.8, 0.8, 1.4, 0, -3, 0), TY],
      [box(28, 4.05, 0.35, 0, 0, 3.9), '#2b3540']]).scale(wide ? 1.65 : 1, wide ? 1.65 : 1, wide ? 1.5 : 1));
    MODELS.tree = [
      model([[cyl(0.28, 0.32, 3, 5, 0, 0, -0.5), '#5a4030'], [new THREE.IcosahedronGeometry(2.7, 0).scale(1, 1, 0.9).translate(0, 0, 4.8), '#4f7a3a']]),
      model([[cyl(0.25, 0.3, 2, 5, 0, 0, -0.5), '#4e3626'], [cyl(0, 2.3, 7.5, 7, 0, 0, 1.4), '#2f5a35']]),
      model([[cyl(0.16, 0.24, 7.6, 5, 0, 0, -0.4), '#7a6448'], ...[0, 1, 2, 3, 4, 5].map(i => [new THREE.ConeGeometry(0.6, 3.6, 3).rotateZ(Math.PI / 2 + 0.35).translate(1.6, 0, 0).rotateZ(i * Math.PI / 3).translate(0, 0, 7.2), '#5d8a3a'])]),
      model([[cyl(0.22, 0.3, 3.4, 5, 0, 0, -0.5), '#6b5238'], [new THREE.IcosahedronGeometry(3.4, 0).scale(1, 1, 0.33).translate(0, 0, 3.9), '#6b8f3e']])
    ];
    MODELS.treeH = [7.2, 8.9, 8.6, 4.9];
  }

  /* ---------- tiles ---------- */
  const key = (x, y) => x + '/' + y;
  function tileUrl(x, y) { const t = opt.tileUrl(); return t ? t.replace('{z}', Z).replace('{x}', x).replace('{y}', y) : null; }
  function wanted(f) {
    const n = 2 ** Z, mx = mercX(f.lng), my = mercY(f.lat), tx = Math.floor(mx * n), ty = Math.floor(my * n);
    const M = C * Math.cos(f.lat * RAD), out = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = tx + dx, y = ty + dy; if (y < 0 || y >= n) continue;
      const cx = Math.max(x / n, Math.min((x + 1) / n, mx)), cy = Math.max(y / n, Math.min((y + 1) / n, my));
      const d = Math.hypot(cx - mx, cy - my) * M; if (d <= Q.radius) out.push({ x: ((x % n) + n) % n, y, d });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, Q.maxTiles);
  }
  let loading = 0;
  function ensureTiles() {
    const want = wanted(st.focus), keep = new Set(want.map(t => key(t.x, t.y)));
    for (const [k, t] of st.tiles) if (!keep.has(k) && !t.loading) { dropTile(t); st.tiles.delete(k); }
    for (const w of want) {
      const k = key(w.x, w.y); if (st.tiles.has(k) || loading >= 2) continue;
      const url = tileUrl(w.x, w.y); if (!url) return;
      const t = { x: w.x, y: w.y, loading: true, dead: false }; st.tiles.set(k, t); loading++;
      status();
      runJob({ z: Z, x: w.x, y: w.y, url, demUrl: opt.demUrl.replace('{z}', Z).replace('{x}', w.x).replace('{y}', w.y), quality: mobile ? 0.5 : 1 })
        .then(r => { if (t.dead) return; t.loading = false; t.data = r; buildTile(t); sim.dirty = true; map.triggerRepaint(); })
        .catch(e => { console.warn('3D city tile', k, e); t.loading = false; t.failed = true; })
        .finally(() => { loading--; status(); if (st.active) setTimeout(() => { st.tilesAt = 0; map.triggerRepaint(); }, 0); });
    }
  }
  function status() {
    const n = [...st.tiles.values()].filter(t => t.loading).length;
    const s = st.active && n ? 'Building the 3D city…' : '';
    if (s !== st.status) { st.status = s; opt.onStatus && opt.onStatus(s); }
  }
  function dropTile(t) {
    t.dead = true;
    if (t.group) { scene.remove(t.group); t.group.traverse(o => { if (o.geometry && o.geometry.userData.own) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
    if (st.sel && st.sel.tile === t) clearSel();
    sim.dirty = true;
  }
  function placeTile(t) {
    const o = st.origin, n = 2 ** Z, s = o.cos / Math.cos(t.data.latC * RAD);
    t.group.position.set((t.x / n - o.mx) * o.M, -(t.y / n - o.my) * o.M, 0); t.group.scale.set(s, s, s); t.group.updateMatrixWorld(true);
  }
  // tile-local metres -> mercator metres (doubles), for the simulation
  function toMerc(t) { const n = 2 ** Z, ic = 1 / Math.cos(t.data.latC * RAD), X0 = t.x / n * C, Y0 = t.y / n * C; return (x, y) => [X0 + x * ic, Y0 - y * ic]; }

  const CONT_COL = ['#1f5fa8', '#c0392b', '#2e7d4f', '#7f8c8d', '#e67e22', '#ecebe4', '#6d4c41', '#d4ac0d'].map(h => new THREE.Color(h));
  const CRANE_COL = ['#2b6cb0', '#c0392b', '#e8e8e8', '#e67e22', '#1f8a8a'].map(h => new THREE.Color(h));
  const TREE_TINT = [0.78, 0.86, 0.94, 1.0, 1.08, 1.16];
  function buildTile(t) {
    const r = t.data, g = new THREE.Group(); t.group = g; t.static = [];
    // buildings
    const b = r.bld;
    if (b.idx.length) {
      const geo = new THREE.BufferGeometry(); geo.userData.own = true;
      geo.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(b.col, 3, true));
      geo.setAttribute('aUvg', new THREE.BufferAttribute(b.uvg, 4));
      geo.setAttribute('aWin', new THREE.BufferAttribute(b.win, 2));
      geo.setIndex(new THREE.BufferAttribute(b.idx, 1));
      let zmin = 0, zmax = 0; for (let i = 0; i < b.uvg.length; i += 4) { const gz = b.uvg[i + 3]; if (gz > zmax) zmax = gz; if (gz < zmin) zmin = gz; }
      const half = r.tileM / 2; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(half, -half, (zmin + zmax) / 2 + 100), Math.hypot(half, half, (zmax - zmin) / 2 + 400));
      const m = new THREE.Mesh(geo, MAT.bld); m.customDepthMaterial = MAT.bldDepth; m.castShadow = m.receiveShadow = true; m.name = 'bld'; g.add(m); t.bldMesh = m;
    }
    // static instanced things: [mesh, count, fill(i, set)] so they can be re-placed when the 3D terrain is switched
    const addStatic = (geo, n, fill, cast = true) => {
      if (!n) return null;
      const m = new THREE.InstancedMesh(geo, MAT.obj, n); m.castShadow = cast; m.receiveShadow = true; g.add(m);
      const rec = { m, n, fill }; t.static.push(rec); return rec;
    };
    // trees
    const tr = r.trees, byType = [[], [], [], []];
    for (let i = 0; i < tr.length; i += 6) byType[tr[i + 4]].push(i);
    byType.forEach((ids, ty) => addStatic(MODELS.tree[ty], ids.length, (k, set) => { const i = ids[k], s = tr[i + 3] / MODELS.treeH[ty]; set(tr[i], tr[i + 1], tr[i + 2], tr[i + 5], s, s, s); }, true));
    // containers in yards and on container ships
    const ct = r.containers, sh = r.ships, deck = [];
    for (let i = 0; i < sh.length; i += 7) {
      if (sh[i + 6] !== 0) continue;
      const L = sh[i + 4], B = sh[i + 5], a = sh[i + 3], ca = Math.cos(a), sa = Math.sin(a), rows = Math.floor((B - 3) / 2.55);
      let seed = Math.floor(sh[i] * 13 + sh[i + 1] * 7);
      const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed & 0xffff) / 65536; };
      for (let u = -0.33 * L; u < 0.42 * L; u += 13) {
        const tiers = 2 + Math.floor(rnd() * 4) - (u > 0.3 * L ? 1 : 0);
        for (let rw = 0; rw < rows; rw++) for (let lv = 0; lv < tiers; lv++) { const v = (rw - (rows - 1) / 2) * 2.55; deck.push(sh[i] + ca * u - sa * v, sh[i + 1] + sa * u + ca * v, sh[i + 2], a, lv, Math.floor(rnd() * 8), 8.6); }
      }
    }
    const nCt = ct.length / 6, nDeck = deck.length / 7;
    const cRec = addStatic(MODELS.container, nCt + nDeck, (k, set) => {
      if (k < nCt) { const i = k * 6; set(ct[i], ct[i + 1], ct[i + 2], ct[i + 3], 1, 1, 1, ct[i + 4] * 2.6, CONT_COL[ct[i + 5]]); }
      else { const i = (k - nCt) * 7; set(deck[i], deck[i + 1], deck[i + 2], deck[i + 3], 1, 1, 1, deck[i + 6] + deck[i + 4] * 2.6, CONT_COL[deck[i + 5]]); }
    });
    // ships alongside quays
    for (let ty = 0; ty < 3; ty++) {
      const ids = []; for (let i = 0; i < sh.length; i += 7) if (sh[i + 6] === ty) ids.push(i);
      addStatic(MODELS.ship[ty], ids.length, (k, set) => { const i = ids[k]; set(sh[i], sh[i + 1], sh[i + 2], sh[i + 3], sh[i + 4], sh[i + 5], 1); });
    }
    // cranes, with a working trolley each
    const cr = r.cranes, nCr = cr.length / 5;
    if (nCr) {
      const col = CRANE_COL[Math.floor(Math.abs(Math.sin(t.x * 12.9 + t.y * 78.2)) * CRANE_COL.length) % CRANE_COL.length];
      addStatic(MODELS.crane, nCr, (k, set) => { const i = k * 5; set(cr[i], cr[i + 1], cr[i + 2], cr[i + 3], 1, 1, 1, 0, col); });
      t.cranes = { tr: dyn(MODELS.trolley, nCr, g), cb: dyn(MODELS.cable, nCr, g), sp: dyn(MODELS.spreader, nCr, g), box: dyn(MODELS.container, nCr, g), n: nCr };
    }
    // parked aircraft
    const pl = r.planes;
    for (let w = 0; w < 2; w++) { const ids = []; for (let i = 0; i < pl.length; i += 5) if (pl[i + 4] === w) ids.push(i); addStatic(MODELS.plane[w], ids.length, (k, set) => { const i = ids[k]; set(pl[i], pl[i + 1], pl[i + 2], pl[i + 3], 1, 1, 1); }); }
    fillStatic(t);
    scene.add(g); placeTile(t);
    // ships tell the cranes how far to reach
    t.cranePlan = [];
    for (let k = 0; k < nCr; k++) {
      const i = k * 5; let reach = 26;
      for (let j = 0; j < sh.length; j += 7) { const d = Math.hypot(sh[j] - cr[i], sh[j + 1] - cr[i + 1]); if (d < sh[j + 4] * 0.6 + 40) reach = Math.min(45, Math.max(24, d * Math.abs(Math.cos(Math.atan2(sh[j + 1] - cr[i + 1], sh[j] - cr[i]) - cr[i + 3])))); }
      t.cranePlan.push({ x: cr[i], y: cr[i + 1], g: cr[i + 2], a: cr[i + 3], ph: cr[i + 4] * 40, reach, col: CONT_COL[k % 8] });
    }
  }
  function dyn(geo, n, parent) { const m = new THREE.InstancedMesh(geo, MAT.obj, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = true; parent.add(m); return m; }
  const MX = new Float32Array(16);
  function writeM(arr, i, x, y, z, a, sx, sy, sz) { const c = Math.cos(a), s = Math.sin(a), o = i * 16; arr[o] = c * sx; arr[o + 1] = s * sx; arr[o + 2] = 0; arr[o + 3] = 0; arr[o + 4] = -s * sy; arr[o + 5] = c * sy; arr[o + 6] = 0; arr[o + 7] = 0; arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = sz; arr[o + 11] = 0; arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1; }
  function fillStatic(t) {
    const k = st.k > 0 ? st.k : 0;
    for (const rec of t.static) {
      const arr = rec.m.instanceMatrix.array;
      for (let i = 0; i < rec.n; i++) rec.fill(i, (x, y, g, a, sx, sy, sz, dz = 0, col) => { writeM(arr, i, x, y, g * k + dz, a, sx, sy, sz); if (col) rec.m.setColorAt(i, col); else if (rec.m.geometry === MODELS.tree[0] || MODELS.tree.includes(rec.m.geometry)) { const v = TREE_TINT[i % 6]; tmpC.setRGB(v, v * (0.96 + (i % 5) * 0.02), v); rec.m.setColorAt(i, tmpC); } });
      rec.m.instanceMatrix.needsUpdate = true; if (rec.m.instanceColor) rec.m.instanceColor.needsUpdate = true;
      rec.m.computeBoundingSphere(); if (rec.m.boundingSphere) rec.m.boundingSphere.radius += 50;
    }
  }

  /* ---------- simulation: traffic, trains, boats, port trucks, cranes ---------- */
  const SPEED = [0, 27, 22, 15, 13, 11, 8, 5], DENS = [0, 30, 22, 16, 11, 8, 3.5, 1.5], LANE = [0, 5.2, 4.5, 3.4, 3, 2.7, 2.1, 1.8];
  const sim = {
    dirty: true, edges: [], nodes: new Map(), veh: [], trains: [], shuttles: [], lht: false, t: 0,
    nodeKey: (X, Y) => Math.round(X * 2) + ':' + Math.round(Y * 2),
    rebuild() {
      sim.dirty = false; sim.edges = []; sim.nodes = new Map(); sim.shuttles = [];
      for (const t of st.tiles.values()) {
        if (!t.data || t.dead) continue;
        if (!t.sim) t.sim = sim.tileEdges(t);
        for (const e of t.sim.edges) {
          e.id = sim.edges.length; sim.edges.push(e);
          if (e.kind === 'ferry') continue;
          for (let i = 0; i < e.n; i++) { const k = e.kind + sim.nodeKey(e.X[i], e.Y[i]); let a = sim.nodes.get(k); if (!a) sim.nodes.set(k, a = []); a.push(e.id, i); }
        }
        sim.shuttles.push(...t.sim.shuttles);
      }
      const ok = new Set(sim.edges);
      sim.veh = sim.veh.filter(v => ok.has(v.e)); sim.trains = sim.trains.filter(v => ok.has(v.e));
      const c = st.origin; sim.lht = LHT.some(b => c.lng >= b[0] && c.lng <= b[2] && c.lat >= b[1] && c.lat <= b[3]);
    },
    tileEdges(t) {
      const out = { edges: [], shuttles: [] }, f = toMerc(t), cosT = Math.cos(t.data.latC * RAD);
      {
        const add = (l, kind) => {
          const p = l.pts, n = p.length / 3; if (n < 2) return;
          const X = new Float64Array(n), Y = new Float64Array(n), G = new Float32Array(n), S = new Float64Array(n);
          for (let i = 0; i < n; i++) { const m = f(p[i * 3], p[i * 3 + 1]); X[i] = m[0]; Y[i] = m[1]; G[i] = p[i * 3 + 2]; if (i) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]) * cosT; }
          const e = { X, Y, G, S, L: S[n - 1], n, c: l.c, o: l.o, kind, id: 0 };
          if (e.L < 2) return;
          out.edges.push(e);
          if (kind === 'ferry') out.shuttles.push({ e, kind: 'ferry' });
        };
        for (const l of t.data.roads) add(l, 'road');
        for (const l of t.data.rails) add(l, 'rail');
        for (const l of t.data.ferries) add(l, 'ferry');
        for (const p of t.data.boats) out.shuttles.push({ pts: p, f, kind: 'boat', cosT });
        for (const p of t.data.lanes) out.shuttles.push({ pts: p, f, kind: 'truck', cosT });
      }
      sim.makeShuttles(out.shuttles);
      return out;
    },
    near(e, fx, fy, R) { const i = e.n >> 1; return Math.hypot(e.X[i] - fx, e.Y[i] - fy) * st.origin.cos < R; },
    timeFactor() { const h = ((new Date().getUTCHours() + new Date().getUTCMinutes() / 60 + st.origin.lng / 15) % 24 + 24) % 24; return h < 5 ? 0.25 : h < 7 ? 0.6 : h < 9.5 ? 1.25 : h < 16 ? 0.9 : h < 19.5 ? 1.25 : h < 22 ? 0.7 : 0.4; },
    fill() {
      const F = st.focus, fx = mercX(F.lng) * C, fy = mercY(F.lat) * C, R = Q.simR;
      const roads = sim.edges.filter(e => e.kind === 'road' && sim.near(e, fx, fy, R)), rails = sim.edges.filter(e => e.kind === 'rail' && sim.near(e, fx, fy, R));
      // drop vehicles that wandered far away
      const far = v => { const i = Math.min(v.e.n - 1, v.i); return Math.hypot(v.e.X[i] - fx, v.e.Y[i] - fy) * st.origin.cos > R * 1.25; };
      sim.veh = sim.veh.filter(v => !far(v)); sim.trains = sim.trains.filter(v => !far(v));
      let wantCars = 0; for (const e of roads) wantCars += e.L / 1000 * DENS[e.c];
      wantCars = Math.min(Q.cars, Math.round(wantCars * sim.timeFactor()));
      let tot = 0; const cum = roads.map(e => (tot += e.L * DENS[e.c]));
      let guard = 0;
      while (sim.veh.length < wantCars && tot > 0 && guard++ < 2000) {
        const r = Math.random() * tot; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
        sim.veh.push(sim.spawn(roads[lo]));
      }
      let railLen = 0; for (const e of rails) railLen += e.L;
      const wantTrains = Math.min(mobile ? 3 : 8, Math.round(railLen / 2500));
      guard = 0;
      while (sim.trains.length < wantTrains && rails.length && guard++ < 50) { const e = rails[Math.floor(Math.random() * rails.length)]; if (e.L > 60) sim.trains.push(sim.spawnTrain(e)); }
    },
    spawn(e) {
      let dir = e.o === -1 ? -1 : e.o === 1 ? 1 : (Math.random() < 0.5 ? 1 : -1);
      const i = dir > 0 ? Math.floor(Math.random() * (e.n - 1)) : 1 + Math.floor(Math.random() * (e.n - 1));
      const r = Math.random(), heavy = e.c <= 3, type = r < (heavy ? 0.1 : 0.03) ? 'truck' : r < (e.c >= 3 && e.c <= 5 ? 0.16 : 0.05) ? 'bus' : 'car';
      const vmax = SPEED[e.c] * (0.85 + Math.random() * 0.3) * (type === 'car' ? 1 : 0.85);
      return { e, i, t: Math.random() * 10, dir, v: vmax * 0.6, vmax, type, wait: 0, col: CAR_COL[Math.floor(Math.random() * CAR_COL.length)] };
    },
    spawnTrain(e) {
      const sub = e.c, cars = sub === 2 ? 3 : sub === 3 ? 4 : 6 + Math.floor(Math.random() * 5), len = sub === 2 ? 10.4 : 25;
      const dir = Math.random() < 0.5 ? 1 : -1, i = dir > 0 ? 0 : e.n - 1;
      const v = { e, i, t: 0, dir, v: sub === 2 ? 8 : sub === 3 ? 13 : 22, vmax: sub === 2 ? 9 : sub === 3 ? 14 : 24, type: sub === 2 ? 'tram' : 'train', cars, len, crumbs: [], col: TRAIN_COL[Math.floor(Math.random() * TRAIN_COL.length)], wait: 0 };
      // lay the train out behind its head along the track
      const back = [];
      let j = i, need = cars * len + 10, acc = 0; back.push([e.X[j], e.Y[j], e.G[j]]);
      while (acc < need) { const k = j - dir; if (k < 0 || k >= e.n) break; acc += Math.abs(e.S[k] - e.S[j]); j = k; back.push([e.X[j], e.Y[j], e.G[j]]); }
      v.crumbs = back.reverse();
      return v;
    },
    makeShuttles(list) {
      for (const s of list) {
        if (s.e) { s.L = s.e.L; s.at = (s.at ?? Math.random()) % 1; }
        else {
          const p = s.pts, n = p.length / 3, X = [], Y = [], G = [], S = [0];
          for (let i = 0; i < n; i++) { const m = s.f(p[i * 3], p[i * 3 + 1]); X.push(m[0]); Y.push(m[1]); G.push(p[i * 3 + 2]); if (i) S.push(S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]) * s.cosT); }
          s.e = { X, Y, G, S, L: S[n - 1], n }; s.L = s.e.L;
        }
        const count = s.kind === 'truck' ? Math.min(4, Math.max(1, Math.floor(s.L / 120))) : 1;
        s.units = Array.from({ length: count }, (_, k) => ({ s: (k + Math.random()) / count * s.L, dir: Math.random() < 0.5 ? 1 : -1, v: s.kind === 'truck' ? 6 : s.kind === 'ferry' ? 7 : 3.5, wait: Math.random() * 4, col: CONT_COL[Math.floor(Math.random() * 8)] }));
      }
    },
    at(e, i, t, dir) { // position along an edge: from vertex i toward i+dir, t metres in
      const j = Math.max(0, Math.min(e.n - 1, i + dir)), seg = Math.abs(e.S[j] - e.S[i]) || 1, f = Math.min(1, t / seg);
      return [e.X[i] + (e.X[j] - e.X[i]) * f, e.Y[i] + (e.Y[j] - e.Y[i]) * f, e.G[i] + (e.G[j] - e.G[i]) * f, Math.atan2(-(e.Y[j] - e.Y[i]), e.X[j] - e.X[i])];
    },
    next(v, isTrain) { // arrived at vertex v.i + v.dir; pick how to continue
      const e = v.e, j = v.i + v.dir;
      const opts = [];
      const list = sim.nodes.get(e.kind + sim.nodeKey(e.X[j], e.Y[j])) || [];
      for (let k = 0; k < list.length; k += 2) {
        const e2 = sim.edges[list[k]], i2 = list[k + 1]; if (e2 === e && i2 === j) continue; if (!e2) continue;
        if (i2 < e2.n - 1 && e2.o !== -1) opts.push([e2, i2, 1]);
        if (i2 > 0 && e2.o !== 1) opts.push([e2, i2, -1]);
      }
      const canGo = j + v.dir >= 0 && j + v.dir < e.n;
      const turnP = isTrain ? 0.15 : 0.35;
      if (opts.length && (!canGo || Math.random() < turnP)) { const o = opts[Math.floor(Math.random() * opts.length)]; v.e = o[0]; v.i = o[1]; v.dir = o[2]; }
      else if (canGo) v.i = j;
      else if (!isTrain && e.o === 0) { v.i = j; v.dir = -v.dir; }
      else return false;
      if (!isTrain && opts.length >= 3 && e.c >= 3 && Math.random() < 0.22) v.wait = 1 + Math.random() * 4;
      return true;
    },
    step(dt) {
      if (sim.dirty) sim.rebuild();
      sim.t += dt;
      if ((sim.fillAt = (sim.fillAt || 0) - dt) <= 0) { sim.fill(); sim.fillAt = 1.5; }
      // following: vehicles on the same edge and direction keep their distance
      const lanes = new Map();
      for (const v of sim.veh) { const s = v.e.S[v.i] + v.t * v.dir; v.s = s; const k = v.e.id * 2 + (v.dir > 0 ? 1 : 0); let a = lanes.get(k); if (!a) lanes.set(k, a = []); a.push(v); }
      for (const a of lanes.values()) {
        if (a.length < 2) { a[0].ahead = null; continue; }
        a.sort((p, q) => (p.s - q.s) * p.dir);
        for (let i = 0; i < a.length; i++) a[i].ahead = a[i + 1] || null;
      }
      const dead = [];
      for (const v of sim.veh) {
        if (v.wait > 0) { v.wait -= dt; v.v = 0; continue; }
        let target = v.vmax;
        if (v.ahead) { const gap = Math.abs(v.ahead.s - v.s) - (v.type === 'car' ? 6.5 : 13); if (gap < 2) target = 0; else if (gap < 16) target = Math.min(target, v.ahead.v * (gap / 16)); }
        v.v += (target - v.v) * Math.min(1, dt * (target < v.v ? 4 : 1.2));
        v.t += v.v * dt;
        let guard = 0;
        while (guard++ < 8) {
          const j = v.i + v.dir, seg = Math.abs(v.e.S[j] - v.e.S[v.i]);
          if (v.t < seg) break;
          v.t -= seg; if (!sim.next(v, false)) { dead.push(v); break; }
        }
      }
      if (dead.length) sim.veh = sim.veh.filter(v => !dead.includes(v));
      for (const tr of sim.trains) {
        tr.t += tr.v * dt; let guard = 0;
        while (guard++ < 8) { const j = tr.i + tr.dir, seg = Math.abs(tr.e.S[j] - tr.e.S[tr.i]); if (tr.t < seg) break; tr.t -= seg; if (!sim.next(tr, true)) { tr.gone = true; break; } }
        if (tr.gone) continue;
        const p = sim.at(tr.e, tr.i, tr.t, tr.dir), last = tr.crumbs[tr.crumbs.length - 1];
        if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 3) tr.crumbs.push([p[0], p[1], p[2]]);
        if (tr.crumbs.length > 400) tr.crumbs.splice(0, tr.crumbs.length - 400);
      }
      sim.trains = sim.trains.filter(t => !t.gone);
      for (const s of sim.shuttles) for (const u of s.units || []) {
        if (u.wait > 0) { u.wait -= dt; continue; }
        u.s += u.v * dt * u.dir;
        if (u.s <= 0 || u.s >= s.L) { u.s = Math.max(0, Math.min(s.L, u.s)); u.dir = -u.dir; u.wait = s.kind === 'truck' ? 4 + Math.random() * 6 : 12; }
        else if (s.kind === 'truck' && Math.random() < dt * 0.06) u.wait = 3 + Math.random() * 5;
      }
    }
  };
  const CAR_COL = ['#f2f2f2', '#f2f2f2', '#c4c8cc', '#c4c8cc', '#1c1c1e', '#1c1c1e', '#5f6368', '#2456a6', '#a8231d', '#1f4d36', '#c9b48f', '#7a1f2b'].map(h => new THREE.Color(h));
  const TRAIN_COL = ['#e8e8e8', '#d63b2a', '#2a6fd6', '#f2c200', '#2e8b57'].map(h => new THREE.Color(h));
  const FLEET = {};
  function makeFleet() {
    const mk = (geo, n) => { const m = new THREE.InstancedMesh(geo, MAT.obj, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = true; m.count = 0; scene.add(m); m.setColorAt(0, new THREE.Color(1, 1, 1)); return m; };
    FLEET.car = mk(MODELS.car, Q.cars); FLEET.bus = mk(MODELS.bus, Math.ceil(Q.cars * 0.2)); FLEET.truck = mk(MODELS.truck, Math.ceil(Q.cars * 0.15) + 120);
    FLEET.train = mk(MODELS.train, 120); FLEET.tram = mk(MODELS.tram, 60); FLEET.tug = mk(MODELS.tug, 60); FLEET.ferry = mk(MODELS.ferry, 20);
  }
  function drawFleet() {
    const o = st.origin, X0 = o.mx * C, Y0 = o.my * C, cs = o.cos, k = st.k > 0 ? st.k : 0, lhs = sim.lht ? -1 : 1;
    const cnt = { car: 0, bus: 0, truck: 0, train: 0, tram: 0, tug: 0, ferry: 0 };
    const put = (type, X, Y, G, a, col, dz = 0) => { const m = FLEET[type]; if (cnt[type] >= m.instanceMatrix.count) return; const i = cnt[type]++; writeM(m.instanceMatrix.array, i, (X - X0) * cs, -(Y - Y0) * cs, G * k + dz, a, 1, 1, 1); m.setColorAt(i, col); };
    for (const v of sim.veh) {
      const p = sim.at(v.e, v.i, v.t, v.dir), off = v.e.o ? 0 : LANE[v.e.c] * lhs, a = p[3];
      put(v.type, p[0] + Math.sin(a) * off / cs * 1, p[1] + Math.cos(a) * off / cs, p[2], a, v.col, 0.05);
    }
    for (const tr of sim.trains) {
      const cr = tr.crumbs, head = sim.at(tr.e, tr.i, tr.t, tr.dir);
      // walk back from the head along the breadcrumbs, placing the middle of each car
      let px = head[0], py = head[1], pg = head[2], i = cr.length - 1, walked = 0, c = 0, target = (tr.len + 0.6) * 0.5;
      while (c < tr.cars && i >= 0) {
        const q = cr[i], L = Math.hypot(q[0] - px, q[1] - py) * cs;
        if (L < 1e-6) { i--; continue; }
        if (walked + L >= target) {
          const f = (target - walked) / L, a = Math.atan2(-(py - q[1]), px - q[0]);
          put(tr.type, px + (q[0] - px) * f, py + (q[1] - py) * f, pg + (q[2] - pg) * f, a, tr.col, 0);
          c++; target += tr.len + 0.6; continue;
        }
        walked += L; px = q[0]; py = q[1]; pg = q[2]; i--;
      }
    }
    for (const s of sim.shuttles) for (const u of s.units || []) {
      const e = s.e; let i = 0; while (i < e.n - 2 && e.S[i + 1] < u.s) i++;
      const p = sim.at(e, i, u.s - e.S[i], 1), a = p[3] + (u.dir < 0 ? Math.PI : 0);
      if (s.kind === 'truck') put('truck', p[0], p[1], p[2], a, u.col, 0.05);
      else if (s.kind === 'ferry') put('ferry', p[0], p[1], p[2], a, CAR_COL[0], 0);
      else put('tug', p[0], p[1], p[2], a, CAR_COL[0], 0);
    }
    for (const t of Object.keys(FLEET)) { const m = FLEET[t]; m.count = cnt[t]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  function drawCranes() {
    const k = st.k > 0 ? st.k : 0;
    for (const t of st.tiles.values()) {
      if (!t.cranes || !t.group) continue; const P = t.cranePlan, c = t.cranes;
      for (let n = 0; n < c.n; n++) {
        const q = P[n], T = (sim.t + q.ph) % 40, ca = Math.cos(q.a), sa = Math.sin(q.a);
        // cycle: over the ship, lower, lift, run to the quay, lower onto the truck lane, lift, run back
        let x, h, carry;
        if (T < 6) { x = q.reach; h = 36 - (T / 6) * 22; carry = false; }
        else if (T < 12) { x = q.reach; h = 14 + ((T - 6) / 6) * 22; carry = true; }
        else if (T < 20) { const f = (T - 12) / 8; x = q.reach + (-4 - q.reach) * (f * f * (3 - 2 * f)); h = 36; carry = true; }
        else if (T < 25) { x = -4; h = 36 - ((T - 20) / 5) * 31; carry = true; }
        else if (T < 30) { x = -4; h = 5 + ((T - 25) / 5) * 31; carry = false; }
        else { const f = (T - 30) / 10; x = -4 + (q.reach + 4) * (f * f * (3 - 2 * f)); h = 36; carry = false; }
        const px = q.x + ca * x, py = q.y + sa * x, gz = q.g * k;
        writeM(c.tr.instanceMatrix.array, n, px, py, gz + 37.6, q.a, 1, 1, 1);
        const cl = 37.6 - (h + 0.6); writeM(c.cb.instanceMatrix.array, n, px, py, gz + h + 0.6, q.a, 1, 1, Math.max(0.1, cl));
        writeM(c.sp.instanceMatrix.array, n, px, py, gz + h, q.a + Math.PI / 2, 1, 1, 1);
        writeM(c.box.instanceMatrix.array, n, px, py, gz + h - 2.6, q.a + Math.PI / 2, carry ? 1 : 0.0001, carry ? 1 : 0.0001, carry ? 1 : 0.0001);
        c.box.setColorAt(n, q.col);
      }
      for (const m of [c.tr, c.cb, c.sp, c.box]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
  }

  /* ---------- sun, sky light and shadows ---------- */
  function sunDir(lng, lat, when) {
    const d = when / 86400000 + 2440587.5 - 2451545.0, g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d;
    const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    const gmst = (18.697374558 + 24.06570982441908 * d) % 24, slon = (ra / RAD - gmst * 15) * RAD;
    const sx = Math.cos(dec) * Math.cos(slon), sy = Math.cos(dec) * Math.sin(slon), sz = Math.sin(dec), la = lat * RAD, lo = lng * RAD;
    return new THREE.Vector3(-Math.sin(lo) * sx + Math.cos(lo) * sy, -Math.sin(la) * Math.cos(lo) * sx - Math.sin(la) * Math.sin(lo) * sy + Math.cos(la) * sz, Math.cos(la) * Math.cos(lo) * sx + Math.cos(la) * Math.sin(lo) * sy + Math.sin(la) * sz);
  }
  const DAY_SKY = new THREE.Color('#d6e4ff'), DAY_GND = new THREE.Color('#7d7262'), NIGHT_SKY = new THREE.Color('#6a7ba0'), NIGHT_GND = new THREE.Color('#2e3038'), WARM = new THREE.Color('#ffb070'), WHITE = new THREE.Color('#fff6e8');
  function updateSun(f) {
    const dir = sunDir(f.lng, f.lat, st.when ?? Date.now()), el = Math.asin(Math.max(-1, Math.min(1, dir.z))) / RAD;
    st.sunEl = el;
    const day = smooth(-6, 8, el), lit = smooth(-1, 12, el);
    sun.intensity = 2.9 * lit; sun.color.copy(WARM).lerp(WHITE, smooth(2, 25, el));
    hemi.intensity = 2.2 - 0.6 * day; // moonlight and street glow keep the city readable at night hemi.color.copy(NIGHT_SKY).lerp(DAY_SKY, day); hemi.groundColor.copy(NIGHT_GND).lerp(DAY_GND, day);
    U.uNight.value = 1 - smooth(-7, 4, el);
    st.sunVec = dir.clone(); if (st.sunVec.z < 0.08) { st.sunVec.z = 0.08; st.sunVec.normalize(); }
    sun.castShadow = st.shadows && el > 2;
    if (catcher) catcher.visible = sun.castShadow;
  }
  function placeShadow(f) {
    const o = st.origin, fx = (mercX(f.lng) - o.mx) * o.M, fy = -(mercY(f.lat) - o.my) * o.M, g = groundAt(f.lng, f.lat);
    sun.target.position.set(fx, fy, g); sun.target.updateMatrixWorld();
    sun.position.set(fx + st.sunVec.x * 3000, fy + st.sunVec.y * 3000, g + st.sunVec.z * 3000);
    if (catcher && (!st.catchAt || Math.hypot(st.catchAt[0] - fx, st.catchAt[1] - fy) > Q.shadowHalf * 0.25 || st.catchAt[2] !== st.k)) {
      // a sheet that follows the ground and only shows shadows
      const pos = catcher.geometry.attributes.position, N = 40, half = Q.shadowHalf;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const x = fx + (i / N * 2 - 1) * half, y = fy + (j / N * 2 - 1) * half, ll = localToLL(x, y);
        pos.setXYZ(j * (N + 1) + i, x, y, (st.k > 0 ? groundAt(ll[0], ll[1]) : 0) + 0.35);
      }
      pos.needsUpdate = true; catcher.geometry.computeBoundingSphere(); st.catchAt = [fx, fy, st.k];
    }
  }
  function groundAt(lng, lat) { const t = map.terrain; if (!t) return 0; try { return t.getElevationForLngLatZoom(new opt.LngLat(lng, lat), Math.min(14, Math.floor(map.getZoom()))) || 0; } catch (e) { return 0; } }
  function localToLL(x, y) { const o = st.origin; return [lngOf(o.mx + x / o.M), latOf(o.my - y / o.M)]; }

  /* ---------- the MapLibre layer ---------- */
  const layer = {
    id: 'city3d', type: 'custom', renderingMode: '3d',
    onAdd(m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: false });
      renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = true;
      scene = new THREE.Scene(); cam = new THREE.Camera(); cam.matrixAutoUpdate = false;
      sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.castShadow = st.shadows;
      const sc = sun.shadow.camera; sc.left = sc.bottom = -Q.shadowHalf; sc.right = sc.top = Q.shadowHalf; sc.near = 10; sc.far = 7000; sc.updateProjectionMatrix();
      sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); sun.shadow.bias = -0.0006;
      hemi = new THREE.HemisphereLight(0xd6e4ff, 0x7d7262, 1.2); hemi.position.set(0, 0, 1);
      scene.add(sun, sun.target, hemi);
      const cg = new THREE.PlaneGeometry(1, 1, 40, 40); catcher = new THREE.Mesh(cg, new THREE.ShadowMaterial({ opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
      catcher.receiveShadow = true; catcher.frustumCulled = false; scene.add(catcher);
      makeMaterials(); makeModels(); makeFleet();
    },
    render(gl, args) {
      if (!scene) return;
      const now = performance.now(), dt = Math.min(0.1, st.last ? (now - st.last) / 1000 : 0); st.last = now;
      const z = map.getZoom(), on = st.enabled && z >= 14;
      if (on !== st.active) { st.active = on; status(); if (opt.onActive) opt.onActive(on); }
      if (!on) return;
      const tr = map.transform, k = map.terrain ? map.terrain.exaggeration : 0;
      let focus = map.getCenter();
      if (st.flight) { const cl = tr.getCameraLngLat(), d = Math.hypot(mercX(focus.lng) - mercX(cl.lng), mercY(focus.lat) - mercY(cl.lat)) * C * Math.cos(cl.lat * RAD), f = Math.min(1, 900 / Math.max(1, d)); focus = { lng: cl.lng + (focus.lng - cl.lng) * f, lat: cl.lat + (focus.lat - cl.lat) * f }; }
      st.focus = { lng: focus.lng, lat: focus.lat };
      if (!st.origin || Math.hypot((mercX(focus.lng) - st.origin.mx), (mercY(focus.lat) - st.origin.my)) * st.origin.M > 3000) setOrigin(focus.lng, focus.lat);
      if (k !== st.k) { st.k = k; U.uK.value = k; for (const t of st.tiles.values()) if (t.group) fillStatic(t); st.catchAt = null; }
      if (now - st.tilesAt > 500) { st.tilesAt = now; ensureTiles(); }
      if (now - st.sunAt > 3000) { st.sunAt = now; updateSun(st.focus); }
      const o = st.origin;
      U.uFadeC.value.set((mercX(focus.lng) - o.mx) * o.M, -(mercY(focus.lat) - o.my) * o.M); U.uFadeR.value.set(Q.radius * 0.72, Q.radius);
      if (st.animate && dt > 0) sim.step(dt); else if (sim.dirty) sim.rebuild();
      drawFleet(); drawCranes();
      if (sun.castShadow) placeShadow(st.focus);
      const mm = new THREE.Matrix4().fromArray(tr.getMatrixForModel([o.lng, o.lat], 0)).multiply(AXIS);
      cam.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(mm);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const cv = map.getCanvas(); renderer.setViewport(0, 0, cv.width, cv.height);
      renderer.resetState(); renderer.render(scene, cam);
      if (st.animate || loading) map.triggerRepaint();
    }
  };
  function setOrigin(lng, lat) {
    const c = Math.cos(lat * RAD); st.origin = { lng, lat, mx: mercX(lng), my: mercY(lat), cos: c, M: C * c };
    for (const t of st.tiles.values()) if (t.group) placeTile(t);
    st.catchAt = null; sim.dirty = true;
    if (st.sel) clearSel();
  }

  /* ---------- picking a building ---------- */
  function clearSel() { if (st.sel && st.sel.mesh) { st.sel.mesh.parent && st.sel.mesh.parent.remove(st.sel.mesh); st.sel.mesh.geometry.dispose(); } st.sel = null; map.triggerRepaint(); }
  function pick(point) {
    if (!st.active || !st.origin) return null;
    const tr = map.transform, cl = tr.getCameraLngLat(), ca = cameraAltitude(map), tg = map.unproject([point.x, point.y]);
    const o = st.origin, toL = (lng, lat, h) => new THREE.Vector3((mercX(lng) - o.mx) * o.M, -(mercY(lat) - o.my) * o.M, h);
    const A = toL(cl.lng, cl.lat, ca), B = toL(tg.lng, tg.lat, groundAt(tg.lng, tg.lat) * (st.k > 0 ? 1 : 0)), dir = B.clone().sub(A).normalize();
    const k = st.k > 0 ? st.k : 0, inv = new THREE.Matrix4(), ro = new THREE.Vector3(), rd = new THREE.Vector3();
    let best = null;
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), pv = new THREE.Vector3(), tv = new THREE.Vector3(), qv = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    for (const t of st.tiles.values()) {
      if (!t.bldMesh) continue;
      inv.copy(t.group.matrixWorld).invert(); ro.copy(A).applyMatrix4(inv); rd.copy(dir).transformDirection(inv);
      const P = t.data.picks, b = t.data.bld, pos = b.pos, uvg = b.uvg, idx = b.idx;
      const vtx = (vi, out) => { const z = pos[vi * 3 + 2]; out.set(pos[vi * 3], pos[vi * 3 + 1], k > 0 ? z + uvg[vi * 4 + 3] * k : Math.max(z, 0)); return out; };
      for (let p = 0; p < P.length; p += 10) {
        // quick reject: distance from the ray to the building's vertical axis
        const cx = P[p], cy = P[p + 1], top = P[p + 2] * k + P[p + 3], rad = Math.sqrt(P[p + 6]) * 0.9 + 4;
        const wx = cx - ro.x, wy = cy - ro.y, h2 = rd.x * rd.x + rd.y * rd.y; if (h2 < 1e-9) continue;
        const s = (wx * rd.x + wy * rd.y) / h2; if (s < 0) continue;
        if (Math.hypot(ro.x + rd.x * s - cx, ro.y + rd.y * s - cy) > rad) continue;
        if (ro.z + rd.z * Math.max(0, s - rad * 2) < P[p + 2] * k - 5 && ro.z + rd.z * (s + rad * 2) > top + 5) continue;
        const i0 = P[p + 8], n = P[p + 9];
        for (let q = i0; q < i0 + n; q += 3) {
          vtx(idx[q], va); vtx(idx[q + 1], vb); vtx(idx[q + 2], vc);
          e1.subVectors(vb, va); e2.subVectors(vc, va); pv.crossVectors(rd, e2); const det = e1.dot(pv); if (Math.abs(det) < 1e-9) continue;
          const id = 1 / det; tv.subVectors(ro, va); const u = tv.dot(pv) * id; if (u < 0 || u > 1) continue;
          qv.crossVectors(tv, e1); const v = rd.dot(qv) * id; if (v < 0 || u + v > 1) continue;
          const d = e2.dot(qv) * id; if (d > 0 && (!best || d < best.d)) best = { d, t, p };
        }
      }
    }
    if (!best) { if (st.sel) clearSel(); return null; }
    const t = best.t, P = t.data.picks, p = best.p, i0 = P[p + 8], n = P[p + 9];
    // highlight it
    clearSel();
    const geo = new THREE.BufferGeometry(), b = t.data.bld;
    let lo = Infinity, hi = -1; for (let q = i0; q < i0 + n; q++) { const v = b.idx[q]; if (v < lo) lo = v; if (v > hi) hi = v; }
    geo.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(lo * 3, hi * 3 + 3), 3));
    geo.setAttribute('aUvg', new THREE.BufferAttribute(b.uvg.slice(lo * 4, hi * 4 + 4), 4));
    geo.setAttribute('aWin', new THREE.BufferAttribute(b.win.slice(lo * 2, hi * 2 + 2), 2));
    const ix = new Uint32Array(n); for (let q = 0; q < n; q++) ix[q] = b.idx[i0 + q] - lo; geo.setIndex(new THREE.BufferAttribute(ix, 1));
    geo.boundingSphere = t.bldMesh.geometry.boundingSphere;
    const m = new THREE.Mesh(geo, MAT.sel); m.renderOrder = 5; t.group.add(m); st.sel = { mesh: m, tile: t };
    map.triggerRepaint();
    const ll = (() => { const v = new THREE.Vector3(P[p], P[p + 1], 0).applyMatrix4(t.group.matrixWorld); return localToLL(v.x, v.y); })();
    return { lng: ll[0], lat: ll[1], height: P[p + 3], minHeight: P[p + 4], estimated: !!P[p + 5], area: P[p + 6], pitched: !!P[p + 7], ground: P[p + 2] };
  }

  /* ---------- public ---------- */
  function addLayer() { if (layerAdded) return; map.addLayer(layer, opt.beforeId && map.getLayer(opt.beforeId) ? opt.beforeId : undefined); layerAdded = true; }
  return {
    enable() { st.enabled = true; addLayer(); map.triggerRepaint(); },
    disable() { st.enabled = false; st.active = false; status(); if (opt.onActive) opt.onActive(false); clearSel(); map.triggerRepaint(); },
    setAnimate(v) { st.animate = !!v; map.triggerRepaint(); },
    setShadows(v) { st.shadows = !!v; st.sunAt = 0; map.triggerRepaint(); },
    setFlight(v) { st.flight = !!v; },
    setTime(ms) { st.when = ms; st.sunAt = 0; map.triggerRepaint(); },
    pick, clearSel,
    get active() { return st.active; },
    stats() { let b = 0, tris = 0; for (const t of st.tiles.values()) if (t.data) { b += t.data.n; tris += t.data.bld.idx.length / 3; } return { tiles: st.tiles.size, loaded: [...st.tiles.values()].filter(t => t.data).length, buildings: b, tris, cars: sim.veh.length, trains: sim.trains.length, shuttles: sim.shuttles.length, sunEl: st.sunEl, k: st.k, active: st.active }; }
  };
}
