#!/usr/bin/env python3
"""Build the worldwide "mines & minerals" layer for the world map app.

Outputs (relative to this file):
  ../data/mines.json            compact row table (<= 7 MB raw)
  ../data/mines-d/<n>.json      lazily loaded detail buckets, {"<key>": {...}}, key // 1000 == n

Sources (all public USGS data):
  0  USGS Mineral Resources Data System (MRDS), final release
       https://mrdata.usgs.gov/mrds/
       https://mrdata.usgs.gov/mrds/mrds-csv.zip        -> <SRC>/csv/mrds.csv
       https://mrdata.usgs.gov/mrds/rdbms-tab-all.zip   -> <SRC>/all/*.txt (relational tables)
  1  Compilation of Geospatial Data (GIS) for the Mineral Industries and Related Infrastructure of Africa
       https://www.sciencebase.gov/catalog/item/607611a9d34e018b3201cbbf   (Africa_GIS.gdb.zip)
  2  ... of Select Countries in the Indo-Pacific
       https://www.sciencebase.gov/catalog/item/65caa1aed34ef4b119cb3427   (INDOPAC_GIS.gdb.zip)
  3  ... of Select Countries in Southwest Asia
       https://www.sciencebase.gov/catalog/item/63891269d34ed907bf78e9cc   (SWAsia_GIS.gdb.zip)
  4  ... of the People's Republic of China
       https://www.sciencebase.gov/catalog/item/64348094d34ee8d4add91365   (CHN_GIS.gdb.zip)
  5  ... of Latin America and the Caribbean (OFR 2017-1079)
       https://www.sciencebase.gov/catalog/item/5804d720e4b0824b2d1c19c6
       facilities  https://www.sciencebase.gov/catalog/item/5809354ee4b0f497e78f3f02 (MINFAC_LAC.csv)
       exploration https://www.sciencebase.gov/catalog/item/58093596e4b0f497e78f3f0e (EXPLORE_LAC.csv)
  6  USGS 2024 Minerals Yearbook, vol. III, global mineral facilities table (no coordinates;
     used only to update status / capacity / operator / owners of located records)
       https://www.sciencebase.gov/catalog/item/6a8490171ba49b3133cd8055   (2024MYBv3_Facilities_table.csv -> <SRC>/fac2024.csv)

Only point layers about mineral facilities (mines, quarries, brine operations, processing
plants), deposits and exploration/development projects are used. Oil & gas fields,
refineries, LNG, ports, power, pipelines, rail and resource-assessment polygons are skipped.

Usage:
  python3 -I world/tools/build_mines.py [--src DIR] [--download]
  --src       folder holding the downloads (default: $MINES_SRC or the scratch folder below)
  --download  fetch any missing source file first (each into its own sub-folder)

Downloaded data is treated as untrusted input: it is only parsed (CSV / tab text / File
Geodatabase via pyogrio's bundled GDAL), never executed. Requires pandas + pyogrio.
"""
import argparse
import collections
import datetime
import gzip
import json
import math
import os
import re
import struct
import sys
import unicodedata
import urllib.request
import zipfile
from pathlib import Path

import pandas as pd
import pyogrio.raw
import warnings

warnings.filterwarnings("ignore")

DEFAULT_SRC = "/tmp/claude-0/s/561154471384/scratchpad/mrds"
OUT_DIR = Path(__file__).resolve().parent.parent / "data"
MAX_MAIN_BYTES = 6_985_000   # hard limit 7,000,000 bytes
MAX_BUCKET_BYTES = 590_000
BUCKET = 1000

SB = "https://www.sciencebase.gov/catalog/item/"
SOURCES = [
    {"name": "USGS Mineral Resources Data System (MRDS)", "years": "records mostly 1900s–2011 (final release 2011, tables 2019)",
     "url": "https://mrdata.usgs.gov/mrds/"},
    {"name": "USGS Mineral Industries GIS of Africa (facilities 2018 Minerals Yearbook; exploration and deposits)", "years": "2017–2018",
     "url": SB + "607611a9d34e018b3201cbbf"},
    {"name": "USGS Mineral Industries GIS of the Indo-Pacific (facilities 2019 Minerals Yearbook; exploration and development)", "years": "2019–2022",
     "url": SB + "65caa1aed34ef4b119cb3427"},
    {"name": "USGS Mineral Industries GIS of Southwest Asia (facilities 2018 Minerals Yearbook; exploration and deposits)", "years": "2005–2018",
     "url": SB + "63891269d34ed907bf78e9cc"},
    {"name": "USGS Mineral Industries GIS of China (facilities 2019 Minerals Yearbook; exploration and deposits)", "years": "2005–2022",
     "url": SB + "64348094d34ee8d4add91365"},
    {"name": "USGS Mineral Industries GIS of Latin America and the Caribbean (facilities and exploration)", "years": "2013–2015",
     "url": SB + "5804d720e4b0824b2d1c19c6"},
    {"name": "USGS 2024 Minerals Yearbook, vol. III, global mineral facilities (updates status, capacity and owners of matched sites)", "years": "2024",
     "url": SB + "6a8490171ba49b3133cd8055"},
]
SRC_MRDS, SRC_AFR, SRC_IND, SRC_SWA, SRC_CHN, SRC_LAC, SRC_F24 = range(7)

DOWNLOADS = {  # relative path under SRC -> url (zip files are extracted next to them)
    "csv/mrds.csv": "https://mrdata.usgs.gov/mrds/mrds-csv.zip",
    "all/Resources.txt": "https://mrdata.usgs.gov/mrds/rdbms-tab-all.zip",
    "fac2024.csv": "https://www.sciencebase.gov/catalog/file/get/6a8490171ba49b3133cd8055?name=2024MYBv3_Facilities_table.csv",
    "dl_africa/Africa_GIS.gdb.zip": "https://www.sciencebase.gov/catalog/file/get/607611a9d34e018b3201cbbf?f=__disk__30%2F8a%2Fb1%2F308ab140de2e0a1384172068209374d19ae4a65a",
    "dl_indopac/INDOPAC_GIS.gdb.zip": "https://www.sciencebase.gov/catalog/file/get/65caa1aed34ef4b119cb3427?f=__disk__7e%2F39%2Fc4%2F7e39c456982e2fd5f0d58e3b806e2fcde3b0cc1b",
    "dl_swasia/SWAsia_GIS.gdb.zip": "https://www.sciencebase.gov/catalog/file/get/63891269d34ed907bf78e9cc?f=__disk__a0%2Fb1%2F1e%2Fa0b11e70124e238ecab44c55754d3730ad44a896",
    "dl_china/CHN_GIS.gdb.zip": "https://www.sciencebase.gov/catalog/file/get/64348094d34ee8d4add91365?f=__disk__fc%2F26%2F62%2Ffc2662c138822d6c96790793a6f905938bcaed15",
    "dl_lac/MINFAC_LAC.csv": "https://www.sciencebase.gov/catalog/file/get/5809354ee4b0f497e78f3f02?f=__disk__11%2F05%2F9a%2F11059a104cefcf72b29555043717214b1bb33cad",
    "dl_lac/EXPLORE_LAC.csv": "https://www.sciencebase.gov/catalog/file/get/58093596e4b0f497e78f3f0e?f=__disk__dc%2F45%2F09%2Fdc4509c560d306707ed160dabf10b348f87eac81",
}

GROUPS = ["Gold", "Silver", "Copper", "Iron", "Aluminum", "Lead & zinc", "Nickel & cobalt", "Lithium",
          "Manganese", "Chromium", "Uranium", "Platinum group", "Tin, tungsten & tantalum", "Rare earths",
          "Other metals", "Phosphate & potash", "Diamonds & gems", "Coal", "Cement & industrial minerals",
          "Construction materials", "Other"]
G = {g: i for i, g in enumerate(GROUPS)}

# canonical commodity -> group
COMMODITY_GROUP = {}
for grp, names in [
    ("Gold", ["Gold"]), ("Silver", ["Silver"]), ("Copper", ["Copper"]),
    ("Iron", ["Iron ore", "Steel"]),
    ("Aluminum", ["Bauxite", "Alumina", "Aluminum"]),
    ("Lead & zinc", ["Lead", "Zinc"]), ("Nickel & cobalt", ["Nickel", "Cobalt"]),
    ("Lithium", ["Lithium"]), ("Manganese", ["Manganese"]), ("Chromium", ["Chromium"]),
    ("Uranium", ["Uranium"]), ("Platinum group", ["Platinum-group metals"]),
    ("Tin, tungsten & tantalum", ["Tin", "Tungsten", "Tantalum"]),
    ("Rare earths", ["Rare earths"]),
    ("Other metals", ["Molybdenum", "Vanadium", "Titanium", "Zirconium", "Niobium", "Antimony", "Mercury",
                      "Bismuth", "Arsenic", "Beryllium", "Cadmium", "Gallium", "Germanium", "Indium",
                      "Magnesium", "Rhenium", "Selenium", "Tellurium", "Hafnium", "Cesium", "Rubidium",
                      "Thallium", "Thorium", "Silicon", "Ferroalloys", "Radium"]),
    ("Phosphate & potash", ["Phosphate", "Potash", "Fertilizers"]),
    ("Diamonds & gems", ["Diamond", "Gemstones"]),
    ("Coal", ["Coal", "Coke", "Peat"]),
    ("Cement & industrial minerals", ["Cement", "Lime", "Limestone", "Dolomite", "Gypsum", "Salt", "Barite",
                                      "Fluorspar", "Feldspar", "Kaolin", "Bentonite", "Fire clay", "Ball clay",
                                      "Mica", "Talc", "Graphite", "Asbestos", "Diatomite", "Magnesite", "Boron",
                                      "Soda ash", "Sodium sulfate", "Sodium compounds", "Silica", "Sulfur",
                                      "Vermiculite", "Perlite", "Zeolites", "Wollastonite", "Kyanite", "Olivine",
                                      "Abrasives", "Iodine", "Bromine", "Strontium", "Mineral pigments",
                                      "Glass & mineral wool", "Nepheline syenite"]),
    ("Construction materials", ["Sand and gravel", "Crushed stone", "Dimension stone", "Stone", "Common clay",
                                "Pumice & volcanic materials", "Sand", "Lightweight aggregate"]),
    ("Other", ["Nitrogen", "Oil shale & bitumen", "Chemicals", "Unspecified"]),
]:
    for n in names:
        COMMODITY_GROUP[n] = G[grp]

FUEL = "__fuel__"   # commodity marker for oil/gas/geothermal etc. (records with only these are skipped)

