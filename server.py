import asyncio
import csv
import io
from datetime import datetime, timezone
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).parent
app = FastAPI()

BODIES = [("Sun",10),("Moon",301),("Mercury",199),("Venus",299),
    ("Mars",499),("Jupiter",599),("Saturn",699),
    ("Uranus",799),("Neptune",899)]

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
        "QUANTITIES":"'4'",
        "CSV_FORMAT":"'YES'",
        "ANG_FORMAT":"'DEG'",
        "APPARENT":"'AIRLESS'"}

    response = await client.get(
        "https://ssd.jpl.nasa.gov/api/horizons.api",
        params=params
    )
    response.raise_for_status()
    data = response.json()

    if data.get("error"):
        raise ValueError(data["error"])

    result = data.get("result","")
    if "$$SOE" not in result or "$$EOE" not in result:
        raise ValueError(result[-500:] or "No ephemeris table")

    table = result.split("$$SOE",1)[1].split("$$EOE",1)[0]
    rows = list(csv.reader(io.StringIO(table)))
    row = next((r for r in rows if len(r)>4 and r[0].strip()),None)

    if not row:
        raise ValueError("No CSV data row")

    # columns: date, solar presence, lunar presence, azimuth, elevation
    return {
        "name":name,
        "az":float(row[3]),
        "alt":float(row[4])}

@app.get("/api/sky")
async def sky(lat:float,lon:float,time:str):
    if abs(lat)>90 or abs(lon)>180:
        raise HTTPException(400,"invalid coordinates")

    try:
        moment=datetime.fromisoformat(time.replace("Z","+00:00"))
        if moment.tzinfo is None:
            raise ValueError()
        moment=moment.astimezone(timezone.utc)
    except ValueError:
        raise HTTPException(400,"Invalid observation time")

    semaphore=asyncio.Semaphore(3)

    async with httpx.AsyncClient(timeout=45) as client:
        async def fetch(name,ident):
            async with semaphore:
                return await get_position(client,name,ident,lat,lon,moment)

        results=await asyncio.gather(
            *(fetch(name,ident) for name,ident in BODIES),
            return_exceptions=True
        )

    objects=[r for r in results if isinstance(r,dict)]
    failed={
        BODIES[i][0]:str(r)
        for i,r in enumerate(results)
        if isinstance(r,Exception)
    }

    if not objects:
        raise HTTPException(502,detail={"message":"No usable JPL positions sadly :(","errors":failed})

    return {
        "source":"NASA/JPL Horizons",
        "time":moment.isoformat(),
        "objects":objects,
        "failed":failed}
