import asyncio
import csv
import io
from datetime import datetime, timezone
from pathlib import Path
import xml.etree.ElementTree as ET

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

import re
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlparse

ROOT = Path(__file__).parent
app = FastAPI()

@app.get("/")
def home():
    return FileResponse(ROOT / "index.html")

class CallistoHTMLParser(HTMLParser):
  
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for key in ("href", "src"):
            value = attrs.get(key)
            if value:
                self.links.append(value)


@app.get("/api/radio/observations")
async def radio_observations(date: str):
    if not re.fullmatch(r"\d{8}", date):
        raise HTTPException(400, "Date must be YYYYMMDD")

    try:
        datetime.strptime(date, "%Y%m%d") #sjoqoiwndnf
    except ValueError:
        raise HTTPException(400, "Invalid calendar date")

    archive_url = f"https://soleil.i4ds.ch/solarradio/callistoQuicklooks/?date={date}"

    try:
        async with httpx.AsyncClient(timeout=30, follow_redirects=True, headers={"User-Agent": "SpaceTuffStuff/1.0"} ) as client:
            response = await client.get(archive_url)
            response.raise_for_status()

        parser = CallistoHTMLParser()
        parser.feed(response.text)

    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(502, f"e-CALLISTO archive error: {error}")

    observations = {}

    pattern = re.compile(r"^(?P<station>.+?)_(?P<date>\d{8})_" r"(?P<time>\d{6})_(?P<code>\d{2})\.fit(?:\.gz)?$", re.IGNORECASE)

    for link in parser.links:
        url = urljoin(archive_url, link)
      
        parsed = urlparse(url)

        if parsed.hostname != "soleil.i4ds.ch":
            continue

        filename = unquote(Path(parsed.path).name)
        is_preview = filename.lower().endswith(".png")
        clean_name = filename[:-4] if is_preview else filename

        match = pattern.match(clean_name)
        if not match or match.group("date") != date:
            continue

        info = match.groupdict()
        key = f"{info['station']}_{info['date']}_{info['time']}_{info['code']}"

        item = observations.setdefault(key, {
            "station": info["station"],
            "date": info["date"],
            "time": info["time"],
            "code": info["code"],
            "quicklook_url": None,
            "fits_url": None})

        if is_preview:
            item["quicklook_url"] = url
          
        elif filename.lower().endswith((".fit", ".fit.gz")):
            item["fits_url"] = url

    results = sorted(observations.values(), key=lambda item: (item["time"], item["station"]),reverse=True)

    for item in results:
        t = item["time"]
        item["time_utc"] = f"{t[:2]}:{t[2:4]}:{t[4:6]}"

    return {
        "source": "e-CALLISTO",
        "archive_url": archive_url,
        "date": date,
        "count": len(results),
        "observations": results}


star_cache = None




BODIES = [("Sun", 10), ("Moon", 301), ("Mercury", 199), ("Venus", 299),
    ("Mars", 499), ("Jupiter", 599), ("Saturn", 699),
    ("Uranus", 799), ("Neptune", 899)]



@app.get("/api/exoplanets")
async def exoplanets():
    query = """
    select top 5000
    pl_name,hostname,pl_orbper,pl_orbsmax,pl_orbeccen,
    pl_bmasse,pl_rade,pl_eqt,sy_dist,st_mass,st_rad,
    st_teff,sy_snum,sy_pnum,disc_year,discoverymethod
    from pscomppars
    where pl_name is not null
    order by hostname,pl_name
    """

    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.get("https://exoplanetarchive.ipac.caltech.edu/TAP/sync", params={"query": query, "format": "json"})
          
            response.raise_for_status()
            data = response.json()

        if not isinstance(data, list):
            raise ValueError("Unexpected archive response")


      
        return {"source": "NASA Exoplanet Archive",
            "count": len(data),
            "planets": data}

    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(502, detail=f"Exoplanet Archive: {error}")




#so apparently Vizier or whatever in strasbourg got hacked

def parse_hipparcos_tsv(content):
    lines = content.lstrip("\ufeff").splitlines()
    header = None
    start = 0

    for i, line in enumerate(lines):
        clean = line.strip().lstrip("#").strip()
        cols = [x.strip().strip('"') for x in clean.split("\t")]
        names = {x.upper() for x in cols}

        if {"HIP", "RAICRS", "DEICRS", "VMAG"}.issubset(names):
            header, start = cols, i + 1
            break

    if header is None:
        raise ValueError("No Hipparcos header. Response begins: " + content[:1200])

    data = []
    for line in lines[start:]:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        values = line.split("\t")
        if len(values) != len(header):
            continue

        row = dict(zip(header, [v.strip() for v in values]))
        hip, ra, dec, mag = (
            number(row.get(k, ""))
            for k in ("HIP", "RAICRS", "DEICRS", "Vmag")
        )

        if None in (hip, ra, dec, mag):
            continue

        data.append({
            "hip": int(hip), "ra": ra, "dec": dec,
            "magnitude": mag,
            "pmra": number(row.get("pmRA", "")) or 0,
            "pmdec": number(row.get("pmDE", "")) or 0,
            "parallax": number(row.get("Plx", ""))
        })

    if not data:
        raise ValueError("Header found, but no usable star rows")

    return data