# ordered (regex, canonical or list) rules applied to a lower-cased, accent-free commodity string
RULES = [
    (r"oil shale|oil sands|tar sands|asphalt|gilsonite|bitumen", "Oil shale & bitumen"),
    (r"aggregate, light|light ?weight aggregate", "Lightweight aggregate"),
    (r"^(petroleum|crude|natural gas|natural shale gas|shale gas|gas|lng|lpg|condensate|methanol|hydrogen|helium|"
     r"synthetic fuels?|geothermal|carbon dioxide|water|refined petroleum|shale oil|liquefied natural gas|"
     r"petrochemicals?|oil)\b", FUEL),
    (r"heavy min|mineral sands", ["Titanium", "Zirconium"]),
    (r"^lead and zinc|^lead, zinc|^zinc, lead", ["Lead", "Zinc"]),
    (r"^lead and silver", ["Lead", "Silver"]),
    (r"niobium.*tantalum|tantalum.*niobium|coltan|columbite", ["Tantalum", "Niobium"]),
    (r"^nickel, iron", ["Nickel", "Iron ore"]),
    (r"sand and gravel, industrial|frac sand|silica|glass sand|sand \(glass\)|quartz|tripoli|flint", "Silica"),
    (r"sand and gravel|^gravel|stone \(sand and gravel\)", "Sand and gravel"),
    (r"^gold", "Gold"), (r"^silver", "Silver"),
    (r"^copper", "Copper"),
    (r"pig iron|direct-reduced|steel|^iron and steel", "Steel"),
    (r"iron oxide pigment|ochre|mineral pigment|titanium, pigment", "Mineral pigments"),
    (r"^iron|magnetite|^taconite|hematite", "Iron ore"),
    (r"bauxite|high alumina clay", "Bauxite"), (r"^alumina", "Alumina"), (r"^alumin", "Aluminum"),
    (r"^lead", "Lead"), (r"^zinc|sphalerite", "Zinc"),
    (r"^nickel", "Nickel"), (r"^col?balt", "Cobalt"),
    (r"^lithium", "Lithium"),
    (r"mangan", "Manganese"),
    (r"chrom", "Chromium"),
    (r"^uranium|u3o8", "Uranium"),
    (r"platinum|palladium|rhodium|iridium|osmium|ruthenium|^pge", "Platinum-group metals"),
    (r"^tin\b", "Tin"), (r"tungsten|wolfram", "Tungsten"), (r"tantal", "Tantalum"),
    (r"rare.earth|^ree$|cerium|yttrium|scandium|lanthan|neodym|monazite|bastnasite", "Rare earths"),
    (r"molybd", "Molybdenum"), (r"vanad", "Vanadium"),
    (r"titan|ilmenite|rutile|leucoxene", "Titanium"),
    (r"zircon", "Zirconium"), (r"niob|columbium", "Niobium"), (r"antimon", "Antimony"), (r"mercury", "Mercury"),
    (r"bismuth", "Bismuth"), (r"arsenic", "Arsenic"), (r"beryll|^beryl$", "Beryllium"), (r"cadmium", "Cadmium"),
    (r"gallium", "Gallium"), (r"germanium", "Germanium"), (r"indium", "Indium"),
    (r"magnesite|magnesia|magnesium compounds", "Magnesite"), (r"magnesium", "Magnesium"),
    (r"rhenium", "Rhenium"), (r"selenium", "Selenium"), (r"tellurium", "Tellurium"), (r"hafnium", "Hafnium"),
    (r"c(a)?esium", "Cesium"), (r"rubidium", "Rubidium"), (r"thallium", "Thallium"), (r"thorium", "Thorium"),
    (r"radium|technetium", "Radium"),
    (r"ferrosilicon|^silicon", "Silicon"), (r"ferroalloy", "Ferroalloys"),
    (r"phosph|apatite", "Phosphate"), (r"potash|potassium|sylvite|carnallite", "Potash"),
    (r"fertili", "Fertilizers"),
    (r"diamond", "Diamond"),
    (r"gem|ruby|sapphire|emerald|tanzanite|tourmaline|aquamarine|amethyst|topaz|opal|agate|labradorite|lapis|"
     r"jade|spinel|amazonite|epidote|peridot|semiprecious|morganite|garnet \(gem", "Gemstones"),
    (r"^coke", "Coke"), (r"coal|lignite|anthracite|bituminous", "Coal"), (r"^peat", "Peat"),
    (r"cement|clinker", "Cement"), (r"^lime$|^lime\b|quicklime|hydrated lime", "Lime"),
    (r"limestone \(dolomite\)|^dolomite", "Dolomite"),
    (r"limestone \(marble|stone \(marble|^marble|travertine|aragonite|stone, dimension|dimension|granite|slate|"
     r"flagstone|stone \(building|stone \(facing|serpentine|sandstone, dimension", "Dimension stone"),
    (r"limestone, crushed|stone, crushed|crushed|aggregates?$|^basalt|sandstone|stone \(quartzose", "Crushed stone"),
    (r"limestone|calcium carbonate|^calcium$|stone \(fluxstone|cement rock|carbonatite", "Limestone"),
    (r"gypsum|anhydrite|alabaster", "Gypsum"),
    (r"^salt|halite|^sodium$|^soda$", "Salt"),
    (r"soda ash|sodium carbonate|trona", "Soda ash"), (r"sodium sulfate", "Sodium sulfate"),
    (r"barite|barium", "Barite"), (r"fluor", "Fluorspar"), (r"feldspar", "Feldspar"),
    (r"kaolin|clay \(china\)", "Kaolin"),
    (r"bentonite|fuller|montmorillonite|hectorite|attapulgite", "Bentonite"),
    (r"fire clay|refractory|clay \(fire\)", "Fire clay"), (r"ball clay", "Ball clay"),
    (r"brick|common clay|^clays?$|clay \(brick\)|^chlorite$|bloating", "Common clay"),
    (r"^mica", "Mica"), (r"talc|soapstone|pyrophyllite|steatite", "Talc"), (r"graphite", "Graphite"),
    (r"asbestos", "Asbestos"), (r"diatomite|kieselguhr", "Diatomite"), (r"boron|borate", "Boron"),
    (r"sulfur|sulphur|pyrite|sulfuric", "Sulfur"), (r"vermiculite", "Vermiculite"), (r"perlite", "Perlite"),
    (r"zeolite", "Zeolites"), (r"wollastonite", "Wollastonite"),
    (r"kyanite|andalusite|sillimanite|mullite", "Kyanite"), (r"olivine", "Olivine"),
    (r"garnet|corundum|emery|abrasive|staurolite", "Abrasives"),
    (r"iodine", "Iodine"), (r"bromine", "Bromine"), (r"strontium|celestite", "Strontium"),
    (r"glass|rockwool|mineral wool", "Glass & mineral wool"), (r"nepheline", "Nepheline syenite"),
    (r"pumic|volcanic|scoria|cinder|tuff", "Pumice & volcanic materials"),
    (r"^sand$", "Sand"), (r"^stone", "Stone"),
    (r"nitrogen|nitrate|ammonia|urea|nirtolime", "Nitrogen"),
    (r"caustic|chlorine|carbon|sulfides", "Chemicals"),
]
RULES = [(re.compile(p), v) for p, v in RULES]
CONSTRUCTION = {n for n, g in COMMODITY_GROUP.items() if g == G["Construction materials"]}

# rough USD per metric ton, only used to pick the primary commodity of multi-commodity facilities
PRICE = {"Gold": 6e7, "Platinum-group metals": 3e7, "Rhodium": 1e8, "Silver": 8e5, "Copper": 9e3, "Nickel": 1.7e4,
         "Cobalt": 3e4, "Zinc": 2.7e3, "Lead": 2e3, "Tin": 2.5e4, "Tungsten": 3e4, "Tantalum": 2e5, "Uranium": 1.3e5,
         "Lithium": 1.5e4, "Molybdenum": 4e4, "Iron ore": 100, "Steel": 600, "Coal": 100, "Manganese": 5e3,
         "Chromium": 1e3, "Diamond": 5e8, "Gemstones": 1e6, "Aluminum": 2.4e3, "Alumina": 400, "Bauxite": 50,
         "Cement": 100, "Sand and gravel": 10, "Crushed stone": 15}


def strip_accents(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def clean(v):
    """Normalise a raw field value to a stripped string ('' for null markers)."""
    if v is None:
        return ""
    if isinstance(v, float):
        if math.isnan(v):
            return ""
        if v == int(v):
            v = int(v)
    s = re.sub(r"\s+", " ", str(v)).strip()
    if s.lower() in ("<null>", "null", "nan", "none", "na", "n/a", "-999", "-999.0", "-999.999", "unknown", "unspecified"):
        return ""
    return s


def num(v):
    try:
        x = float(str(v).replace(",", "").strip())
    except (TypeError, ValueError):
        return None
    if math.isnan(x) or x <= -999 or x < 0:
        return None
    return x


def fmt_num(v):
    if v >= 1e9:
        return f"{v / 1e9:.3g} billion"
    if v >= 1e6:
        return f"{v / 1e6:.3g} million"
    if v >= 100:
        return f"{v:,.0f}"
    if v >= 1:
        return f"{v:.2f}".rstrip("0").rstrip(".")
    if v == 0:
        return "0"
    return f"{v:.3g}"


def norm_commodity(raw, product=""):
    """Raw commodity text -> list of canonical names (FUEL marker for oil/gas)."""
    s = strip_accents(clean(raw)).lower().strip(" .;")
    if not s:
        return []
    if s == "ferroalloys" and product:
        p = product.lower()
        for k, v in (("chrom", "Chromium"), ("mangan", "Manganese"), ("silic", "Silicon"), ("nickel", "Nickel"),
                     ("vanad", "Vanadium"), ("niob", "Niobium"), ("molyb", "Molybdenum"), ("titan", "Titanium")):
            if k in p:
                return [v]
    for rx, v in RULES:
        if rx.search(s):
            return list(v) if isinstance(v, list) else [v]
    if "," in s or " and " in s:
        out = []
        for part in re.split(r",| and ", s):
            if part.strip():
                for c in norm_commodity(part):
                    if c not in out:
                        out.append(c)
        if out:
            return out
    return ["Unspecified"]


def norm_country(s):
    s = strip_accents(clean(s)).lower().replace("&", "and")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"^the |, the$| the$", "", s).strip()
    return {
        "cote d ivoire": "cote divoire", "ivory coast": "cote divoire", "myanmar": "burma",
        "korea south": "south korea", "republic of korea": "south korea", "korea north": "north korea",
        "russian federation": "russia", "czech republic": "czechia", "turkiye": "turkey", "swaziland": "eswatini",
        "macedonia": "north macedonia", "cape verde": "cabo verde", "east timor": "timor leste",
        "bahamas the": "bahamas", "gambia the": "gambia", "viet nam": "vietnam", "lao pdr": "laos",
        "democratic republic of the congo": "congo kinshasa", "republic of the congo": "congo brazzaville",
        "kyrgyz republic": "kyrgyzstan", "slovak republic": "slovakia", "great britain": "united kingdom",
    }.get(s, s)


GENERIC_WORDS = r"(mine|mines|mina|minas|mining|quarry|quarries|pit|pits|deposit|deposits|project|prospect|prospects|" \
                r"occurrence|occurrences|property|claims?|group|workings|operation|operations|open|opencast|" \
                r"underground|area|the|of|de|del|la|le|el|des|du)"
COMMODITY_WORDS = r"(gold|copper|iron ore|iron|coal|diamonds?|uranium|nickel|zinc|lead|tin|phosphate|bauxite|" \
                  r"manganese|chromite|graphite|lithium|cobalt|platinum|silver|tungsten|rare earths?|mineral sands|" \
                  r"heavy mineral sands|limestone|gypsum|salt|potash)"


def norm_name(s):
    s = strip_accents(clean(s)).lower().replace("&", " and ")
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def core_name(s):
    """Name key for de-duplication: generic site words removed ('X Gold Mine' == 'X mine' == 'X')."""
    n = norm_name(s)
    n = re.sub(rf"\b{COMMODITY_WORDS} (mine|mines|project|deposit|prospect|operation|quarry|field|coalfield|plant)\b",
               r"\2", n)
    n = re.sub(rf"\b{GENERIC_WORDS}\b", " ", n)
    return re.sub(r"\s+", " ", n).strip()


