import { project } from "./projection.js";
import { getSky } from "./ephemeris.js";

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
    <canvas id="sky-map" height="440"></canvas>
    <p id="sky-status" class="dim">data data data data...</p>
    <hr>
    <p class="section-title">object inspector</p>
    <select id="sky-target"><option>NO DATA</option></select>
    <div id="sky-details">selECT to inspECT</div>`;

  const $ = id => page.querySelector(`#${id}`);
  const canvas = $("sky-map"), ctx = canvas.getContext("2d");
  const status = $("sky-status"), details = $("sky-details");
  const target = $("sky-target"), lat = $("sky-lat");
  const lon = $("sky-lon"), time = $("sky-time");

  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  time.value = now.toISOString().slice(0,16);

  let objects = [], selected = null;

  const fmt = (v,d=3) => v == null ? "N/A" : Number(v).toFixed(d);
  const row = (name,value) => `<div><span>${name}</span><b>${value}</b></div>`;

  function inspect(body) {
    if (!body) return;
    selected = body.name;
    target.value = body.name;

    details.innerHTML = `
      <p class="section-title">${body.name}</p>
      ${row("RIGHT ASCENSION",fmt(body.ra,5)+"°")}
      ${row("DECLINATION",fmt(body.dec,5)+"°")}
      ${row("AZIMUTH",fmt(body.az)+"°")}
      ${row("ALTITUDE",fmt(body.alt)+"°")}
      ${row("DISTANCE",fmt(body.distance_au,6)+" AU")}
      ${row("APPARENT MAGNITUDE",fmt(body.magnitude,2))}
      ${row("ANGULAR DIAMETER",fmt(body.angular_diameter,3)+" arcsec")}
      ${row("RANGE RATE",fmt(body.range_rate,4)+" km/s")}
      ${row("SKY MOTION",fmt(body.sky_motion,4)+" arcsec/min")}
    `;
    draw();}

  function draw()
  {
    const w=canvas.clientWidth,h=440,d=devicePixelRatio||1;
    canvas.width=w*d;
    canvas.height=h*d;
    ctx.setTransform(d,0,0,d,0,0);

    const cx=w/2,cy=h/2,r=Math.min(w/2-24,h/2-24);
    ctx.fillStyle="#030a05";
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="#24432c";
    ctx.fillStyle="#8fcf99";
    ctx.lineWidth=1;

    for (const altitude of [0,30,60,90]) 
    {
      const ring=r*(90-altitude)/90;
      ctx.beginPath();
      ctx.arc(cx,cy,ring,0,Math.PI*2);
      ctx.stroke();
      ctx.fillText(`${altitude}°`,cx+5,cy-ring+12);
    }

    for (let a=0;a<360;a+=30) 
    {
      const p=project(a,0,cx,cy,r);
      ctx.beginPath();
      ctx.moveTo(cx,cy);
      ctx.lineTo(p.x,p.y);
      ctx.stroke();
    }

    [["N",0],["E",90],["S",180],["W",270]].forEach(([label,a]) => {
      const p=project(a,0,cx,cy,r+15);
      ctx.fillText(label,p.x-4,p.y+4);
    });

    objects.forEach(body => 
      {
      if (body.alt==null || body.alt<0 || body.alt>90) return;
      const p=project(body.az,body.alt,cx,cy,r);
      ctx.fillStyle=body.name===selected?"#ffffff":"#c5f5c9";
      ctx.beginPath();
      ctx.arc(p.x,p.y,body.name===selected?7:4,0,Math.PI*2);
      ctx.fill();
      ctx.fillText(body.name,p.x+7,p.y-7);
    });
  }

  async function update() {
    if (lat.value==="" || lon.value==="")
    {
      status.textContent="coordinates";
      return;
    }

    const latitude=Number(lat.value),longitude=Number(lon.value);

    if (!Number.isFinite(latitude)||Math.abs(latitude)>90||
        !Number.isFinite(longitude)||Math.abs(longitude)>180) 
    {
      status.textContent="idk wheres that :c (Invalid)";
      return;
    }

    status.textContent="requesting ephemeris data rq dw";

    try {
      const data=await getSky(latitude,longitude,time.value);
      objects=data.objects;
      target.innerHTML=objects.map(b=>`<option value="${b.name}">${b.name}</option>`).join("");
      selected=null;
      draw();
      if (objects.length) inspect(objects[0]);
      status.textContent=`data received :D // ${objects.length} objects`;
    } catch(error) 
    {
      status.textContent=error.message;
    }
  }

  $("sky-update").onclick=update;
  target.onchange=()=>inspect(objects.find(b=>b.name===target.value));

  $("sky-location").onclick=()=>
    {
    if (!navigator.geolocation) 
    {
      status.textContent="geolocation not available";
      return;
    }

    status.textContent="requesting location permission";
    navigator.geolocation.getCurrentPosition(
      ({coords})=>{
        lat.value=coords.latitude.toFixed(4);
        lon.value=coords.longitude.toFixed(4);
        status.textContent="i know where you live";
      },
      ()=>status.textContent="idk where you live :/");};


  
  canvas.onclick=event=>{
    const rect=canvas.getBoundingClientRect();
    const x=event.clientX-rect.left,y=event.clientY-rect.top;
    const r=Math.min(canvas.clientWidth/2-24,196);

    const body=objects.find(b=>{
      if (b.alt==null||b.alt<0||b.alt>90) return false;
      const p=project(b.az,b.alt,canvas.clientWidth/2,220,r);
      return Math.hypot(p.x-x,p.y-y)<14;
    });

    if (body) inspect(body);
  };



  
  draw();
}