@app.get("/api/stars")
async def stars():
    global star_cache
    if star_cache is not None:
        return star_cache

    params = {
        "-source": "I/239/hip_main",
        "-out": "HIP,RAICRS,DEICRS,Vmag,pmRA,pmDE,Plx",
        "-out.max": "20000",
        "-out.meta": "hu",
        "Vmag": "<6.5"
    }

    errors = []
    async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
        for host in ("vizier.cfa.harvard.edu", "vizier.idia.ac.za"):
            try:
                response = await client.get(
                    f"https://{host}/viz-bin/asu-tsv",
                    params=params
                )
                response.raise_for_status()
                data = parse_hipparcos_tsv(response.text)
                break
            except (httpx.HTTPError, ValueError) as error:
                errors.append(f"{host}: {error}")
        else:
            raise HTTPException(502, detail="Hipparcos catalogue failed: " + " | ".join(errors))

    star_cache = {
        "source": "ESA Hipparcos Main Catalogue / CDS VizieR",
        "epoch": 1991.25,
        "count": len(data),
        "limit": 6.5,
        "stars": data
    }
    return star_cache


    errors = []

    async with httpx.AsyncClient(
        timeout=45, follow_redirects=True,
        headers={"User-Agent": "SpaceTuffStuff/1.0"}
    ) as client:
        for host in (
            "vizier.cfa.harvard.edu",
            "vizier.idia.ac.za"
        ):
            try:
                response = await client.get(
                    f"https://{host}/viz-bin/asu-tsv",
                    params=params
                )
                response.raise_for_status()
                data = parse_hipparcos_tsv(response.text)
                break
            except (httpx.HTTPError, ValueError, csv.Error) as error:
                errors.append(f"{host}: {error}")
        else:
            raise HTTPException(
                502,
                detail="All Hipparcos mirrors failed: " + " | ".join(errors)
            )

    star_cache = {
        "source": "ESA Hipparcos Main Catalogue / CDS VizieR mirror",
        "epoch": 1991.25,
        "count": len(data),
        "limit": 6.5,
        "stars": data
    }

    return star_cache




@app.get("/style.css")
def css():
    return FileResponse(ROOT / "style.css")

@app.get("/app.js")
def js():
    return FileResponse(ROOT / "app.js")

app.mount("/instruments", StaticFiles(directory=ROOT / "instruments"), name="instruments")

def number(value):
    try:
        return float(value.strip()) if value.strip().lower() not in ("", "n.a.") else None
    except (ValueError, AttributeError):
        return None


async def get_position(client, name, ident, lat, lon, moment):
    params = {
        "format": "json",
        "COMMAND": f"'{ident}'",
        "OBJ_DATA": "'NO'",
        "MAKE_EPHEM": "'YES'",
        "EPHEM_TYPE": "'OBSERVER'",
        "CENTER": "'coord@399'",
        "COORD_TYPE": "'GEODETIC'",
        "SITE_COORD": f"'{lon},{lat},0'",
        "TLIST": f"'{moment.strftime('%Y-%b-%d %H:%M:%S')}'",
        "TLIST_TYPE": "'CAL'",
        "TIME_TYPE": "'UT'",
        "QUANTITIES": "'2,4,9,13,20,47'",
        "CSV_FORMAT": "'YES'",
        "ANG_FORMAT": "'DEG'",
        "RANGE_UNITS": "'AU'",
        "APPARENT": "'AIRLESS'"}


  
    for attempt in range(3):
        try:
            response = await client.get(
                "https://ssd.jpl.nasa.gov/api/horizons.api",
                params=params
            )
            if response.status_code >= 500 and attempt < 2:
                await asyncio.sleep(1.5 * (attempt + 1))
                continue
            response.raise_for_status()
            break
        except httpx.TransportError:
            if attempt == 2:
                raise
            await asyncio.sleep(1.5 * (attempt + 1))

  
    data = response.json()
    result = data.get("result", "")

    if data.get("error"):
        raise ValueError(data["error"])
    if "$$SOE" not in result or "$$EOE" not in result:
        raise ValueError(result[-500:] or "No ephemeris table")

    table = result.split("$$SOE", 1)[1].split("$$EOE", 1)[0]
    rows = list(csv.reader(io.StringIO(table)))
    row = next((r for r in rows if len(r) >= 15 and r[0].strip()), None)

    if not row:
        raise ValueError("Invalid ephemeris row")

    return {
        "name": name,
        "ra": number(row[3]),
        "dec": number(row[4]),
        "az": number(row[5]),
        "alt": number(row[6]),
        "magnitude": number(row[7]),
        "surface_brightness": number(row[8]),
        "angular_diameter": number(row[9]),
        "distance_au": number(row[10]),
        "range_rate": number(row[11]),
        "sky_motion": number(row[12]),
        "motion_angle": number(row[13]),
        "relative_velocity_angle": number(row[14])}