def match_name(s):
    """Looser key for matching 2024 facility names: also drops commodity and plant words."""
    n = core_name(s)
    n = re.sub(rf"\b{COMMODITY_WORDS}\b", " ", n)
    n = re.sub(r"\b(plant|refinery|smelter|works|complex|facility|mill|ore|concentrator|small scale|no)\b", " ", n)
    return re.sub(r"\s+", " ", n).strip()


GENERIC_NAME_RX = re.compile(r"^(unnamed|un named|unknown|no name|noname|none|various|several|small scale|artisanal|"
                             r"sand|gravel|sand and gravel|borrow|clay|stone|limestone|shale|cinder|pumice|placer|"
                             r"prospect|occurrence|test|shaft|adit|tunnel|cut|trench|outcrop|section|sec|claim|lode|"
                             r"in|at|near|facility|plants?|mill|refinery|smelter|cement|quarry|county|city|state|"
                             r"[a-z]?\d*|[ivx]+)( |$)")


def is_generic(core):
    if len(re.sub(r"[^a-z]", "", core)) < 3:
        return True
    if GENERIC_NAME_RX.match(core) and len(core.split()) <= 2:
        return True
    return bool(re.search(r"\b(unnamed|unknown|no name)\b", core)) or " in " in f" {core} " or " at " in f" {core} "


def status_code(text):
    t = strip_accents(clean(text)).lower()
    if not t:
        return "U"
    if t in ("production - inactive",) or any(k in t for k in ("c&m", "care and maint", "suspend", "closed", "inactive",
                                                               "idle", "past producer", "abandon")):
        return "I"
    if any(k in t for k in ("construction", "develop", "feasib", "pre-prod", "preproduction", "preliminary", "explor",
                            "prospect", "planned", "commission")):
        return "D"
    if any(k in t for k in ("active", "operat", "producer", "production", "producing", "expansion")):
        return "A"
    if "occurrence" in t:
        return "O"
    return "U"


STATUS_TEXT = {"c&m": "Care and maintenance", "assumed active": "Assumed active"}


def status_text(t):
    t = clean(t)
    return STATUS_TEXT.get(t.lower(), t[:1].upper() + t[1:])


def first_url(*vals):
    for v in vals:
        v = clean(v)
        if v.startswith("http") and "google.com/maps" not in v and "goo.gl" not in v:
            return v.split()[0]
    return ""


def owner_fmt(v):
    """'Company [60%]' -> 'Company 60%'."""
    v = clean(v)
    if not v:
        return ""
    v = re.sub(r"\s*\[\s*([\d.]+)\s*%?\s*\]", r" \1%", v)
    return v[:90]


def year_of(v):
    m = re.search(r"(1[89]\d\d|20\d\d)", clean(v))
    return int(m.group(1)) if m else None


UNIT_ALIASES = {  # capacity unit text -> (multiplier, display unit)
    "metric tons": (1, "metric tons"), "mt": (1, "metric tons"), "thousand metric tons": (1e3, "metric tons"),
    "kmt": (1e3, "metric tons"), "tmt": (1e3, "metric tons"), "million metric tons": (1e6, "metric tons"),
    "million mt": (1e6, "metric tons"), "kilograms": (1, "kilograms"), "kg": (1, "kilograms"),
    "thousand carats": (1e3, "carats"), "carats": (1, "carats"), "cubic meters": (1, "cubic meters"),
    "thousand cubic meters": (1e3, "cubic meters"), "million cubic meters": (1e6, "cubic meters"),
    "thousand bricks": (1e3, "bricks"), "thousand square meters": (1e3, "square meters"),
}


def capacity_line(commodity, product, amount, unit, year, notes=()):
    a = num(amount)
    u = clean(unit).lower()
    if a is None or a == 0 or u not in UNIT_ALIASES:
        return ""
    mult, du = UNIT_ALIASES[u]
    a *= mult
    label = commodity
    p = clean(product)
    if p and norm_name(p) not in (norm_name(commodity), "") and len(p) < 60:
        label += f" ({p[:1].lower() + p[1:] if not p[:2].isupper() else p})"
    s = f"{label}: {fmt_num(a)} {du} per year"
    if commodity in ("Gold", "Silver", "Platinum-group metals") and du in ("kilograms", "metric tons"):
        kg = a * (1000 if du == "metric tons" else 1)
        s += f" (about {fmt_num(round(kg * 32.1507, -2) if kg * 32.15 > 1000 else kg * 32.1507)} troy ounces)"
    extra = [n for n in notes if n]
    if extra:
        s += ", " + ", ".join(extra)
    if year:
        s += f" ({year})"
    return s


def gdb_path(src, sub, name):
    d = Path(src) / sub
    ext = d / "extracted" / name
    if ext.exists():
        return str(ext)
    z = d / (name + ".zip")
    if z.exists():
        return f"/vsizip/{z}/{name}"
    raise FileNotFoundError(f"missing {ext} (or {z}); run with --download")


def read_layer(path, layer):
    meta, _fids, geom, fields = pyogrio.raw.read(path, layer=layer, read_geometry=True)
    df = pd.DataFrame({n: f for n, f in zip(meta["fields"], fields)})
    xs, ys = [], []
    for g in geom:
        x = y = None
        if g is not None and len(g) >= 21:
            bo = "<" if g[0] == 1 else ">"
            t = struct.unpack(bo + "I", g[1:5])[0]
            off = 9 if t & 0x20000000 else 5
            x, y = struct.unpack(bo + "dd", g[off:off + 16])
        xs.append(x)
        ys.append(y)
    df["_x"], df["_y"] = xs, ys
    return df


def valid_xy(lon, lat):
    lon, lat = num_signed(lon), num_signed(lat)
    if lon is None or lat is None or not (-180 <= lon <= 180 and -90 <= lat <= 90) or (abs(lon) < 1e-6 and abs(lat) < 1e-6):
        return None
    return round(lon, 4), round(lat, 4)


def num_signed(v):
    try:
        x = float(str(v).strip())
    except (TypeError, ValueError):
        return None
    return None if math.isnan(x) else x


class Rec:
    __slots__ = ("lon", "lat", "name", "comms", "S", "K", "src", "rank", "d", "country", "tier", "prio", "uid",
                 "mixed", "f24", "merged", "has_data")

    def __init__(self, lon, lat, name, comms, S, K, src, rank, d, country, uid):
        self.lon, self.lat, self.name, self.comms, self.S, self.K = lon, lat, name, comms, S, K
        self.src, self.rank, self.d, self.country, self.uid = src, rank, d, country, uid
        self.tier, self.prio, self.mixed, self.f24, self.merged, self.has_data = 1, 0, False, None, False, False


def add_note(d, note):
    note = clean(note)
    if not note:
        return
    cur = d.get("notes", "")
    if note.lower() in cur.lower():
        return
    d["notes"] = (cur + "; " + note) if cur else note


def uniq(seq):
    out = []
    for x in seq:
        if x and x not in out:
            out.append(x)
    return out


# ----------------------------------------------------------------------------------------------- regional GIS
def regional_facilities(path, layer, src, cfg, stats):
    df = read_layer(path, layer)
    recs = []
    uidcol = "FeatureUID"
    for uid, g in df.groupby(uidcol, sort=False):
        first = g.iloc[0]
        ftypes = " ".join(clean(x) for x in g.get("FeatureTyp", pd.Series(dtype=str)))
        if "Mines and Quarries" in ftypes or "Brine" in ftypes:
            K = "M"
        elif "Mineral Processing" in ftypes:
            K = "P"
        else:
            stats["skipped_oil_gas"] += 1
            continue
        items = []   # (canon, product, amount, unit, notes)
        for _, r in g.iterrows():
            raw = r[cfg["comm"]]
            prod = clean(r[cfg["prod"]]) if cfg["prod"] else ""
            for c in norm_commodity(raw, prod):
                items.append((c, prod, r[cfg["cap"]], r[cfg["unit"]], clean(r[cfg["capnote"]]) if cfg["capnote"] else ""))
        comm_items = [it for it in items if it[0] != FUEL]
        if not comm_items:
            stats["skipped_oil_gas"] += 1
            continue

        def value(it):
            a = num(it[2])
            u = clean(it[3]).lower()
            if a is None or u not in UNIT_ALIASES:
                return 0
            t = a * UNIT_ALIASES[u][0] * (0.001 if UNIT_ALIASES[u][1] == "kilograms" else 1)
            return t * PRICE.get(it[0], 500)
        order = sorted(range(len(comm_items)), key=lambda i: (-value(comm_items[i]), i))
        comms = uniq(comm_items[i][0] for i in order)
        xy = valid_xy(first["_x"], first["_y"]) or valid_xy(first.get("Longitude"), first.get("Latitude"))
        if not xy:
            stats["bad_coords"] += 1
            continue
        year = cfg["year"](first)
        stat_raw = clean(first.get("LocOpStat"))
        d = {"country": clean(first.get("Country")), "admin1": clean(first.get("ADM1"))}
        loc = clean(first.get(cfg["loc"])) if cfg["loc"] else ""
        if loc:
            d["locality"] = loc[:120]
        op = clean(first.get("OperateNam"))
        if op:
            d["operator"] = op[:100]
        owners = uniq(owner_fmt(first.get(c)) for c in cfg["owners"] if c in first)
        if owners and owners != [op]:
            d["owners"] = ", ".join(owners)[:250]
        caps = []
        for i in order:
            c, prod, amt, unit, cn = comm_items[i]
            notes = []
            cn = cn.lower()
            if "e" in cn:
                notes.append("estimated")
            if "c" in cn:
                notes.append("shared with other facilities")
            line = capacity_line(c, prod if prod.lower() not in ("<null>", "unspecified") else "", amt, unit, year, notes)
            if line and line not in caps:
                caps.append(line)
        if caps:
            d["capacity"] = caps[:6]
        if stat_raw:
            d["status"] = status_text(stat_raw)
        for col in cfg.get("memo", []):
            add_note(d, clean(first.get(col))[:200])
        d["url"] = first_url(*[first.get(c) for c in cfg.get("urls", [])]) or SOURCES[src]["url"]
        if year:
            d["updated"] = str(year)
        name = clean(first.get("FeatureNam")) or f"{comms[0]} facility"
        r = Rec(xy[0], xy[1], name, comms, status_code(stat_raw) if stat_raw else "A", K, src, 100, d,
                norm_country(first.get("Country")), f"{src}:{uid}")
        r.mixed = "Mineral Processing" in ftypes and K == "M"
        recs.append(r)
    stats[f"src{src}_facilities"] += len(recs)
    return recs


