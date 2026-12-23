import asyncio
import csv
import io
import math
import re
from datetime import datetime, timezone, timedelta
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, unquote, urljoin, urlparse

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).parent
app = FastAPI()


from gaia_api import router as gaia_router
app.include_router(gaia_router)


CALLISTO_FILE_RE = re.compile(
    r"(?P<station>[^/\\\s\"'<>?]+?)_"
    r"(?P<date>\d{8})_"
    r"(?P<time>\d{6})_"
    r"(?P<code>\d{2})"
    r"(?P<extension>\.fit(?:\.gz)?(?:\.png)?|\.png|\.jpe?g)$",
    re.IGNORECASE
)

CALLISTO_FILE_SCAN = re.compile(
    r"(?P<filename>[^/\\\s\"'<>?]+?_"
    r"\d{8}_\d{6}_\d{2}"
    r"\.(?:fit(?:\.gz)?(?:\.png)?|png|jpe?g))",
    re.IGNORECASE
)


@app.get("/")
def home():
    return FileResponse(ROOT / "index.html")





class CallistoHTMLParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.text = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for key in ("href", "src", "data-src", "data-href"):
            value = attrs.get(key)
            if value:
                self.links.append(value)

    def handle_data(self, data):
        value = data.strip()
        if value:
            self.text.append(value)


def callisto_filenames(value):
    value = unquote(str(value))
    parsed = urlparse(value)
    candidates = []

    if parsed.path:
        candidates.append(Path(parsed.path).name)

    for values in parse_qs(parsed.query).values():
        for item in values:
            item_path = urlparse(unquote(item)).path
            if item_path:
                candidates.append(Path(item_path).name)

    candidates.extend(match.group("filename")
        for match in CALLISTO_FILE_SCAN.finditer(value))


  
    found = []
    for candidate in candidates:
        candidate = unquote(candidate)
        if CALLISTO_FILE_RE.fullmatch(candidate) and candidate not in found:
            found.append(candidate)

    return found


def scan_solar_listing(parser, page_url):
    found = {}
    allowed = {"soleil.i4ds.ch", "soleil80.cs.technik.fhnw.ch"}


  
    for link in parser.links:
        target = urljoin(page_url, link)
        if urlparse(target).hostname not in allowed:
            continue

        for filename in callisto_filenames(link):
            found.setdefault(filename, target)

    for value in parser.text:
        for filename in callisto_filenames(value):
            found.setdefault(filename, urljoin(page_url, filename))

    return found




@app.get("/api/radio/observations")
async def radio_observations(date: str):
    if not re.fullmatch(r"\d{8}", date):
        raise HTTPException(400, "Date must be YYYYMMDD")

    try:
        datetime.strptime(date, "%Y%m%d")
    except ValueError:
        raise HTTPException(400, "Invalid calendar date")

    archive_url = ("https://soleil.i4ds.ch/solarradio/" f"callistoQuicklooks/?date={date}")

    try:
        async with httpx.AsyncClient(
            timeout=40,
            follow_redirects=True,
            headers={"User-Agent": "SpaceTuffStuff/1.0"}) as client:
            response = await client.get(archive_url)
            response.raise_for_status()

        page_url = str(response.url)
        parser = CallistoHTMLParser()
        parser.feed(response.text)

    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(502, f"e-CALLISTO archive error: {error}")

    allowed_hosts = {urlparse(page_url).hostname, "soleil.i4ds.ch", "soleil80.cs.technik.fhnw.ch"}
  

    candidate_files = {}

    for link in parser.links:
        resolved_url = urljoin(page_url, link)
        parsed = urlparse(resolved_url)

        if parsed.hostname not in allowed_hosts:
            continue

        for filename in callisto_filenames(link):
            candidate_files.setdefault(filename, resolved_url)

    for value in parser.text:
        for filename in callisto_filenames(value):
            candidate_files.setdefault(filename, urljoin(page_url, filename))

    observations = {}
    date_files = []
    preview_ranks = {}

    for filename, file_url in candidate_files.items():
        match = CALLISTO_FILE_RE.fullmatch(filename)
        if not match:
            continue

        info = match.groupdict()
        if info["date"] != date:
            continue

        date_files.append(filename)

        station = info["station"]
        time = info["time"]
        code = info["code"]
        extension = info["extension"].lower()

        is_preview = extension.endswith((".png", ".jpg", ".jpeg"))
        is_fits = extension in (".fit", ".fit.gz")

        key = (station.casefold(), date, time, code)

        item = observations.setdefault(key, {
            "station": station,
            "date": date,
            "time": time,
            "code": code,
            "quicklook_url": None,
            "fits_url": None})

        if is_preview:
            rank = {
                ".fit.gz.png": 3,
                ".fit.png": 2,
                ".png": 1,
                ".jpeg": 0,
                ".jpg": 0}.get(extension, 0)

            if rank > preview_ranks.get(key, -1):
                item["quicklook_url"] = file_url
                preview_ranks[key] = rank

      
        if is_fits:
            if not item["fits_url"] or extension == ".fit.gz":
                item["fits_url"] = file_url

    results = sorted(observations.values(), key=lambda item: (item["time"], item["station"]), reverse=True)

    for item in results:
        t = item["time"]
        item["time_utc"] = f"{t[:2]}:{t[2:4]}:{t[4:6]}"


  
    return {
        "source": "e-CALLISTO",
        "archive_url": archive_url,
        "date": date,
        "count": len(results),
        "observations": results,
        "debug": {
            "page_status": response.status_code,
            "page_url": page_url,
            "content_type": response.headers.get("content-type", ""),
            "links_found": len(parser.links),
            "recognized_filenames": len(candidate_files),
            "files_for_requested_date": len(date_files),
            "sample_filenames": list(candidate_files.keys())[:8]
        }}



