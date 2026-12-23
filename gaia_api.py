import time

import httpx
from fastapi import APIRouter, HTTPException, Query




router = APIRouter()
GAIA_TAP = "https://gea.esac.esa.int/tap-server/tap/sync"
CACHE = {}
CACHE_SECONDS = 300



@router.get("/api/gaia/cone")
async def gaia_cone(
    ra: float = Query(..., ge=0, le=360), dec: float = Query(..., ge=-90, le=90), radius: float = Query(1.0, gt=0, le=5), magnitude: float = Query(13.0, ge=3, le=20), limit: int = Query(1000, ge=1, le=5000)):
    
    ra = ra % 360
    key = (round(ra, 5), round(dec, 5), round(radius, 4), round(magnitude, 2), limit)
    cached = CACHE.get(key)

    if cached and time.monotonic() - cached["time"] < CACHE_SECONDS:
        return cached["data"]

    query = f"""
    SELECT TOP {limit}
        source_id, ref_epoch,
        ra, ra_error, dec, dec_error,
        parallax, parallax_error, parallax_over_error,
        pmra, pmra_error, pmdec, pmdec_error,
        phot_g_mean_mag, phot_bp_mean_mag, phot_rp_mean_mag,
        radial_velocity, ruwe, unreliable_astrometry
    FROM gaiadr4.gaia_source
    WHERE phot_g_mean_mag <= {magnitude:.3f}
      AND 1 = CONTAINS(
        POINT('ICRS', ra, dec),
        CIRCLE('ICRS', {ra:.8f}, {dec:.8f}, {radius:.5f})
      )
    ORDER BY phot_g_mean_mag ASC
    """

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90, connect=15), follow_redirects=True, headers={"User-Agent": "SpaceTuffStuff/1.0"}) as client:
            response = await client.get(GAIA_TAP,
                params={
                    "REQUEST": "doQuery",
                    "LANG": "ADQL",
                    "FORMAT": "json",
                    "QUERY": query
                })
          
            response.raise_for_status()
            rows = response.json()

        if not isinstance(rows, list):
            raise ValueError("Unexpected Gaia Archive response")

        for row in rows:
            if row.get("source_id") is not None:
                row["source_id"] = str(row["source_id"])

        result = {
            "source": "ESA Gaia Data Release 4",
            "table": "gaiadr4.gaia_source",
            "center": {"ra": ra, "dec": dec},
            "radius_deg": radius,
            "magnitude_limit": magnitude,
            "count": len(rows),
            "limit": limit,
            "stars": rows}

        CACHE[key] = {"time": time.monotonic(), "data": result}
        return result

    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(502, detail=f"Gaia DR4 Archive error: {error}")


