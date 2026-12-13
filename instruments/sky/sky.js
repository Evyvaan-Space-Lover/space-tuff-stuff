import { project } from "./projection.js";
import { getSky } from "./ephemeris.js";
import { getStars } from "./catalogue.js";
import { starPosition } from "./coordinates.js";

export function mountSky(page) {
  page.innerHTML = `
    <p class="section-title">celestial stuff</p>
    <p>sky :3</p>
    <hr>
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
    <label>PLANETS / SOLAR SYSTEM
      <select id="sky-target"><option>NO DATA</option></select>
    </label>
    <p>FIND STAR BY HIP NUMBER</p>
    <input id="sky-search" type="number" placeholder="e.g. 32349">
    <button id="sky-find">FIND STAR</button>
    <div id="sky-details">selECT to inspECT</div>`;

  const $ = id => page.querySelector(`#${id}`);
  const canvas = $("sky-map"), ctx = canvas.getContext("2d");
  const status = $("sky-status"), details = $("sky-details");
  const target = $("sky-target"), search = $("sky-search");
  const lat = $("sky-lat"), lon = $("sky-lon"), time = $("sky-time");

  const now = new Date();

  
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  
  time.value = now.toISOString().slice(0, 16);

  let objects = [], stars = [], visibleStars = [];
  let selected = null, latitude = 0, longitude = 0, observation = now;

  const fmt = (v, d = 3) => v == null || !Number.isFinite(Number(v)) ? "N/A" : Number(v).toFixed(d);

  const row = (name, value) =>
    `<div><span>${name}</span><b>${value}</b></div>`;

  function inspect(body, type = "planet") 
  {
    if (!body) return;

    selected = type === "star" ? `HIP ${body.hip}` : body.name;

    if (type === "planet") {
      target.value = body.name;
      details.innerHTML = `
        <p class="section-title">${body.name}</p>
        <div class="sky-details">
          ${row("Right Ascension", fmt(body.ra, 5) + "°")}
          ${row("Declination", fmt(body.dec, 5) + "°")}
          ${row("Azimuth", fmt(body.az) + "°")}
          ${row("Altitude", fmt(body.alt) + "°")}
          ${row("Distance", fmt(body.distance_au, 6) + " AU")}
          ${row("Apparent Magnitude", fmt(body.magnitude, 2))}
          ${row("Angular Diameter", fmt(body.angular_diameter, 3) + " arcsec")}
          ${row("Range Rate", fmt(body.range_rate, 4) + " km/s")}
          ${row("Sky Motion", fmt(body.sky_motion, 4) + " arcsec/min")}
        </div>`;
    } else {
      const distance = body.parallax > 0 ? 1000 / body.parallax : null;

      details.innerHTML = `
        <p class="section-title">HIP ${body.hip}</p>
        <div class="sky-details">
          ${row("Hipparcos ID", body.hip)}
          ${row("Right Ascension", fmt(body.ra, 6) + "°")}
          ${row("Declination", fmt(body.dec, 6) + "°")}
          ${row("Azimuth", fmt(body.az) + "°")}
          ${row("Altitude", fmt(body.alt) + "°")}
          ${row("Visual Magnitude", fmt(body.magnitude, 2))}
          ${row("Parallax", fmt(body.parallax, 2) + " mas")}
          ${row("Distance", distance ? fmt(distance, 2) + " pc" : "Unavailable")}
          ${row("Proper Motion RA*", fmt(body.pmra, 2) + " mas/yr")}
          ${row("Proper Moti9n DEC", fmt(body.pmdec, 2) + " mas/yr")}
          ${row("Catalogue Epoch", "J1991.25")}
        </div>`;
    }

    draw();
  }

  function draw() 
  {
    const w = Math.max(1, canvas.clientWidth), h = 440, d = devicePixelRatio || 1;
    canvas.style.height = h + "px";
    canvas.width = w * d;
    canvas.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);

    const cx = w / 2, cy = h / 2;
    const r = Math.min(w / 2 - 24, h / 2 - 24);

    ctx.fillStyle = "#030a05";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#24432c";
    ctx.fillStyle = "#8fcf99";
    ctx.lineWidth = 1;

    for (const altitude of [0, 30, 60, 90]) 
    {
      const ring = r * (90 - altitude) / 90;
      ctx.beginPath();
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(`${altitude}°`, cx + 5, cy - ring + 12);
    }

    visibleStars.forEach(star => 
      {
        const p = project(star.az, star.alt, cx, cy, r);
        const mag = Number(star.magnitude) || 0;
        const size = Math.max(1.35, 3.4 - mag * .32);
        
        ctx.shadowBlur = 5;
        ctx.shadowColor = "#8fcf99";
        ctx.fillStyle = `rgba(197,245,201,${Math.max(.65, 1 - mag / 11)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
  });

    [["N", 0], ["E", 90], ["S", 180], ["W", 270]].forEach(([label, a]) => 
      {
      const p = project(a, 0, cx, cy, r + 15);
      ctx.fillText(label, p.x - 4, p.y + 4);
    }
                                                         );

    visibleStars.forEach(star => {
      const p = project(star.az, star.alt, cx, cy, r);
      const size = Math.max(.7, 2.6 - star.magnitude * .28);

      ctx.fillStyle = `rgba(197,245,201,${Math.max(.35, 1 - star.magnitude / 9)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, star.selected ? 5 : size, 0, Math.PI * 2);
      ctx.fill();

      
    });

    objects.forEach(body => {
      if (body.alt == null || body.alt < 0 || body.alt > 90) return;

      const p = project(body.az, body.alt, cx, cy, r);
      ctx.fillStyle = body.name === selected ? "#ffffff" : "#c5f5c9";
      ctx.beginPath();
      ctx.arc(p.x, p.y, body.name === selected ? 7 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(body.name, p.x + 7, p.y - 7);
    });


    

    if (selected?.startsWith("HIP ")) 
    {
      const hip = Number(selected.slice(4));
      const star = visibleStars.find(s => s.hip === hip);

      if (star) {
        const p = project(star.az, star.alt, cx, cy, r);
        ctx.strokeStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.stroke();}}
  }


  

  async function update() 
  {
    if (lat.value === "" || lon.value === "") 
    {
      status.textContent = "coordinates";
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

    const [skyResult, starResult] = await Promise.allSettled([getSky(latitude, longitude, time.value), getStars()]);

    objects = skyResult.status === "fulfilled" ? skyResult.value.objects : [];
    stars = starResult.status === "fulfilled" ? starResult.value.stars : [];

    visibleStars = stars.map(star => ({...star, ...starPosition(star, latitude, longitude, observation)})).filter(star => star.alt > 0 && star.alt <= 90);

    target.innerHTML = objects.map(b => `<option value="${b.name}">${b.name}</option>`).join("");

    selected = null;
    draw();

    if (objects.length) inspect(objects[0]);

    const messages = [`${visibleStars.length.toLocaleString()} stars visible`, `${objects.length} solar system objects`];

    if (skyResult.status === "rejected")
      messages.push("JPL: " + skyResult.reason.message);

    if (starResult.status === "rejected")
      messages.push("HIP: " + starResult.reason.message);
  
    const messages = [`${visibleStars.length.toLocaleString()} stars above horizon`, `${stars.length.toLocaleString()} HIP stars loaded`, `${objects.length} solar system objects`];

    
  }

  function findStar() 
  {
    const hip = Number(search.value);
    if (!Number.isInteger(hip)) {
      
      status.textContent = "enter a HIP number";
      return;
    }

    const star = stars.find(s => s.hip === hip);

    if (!star) 
    {
      status.textContent = `HIP ${hip} not found in loaded catalogue`;
      return;
    }

    const position = starPosition(star, latitude, longitude, observation);
    inspect({ ...star, ...position }, "star");

    if (position.alt <= 0)
      status.textContent = `HIP ${hip} is below the horizon`;
  }

  $("sky-update").onclick = update;
  $("sky-find").onclick = findStar;
  search.onkeydown = event => 
    {
    if (event.key === "Enter") findStar();
  };

  target.onchange = () =>
    inspect(objects.find(b => b.name === target.value));

  $("sky-location").onclick = () => 
    {
    if (!navigator.geolocation) {
      status.textContent = "geolocation not available";
      return;
    }

    status.textContent = "requesting location permission";

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        lat.value = coords.latitude.toFixed(4);
        lon.value = coords.longitude.toFixed(4);
        status.textContent = "i know where you live";
      },
      () => status.textContent = "idk where you live :/"
    );};

  canvas.onclick = event => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const r = Math.min(canvas.clientWidth / 2 - 24, 196);
    const cx = canvas.clientWidth / 2, cy = 220;

    let closest = null, distance = 14;

    for (const star of visibleStars) {
      const p = project(star.az, star.alt, cx, cy, r);
      const gap = Math.hypot(p.x - x, p.y - y);

      if (gap < distance) {
        distance = gap;
        closest = star;
      }
    }

    for (const body of objects) {
      if (body.alt == null || body.alt < 0 || body.alt > 90) continue;

      const p = project(body.az, body.alt, cx, cy, r);
      const gap = Math.hypot(p.x - x, p.y - y);

      if (gap < distance) {
        distance = gap;
        closest = body;
      }
    }

    if (!closest) return;

    if (closest.hip) inspect(closest, "star");
    else inspect(closest);
  };

  draw();
}
