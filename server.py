import asyncio
import csv
import io
from datetime import datetime, timezone
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

import xml.etree.ElementTree as ET


ROOT = Path(__file__).parent
app = FastAPI()

star_cache = None

BODIES = [("Sun",10),("Moon",301),("Mercury",199),("Venus",299),
    ("Mars",499),("Jupiter",599),("Saturn",699),
    ("Uranus",799),("Neptune",899)]


#python3 -m uvicorn server:app --host 127.0.0.1 --port 8000


@app.get("/")
def home():
    return FileResponse(ROOT / "index.html")

@app.get("/style.css")
def css():
    return FileResponse(ROOT / "style.css")

@app.get("/app.js")
def js():
    return FileResponse(ROOT / "app.js")

app.mount("/instruments",StaticFiles(directory=ROOT / "instruments"),name="instruments")

def number(value):
    try:
        return float(value.strip()) if value.strip().lower() not in ("", "n.a.") else None
    except (ValueError, AttributeError):
        return None

async def get_position(client,name,ident,lat,lon,moment):
    params = {
        "format":"json",
        "COMMAND":f"'{ident}'",
        "OBJ_DATA":"'NO'",
        "MAKE_EPHEM":"'YES'",
        "EPHEM_TYPE":"'OBSERVER'",
        "CENTER":"'coord@399'",
        "COORD_TYPE":"'GEODETIC'",
        "SITE_COORD":f"'{lon},{lat},0'",
        "TLIST":f"'{moment.strftime('%Y-%b-%d %H:%M:%S')}'",
        "TLIST_TYPE":"'CAL'",
        "TIME_TYPE":"'UT'",
        "QUANTITIES":"'2,4,9,13,20,47'",
        "CSV_FORMAT":"'YES'",
        "ANG_FORMAT":"'DEG'",
        "RANGE_UNITS":"'AU'",
        "APPARENT":"'AIRLESS'"}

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
    result = data.get("result","")

    if data.get("error"):
        raise ValueError(data["error"])
    if "$$SOE" not in result or "$$EOE" not in result:
        raise ValueError(result[-500:] or "No ephemeris table")

    table = result.split("$$SOE",1)[1].split("$$EOE",1)[0]
    rows = list(csv.reader(io.StringIO(table)))
    row = next((r for r in rows if len(r) >= 15 and r[0].strip()),None)

    if not row:
        raise ValueError("Invalid ephemeris row")

    return {
        "name":name,
        "ra":number(row[3]),
        "dec":number(row[4]),
        "az":number(row[5]),
        "alt":number(row[6]),
        "magnitude":number(row[7]),
        "surface_brightness":number(row[8]),
        "angular_diameter":number(row[9]),
        "distance_au":number(row[10]),
        "range_rate":number(row[11]),
        "sky_motion":number(row[12]),
        "motion_angle":number(row[13]),
        "relative_velocity_angle":number(row[14])}

@app.get("/api/sky")
async def sky(lat:float,lon:float,time:str):
    if abs(lat)>90 or abs(lon)>180:
        raise HTTPException(400,"Invalid coordinates")

    try:
        moment=datetime.fromisoformat(time.replace("Z","+00:00"))
        if moment.tzinfo is None:
            raise ValueError()
        moment=moment.astimezone(timezone.utc)
    except ValueError:
        raise HTTPException(400,"Invalid observation time")

    semaphore=asyncio.Semaphore(2)

    async with httpx.AsyncClient(timeout=httpx.Timeout(45,connect=20)) as client:
        async def fetch(name,ident):
            async with semaphore:
                return await get_position(client,name,ident,lat,lon,moment)

        results=await asyncio.gather(*(fetch(name,ident) for name,ident in BODIES), return_exceptions=True)

    objects=[r for r in results if isinstance(r,dict)]
    failed={
        BODIES[i][0]:str(r)
        for i,r in enumerate(results)
        if isinstance(r,Exception)
    }

    if not objects:
        raise HTTPException(502,detail={
            "message":"No usable JPL positions",
            "errors":failed})

    return {
        "source":"NASA/JPL Horizons",
        "time":moment.isoformat(),
        "units":{
            "coordinates":"degrees",
            "distance":"AU",
            "range_rate":"km/s",
            "angular_diameter":"arcseconds",
            "sky_motion":"arcseconds/minute"
        },
        "objects":objects,
        "failed":failed
    }




@app.get("/api/stars")
async def stars():
    global star_cache

    if star_cache is not None:
        return star_cache

    params = {
        "-source": "I/239/hip_main",
        "-out": "HIP,RAdeg,DEdeg,Vmag,pmRA,pmDE,Plx",
        "-out.meta": "hu",
        "-out.max": "20000",
        "-out.form": "TSV",
        "Vmag": "<6.5"
    }

    try:
        async with httpx.AsyncClient(timeout=90, follow_redirects=True) as client:
            response = None
            errors = []

            for host in [
                "vizier.cds.unistra.fr",
                "vizier.cfa.harvard.edu",
                "vizier.hia.nrc.ca"
            ]:
                try:
                    r = await client.get(
                        f"https://{host}/viz-bin/asu-tsv",
                        params=params
                    )
                    r.raise_for_status()
                    response = r
                    break
                except httpx.HTTPError as e:
                    errors.append(f"{host}: {e}")

            if response is None:
                raise ValueError("; ".join(errors))

        lines = response.text.lstrip("\ufeff").splitlines()
        required = {"HIP", "RAdeg", "DEdeg", "Vmag"}
        columns = None
        start = 0

        for i, line in enumerate(lines):
            clean = line.strip().lstrip("#").strip()
            cells = [x.strip() for x in clean.split("\t")]
            if len(cells) == 1:
                cells = clean.split()

            if required.issubset(set(cells)):
                columns = cells
                start = i + 1
                break

        if columns is None:
            raise ValueError(
                "VizieR returned no recognisable header:\n" +
                response.text[-1800:]
            )

        data = []

        for line in lines[start:]:
            if not line.strip() or line.lstrip().startswith("#"):
                continue

            values = [x.strip() for x in line.split("\t")]
            if len(values) == 1:
                values = line.split()

            if len(values) < len(columns):
                continue

            row = dict(zip(columns, values))
            hip, ra, dec, mag = (
                number(row.get(k, ""))
                for k in ("HIP", "RAdeg", "DEdeg", "Vmag")
            )

            if None in (hip, ra, dec, mag):
                continue

            data.append({
                "hip": int(hip),
                "ra": ra,
                "dec": dec,
                "magnitude": mag,
                "pmra": number(row.get("pmRA", "")) or 0,
                "pmdec": number(row.get("pmDE", "")) or 0,
                "parallax": number(row.get("Plx", ""))
            })

        if not data:
            raise ValueError("Header found, but no valid star rows")

        star_cache = {
            "source": "ESA Hipparcos Main Catalogue / CDS VizieR",
            "epoch": 1991.25,
            "count": len(data),
            "limit": 6.5,
            "stars": data
        }

        return star_cache

    except Exception as error:
        raise HTTPException(
            502,
            detail=f"Star catalogue: {error}"
        )