@app.get("/api/sky")
async def sky(lat: float, lon: float, time: str):
    if abs(lat) > 90 or abs(lon) > 180:
        raise HTTPException(400, "Invalid coordinates")

    try:
        moment = datetime.fromisoformat(time.replace("Z", "+00:00"))
        if moment.tzinfo is None:
            raise ValueError()
        moment = moment.astimezone(timezone.utc)
    except ValueError:
        raise HTTPException(400, "Invalid observation time")

    semaphore = asyncio.Semaphore(2)

    async with httpx.AsyncClient(timeout=httpx.Timeout(45, connect=20)) as client:
        async def fetch(name, ident):
            async with semaphore:
                return await get_position(client, name, ident, lat, lon, moment)

        results = await asyncio.gather(*(fetch(name, ident) for name, ident in BODIES), return_exceptions=True)

    objects = [r for r in results if isinstance(r, dict)]
    failed = {
        BODIES[i][0]: str(r)
        for i, r in enumerate(results)
        if isinstance(r, Exception)}

    if not objects:
        raise HTTPException(502, detail={"message": "No usable JPL positions", "errors": failed})

    return {
        "source": "NASA/JPL Horizons",
        "time": moment.isoformat(),
        "units": {
            "coordinates": "degrees",
            "distance": "AU",
            "range_rate": "km/s",
            "angular_diameter": "arcseconds",
            "sky_motion": "arcseconds/minute"
        },
        "objects": objects,
        "failed": failed
    }


def parse_votable(content):
    root = ET.fromstring(content)

    table = next(
        (
            node for node in root.iter()
            if node.tag.rsplit("}", 1)[-1] == "TABLE"
            and any(
                child.tag.rsplit("}", 1)[-1] == "DATA"
                for child in node.iter()
            )
        ), None
    )

    if table is None:
        raise ValueError("VizieR response has no result table")

    fields = [
        node.attrib.get("name") or node.attrib.get("ID") or ""
        for node in table.iter()
        if node.tag.rsplit("}", 1)[-1] == "FIELD"]

    available = {name.upper(): name for name in fields}

    aliases = {
        "HIP": ("HIP",),
        "RAICRS": ("RAICRS", "RAdeg"),
        "DEICRS": ("DEICRS", "DEdeg"),
        "Vmag": ("Vmag",),
        "pmRA": ("pmRA",),
        "pmDE": ("pmDE",),
        "Plx": ("Plx",)
    }

    columns = {
        key: next(
            (available.get(alias.upper()) for alias in choices
             if available.get(alias.upper())),
            None
        )
        for key, choices in aliases.items()
    }

    missing = [
        key for key in ("HIP", "RAICRS", "DEICRS", "Vmag")
        if columns[key] is None]

    if missing:
        raise ValueError("Missing columns: " + ", ".join(missing) + ". Received: " + ", ".join(fields))

    tabledata = next(
        (
            node for node in table.iter()
            if node.tag.rsplit("}", 1)[-1] == "TABLEDATA"
        ), None
    )

    if tabledata is None:
        raise ValueError("VizieR response has no TABLEDATA section")

    data = []

    for tr in tabledata:
        values = [
            (td.text or "").strip()
            for td in tr
            if td.tag.rsplit("}", 1)[-1] == "TD"]

        if len(values) < len(fields):
            continue

        row = dict(zip(fields, values))

        hip, ra, dec, mag = (
            number(row.get(columns[key], ""))
            for key in ("HIP", "RAICRS", "DEICRS", "Vmag"))

        if None in (hip, ra, dec, mag):
            continue

        data.append({
            "hip": int(hip),
            "ra": ra,
            "dec": dec,
            "magnitude": mag,
            "pmra": number(row.get(columns["pmRA"] or "", "")) or 0,
            "pmdec": number(row.get(columns["pmDE"] or "", "")) or 0,
            "parallax": number(row.get(columns["Plx"] or "", ""))})

    if not data:
        raise ValueError("VizieR returned no usable Hipparcos rows")

    return data


@app.get("/api/stars")
async def stars():
    global star_cache

    if star_cache is not None:
        return star_cache

    params = {"-source": "I/239/hip_main", "-out": "HIP,RAICRS,DEICRS,Vmag,pmRA,pmDE,Plx", "-out.max": "20000", "-out.meta": "hu","Vmag": "<6.5"}

    errors = []

    async with httpx.AsyncClient(timeout=90, follow_redirects=True) as client:
        for host in ("vizier.cfa.harvard.edu", "vizier.cds.unistra.fr"):
            try:
                response = await client.get(f"https://{host}/viz-bin/votable", params=params)
                response.raise_for_status()
                data = parse_votable(response.text)
                break
            except (httpx.HTTPError, ET.ParseError, ValueError) as error:
                errors.append(f"{host}: {error}")
        else:
            raise HTTPException(502, detail="Star catalogue unavailable: " + "; ".join(errors))


  
    star_cache = {
        "source": "ESA Hipparcos Main Catalogue / CDS VizieR",
        "epoch": 1991.25,
        "count": len(data),
        "limit": 6.5,
        "stars": data
    }


  

    return star_cache