def regional_points(path, layer, src, kind, cfg, stats):
    """Exploration / development / deposit layers (one row per feature)."""
    df = read_layer(path, layer)
    recs = []
    for _, r in df.iterrows():
        raw = []
        for c in cfg["comms"]:
            if c in r:
                raw.extend(norm_commodity(r[c]))
        comms = uniq(c for c in raw if c != FUEL)
        if not comms:
            stats["skipped_oil_gas"] += 1
            continue
        if kind == "dev":
            ft = clean(r.get("FeatureTyp"))
            if "Oil and Gas" in ft:
                stats["skipped_oil_gas"] += 1
                continue
            K = "P" if "Processing" in ft else ("M" if "Mines" in ft else "X")
        else:
            K = "X"
        xy = valid_xy(r["_x"], r["_y"]) or valid_xy(r.get(cfg.get("lon", "Longitude")), r.get(cfg.get("lat", "Latitude")))
        if not xy:
            stats["bad_coords"] += 1
            continue
        country = clean(r.get(cfg.get("country", "Country")))
        d = {"country": country, "admin1": clean(r.get(cfg.get("adm1", "ADM1")))}
        loc = uniq([clean(r.get(c)) for c in cfg.get("loc", [])])
        if loc:
            d["locality"] = "; ".join(loc)[:140]
        op = clean(r.get("OperateNam"))
        if op:
            d["operator"] = op[:100]
        own = []
        if "OwnerName" in r and clean(r["OwnerName"]):
            o = owner_fmt(r["OwnerName"])
            share = num(r.get("DsgAttr10")) if src == SRC_AFR else None
            if share:
                o += f" {fmt_num(share)}%"
            own.append(o)
            otype = clean(r.get("DsgAttr09")) if src == SRC_AFR else ""
            if "operator" in otype.lower() and not op:
                d["operator"] = owner_fmt(r["OwnerName"])
        for c in ("OwnerName1", "OwnerName2", "OwnerName3", "OwnerName4", "OwnerName5"):
            if c in r:
                own.append(owner_fmt(r[c]))
        own = uniq(own)
        if own and own != [d.get("operator")]:
            d["owners"] = ", ".join(own)[:250]
        if cfg.get("deptype"):
            dt = clean(r.get(cfg["deptype"]))
            if dt:
                d["depositType"] = dt[:120]
        stat_raw = clean(r.get("LocOpStat"))
        if kind == "dep":
            S = "U"
        else:
            S = status_code(stat_raw) if stat_raw else "D"
            if stat_raw.lower() in ("placer",):
                S = "U"
            if kind == "expl" and stat_raw.lower() in ("production", "production - inactive", "expansion",
                                                      "care and maintenance", "closed", "suspended"):
                K = "M"
        if stat_raw:
            d["status"] = status_text(stat_raw)
        elif kind == "dep":
            d["status"] = "Known deposit (operating status not recorded)"
        alt = clean(r.get("NameVar"))
        if alt:
            add_note(d, "Also known as " + alt[:120])
        if src == SRC_SWA and kind == "dep" and clean(r.get("DsgAttr13")).lower() == "yes":
            add_note(d, "Contains a critical mineral")
        d["url"] = first_url(*[r.get(c) for c in cfg.get("urls", [])]) or SOURCES[src]["url"]
        y = cfg["year"](r)
        if y:
            d["updated"] = str(y)
        name = clean(r.get("FeatureNam")) or f"{comms[0]} {('deposit' if kind == 'dep' else 'project')}"
        rank = {"dev": 92, "expl": 90, "dep": 70}[kind]
        recs.append(Rec(xy[0], xy[1], name, comms, S, K, src, rank, d, norm_country(country), f"{src}:{clean(r.get('FeatureUID'))}"))
    stats[f"src{src}_{kind}"] += len(recs)
    return recs


def yr_field(col):
    def f(r):
        return year_of(r.get(col)) if col in r else None
    return f


def deposit_year(r):
    s = clean(r.get("InfSource1"))
    if "PP1802" in s:
        return 2017
    return year_of(s)


def load_regional(src_dir, stats):
    recs = []
    afr = gdb_path(src_dir, "dl_africa", "Africa_GIS.gdb")
    recs += regional_facilities(afr, "AFR_Mineral_Facilities", SRC_AFR, {
        "comm": "DsgAttr02", "prod": "DsgAttr03", "cap": "DsgAttr07", "unit": "DsgAttr08", "capnote": "DsgAttr09",
        "loc": "MemoLoc", "owners": ["OwnerName1", "OwnerName2", "OwnerName3", "OwnerName4"], "memo": ["MemoOther"],
        "year": yr_field("DsgAttr06")}, stats)
    recs += regional_points(afr, "AFR_Mineral_Exploration", SRC_AFR, "expl", {
        "comms": [f"DsgAttr{i:02d}" for i in range(1, 9)], "loc": ["MemoLoc"], "year": yr_field("DsgAttr11")}, stats)
    recs += regional_points(afr, "AFR_Mineral_Deposits", SRC_AFR, "dep", {
        "comms": [f"DsgAttr{i:02d}" for i in range(1, 9)], "deptype": "DsgAttr09", "year": deposit_year}, stats)

    ind = gdb_path(src_dir, "dl_indopac", "INDOPAC_GIS.gdb")
    recs += regional_facilities(ind, "INDOPAC_Mineral_Facilities", SRC_IND, {
        "comm": "DsgAttr01", "prod": "DsgAttr02", "cap": "DsgAttr06", "unit": "DsgAttr07", "capnote": "DsgAttr08",
        "loc": "DsgAttr10", "owners": [f"OwnerName{i}" for i in range(1, 7)], "memo": ["DsgAttr03"],
        "urls": [f"InfSource{i}" for i in range(1, 8)] + ["MemoSource"], "year": lambda r: 2019}, stats)
    recs += regional_points(ind, "INDOPAC_Mineral_Development", SRC_IND, "dev", {
        "comms": [f"DsgAttr{i:02d}" for i in range(1, 7)], "loc": ["DsgAttr08", "MemoLoc"],
        "urls": [f"InfSource{i}" for i in range(1, 10)], "year": yr_field("DsgAttr09")}, stats)
    recs += regional_points(ind, "INDOPAC_Mineral_Exploration", SRC_IND, "expl", {
        "comms": [f"DsgAttr{i:02d}" for i in range(1, 7)], "loc": ["DsgAttr07", "MemoLoc"],
        "urls": [f"InfSource{i}" for i in range(1, 10)], "year": yr_field("DsgAttr09")}, stats)

    swa = gdb_path(src_dir, "dl_swasia", "SWAsia_GIS.gdb")
    recs += regional_facilities(swa, "SWA_Mineral_Facilties", SRC_SWA, {
        "comm": "DsgAttr02", "prod": "DsgAttr03", "cap": "DsgAttr07", "unit": "DsgAttr08", "capnote": "DsgAttr09",
        "loc": "MemoLoc", "owners": ["OwnerName1", "OwnerName2", "OwnerName3", "OwnerName4"],
        "year": yr_field("DsgAttr06")}, stats)
    recs += regional_points(swa, "SWA_Mineral_Exploration", SRC_SWA, "expl", {
        "comms": [f"DsgAttr{i:02d}" for i in range(1, 10)], "loc": ["MemoLoc"], "year": lambda r: None}, stats)
    recs += regional_points(swa, "SWA_Mineral_Deposits", SRC_SWA, "dep", {
        "comms": [f"DsgAttr{i:02d}" for i in range(1, 12)], "deptype": "DsgAttr12", "year": deposit_year}, stats)

    chn = gdb_path(src_dir, "dl_china", "CHN_GIS.gdb")
    recs += regional_facilities(chn, "CHN_Mineral_Facilities", SRC_CHN, {
        "comm": "DsgAttr01", "prod": "DsgAttr02", "cap": "DsgAttr06", "unit": "DsgAttr07", "capnote": "DsgAttr08",
        "loc": "MemoLoc", "owners": [f"OwnerName{i}" for i in range(1, 6)], "memo": ["DsgAttr05"],
        "year": lambda r: 2019}, stats)
    recs += regional_points(chn, "CHN_Mineral_Exploration", SRC_CHN, "expl", {
        "comms": [f"DsgAttr{i:02d}" for i in range(1, 8)], "loc": ["DsgAttr08", "MemoLoc"], "adm1": "AMD1",
        "urls": [f"InfSource{i}" for i in range(1, 9)], "year": yr_field("DsgAttr09")}, stats)
    recs += regional_points(chn, "CHN_Mineral_Deposits", SRC_CHN, "dep", {
        "comms": [f"DsgAttr{i:02d}" for i in range(1, 5)], "deptype": "DsgAttr05", "country": "COUNTRY",
        "lat": "LATITUDE", "lon": "LONGITUDE", "year": deposit_year}, stats)
    # China exploration: OwnerName is the operator/owner text
    return recs


LAC_STATUS = {"A": "Active", "C": "Closed", "CM": "Care and maintenance", "S": "Suspended", "U": "Unknown",
              "UC": "Under construction", "UD": "Under development"}
LAC_PROJ = {"D": "Development", "E": "Exploration", "F": "Feasibility study",
            "P": "Exploration at a producing mine or mine expansion"}


def load_lac(src_dir, stats):
    recs = []
    fac = pd.read_csv(Path(src_dir) / "dl_lac" / "MINFAC_LAC.csv", dtype=str, encoding="cp1252",
                      encoding_errors="replace", keep_default_na=False)
    for fid, g in fac.groupby("FACID", sort=False):
        first = g.iloc[0]
        ft = clean(first["FACTYPE"]).upper()
        if ft in ("OG", "OR"):
            stats["skipped_oil_gas"] += 1
            continue
        K = {"M": "M", "MP": "M", "B": "M", "P": "P"}.get(ft, "M")
        items = []
        for _, r in g.iterrows():
            if clean(r["COMMTYPE"]).lower() == "fuel":
                continue
            for c in norm_commodity(r["COMMODITY"], r["MIN_PROD"]):
                if c != FUEL:
                    items.append((c, clean(r["MIN_PROD"]), r["ANNCAP"], r["UNITS"], clean(r["ECAP"])))
        if not items:
            stats["skipped_oil_gas"] += 1
            continue
        xy = valid_xy(first["DDLONG"], first["DDLAT"])
        if not xy:
            stats["bad_coords"] += 1
            continue
        year = year_of(first["YEAR"])
        comms = uniq(i[0] for i in items)
        d = {"country": clean(first["COUNTRY"]), "admin1": clean(first["ADM1"])}
        if clean(first["LOCDESC"]):
            d["locality"] = clean(first["LOCDESC"])[:140]
        if clean(first["OPERATOR"]):
            d["operator"] = clean(first["OPERATOR"])[:100]
        if clean(first["OWNER"]):
            d["owners"] = re.sub(r",\s*(\d[\d.]*%)", r" \1", clean(first["OWNER"])).replace("; ", ", ")[:250]
        caps = []
        for c, prod, amt, unit, e in items:
            notes = ["estimated"] if e.lower() == "e" else []
            if clean(first["COMBOCAP"]):
                notes.append("shared with other facilities")
            line = capacity_line(c, prod if norm_name(prod) != norm_name(c) else "", amt, unit, year, notes)
            if line and line not in caps:
                caps.append(line)
        if caps:
            d["capacity"] = caps[:6]
        st = clean(first["STATUS"]).upper() or "U"
        d["status"] = LAC_STATUS.get(st, st)
        add_note(d, clean(first["COMMENTS"])[:200])
        d["url"] = SB + "5809354ee4b0f497e78f3f02"
        if year:
            d["updated"] = str(year)
        S = {"A": "A", "C": "I", "CM": "I", "S": "I", "UC": "D", "UD": "D"}.get(st, "U")
        name = clean(first["LOCNAME"]) or f"{comms[0]} facility"
        r = Rec(xy[0], xy[1], name, comms, S, K, SRC_LAC, 80, d, norm_country(first["COUNTRY"]), f"5:{fid}")
        r.mixed = ft == "MP"
        recs.append(r)
    stats["src5_facilities"] += len(recs)
    n0 = len(recs)
    ex = pd.read_csv(Path(src_dir) / "dl_lac" / "EXPLORE_LAC.csv", dtype=str, encoding="cp1252",
                     encoding_errors="replace", keep_default_na=False)
    for _, r in ex.iterrows():
        comms = uniq(c for c in norm_commodity(r["COMM"]) if c != FUEL)
        xy = valid_xy(r["DDLONG"], r["DDLAT"])
        if not comms or not xy:
            continue
        pt = clean(r["PROJTYPE"]).upper()
        d = {"country": clean(r["COUNTRY"]), "admin1": clean(r["ADM1"])}
        if clean(r["OPERATOR"]):
            d["operator"] = clean(r["OPERATOR"])[:100]
        if clean(r["OWNER"]):
            d["owners"] = re.sub(r",\s*(\d[\d.]*%)", r" \1", clean(r["OWNER"])).replace("; ", ", ")[:250]
        d["status"] = LAC_PROJ.get(pt, pt)
        d["url"] = SB + "58093596e4b0f497e78f3f0e"
        y = year_of(r["YEAR"])
        if y:
            d["updated"] = str(y)
        S, K = ("A", "M") if pt == "P" else ("D", "X")
        recs.append(Rec(xy[0], xy[1], clean(r["PROJNAME"]) or "Exploration project", comms, S, K, SRC_LAC, 75, d,
                        norm_country(r["COUNTRY"]), f"5x:{clean(r['FACID'])}"))
    stats["src5_expl"] += len(recs) - n0
    return recs