def goes_flux_level(flux):
    if flux >= 1e-4:
        return f"X{flux / 1e-4:.1f}"
    if flux >= 1e-5:
        return f"M{flux / 1e-5:.1f}"
    if flux >= 1e-6:
        return f"C{flux / 1e-6:.1f}"
    if flux >= 1e-7:
        return f"B{flux / 1e-7:.1f}"
    return f"A{flux / 1e-8:.1f}"




async def fetch_latest_callisto(client):
    errors = []

    for offset in range(3):
        day = datetime.now(timezone.utc) - timedelta(days=offset)
        date = day.strftime("%Y%m%d")

        daily_url = ("https://soleil80.cs.technik.fhnw.ch/solarradio/data/" f"2002-20yy_Callisto/{date[:4]}/{date[4:6]}/{date[6:8]}/")

        quicklook_url = ( "https://soleil.i4ds.ch/solarradio/callistoQuicklooks/" f"?date={date}")

        files = {}

      
        for source_url in (daily_url, quicklook_url):
            try:
                response = await client.get(source_url)
                response.raise_for_status()

                parser = CallistoHTMLParser()
                parser.feed(response.text)

                files.update(scan_solar_listing(parser, str(response.url)))

            except (httpx.HTTPError, ValueError) as error:
                errors.append(f"{source_url}: {error}")

        observations = {}
        preview_ranks = {}

        for filename, file_url in files.items():
            match = CALLISTO_FILE_RE.fullmatch(filename)
            if not match:
                continue

            info = match.groupdict()
            if info["date"] != date:
                continue

            extension = info["extension"].lower()

            key = (info["station"].casefold(), date, info["time"], info["code"])

            item = observations.setdefault(key, {
                "station": info["station"],
                "date": date,
                "time": info["time"],
                "time_utc": (
                    f"{info['time'][:2]}:"
                    f"{info['time'][2:4]}:"
                    f"{info['time'][4:6]}"),
                "code": info["code"],
                "observed_at": datetime.strptime(date + info["time"], "%Y%m%d%H%M%S").replace(tzinfo=timezone.utc).isoformat(),
                "quicklook_url": None,
                "fits_url": None})

            if extension.endswith((".png", ".jpg", ".jpeg")):
                rank = {
                    ".fit.gz.png": 3,
                    ".fit.png": 2,
                    ".png": 1,
                    ".jpg": 0,
                    ".jpeg": 0}.get(extension, 0)

                if rank > preview_ranks.get(key, -1):
                    item["quicklook_url"] = file_url
                    preview_ranks[key] = rank

            elif extension in (".fit", ".fit.gz"):
                item["fits_url"] = file_url

        results = sorted(observations.values(), key=lambda item: item["observed_at"], reverse=True)

        if results:
            return {
                "status": "available",
                "source": "e-CALLISTO",
                "date": date,
                "archive_url": quicklook_url,
                "daily_data_url": daily_url,
                "count": len(results),
                "observations": results[:30],
                "latest": results[0]}

    return {
        "status": "unavailable",
        "source": "e-CALLISTO",
        "count": 0,
        "observations": [],
        "errors": errors[-4:]}


async def fetch_goes_xray(client):
    errors = []

    for satellite_feed in ("primary", "secondary"):
        url = ("https://services.swpc.noaa.gov/json/goes/" f"{satellite_feed}/xrays-6-hour.json")

        try:
            response = await client.get(url)
            response.raise_for_status()
            rows = response.json()

            if not isinstance(rows, list):
                raise ValueError("Unexpected NOAA response")

            bands = {"long": [], "short": []}

            for row in rows:
                energy = re.sub(r"\s+", "", str(row.get("energy", ""))).lower()

                try:
                    flux = float(row.get("flux"))
                except (TypeError, ValueError):
                    continue

                if not math.isfinite(flux) or flux <= 0:
                    continue

                sample = {
                    "time": row.get("time_tag"),
                    "flux": flux,
                    "satellite": row.get("satellite")}
              

                if energy == "0.1-0.8nm":
                    bands["long"].append(sample)
                elif energy == "0.05-0.4nm":
                    bands["short"].append(sample)

            for values in bands.values():
                values.sort(key=lambda item: item["time"] or "")

            if not bands["long"]:
                raise ValueError("No usable 1–8 Å measurements")

            latest = bands["long"][-1]

            return {
                "status": "available",
                "source": "NOAA GOES XRS",
                "feed": satellite_feed,
                "data_url": url,
                "latest_long": {**latest, "flux_level": goes_flux_level(latest["flux"])},
                "latest_short": (bands["short"][-1] if bands["short"] else None),
                "long_samples": bands["long"][-360:],
                "short_samples": bands["short"][-360:]}

        except (httpx.HTTPError, ValueError, TypeError) as error:
            errors.append(f"{satellite_feed}: {error}")

    return {
        "status": "unavailable",
        "source": "NOAA GOES XRS",
        "errors": errors
    }


