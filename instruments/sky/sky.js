
import { project } from "./projection.js";
import { getSky } from "./ephemeris.js";
import { getStars } from "./catalogue.js";
import { starPosition } from "./coordinates.js";

export function mountSky(page) 
{
  page.innerHTML = `
    <p class="section-title">celestial stuff</p>
    <p>sky :3</p><hr>
    <div class="sky-form">
      <label>LATITUDE <input id="sky-lat" type="number" step=".0001" placeholder="Latitude"></label>
      <label>LONGITUDE <input id="sky-lon" type="number" step=".0001" placeholder="Longitude"></label>
      <button id="sky-location">USE MY LOCATION</button>
      <label>Time (of observation)<input id="sky-time" type="datetime-local"></label>
      <button id="sky-update">update</button>
    </div>
    <hr>
    <p class="section-title">sky map // HIPPARCOS + JPL</p>
    <canvas id="sky-map" height="440"></canvas>
    <p id="sky-status" class="dim">waiting for observation data...</p>
    <hr>
    <p class="section-title">object inspector</p>
    <select id="sky-target"><option>NO DATA</option></select>
    <p>FIND STAR BY HIP NUMBER</p>
    <input id="sky-search" type="number" placeholder="e.g. 32349">
    <button id="sky-find">FIND STAR</button>
    <div id="sky-details">selECT to inspECT</div>`;

  const $ = id => page.querySelector(`#${id}`);
  const canvas = $("sky-map"), ctx = canvas.getContext("2d");
  const status = $("sky-status"), target = $("sky-target");
  const search = $("sky-search"), lat = $("sky-lat"), lon = $("sky-lon");
  const time = $("sky-time");

  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  time.value = now.toISOString().slice(0, 16);

  let objects = [], stars = [], visibleStars = [];
  let selected = null, latitude = 0, longitude = 0;
  let observation = new Date();

  const fmt = (v, d = 3) =>
    v == null || !Number.isFinite(Number(v)) ? "N/A" : Number(v).toFixed(d);

  const row = (name, value) =>
    `<div><span>${name}</span><b>${value}</b></div>`;

  function inspect(body, type = "planet") 
  {
    if (!body) return;
    selected = type === "star" ? `HIP ${body.hip}` : body.name;

    if (type === "star") 
    {
      const distance = body.parallax > 0 ? 1000 / body.parallax : null;
      $("sky-details").innerHTML = `
        <p class="section-title">HIP ${body.hip}</p>
        <div class="sky-details">
          ${row("Hipparcos ID", body.hip)}
          ${row("Right Ascension", fmt(body.ra, 6) + "°")}
          ${row("Declination", fmt(body.dec, 6) + "°")}
          ${row("Azimuth", fmt(body.az) + "°")}
          ${row("Altitude", fmt(body.alt) + "°")}
          ${row("Magnitude", fmt(body.magnitude, 2))}
          ${row("Parallax", fmt(body.parallax, 2) + " mas")}
          ${row("Distance", distance ? fmt(distance, 2) + " pc" : "N/A")}
          ${row("Proper Motion RA", fmt(body.pmra, 2) + " mas/yr")}
          ${row("Proper Motion DEC", fmt(body.pmdec, 2) + " mas/yr")}
          ${row("Catalogue Epoch", "J1991.25")}
        </div>`;
    } else 
    {
      target.value = body.name;
      $("sky-details").innerHTML = `
        <p class="section-title">${body.name}</p>
        <div class="sky-details">
          ${row("Right Ascension", fmt(body.ra, 5) + "°")}
          ${row("Declination", fmt(body.dec, 5) + "°")}
          ${row("Azimuth", fmt(body.az) + "°")}
          ${row("Altitude", fmt(body.alt) + "°")}
          ${row("Distance", fmt(body.distance_au, 6) + " AU")}
          ${row("Magnitude", fmt(body.magnitude, 2))}
          ${row("Angular Diameter", fmt(body.angular_diameter, 3) + " arcsec")}
          ${row("Range Rate", fmt(body.range_rate, 4) + " km/s")}
          ${row("Sky Motion", fmt(body.sky_motion, 4) + " arcsec/min")}
        </div>`;
    }
    draw();
  }

  function draw() 
  {
    const w = Math.max(1, canvas.clientWidth);
    const h = 440, d = window.devicePixelRatio || 1;
    const cx = w / 2, cy = h / 2;
    const r = Math.max(10, Math.min(w / 2 - 24, h / 2 - 24));

    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    canvas.style.height = h + "px";
    ctx.setTransform(d, 0, 0, d, 0, 0);

    ctx.fillStyle = "#030a05";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#24432c";
    ctx.fillStyle = "#8fcf99";
    ctx.lineWidth = 1;

    for (const a of [0, 30, 60, 90]) 
    {
      const ring = r * (90 - a) / 90;
      ctx.beginPath();
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(`${a}°`, cx + 5, cy - ring + 12);
    }

    for (const [label, a] of [["N", 0], ["E", 90], ["S", 180], ["W", 270]]) {
      const p = project(a, 0, cx, cy, r + 15);
      ctx.fillText(label, p.x - 4, p.y + 4);}
    

    // stars first cuz im a star and im biased
    const starTints = ["#c5f5c9", "#d2e8d2", "#b9e3d8", "#dcebdc", "#c2dce0"];

    for (const star of visibleStars) 
    {
      const p = project(star.az, star.alt, cx, cy, r);
      const mag = Number(star.magnitude);
      const size = Math.max(.8, Math.min(2.5, 2.5 - mag * .13));

      ctx.fillStyle = starTints[star.hip % starTints.length];
      ctx.shadowBlur = 3;
      ctx.shadowColor = "#9fcfb0";
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      if (star.magnitude < 1.5) ctx.fillText(`HIP ${star.hip}`, p.x + 5, p.y - 4);

      if (selected === `HIP ${star.hip}`) 
      {
        ctx.strokeStyle = "#fff";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    for (const body of objects) 
    {
      if (!Number.isFinite(body.alt) || body.alt < 0 || body.alt > 90) continue;
      const p = project(body.az, body.alt, cx, cy, r);

      ctx.fillStyle = body.name === selected ? "#fff" : "#c5f5c9";
      ctx.beginPath();
      ctx.arc(p.x, p.y, body.name === selected ? 7 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(body.name, p.x + 7, p.y - 7);
    }
  }

  async function update() 
  {
    if (lat.value === "" || lon.value === "") 
    {
      status.textContent = "idk where you live :/";
      return;
    }

    latitude = Number(lat.value);
    longitude = Number(lon.value);
    observation = new Date(time.value);

    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180 || !Number.isFinite(observation.getTime())) 
    {
      status.textContent = "idk wheres that :c (Invalid)";
      return;
    }

    status.textContent = "requesting star catalogue + JPL data...";
    $("sky-update").disabled = true;

    try {
      const [skyResult, starResult] = await Promise.allSettled([
        getSky(latitude, longitude, time.value),
        getStars(true)]);

      objects = skyResult.status === "fulfilled"
        ? skyResult.value.objects || [] : [];

      stars = starResult.status === "fulfilled"
        ? starResult.value.stars || [] : [];

      visibleStars = stars.map(star => ({...star, ...starPosition(star, latitude, longitude, observation)})).filter(star =>
        Number.isFinite(star.az) &&
        Number.isFinite(star.alt) &&
        star.alt > 0);

      target.innerHTML = objects.length
        ? objects.map(b => `<option value="${b.name}">${b.name}</option>`).join("")
        : "<option>NO DATA</option>";

      selected = null;
      draw();
      if (objects.length) inspect(objects[0]);

      const messages = [`${stars.length} HIP stars loaded`, `${visibleStars.length} stars above horizon`, `${objects.length} solar system objects`];

      if (starResult.status === "rejected")
        messages.push("HIP ERROR: " + starResult.reason.message);

      if (skyResult.status === "rejected")
        messages.push("JPL ERROR: " + skyResult.reason.message);

      status.textContent = messages.join(" // ");



      
    } catch (error) 
    {
      status.textContent = "ERROR: " + error.message;
    } finally 
    {
      $("sky-update").disabled = false;
    }
  }



  

  function findStar() 
  {
    const hip = Number(search.value);
    const star = stars.find(s => s.hip === hip);

    if (!Number.isInteger(hip) || !star) {
      status.textContent = `HIP ${search.value} not found in loaded catalogue`;
      return;
    }

    inspect({ ...star, ...starPosition(star, latitude, longitude, observation) }, "star");
  }

  $("sky-update").onclick = update;
  $("sky-find").onclick = findStar;
  search.onkeydown = e => {
    if (e.key === "Enter") findStar();};

  target.onchange = () => inspect(objects.find(b => b.name === target.value));

  $("sky-location").onclick = () => 
    {
    if (!navigator.geolocation) {
      status.textContent = "me cant know ur location :(";
      return;
    }

    status.textContent = "requesting location permission...";
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => 
        {
        lat.value = coords.latitude.toFixed(4);
        lon.value = coords.longitude.toFixed(4);
        status.textContent = "i know where you live";
        update();
      }, () => status.textContent = "idk where you live :/"
    );
  };

  canvas.onclick = event => 
    {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const w = canvas.clientWidth;
    const r = Math.max(10, Math.min(w / 2 - 24, 196));
    const cx = w / 2, cy = 220;
    let closest = null, distance = 14;

    for (const star of visibleStars) 
    {
      const p = project(star.az, star.alt, cx, cy, r);
      const gap = Math.hypot(p.x - x, p.y - y);
      if (gap < distance) closest = star, distance = gap;
    }

    for (const body of objects) 
    {
      if (!Number.isFinite(body.alt) || body.alt < 0 || body.alt > 90) continue;
      const p = project(body.az, body.alt, cx, cy, r);
      const gap = Math.hypot(p.x - x, p.y - y);
      if (gap < distance) closest = body, distance = gap;
    }

    if (closest) inspect(closest, closest.hip ? "star" : "planet");
  };

  window.addEventListener("resize", draw);
  draw();
}