# --------------------------------------------------------------------------------------------------- MRDS
RES_UNITS = {"mt ore": "metric tons", "mt": "metric tons", "metric tons": "metric tons", "t": "metric tons",
             "tonnes": "metric tons", "tons": "short tons", "short tons": "short tons", "st": "short tons",
             "mt commodity": "metric tons contained", "mt metal": "metric tons contained",
             "kg commodity": "kilograms contained", "g commodity": "grams contained",
             "mt concentrate": "metric tons of concentrate", "cu-m ore": "cubic meters", "liters solution":
             "liters of solution", "pounds": "pounds", "fl": "flasks", "bbls": "barrels"}
GRADE_UNITS = {"wt-pct": "%", "wt%": "%", "wt/pct": "%", "g/mt": " g/t", "g/t": " g/t", "ppm": " ppm",
               "oz/st": " oz/short ton", "g/m3": " g/m³"}
OXIDE_RX = re.compile(r"^[A-Z][a-z]?\d*O\d*$|^[A-Z][a-z]?\d*[A-Z][a-z]?\d*O\d+$|O\d")
RES_CATS = [("proved", "Proved reserves"), ("probable", "Probable reserves"), ("reserves", "Reserves"),
            ("meas", "Measured resource"), ("indic", "Indicated resource"), ("demo", "Demonstrated resource"),
            ("infer", "Inferred resource"), ("tot_resources", "Total resource"), ("tot_endowment", "Total endowment")]
PROD_SIZE = {"L": "large production", "M": "medium production", "S": "small production"}
IMPORTANCE = {"Primary": "Major", "Secondary": "Minor", "Tertiary": "Trace"}
MAS_CAP_UNITS = {"mt ore/day": "metric tons of ore per day", "mt commod/day": "metric tons of commodity per day",
                 "cu-m ore/day": "cubic meters of ore per day", "liter soln/min": "liters of solution per minute"}


def tidy(s, n=120):
    s = clean(s)
    if s.isupper():
        s = s.capitalize() if len(s.split()) > 4 else s.title()
    return s[:n]


def working_line(w):
    """One MRDS Workings row -> 'Underground – Main shaft: length 300 m, depth 120 m; 2 adits ... (1981)'."""
    tp = clean(w.wrk_tp)
    tp = "" if tp == "Unknown" else tp.replace("Surface/Underground", "Surface and underground")
    name = tidy(w.wrk_name, 80)
    if name.lower() in ("unnamed", "none"):
        name = ""
    dims = []
    lab = {"area": "area", "len": "length", "wid": "width", "height": "height", "ovr_len": "overall length",
           "ovr_wid": "overall width", "depth": "depth"}
    v = {k: num(getattr(w, k)) for k in lab}
    u = {k: clean(getattr(w, k + "_u")).lower() for k in lab}

    def rn(x):   # metres converted from feet in the source: 60.96 -> 61
        return fmt_num(round(x)) if x >= 10 else fmt_num(round(x, 1))

    def dim(k):
        if not v[k]:
            return ""
        unit = {"ha": "hectares", "m": "m"}.get(u[k], u[k] or "m")
        return f"{rn(v[k])} {unit}"
    if v["ovr_len"] and v["ovr_wid"]:
        dims.append(f"{rn(v['ovr_len'])} × {rn(v['ovr_wid'])} m overall")
        v["ovr_len"] = v["ovr_wid"] = None
    if v["len"] and v["wid"]:
        dims.append(f"{rn(v['len'])} × {rn(v['wid'])} m")
        v["len"] = v["wid"] = None
    for k in lab:
        s = dim(k)
        if s:
            dims.append(f"{lab[k]} {s}")
    info = clean(w.add_info)
    year = method = ""
    extra = []
    if re.search(r"Year of Information|Mining Method|Number of|Condition of Workings|Capacity\s*:", info):
        kv = {}
        for part in re.split(r"\\n|\\r|\n|\r|;", info):
            if ":" in part:
                k, val = part.split(":", 1)
                kv.setdefault(k.strip().lower(), clean(val))
        year = kv.get("year of information", "")
        mm = re.sub(r"\s+\d+-\d+$", "", kv.get("mining method", "")).lower()
        if mm:
            st = kv.get("status of mining method", "").lower()
            method = (f"{st} " if st in ("proposed", "estimate") else "") + mm
            method = method.replace("estimate ", "estimated ")
        for k, label in (("number of shafts", "shaft"), ("number of adits", "adit"), ("number of inclines", "incline")):
            n = num(kv.get(k))
            if n:
                extra.append(f"{fmt_num(n)} {label}{'s' if n != 1 else ''}")
        for k, label in (("avg. length of adits (m)", "average adit length"), ("length of inclines (m)", "incline length")):
            n = num(kv.get(k))
            if n:
                extra.append(f"{label} {fmt_num(n)} m")
        cond = uniq(kv.get(f"{o} condition of workings", "").lower() for o in ("1st", "2nd", "3rd"))
        cond = [c for c in cond if c and c != "unknown"]
        if cond:
            extra.append("condition: " + ", ".join(cond))
        cap = num(kv.get("capacity"))
        cu = MAS_CAP_UNITS.get(kv.get("capacity units", "").lower())
        if cap and cu:
            extra.append(f"capacity {fmt_num(cap)} {cu}")
    elif info:
        extra.append(info.replace("\\n", " ")[:160])
    head = " – ".join(x for x in (tp, name) if x)
    body = ", ".join(([method] if method else []) + dims + extra)
    if not body and not name:
        return "", method
    s = f"{head}: {body}" if head and body else (head or body)
    if year:
        s += f" ({year})"
    return s[:220], method


def read_tab(src_dir, name, usecols=None):
    return pd.read_csv(Path(src_dir) / "all" / f"{name}.txt", sep="\t", dtype=str, quotechar='"',
                       keep_default_na=False, low_memory=False, usecols=usecols)


def grade_str(grd, units, item, commod):
    g = num(grd)
    u = GRADE_UNITS.get(clean(units).lower())
    if g is None or g == 0 or u is None:
        return ""
    item = clean(item)
    what = item if item and OXIDE_RX.search(item) else (clean(commod).lower() or item)
    return f"{fmt_num(g) if g >= 1 else f'{g:.3g}'}{u} {what}"