@app.get("/api/solar/live")
async def solar_live():
    async with httpx.AsyncClient(
        timeout=30,
        follow_redirects=True,
        headers={"User-Agent": "SpaceTuffStuff/1.0"}) as client:
        callisto, goes = await asyncio.gather(fetch_latest_callisto(client), fetch_goes_xray(client), return_exceptions=True)

    if isinstance(callisto, Exception):
        callisto = {
            "status": "unavailable",
            "source": "e-CALLISTO",
            "count": 0,
            "observations": [],
            "errors": [str(callisto)]}

    if isinstance(goes, Exception):
        goes = {
            "status": "unavailable",
            "source": "NOAA GOES XRS",
            "errors": [str(goes)]}

    return {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "callisto": callisto,
        "goes": goes,
        "sdo": {
            "status": "latest-image-source",
            "source": "NASA Solar Dynamics Observatory / AIA",
            "channels": [
                {
                    "channel": "0171",
                    "label": "AIA 171 Å",
                    "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0171.jpg"
                },
                {
                    "channel": "0193",
                    "label": "AIA 193 Å",
                    "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0193.jpg"
                },
                {
                    "channel": "0304",
                    "label": "AIA 304 Å",
                    "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg"
                }]
        }
    }


star_cache = None

BODIES = [
    ("Sun", 10),
    ("Moon", 301),
    ("Mercury", 199),
    ("Venus", 299),
    ("Mars", 499),
    ("Jupiter", 599),
    ("Saturn", 699),
    ("Uranus", 799),
    ("Neptune", 899)]



@app.get("/api/exoplanets")
async def exoplanets():
    query = """
    select
    pl_name,hostname,pl_orbper,pl_orbsmax,pl_orbeccen,
    pl_bmasse,pl_bmassprov,pl_rade,pl_eqt,pl_orbincl,
    pl_orblper,sy_dist,st_mass,st_rad,st_teff,
    sy_snum,sy_pnum,disc_year,discoverymethod
    from pscomppars
    where pl_name is not null
    order by hostname,pl_name
    """

    try:
        async with httpx.AsyncClient(timeout=90) as client:
            response = await client.get("https://exoplanetarchive.ipac.caltech.edu/TAP/sync", params={"query": query, "format": "json"})
            response.raise_for_status()
            data = response.json()

        if not isinstance(data, list):
            raise ValueError("Unexpected archive response")

        return {
            "source": "NASA Exoplanet Archive / PSCompPars",
            "count": len(data),
            "planets": data}

    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(502, detail=f"Exoplanet Archive: {error}")


def number(value):
    try:
        return float(value.strip()) if value.strip().lower() not in ("", "n.a.") else None
    except (ValueError, AttributeError):
        return None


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

        hip, ra, dec, mag = (number(row.get(k, ""))
            for k in ("HIP", "RAICRS", "DEICRS", "Vmag"))

        if None in (hip, ra, dec, mag):
            continue

        data.append({
            "hip": int(hip),
            "ra": ra,
            "dec": dec,
            "magnitude": mag,
            "pmra": number(row.get("pmRA", "")) or 0,
            "pmdec": number(row.get("pmDE", "")) or 0,
            "parallax": number(row.get("Plx", ""))})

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
                response = await client.get(f"https://{host}/viz-bin/asu-tsv", params=params)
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
        "stars": data}

    return star_cache


@app.get("/style.css")
def css():
    return FileResponse(ROOT / "style.css")


@app.get("/app.js")
def js():
    return FileResponse(ROOT / "app.js")


app.mount("/instruments", StaticFiles(directory=ROOT / "instruments"), name="instruments")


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
            response = await client.get("https://ssd.jpl.nasa.gov/api/horizons.api", params=params)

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
        "relative_velocity_angle": number(row[14])
    }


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

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(45, connect=20)) as client:
      
        async def fetch(name, ident):
          
            async with semaphore:
                return await get_position(client, name, ident, lat, lon, moment)

        results = await asyncio.gather(*(fetch(name, ident) for name, ident in BODIES),return_exceptions=True)

    objects = [r for r in results if isinstance(r, dict)]

    failed = {BODIES[i][0]: str(r)
        for i, r in enumerate(results)
        if isinstance(r, Exception)}

    if not objects:
        raise HTTPException(
            502,
            detail={
                "message": "No usable JPL positions",
                "errors": failed
            })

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
        "failed": failed}
