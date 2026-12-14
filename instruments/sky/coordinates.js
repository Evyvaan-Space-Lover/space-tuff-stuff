const rad = Math.PI / 180;
const deg = 180 / Math.PI;
const wrap = a => ((a % 360) + 360) % 360;
const signed = a => ((a + 180) % 360 + 360) % 360 - 180;

function year(date) 
{
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const end = Date.UTC(date.getUTCFullYear() + 1, 0, 1);
  return date.getUTCFullYear() + (date - start) / (end - start);
}

export function propagate(star, date) 
{
  const elapsed = year(date) - 1991.25;
  const dec = star.dec * rad;
  const cosDec = Math.cos(dec);

  return {
    ra: wrap(star.ra + (Math.abs(cosDec) > 1e-8 ? star.pmra * elapsed / (3600000 * cosDec) : 0)),
    dec: Math.max(-90, Math.min(90, star.dec + star.pmdec * elapsed / 3600000))
  };}

export function toHorizontal(ra, dec, latitude, longitude, date) 
{
  const jd = date.getTime() / 86400000 + 2440587.5;
  const t = (jd - 2451545) / 36525;
  const gmst = wrap(
    280.46061837 + 360.98564736629 * (jd - 2451545)
    + .000387933 * t * t - t * t * t / 38710000
  );

  const h = signed(gmst + longitude - ra) * rad;
  const d = dec * rad, lat = latitude * rad;
  const sinAlt = Math.sin(d) * Math.sin(lat) + Math.cos(d) * Math.cos(lat) * Math.cos(h);
  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const azimuth = Math.atan2(-Math.sin(h) * Math.cos(d), Math.sin(d) * Math.cos(lat) - Math.cos(d) * Math.sin(lat) * Math.cos(h));

  return { az: wrap(azimuth * deg), alt: altitude * deg };
}

export function starPosition(star, latitude, longitude, date) {
  const position = propagate(star, date);
  return {...position, ...toHorizontal(position.ra, position.dec, latitude, longitude, date)
  };
}




      // if (!stars.length && starResult.status === "fulfilled")
      //   status.textContent += " // catalogue returned no stars";