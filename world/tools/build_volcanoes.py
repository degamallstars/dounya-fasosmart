"""Build world/data/volcanoes.json and volcanoes-d.json from the Smithsonian
Global Volcanism Program (GVP) WFS service.

Sources (download first, into SRC):
  holocene.json  https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=GVP-VOTW:Smithsonian_VOTW_Holocene_Volcanoes&outputFormat=application/json
  e1960.json     https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=GVP-VOTW:E3WebApp_Eruptions1960&outputFormat=application/json
Usage: python3 -I build_volcanoes.py SRC_DIR OUT_DIR
"""
import json, sys, datetime, os

src, out = sys.argv[1], sys.argv[2]
hol = json.load(open(os.path.join(src, 'holocene.json')))['features']
eru = json.load(open(os.path.join(src, 'e1960.json')))['features']

ongoing, vei = {}, {}
for f in eru:
    p = f['properties']
    n = str(p.get('VolcanoNumber'))
    try:
        v = int(p.get('ExplosivityIndexMax'))
        vei[n] = max(vei.get(n, -1), v)
    except (TypeError, ValueError):
        pass
    if str(p.get('ContinuingEruption')).lower() == 'true':
        s = p.get('StartDate') or ''
        ongoing[n] = f"{s[:4]}-{s[4:6]}-{s[6:8]}" if len(s) >= 8 else (s[:4] or '')

rows, det = [], {}
for f in hol:
    p = f['properties']
    lon, lat = p.get('Longitude'), p.get('Latitude')
    if lon is None or lat is None:
        continue
    n = str(p['Volcano_Number'])
    y = p.get('Last_Eruption_Year')
    if n in ongoing:
        st = 'E'
    elif y is not None and y >= 1900:
        st = 'R'
    elif y is not None:
        st = 'H'
    else:
        st = 'U'
    rows.append([round(lon, 4), round(lat, 4), p['Volcano_Name'], p.get('Primary_Volcano_Type') or '',
                 y, p.get('Country') or '', p.get('Elevation'), st, int(n)])
    d = {
        'region': ', '.join(x for x in [p.get('Subregion'), p.get('Region')] if x),
        'landform': p.get('Volcanic_Landform') or '',
        'setting': p.get('Tectonic_Setting') or '',
        'rock': p.get('Major_Rock_Type') or '',
        'evidence': p.get('Evidence_Category') or '',
        'summary': (p.get('Geological_Summary') or '').strip(),
        'url': f'https://volcano.si.edu/volcano.cfm?vn={n}',
    }
    if n in ongoing:
        d['erupting'] = 'Eruption continuing, started ' + ongoing[n]
    if n in vei:
        d['vei'] = str(vei[n])
    det[n] = {k: v for k, v in d.items() if v}

meta = {'generated': datetime.date.today().isoformat(),
        'source': 'Smithsonian Institution Global Volcanism Program, Volcanoes of the World',
        'url': 'https://volcano.si.edu/',
        'rows': rows}
json.dump(meta, open(os.path.join(out, 'volcanoes.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
json.dump(det, open(os.path.join(out, 'volcanoes-d.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
from collections import Counter
print(len(rows), Counter(r[7] for r in rows))