def load_mrds(src_dir, stats):
    m = pd.read_csv(Path(src_dir) / "csv" / "mrds.csv", dtype=str, keep_default_na=False, low_memory=False)
    stats["mrds_input"] = len(m)

    # commodities (ordered by importance then line)
    com = read_tab(src_dir, "Commodity", ["dep_id", "line", "commod", "import"])
    imp_rank = {"Primary": 0, "Secondary": 1, "Tertiary": 2}
    com["r"] = com["import"].map(imp_rank).fillna(3)
    com["l"] = pd.to_numeric(com["line"], errors="coerce").fillna(99)
    com = com.sort_values(["dep_id", "r", "l"])
    comms_by = collections.defaultdict(list)
    imp_by = collections.defaultdict(lambda: collections.defaultdict(list))
    for dep, c, imp in zip(com.dep_id, com.commod, com["import"]):
        comms_by[dep].append(c)
        lvl = IMPORTANCE.get(imp, "Other")
        if clean(c) and clean(c) not in imp_by[dep][lvl]:
            imp_by[dep][lvl].append(clean(c))

    # workings, mining / milling methods, host rocks
    wk = read_tab(src_dir, "Workings", ["dep_id", "line", "wrk_tp", "wrk_name", "area", "area_u", "len", "len_u",
                                        "wid", "wid_u", "height", "height_u", "ovr_len", "ovr_len_u", "ovr_wid",
                                        "ovr_wid_u", "depth", "depth_u", "add_info"])
    wk["l"] = pd.to_numeric(wk["line"], errors="coerce").fillna(99)
    workings_by = collections.defaultdict(list)
    wmethod_by = collections.defaultdict(list)
    for w in wk.sort_values(["dep_id", "l"]).itertuples(index=False):
        line, method = working_line(w)
        if line and line not in workings_by[w.dep_id]:
            workings_by[w.dep_id].append(line)
        if method and method not in wmethod_by[w.dep_id]:
            wmethod_by[w.dep_id].append(method)
    deps = read_tab(src_dir, "Deposits", ["dep_id", "min_meth", "mill_meth", "plant_tp", "plant_ident", "sig",
                                          "deposit_size", "rec_tp"])
    meth_by = {r.dep_id: r for r in deps.itertuples(index=False)
               if clean(r.min_meth) not in ("", "Unknown") or clean(r.mill_meth) or clean(r.plant_tp)}
    sig = {dep: (s == "Y", ds, rt) for dep, s, ds, rt in zip(deps.dep_id, deps.sig, deps.deposit_size, deps.rec_tp)}
    del deps
    rocks = read_tab(src_dir, "Rocks", ["dep_id", "rock_line", "rock_cls", "rocku", "first_ord_nm", "second_ord_nm",
                                        "third_ord_nm", "low_name"])
    rocks = rocks[rocks.rock_cls == "Host"]
    host_by = collections.defaultdict(list)
    for r in rocks.itertuples(index=False):
        lith = clean(r.low_name) or clean(r.third_ord_nm) or clean(r.second_ord_nm) or clean(r.first_ord_nm)
        unit = "; ".join(uniq(clean(x) for x in str(r.rocku).split(";")))[:60]
        s = f"{lith} ({unit})" if lith and unit else (lith or unit)
        if s and s not in host_by[r.dep_id]:
            host_by[r.dep_id].append(s)

    # resources
    res = read_tab(src_dir, "Resources")
    rdet = read_tab(src_dir, "Resource_detail", ["dep_id", "yr", "line", "commod", "item", "grd", "grd_units"])
    grades = collections.defaultdict(list)
    for r in rdet.itertuples(index=False):
        gs = grade_str(r.grd, r.grd_units, r.item, r.commod)
        if gs:
            grades[(r.dep_id, r.yr, r.line)].append(gs)
    res_by = collections.defaultdict(list)
    for r in res.itertuples(index=False):
        vals = {k: num(getattr(r, k)) for k, _ in RES_CATS}
        vals = {k: v for k, v in vals.items() if v}
        if not vals:
            continue
        unit = RES_UNITS.get(clean(r.units).lower(), "")
        unit_s = unit if unit else "(units not stated)"
        gr = uniq(grades.get((r.dep_id, r.yr, r.line), []))[:4]
        keep = []
        has = set(vals)
        for k, label in RES_CATS:
            if k not in vals:
                continue
            if k == "reserves" and ({"proved", "probable"} & has) and \
                    abs(vals[k] - vals.get("proved", 0) - vals.get("probable", 0)) < 1:
                continue
            if k == "demo" and ({"meas", "indic"} & has):
                continue
            if k == "tot_resources" and ({"meas", "indic", "demo", "infer"} & has):
                continue
            if k == "tot_endowment" and len(has) > 1:
                continue
            keep.append((k, label))
        rt = clean(r.res_tp)
        yr = clean(r.yr)
        yr = yr if yr not in ("", "0") else ""
        for k, label in keep:
            s = f"{label}{' (' + rt.lower() + ')' if rt and rt.lower() != 'in-situ' else ''}: {fmt_num(vals[k])} {unit_s}"
            if gr:
                s += " @ " + ", ".join(gr)
            if yr:
                s += f" ({yr})"
            res_by[r.dep_id].append((r.best_rec == "Y", int(yr) if yr.isdigit() else 0, s))

    # production
    prod = read_tab(src_dir, "Production", ["dep_id", "yr", "rec", "cum_per", "entry_tp", "mined", "units", "item",
                                            "work_cmt"])
    pdet = read_tab(src_dir, "Production_detail", ["dep_id", "yr", "rec", "commod", "amt", "units", "grd", "grd_units"])
    pamts = collections.defaultdict(list)
    for r in pdet.itertuples(index=False):
        a = num(r.amt)
        u = clean(r.units).lower()
        c = clean(r.commod).lower()
        if a:
            if u == "g":
                u, a = ("metric tons", a / 1e6) if a >= 1e6 else (("kilograms", a / 1e3) if a >= 1e3 else ("grams", a))
            elif u == "mt":
                u = "metric tons"
            elif u == "flasks":
                u = "flasks"
            elif u == "wo3":
                u, c = "metric tons", "WO3"
            elif not u:
                u = "(units not stated)"
            pamts[(r.dep_id, r.yr, r.rec)].append(f"{fmt_num(a)} {u} {c}".replace("  ", " "))
        else:
            gs = grade_str(r.grd, r.grd_units, "", r.commod)
            if gs:
                pamts[(r.dep_id, r.yr, r.rec)].append(f"grade {gs}")
    prod_by = collections.defaultdict(list)
    for r in prod.itertuples(index=False):
        parts = list(uniq(pamts.get((r.dep_id, r.yr, r.rec), [])))[:4]
        mined = num(r.mined)
        mu = {"mt": "metric tons", "g": "grams", "cy": "cubic yards", "cm": "cubic meters"}.get(clean(r.units).lower())
        if mined and mu:
            it = clean(r.item).lower()
            it = {"ore": "ore", "conc": "concentrate", "hg": "mercury"}.get(it, it)
            parts.append(f"{it + ' ' if it else ''}{'mined' if it in ('', 'ore') else 'produced'}: {fmt_num(mined)} {mu}")
        if not parts:
            cmt = clean(r.work_cmt)
            if cmt and re.search(r"\d", cmt):
                parts.append(re.sub(r"\s+", " ", cmt)[:110])
        if not parts:
            continue
        yr = clean(r.yr)
        yr = "" if yr in ("0", "") else yr
        if clean(r.entry_tp) == "C":
            per = clean(r.cum_per)
            label = f"Cumulative {per}" if per else (f"Cumulative to {yr}" if yr else "Cumulative")
        else:
            label = yr or "Year not stated"
        prod_by[r.dep_id].append((clean(r.entry_tp) == "C", int(yr) if yr.isdigit() else 0, f"{label}: " + ", ".join(parts)))

    # ownership
    own = read_tab(src_dir, "Ownership", ["dep_id", "rec", "owner_name", "owner_tp", "pct", "info_yr"])
    own["r"] = pd.to_numeric(own["rec"], errors="coerce").fillna(99)
    own = own.sort_values(["dep_id", "r"])
    owners_by = collections.defaultdict(list)
    for r in own.itertuples(index=False):
        n = re.sub(r"\s{2,}.*$", "", str(r.owner_name)).strip()   # drop trailing addresses
        if clean(n):
            owners_by[r.dep_id].append((clean(n)[:80], clean(r.owner_tp), num(r.pct), year_of(r.info_yr)))

    rep = read_tab(src_dir, "Reporter", ["dep_id", "rpt_date"])
    rep_year = {}
    for dep, dt in zip(rep.dep_id, rep.rpt_date):
        y = year_of(dt)
        if y and y <= 2025 and y > rep_year.get(dep, 0):
            rep_year[dep] = y

    recs = {}
    for r in m.itertuples(index=False):
        xy = valid_xy(r.longitude, r.latitude)
        if not xy:
            stats["bad_coords"] += 1
            continue
        raw = comms_by.get(r.dep_id) or [x for x in (r.commod1, r.commod2, r.commod3) if clean(x)]
        cl = []
        for c in raw:
            cl.extend(norm_commodity(c))
        had_fuel = FUEL in cl
        comms = uniq(c for c in cl if c != FUEL)
        if not comms:
            if had_fuel:
                stats["mrds_skipped_oil_gas_geothermal"] += 1
                continue
            comms = ["Unspecified"]
        dev = clean(r.dev_stat) or "Unknown"
        S = {"Producer": "A", "Past Producer": "I", "Prospect": "D", "Occurrence": "O"}.get(dev, "U")
        K = {"Producer": "M", "Past Producer": "M", "Plant": "P"}.get(dev, "X")
        if clean(r.oper_type) == "Processing Plant" and dev in ("Producer", "Past Producer", "Plant"):
            K = "P"
        d = {"country": clean(r.country), "admin1": clean(r.state)}
        if clean(r.county):
            d["locality"] = clean(r.county)
        ol = owners_by.get(r.dep_id, [])
        ops = [o for o in ol if "operator" in o[1].lower()]
        if ops:
            d["operator"] = ops[0][0]
        ow = [o for o in ol if "owner" in o[1].lower() and o[1].lower() != "operator"]
        if ow and not (len(ow) == 1 and ops and ow[0][0] == ops[0][0]):
            d["owners"] = ", ".join(f"{o[0]}{' ' + fmt_num(o[2]) + '%' if o[2] else ''}" for o in ow[:3])
        rs = sorted(res_by.get(r.dep_id, []), key=lambda t: (not t[0], -t[1]))
        if rs:
            d["resources"] = uniq(t[2] for t in rs)[:6]
        ps = sorted(prod_by.get(r.dep_id, []), key=lambda t: (not t[0], -t[1]))
        if ps:
            d["production"] = uniq(t[2] for t in ps)[:6]
        dt = uniq([clean(r.dep_type), clean(r.model)])
        if dt:
            d["depositType"] = " – ".join(dt)[:140]
        if clean(r.ore):
            d["ore"] = clean(r.ore)[:140]
        f, l = clean(r.yr_fst_prd), clean(r.yr_lst_prd)
        fb = {"<": "before ", ">": "after "}.get(clean(r.yfp_ba), "")
        lb = {"<": "before ", ">": "after "}.get(clean(r.ylp_ba), "")
        if f and l and f != l:
            d["years"] = f"{fb}{f}–{lb}{l}"
        elif f and l:
            d["years"] = f
        elif f:
            d["years"] = f"{fb}{f}–present" if dev == "Producer" else f"from {fb}{f}"
        elif l:
            d["years"] = f"until {lb}{l}"
        elif clean(r.prod_yrs):
            d["years"] = clean(r.prod_yrs)[:60]
        d["status"] = dev
        wl = workings_by.get(r.dep_id)
        if wl:
            d["workings"] = wl[:5]
        ot = clean(r.oper_type)
        mt = meth_by.get(r.dep_id)
        mm = [ot.replace("-", " and ").capitalize() if ot not in ("Unknown", "") else ""]
        if mt is not None and clean(mt.min_meth) not in ("", "Unknown"):
            mm.append(clean(mt.min_meth))
        mm += [x.capitalize() for x in wmethod_by.get(r.dep_id, [])]
        mm = uniq(mm)
        if mm:
            d["miningMethod"] = "; ".join(mm)[:160]
        if mt is not None:
            mill = [clean(mt.mill_meth)]   # Conc_proc.txt is geologic ore concentration, not milling
            if clean(mt.plant_tp):
                mill.append(f"Plant type: {clean(mt.plant_tp)}" +
                            (f" ({clean(mt.plant_ident)})" if clean(mt.plant_ident) else ""))
            mill = uniq(mill)
            if mill:
                d["milling"] = "; ".join(mill)[:160]
        hr = host_by.get(r.dep_id)
        if hr:
            d["hostRock"] = "; ".join(hr[:2])[:140]
        ib = imp_by.get(r.dep_id)
        if ib:
            d["commodityDetail"] = "; ".join(f"{k}: {', '.join(ib[k])}" for k in ("Major", "Minor", "Trace", "Other")
                                             if ib.get(k))[:220]
        notes = []
        ps_ = PROD_SIZE.get(clean(r.prod_size))
        if ps_:
            notes.append(ps_)
        if clean(r.disc_yr):
            notes.append(f"discovered {clean(r.disc_yr)}")
        sg = sig.get(r.dep_id, (False, "", ""))
        if sg[2] == "District":
            notes.append("mining district record")
        if notes:
            n = "; ".join(notes)
            d["notes"] = n[:1].upper() + n[1:]
        d["url"] = clean(r.url) or f"https://mrdata.usgs.gov/mrds/show-mrds.php?dep_id={r.dep_id}"
        years = [rep_year.get(r.dep_id, 0)] + [t[1] for t in rs] + [t[1] for t in ps] + \
                [o[3] or 0 for o in ol] + [year_of(l) or 0]
        yy = max(y for y in years if y <= 2025) if years else 0
        if yy:
            d["updated"] = str(yy)
        rec = Rec(xy[0], xy[1], clean(r.site_name)[:80] or "Unnamed site", comms, S, K, SRC_MRDS, 50, d,
                  norm_country(r.country), r.dep_id)
        rec.has_data = bool(rs or ps)
        size_rank = {"L": 3, "M": 2, "S": 1}
        rec.prio = (2 if sg[0] else 0) + size_rank.get(sg[1], 0) + size_rank.get(clean(r.prod_size), 0) + \
                   (2 if rec.country != "united states" else 0)
        recs[r.dep_id] = rec
    stats["mrds_loaded"] = len(recs)

    # MRDS-internal duplicates: Dups table pairs and shared MRDS ids (MAS/MILS vs MRDS copies), within 5 km
    parent = {}

    def find(a):
        while parent.get(a, a) != a:
            parent[a] = parent.get(parent[a], parent[a])
            a = parent[a]
        return a

    def union(a, b):
        if a in recs and b in recs and dist_km(recs[a], recs[b]) < 5:
            ra, rb = find(a), find(b)
            if ra != rb:
                parent[rb] = ra
    dups = read_tab(src_dir, "Dups", ["dep_id", "dep_id_dup"])
    for a, b in zip(dups.dep_id, dups.dep_id_dup):
        union(a, b)
    by_mid = collections.defaultdict(list)
    for dep, mid in zip(m.dep_id, m.mrds_id):
        if clean(mid):
            by_mid[mid].append(dep)
    for ids in by_mid.values():
        for b in ids[1:]:
            union(ids[0], b)
    comps = collections.defaultdict(list)
    for dep in recs:
        comps[find(dep)].append(dep)
    out = []
    srank = {"A": 4, "I": 3, "D": 2, "O": 1, "U": 0}
    for members in comps.values():
        rs_ = [recs[x] for x in members]
        if len(rs_) == 1:
            out.append(rs_[0])
            continue
        rs_.sort(key=lambda x: (x.has_data, int(x.d.get("updated", 0)), srank[x.S], len(json.dumps(x.d))), reverse=True)
        keep = rs_[0]
        for o in rs_[1:]:
            merge_into(keep, o, note=False)
            stats["mrds_internal_duplicates"] += 1
        out.append(keep)
    return out


