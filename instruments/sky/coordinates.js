const rad = Math.PI / 180;
const deg = 180 / Math.PI;
const masToRad = rad / 3600000;
const wrap = a => ((a % 360) + 360) % 360;
const signed = a => ((a + 180) % 360 + 360) % 360 - 180;

function year(date)
{
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const end = Date.UTC(date.getUTCFullYear() + 1, 0, 1);
  return date.getUTCFullYear() + (date - start) / (end - start);
}

function multiply(a, b) 
{
  return a.map((row, i) => row.map((_, j) => row.reduce((sum, value, k) => sum + value * b[k][j], 0)));
}

function R1(a) 
{
  const c = Math.cos(a), s = Math.sin(a);
  return [[1,0,0],[0,c,s],[0,-s,c]];
}

function R3(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [[c,s,0],[-s,c,0],[0,0,1]];
}

function precessICRS(vector, date) 
{
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const T2 = T*T, T3 = T2*T, T4 = T3*T, T5 = T4*T;

  // IAU 2006 Fukushima-Williams precession angles, arcseconds.
  const gamb = (-0.052928 + 10.556378*T + 0.4932044*T2 - 0.00031238*T3 - 0.000002788*T4 + 0.0000000260*T5) / 3600;

  const phib = (84381.412819 - 46.811016*T + 0.0511268*T2 + 0.00053289*T3 - 0.000000440*T4 - 0.0000000176*T5) / 3600;

  const psib = (-0.041775 + 5038.481484*T + 1.5584175*T2 - 0.00018522*T3 - 0.000026452*T4 - 0.0000000148*T5) / 3600;

  const epsa = (84381.406 - 46.836769*T - 0.0001831*T2 + 0.00200340*T3 - 0.000000576*T4 - 0.0000000434*T5) / 3600;

  const matrix = multiply(multiply(multiply(R1(-epsa*rad), R3(-psib*rad)), R1(phib*rad)), R3(gamb*rad));

  return matrix.map(row => row.reduce((sum, value, i) => sum + value*vector[i], 0));
}

export function propagate(star, date) 
{
  const elapsed = year(date) - 1991.25;
  const ra = star.ra * rad;
  const dec = star.dec * rad;

  const u = [Math.cos(dec)*Math.cos(ra), Math.cos(dec)*Math.sin(ra), Math.sin(dec)];

  const east = [-Math.sin(ra), Math.cos(ra), 0];
  const north = [-Math.sin(dec)*Math.cos(ra), -Math.sin(dec)*Math.sin(ra), Math.cos(dec)];

  // Hipparcos pmRA is mu_alpha*cos(dec), in mas/year.
  const pmra = Number(star.pmra) || 0;
  const pmdec = Number(star.pmdec) || 0;

  const moved = u.map((v, i) => v + elapsed*masToRad*(pmra*east[i] + pmdec*north[i]));

  const norm = Math.hypot(...moved);
  const unit = moved.map(v => v/norm);
  const apparentMean = precessICRS(unit, date);

  const currentRA = wrap(Math.atan2(apparentMean[1], apparentMean[0])*deg);
  const currentDec = Math.asin(Math.max(-1, Math.min(1, apparentMean[2])))*deg;

  return {ra: currentRA, dec: currentDec};
}

export function toHorizontal(ra, dec, latitude, longitude, date) {
  const jd = date.getTime()/86400000 + 2440587.5;
  const t = (jd - 2451545)/36525;

  // GMST; UTC is used as an approximation to UT1.
  const gmst = wrap(280.46061837 + 360.98564736629*(jd - 2451545) + 0.000387933*t*t - t*t*t/38710000);

  const h = signed(gmst + longitude - ra)*rad;
  const d = dec*rad;
  const lat = latitude*rad;

  const sinAlt = Math.sin(d)*Math.sin(lat) + Math.cos(d)*Math.cos(lat)*Math.cos(h);

  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const azimuth = Math.atan2(-Math.sin(h)*Math.cos(d), Math.sin(d)*Math.cos(lat) - Math.cos(d)*Math.sin(lat)*Math.cos(h));

  return {az: wrap(azimuth*deg), alt: altitude*deg};
}

export function starPosition(star, latitude, longitude, date) 
{
  const position = propagate(star, date);
  return {...position, ...toHorizontal(position.ra, position.dec, latitude, longitude, date)};
}


      // if (!stars.length && starResult.status === "fulfilled")
      //   status.textContent += " // catalogue returned no stars";