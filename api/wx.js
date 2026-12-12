/* Dounya Explorer: one shared copy of the weather for the globe view.

   The globe is the first thing every visitor sees, and its wind and temperature need a forecast at 240
   points around the planet. If every visitor asked the free weather service (Open-Meteo) for those points,
   a busy day would use up the service's free allowance within minutes. So the site asks once an hour, here,
   and every visitor downloads this copy instead. The hosting network keeps the answer for an hour, so this
   code runs about once an hour per region, however many people visit.

   The answer is packed small (one byte per value, about 60 KB before compression):
     { v: 2, at, step, iy0, iy1, ix0, ix1, t0, n, vars: [name, ...], q: [[scale, offset], ...], data: base64 }
   data holds, for each point (rows south to north, columns west to east) and each variable, n values, one
   every 3 hours from t0; a value is byte / scale + offset, and byte 255 means "no value".

   It takes no parameters, so it cannot be used to fetch anything else.
   If the site ever gets a paid Open-Meteo plan, put its key in the OPEN_METEO_KEY setting of the project. */
const VARS = ['temperature_2m', 'wind_speed_10m', 'wind_direction_10m'];
const Q = [[2, -80], [1, 0], [0.5, 0]]; // half a degree from -80 °C, 1 km/h, 2 degrees of direction
const STEP = 15, IY0 = -4, IY1 = 5, IX0 = -12, IX1 = 11, DAYS = 10;
const FRESH = 60 * 60000, USABLE = 3 * 60 * 60000;
let memo = null, busy = null;

async function build() {
  const pts = [];
  for (let iy = IY0; iy <= IY1; iy++) for (let ix = IX0; ix <= IX1; ix++) pts.push([iy * STEP, ix * STEP]);
  const key = process.env.OPEN_METEO_KEY;
  const base = key ? 'https://customer-api.open-meteo.com/v1/forecast' : 'https://api.open-meteo.com/v1/forecast';
  const batches = []; for (let i = 0; i < pts.length; i += 80) batches.push(pts.slice(i, i + 80));
  const parts = await Promise.all(batches.map(async b => {
    const url = `${base}?latitude=${b.map(p => p[0])}&longitude=${b.map(p => p[1])}&hourly=${VARS}&forecast_days=${DAYS}&temporal_resolution=hourly_3&timezone=GMT` + (key ? '&apikey=' + encodeURIComponent(key) : '');
    const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error('weather service answered ' + r.status);
    const d = await r.json(), list = Array.isArray(d) ? d : [d];
    if (list.length !== b.length) throw new Error('weather service sent ' + list.length + ' of ' + b.length + ' points');
    return list;
  }));
  const list = parts.flat(), time = list[0].hourly.time, n = time.length;
  const bytes = Buffer.alloc(list.length * VARS.length * n, 255);
  list.forEach((x, p) => {
    if (x.hourly.time[0] !== time[0]) throw new Error('points do not share one clock');
    VARS.forEach((k, v) => {
      const a = x.hourly[k] || [], [scale, off] = Q[v], at = (p * VARS.length + v) * n;
      for (let i = 0; i < n; i++) if (a[i] != null) bytes[at + i] = Math.max(0, Math.min(254, Math.round((a[i] - off) * scale)));
    });
  });
  return { v: 2, at: Date.now(), step: STEP, iy0: IY0, iy1: IY1, ix0: IX0, ix1: IX1, t0: Date.parse(time[0] + 'Z'), n, vars: VARS, q: Q, data: bytes.toString('base64') };
}

module.exports = async (req, res) => {
  const now = Date.now();
  try {
    if (!memo || now - memo.at > FRESH) {
      busy = busy || build().finally(() => { busy = null; });
      memo = await busy;
    }
  } catch (e) {
    // the weather service is busy or down: an older copy is still good for a few hours
    if (!memo || now - memo.at > USABLE) {
      res.statusCode = 502;
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'weather unavailable' }));
      return;
    }
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600, stale-while-revalidate=3600');
  res.end(JSON.stringify(memo));
};