def dist_km(a, b):
    dy = (a.lat - b.lat) * 111.2
    dx = (a.lon - b.lon) * 111.2 * math.cos(math.radians((a.lat + b.lat) / 2))
    return math.hypot(dx, dy)


def merge_into(keep, other, note=True):
    """Fold a duplicate record into the kept one (fill gaps only; keep's status wins)."""
    for c in other.comms:
        if c not in keep.comms and c != "Unspecified":
            keep.comms.append(c)
    if "Unspecified" in keep.comms and len(keep.comms) > 1:
        keep.comms.remove("Unspecified")
    for k, v in other.d.items():
        if k in ("notes", "url", "status", "updated"):
            continue
        if k not in keep.d or not keep.d[k]:
            keep.d[k] = v
    if keep.S == "U" and other.S != "U":
        keep.S = other.S
        if other.d.get("status"):
            keep.d["status"] = other.d["status"]
        if keep.K == "X" and other.K in ("M", "P"):
            keep.K = other.K
    keep.has_data = keep.has_data or other.has_data
    keep.prio = max(keep.prio, other.prio)
    if note and other.src == SRC_MRDS and keep.src != SRC_MRDS:
        add_note(keep.d, f"Historical MRDS record: {other.d.get('url', '')}")
    elif note and other.src != keep.src:
        add_note(keep.d, f"Also listed in {short_source(other.src)}" + (f" ({other.d['updated']})" if other.d.get("updated") else ""))
    other.merged = True


def short_source(src):
    return ["USGS MRDS", "USGS Africa GIS", "USGS Indo-Pacific GIS", "USGS Southwest Asia GIS", "USGS China GIS",
            "USGS Latin America GIS", "USGS 2024 Minerals Yearbook"][src]


def dedupe_radius(a, b):
    """~2 km as a rule. Outside the US, coordinates of the same site often differ by 10-20 km between
    compilations (WMED exploration points, PP1802 deposits, MRDS), so identical names in the same country
    are merged up to 25 km across sources and up to 5 km inside MRDS."""
    if a.country != b.country or "united states" in (a.country, b.country):
        return 2.0
    if a.src != b.src or a.rank != b.rank:
        return 25.0
    return 5.0


def dedupe(recs, stats):
    """Same normalised name close together -> one record (higher-ranked / newer source kept)."""
    groups = collections.defaultdict(list)
    for r in recs:
        c = core_name(r.name)
        if not is_generic(c):
            groups[c].append(r)
    for c, rs in groups.items():
        if len(rs) < 2:
            continue
        rs.sort(key=lambda x: (x.rank, x.has_data, int(x.d.get("updated", 0) or 0)), reverse=True)
        kept = []
        for r in rs:
            target = None
            for k in kept:
                if {k.K, r.K} == {"M", "P"}:
                    continue
                if k.src == r.src and k.src != SRC_MRDS and k.rank == r.rank:
                    continue   # distinct IDs inside one compiled layer are distinct facilities
                dk = dist_km(k, r)
                if dk <= dedupe_radius(k, r):
                    target = k
                    break
            if target:
                merge_into(target, r)
                stats[f"dedupe_merged_src{r.src}_into_src{target.src}"] += 1
                if dist_km(target, r) > 2:
                    stats["dedupe_merged_beyond_2km"] += 1
            else:
                kept.append(r)
    return [r for r in recs if not r.merged]


def africa_bbox_filter(recs, src_dir, stats):
    """Drop records whose point lies clearly outside the bounding box of their stated African country
    (MRDS has some grossly misplaced non-US sites, e.g. a Burkina Faso mine plotted in Guinea)."""
    try:
        path = gdb_path(src_dir, "dl_africa", "Africa_GIS.gdb")
        meta, fids, _g, fields = pyogrio.raw.read(path, layer="AFR_Political_ADM0_Boundaries", read_geometry=False,
                                                   return_fids=True)
        bfids, bounds = pyogrio.read_bounds(path, layer="AFR_Political_ADM0_Boundaries")
    except Exception as e:   # boundary layer missing: skip the check
        print("africa bbox check skipped:", e, file=sys.stderr)
        return recs
    names = dict(zip(fids, fields[list(meta["fields"]).index("Country")]))
    box = {}
    for i, fid in enumerate(bfids):
        box[norm_country(names[fid])] = bounds[:, i]
    out = []
    m = 0.3
    for r in recs:
        b = box.get(r.country)
        if b is not None and not (b[0] - m <= r.lon <= b[2] + m and b[1] - m <= r.lat <= b[3] + m):
            stats[f"dropped_outside_country_bbox_src{r.src}"] += 1
            continue
        out.append(r)
    return out


# --------------------------------------------------------------------------------------- 2024 yearbook
def load_fac2024(src_dir):
    f = pd.read_csv(Path(src_dir) / "fac2024.csv", dtype=str, keep_default_na=False)
    facs = []
    for fid, g in f.groupby("USGS Facility ID", sort=False):
        first = g.iloc[0]
        ft = clean(first["Feature Type"]).lower()
        if "oil and gas" in ft:
            continue
        kind = "P" if "processing" in ft else "M"
        caps, comms = [], []
        for _, r in g.iterrows():
            l2 = clean(r["Level 2 (Commodity)"])
            cs = [c for c in norm_commodity(l2, clean(r["Level 5 (Form)"])) if c != FUEL]
            comms.extend(cs)
            amt = num(r["Annual Production Capacity"])
            unit = clean(r["Capacity Unit"])
            if amt and unit:
                lab = l2
                l3, l5 = clean(r["Level 3 (Type)"]), clean(r["Level 5 (Form)"])
                bits = [b for b in (l3.lower(), l5) if b and norm_name(b) != norm_name(l2)]
                cu = clean(r["Commodity Unit"])
                if cu and cu.lower() != "gross weight":
                    bits.append(cu)
                notes = []
                code = clean(r["Capacity Code"]).upper()
                if "E" in code:
                    notes.append("estimated")
                sh = clean(r["Shared Capacity"])
                if sh and sh != clean(r["Global Entry"]):
                    notes.append("shared with other facilities")
                line = capacity_line(cs[0] if cs else l2, ", ".join(bits), amt, unit, 2024, notes)
                if line:
                    line = (l2 + line[len(cs[0]):]) if cs and line.startswith(cs[0]) and l2 != cs[0] else line
                    if line not in caps:
                        caps.append(line)
        owners = []
        for i in range(1, 9):
            o = clean(first[f"Equity Owner {i}"])
            if o:
                sh = num(first[f"Share of Equity Owner {i}"])
                owners.append(f"{o}{' ' + fmt_num(sh) + '%' if sh else ''}")
        stats_ = [clean(x).lower() for x in g["Facility Status"]]
        active = any("active" in s and "inactive" not in s for s in stats_)
        foot = uniq(clean(x) for col in ("Location Footnote", "Company Footnote", "Commodity Footnote") for x in g[col])
        facs.append({
            "id": fid, "name": clean(first["Facility Name"]), "country": norm_country(first["Country (Short Form) or Locality"]),
            "kind": kind, "comms": uniq(comms), "caps": caps[:6], "operator": clean(first["Major Operating Company"]),
            "owners": ", ".join(owners), "S": "A" if active else "I",
            "status": "Assumed active" if active else "Inactive", "url": first_url(first["Data Source 1"], first["Data Source 2"]),
            "notes": "; ".join(foot)[:240], "admin1": clean(first["First-Level Administrative Division Name"]),
            "loc": clean(first["Location Description"]),
        })
    return facs


def head_name(s):
    """'Bhatapara, Raipur, Chhattisgarh' -> 'bhatapara' (name part before the first comma / dash)."""
    h = re.split(r",| - | – |\(", clean(s))[0]
    k = match_name(h)
    return k if len(k.replace(" ", "")) >= 5 else ""


def enrich_2024(recs, facs, stats):
    """Attach 2024 status / capacity / operator / owners to located records with the same name in the same
    country. Several 2024 facility IDs with one name (one per commodity) are applied together."""
    f24_countries = {f["country"] for f in facs}
    idx = {"exact": collections.defaultdict(list), "loose": collections.defaultdict(list),
           "head": collections.defaultdict(list)}
    for r in recs:
        if r.country not in f24_countries or r.country == "united states":
            continue
        for mode, fn in (("exact", core_name), ("loose", match_name), ("head", head_name)):
            k = fn(r.name)
            if len(k.replace(" ", "")) >= 4 and not is_generic(k):
                idx[mode][(r.country, k)].append(r)
    matched = {}
    for mode, fn in (("exact", core_name), ("loose", match_name), ("head", head_name)):
        groups = collections.defaultdict(list)
        for f in facs:
            if f["id"] in matched:
                continue
            k = fn(f["name"])
            if len(k.replace(" ", "")) >= 4 and not is_generic(k):
                groups[(f["country"], k, f["kind"])].append(f)
        for (country, k, kind), fl in groups.items():
            def ok(r):
                return (r.K == "P" or r.mixed) if kind == "P" else r.K in ("M", "X")
            cands = [r for r in idx[mode].get((country, k), []) if ok(r) and r.f24 is None]
            if not cands:
                continue
            if mode == "head" and (len(cands) > 1 or len({f["name"] for f in fl}) > 1):
                continue   # the weakest key: only one-to-one name matches
            best = max(c.rank for c in cands)
            top = [c for c in cands if c.rank == best]
            if len(top) > 1 and max(dist_km(top[0], t) for t in top[1:]) > 25:
                stats["f24_ambiguous_names"] += 1
                continue
            r = top[0]
            apply_2024(r, fl)
            for f in fl:
                matched[f["id"]] = r
            stats[f"f24_matched_records_src{r.src}"] += 1
            stats[f"f24_matched_{mode}"] += 1
    return matched


def apply_2024(r, fl):
    d = r.d
    r.f24 = fl[0]["id"]
    S = "A" if any(f["S"] == "A" for f in fl) else "I"
    old_status = d.get("status")
    r.S = S
    d["status"] = ("Assumed active" if S == "A" else "Inactive") + " (2024)"
    if old_status and status_code(old_status) != S and d.get("updated"):
        add_note(d, f"Status in {d['updated']}: {old_status}")
    if r.K == "X" and fl[0]["kind"] == "M":
        r.K = "M"
    caps = uniq(c for f in fl for c in f["caps"])
    if caps:
        d["capacity"] = caps[:8]
    op = next((f["operator"] for f in fl if f["operator"]), "")
    if op:
        d["operator"] = op[:100]
    own = next((f["owners"] for f in fl if f["owners"]), "")
    if own:
        d["owners"] = own[:250]
    for f in fl:
        if f["notes"]:
            add_note(d, f["notes"])
    if norm_name(fl[0]["name"]) != norm_name(r.name):
        add_note(d, f"2024 name: {fl[0]['name']}")
    url = next((f["url"] for f in fl if f["url"]), "")
    if url:
        if d.get("url") and d["url"] != url and r.src == SRC_MRDS:
            add_note(d, f"MRDS record: {d['url']}")
        d["url"] = url
    d["updated"] = "2024"
    for f in fl:
        for c in f["comms"]:
            if c not in r.comms:
                r.comms.append(c)
    if not d.get("admin1") and fl[0]["admin1"]:
        d["admin1"] = fl[0]["admin1"]


# ------------------------------------------------------------------------------------------------- output
def tier_of(r):
    if r.src != SRC_MRDS:
        return 1
    if r.has_data or r.f24:
        return 2
    construction_only = all(COMMODITY_GROUP.get(c) == G["Construction materials"] for c in r.comms)
    st = r.d.get("status")
    if construction_only:
        return 6
    if st in ("Producer", "Plant", "Past Producer"):
        return 3
    if st == "Prospect":
        return 3.5
    if st == "Occurrence":
        return 4
    return 5


def row_json(r, cidx, key):
    return json.dumps([r.lon, r.lat, r.name[:80], [cidx[c] for c in r.comms[:4]], r.S, r.K, r.src, key],
                      ensure_ascii=False, separators=(",", ":"))


def morton(r):
    x = int((r.lon + 180) / 360 * 65535)
    y = int((r.lat + 90) / 180 * 65535)
    z = 0
    for i in range(16):
        z |= ((x >> i) & 1) << (2 * i) | ((y >> i) & 1) << (2 * i + 1)
    return z


def compact_detail(d, level):
    """Progressively shorten a detail object (used only if a bucket is too big)."""
    d = dict(d)
    lim = {1: 4, 2: 3, 3: 2}[level]
    for k in ("resources", "production", "capacity"):
        if k in d:
            d[k] = d[k][:lim]
    if "notes" in d:
        d["notes"] = d["notes"][: {1: 300, 2: 200, 3: 120}[level]]
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=os.environ.get("MINES_SRC", DEFAULT_SRC))
    ap.add_argument("--download", action="store_true")
    args = ap.parse_args()
    src = args.src
    if args.download:
        download_missing(src)
    stats = collections.Counter()

    regional = load_regional(src, stats)
    lac = load_lac(src, stats)
    mrds = load_mrds(src, stats)
    print(f"loaded: regional {len(regional)}, LAC {len(lac)}, MRDS (after internal de-dup) {len(mrds)}", file=sys.stderr)

    allrecs = africa_bbox_filter(regional + lac + mrds, src, stats)
    allrecs = dedupe(allrecs, stats)
    facs = load_fac2024(src)
    matched = enrich_2024(allrecs, facs, stats)

    # name/commodity hygiene
    for r in allrecs:
        r.name = re.sub(r"\s+", " ", r.name).strip()[:80] or "Unnamed site"
        r.comms = r.comms or ["Unspecified"]
        r.tier = tier_of(r)
        for k in list(r.d):
            if r.d[k] in ("", [], None):
                del r.d[k]

    used = sorted({c for r in allrecs for c in r.comms[:4]}, key=lambda c: (COMMODITY_GROUP[c], c))
    cidx = {c: i for i, c in enumerate(used)}
    header = {"generated": datetime.date.today().isoformat(), "sources": SOURCES, "groups": GROUPS,
              "commodities": [{"n": c, "g": COMMODITY_GROUP[c]} for c in used], "rows": []}
    base = len(json.dumps(header, ensure_ascii=False, separators=(",", ":")))

    # budget fill: tiers in order, within a tier by priority
    allrecs.sort(key=lambda r: (r.tier, -r.rank, -r.prio, r.uid))
    budget = MAX_MAIN_BYTES - base
    chosen, size, cut_tier = [], 0, None
    for r in allrecs:
        sz = len(row_json(r, cidx, 99999)) + 1
        if size + sz > budget:
            cut_tier = r.tier if cut_tier is None else cut_tier
            stats[f"dropped_budget_tier{r.tier}"] += 1
            continue
        if cut_tier is not None and r.tier > cut_tier:
            stats[f"dropped_budget_tier{r.tier}"] += 1
            continue
        chosen.append(r)
        size += sz

    used = sorted({c for r in chosen for c in r.comms[:4]}, key=lambda c: (COMMODITY_GROUP[c], c))
    cidx = {c: i for i, c in enumerate(used)}
    header["commodities"] = [{"n": c, "g": COMMODITY_GROUP[c]} for c in used]
    chosen.sort(key=morton)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ddir = OUT_DIR / "mines-d"
    ddir.mkdir(exist_ok=True)
    for old in ddir.glob("*.json"):
        old.unlink()
    rows_txt = [row_json(r, cidx, k) for k, r in enumerate(chosen)]
    hdr = json.dumps(header, ensure_ascii=False, separators=(",", ":"))
    main_txt = hdr[:-len('[]}')] + "[" + ",".join(rows_txt) + "]}"
    (OUT_DIR / "mines.json").write_text(main_txt, encoding="utf-8")

    # detail buckets: key // divisor. 1000 unless a bucket would exceed the size cap.
    dtxt = [json.dumps(r.d, ensure_ascii=False, separators=(",", ":")) for r in chosen]
    divisor = None
    for div in (BUCKET, 500, 250):
        sizes = [sum(len(dtxt[k].encode("utf-8")) + len(str(k)) + 4 for k in range(b, min(b + div, len(chosen))))
                 for b in range(0, len(chosen), div)]
        if max(sizes) <= MAX_BUCKET_BYTES:
            divisor = div
            break
    if divisor is None:
        divisor = 250
    bucket_sizes = []
    for b in range(0, len(chosen), divisor):
        part = {str(k): chosen[k].d for k in range(b, min(b + divisor, len(chosen)))}
        txt = json.dumps(part, ensure_ascii=False, separators=(",", ":"))
        level = 0
        while len(txt.encode("utf-8")) > MAX_BUCKET_BYTES and level < 3:
            level += 1
            part = {k: compact_detail(v, level) for k, v in part.items()}
            txt = json.dumps(part, ensure_ascii=False, separators=(",", ":"))
            stats["buckets_compacted"] += 1
        (ddir / f"{b // divisor}.json").write_text(txt, encoding="utf-8")
        bucket_sizes.append(len(txt.encode("utf-8")))
    print(f"detail bucket divisor: {divisor} (file = mines-d/<floor(key/{divisor})>.json)")

    report(chosen, allrecs, facs, matched, stats, main_txt, bucket_sizes, regional)


def report(chosen, allrecs, facs, matched, stats, main_txt, bucket_sizes, regional):
    raw = len(main_txt.encode("utf-8"))
    gz = len(gzip.compress(main_txt.encode("utf-8"), 9))
    print(f"mines.json: {len(chosen)} rows, {raw:,} bytes raw, {gz:,} bytes gzip -9")
    tot = sum(bucket_sizes)
    print(f"details: {len(bucket_sizes)} buckets, total {tot:,} bytes, max {max(bucket_sizes):,} bytes")
    print("rows per source:", dict(sorted(collections.Counter(r.src for r in chosen).items())))
    print("rows per status:", dict(sorted(collections.Counter(r.S for r in chosen).items())))
    print("rows per kind:", dict(sorted(collections.Counter(r.K for r in chosen).items())))
    print("rows per tier:", dict(sorted(collections.Counter(r.tier for r in chosen).items())))
    print("candidates per tier:", dict(sorted(collections.Counter(r.tier for r in allrecs).items())))
    for k in sorted(stats):
        print(f"  {k}: {stats[k]}")
    # 2024 match rates
    reg_fac = [r for r in allrecs if r.src in (SRC_AFR, SRC_IND, SRC_SWA, SRC_CHN, SRC_LAC) and r.rank in (100, 80)]
    f24c = {f["country"] for f in facs}
    reg_fac_c = [r for r in reg_fac if r.country in f24c]
    print(f"regional/LAC facility records (after de-dup): {len(reg_fac)}, in 2024-table countries {len(reg_fac_c)}, "
          f"matched {sum(1 for r in reg_fac_c if r.f24)}")
    reg_all = [r for r in allrecs if r.src != SRC_MRDS]
    print(f"all regional/LAC records matched: {sum(1 for r in reg_all if r.f24)} of {len(reg_all)}")
    reg_countries = {r.country for r in reg_all}
    fr = [f for f in facs if f["country"] in reg_countries]
    print(f"2024 facilities in regional-GIS countries: {len(fr)}, matched to a regional/LAC record: "
          f"{sum(1 for f in fr if f['id'] in matched and matched[f['id']].src != SRC_MRDS)}, "
          f"to any record: {sum(1 for f in fr if f['id'] in matched)}")
    print(f"2024 facilities total {len(facs)}, matched to any located record {len(matched)} "
          f"(MRDS {sum(1 for r in matched.values() if r.src == SRC_MRDS)})")
    bf = [r for r in chosen if r.country == "burkina faso"]
    print(f"--- Burkina Faso rows: {len(bf)} (by source {dict(collections.Counter(r.src for r in bf))}, "
          f"status {dict(collections.Counter(r.S for r in bf))}) ---")
    bf.sort(key=lambda r: (r.f24 is None, r.K != "M", r.src, r.name))
    for r in bf:
        print(" ", r.name, "|", ", ".join(r.comms[:4]), "|", r.S, r.K, "| src", r.src, "|",
              "; ".join(r.d.get("capacity", [])[:2]), "|", "; ".join(r.d.get("resources", [])[:1]),
              "| upd", r.d.get("updated"), "|", r.lon, r.lat)


def download_missing(src):
    for rel, url in DOWNLOADS.items():
        p = Path(src) / rel
        if p.exists() or (p.suffix == ".zip" and (p.parent / "extracted").exists()):
            continue
        target = p if not url.endswith(".zip") or rel.endswith(".zip") else p.parent / Path(url).name
        target.parent.mkdir(parents=True, exist_ok=True)
        print("downloading", url, file=sys.stderr)
        with urllib.request.urlopen(url) as resp, open(target, "wb") as fh:
            while True:
                chunk = resp.read(1 << 20)
                if not chunk:
                    break
                fh.write(chunk)
        if target.suffix == ".zip" and not rel.endswith(".gdb.zip"):
            with zipfile.ZipFile(target) as z:
                for n in z.namelist():   # extract data files only, never outside the folder
                    if ".." in n or n.startswith("/"):
                        continue
                    z.extract(n, target.parent)


if __name__ == "__main__":
    main()
