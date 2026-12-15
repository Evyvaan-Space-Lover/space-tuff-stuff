const MU = {Sun: 132712440041, Mercury: 22031.868551, Venus: 324858.592,
  Earth: 398600.435507, Moon: 4902.800118, Mars: 42828.375816,
  Jupiter: 126712764.1, Saturn: 37940584.8418,
  Uranus: 5794556.4, Neptune: 6836527.10058};

const fmt = (n, digits = 3) => Number.isFinite(n) ? n.toLocaleString(undefined, {maximumFractionDigits: digits}) : "n/a";
const rad = deg => deg * Math.PI / 180;
const deg = value => ((value * 180 / Math.PI) % 360 + 360) % 360;
const esc = value => String(value ?? "n/a").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

function solveKepler(M, e) 
{
  let E = e < .8 ? M : Math.PI;
  for (let i = 0; i < 40; i++) 
  {
    const step = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-13) break;
  }
  return E;
}

function propagate({mu, a, e, inc, raan, arg, mean, hours}) {
  const n = Math.sqrt(mu / (a ** 3));
  const M = ((rad(mean) + n * hours * 3600) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const E = solveKepler(M, e);
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  const r = a * (1 - e * Math.cos(E));
  const rp = [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), 0];
  const factor = Math.sqrt(mu * a) / r;
  const vp = [-factor * Math.sin(E), factor * Math.sqrt(1 - e * e) * Math.cos(E), 0];
  const O = rad(raan), I = rad(inc), W = rad(arg);
  const cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I), cW = Math.cos(W), sW = Math.sin(W);

  const R = [[cO*cW-sO*sW*cI, -cO*sW-sO*cW*cI],
    [sO*cW+cO*sW*cI, -sO*sW+cO*cW*cI],
    [sW*sI, cW*sI]];

  const rotate = v => R.map(row => row[0]*v[0] + row[1]*v[1]);
  const pos = rotate(rp), vel = rotate(vp);

  return {n, M, E, nu, r, rp, vp, pos, vel, period: 2*Math.PI/n, speed: Math.hypot(...vel), energy: -mu/(2*a)};
}



function drawOrbit(canvas, a, e, E) 
{
  const w = Math.max(1, canvas.clientWidth), h = 360, d = window.devicePixelRatio || 1;
  canvas.width = Math.round(w*d);
  canvas.height = Math.round(h*d);
  
  canvas.style.height = h + "px";

  const ctx = canvas.getContext("2d");
  ctx.setTransform(d,0,0,d,0,0);

  
  ctx.fillStyle = "#030a05";
  ctx.fillRect(0,0,w,h);

  const b = a*Math.sqrt(1-e*e);
  const scale = Math.max(.000001, Math.min((w/2-32)/a,(h/2-45)/b));

  
  const cx=w/2, cy=h/2;

  ctx.strokeStyle="#355b3d";
  ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(12,cy);
  ctx.lineTo(w-12,cy);
  ctx.moveTo(cx,14);
  ctx.lineTo(cx,h-28);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx,cy,a*scale,b*scale,0,0,Math.PI*2);
  ctx.stroke();

  const bodyX=cx+a*e*scale;
  ctx.fillStyle="#e0ffe2";
  ctx.shadowColor="#aaffb0";
  ctx.shadowBlur=10;
  ctx.beginPath();
  ctx.arc(bodyX,cy,5,0,Math.PI*2);
  ctx.fill();
  ctx.shadowBlur=0;

  const craftX=cx+a*Math.cos(E)*scale;
  const craftY=cy-b*Math.sin(E)*scale;

  ctx.strokeStyle="#b0e6b5";
  ctx.beginPath();
  ctx.moveTo(bodyX,cy);
  ctx.lineTo(craftX,craftY);
  ctx.stroke();

  ctx.fillStyle="#ffffff";
  ctx.beginPath();
  ctx.arc(craftX,craftY,4,0,Math.PI*2);
  ctx.fill();

  ctx.fillStyle="#83b58b";
  ctx.font="10px Courier New";
  ctx.fillText("Central body",Math.min(w-105,bodyX+9),cy-9);
  ctx.fillText("Spacecraft",Math.min(w-90,craftX+8),Math.max(16,craftY-8));
  ctx.fillText("perifocal plane / schematic",8,h-10);
}

export function mountOrbital(page) {
  const bodyOptions = Object.keys(MU).map(name => `<option value="${name}"${name === "Earth" ? " selected" : ""}>${name}</option>`).join("");
  const transferOptions = Object.keys(MU).map(name => `<option value="${name}"${name === "Sun" ? " selected" : ""}>${name}</option>`).join("");

  page.innerHTML = `
    <p class="section-title">Astrodynamics</p>
    <p>Keplerian Propagation // To body model</p><hr>

    <p class="section-title">1 ~ Orbit Propagator</p>
    <div class="orbit-form">
      <label>Central Body<select id="orb-body">${bodyOptions}</select></label>
      <label>Semi Major Axis<input id="orb-a" type="number" min="0.001" step="any" value="7000"></label>
      <label>Eccentricity<input id="orb-e" type="number" min="0" max="0.999999" step="any" value="0.01"></label>
      <label>Inclination Degrees<input id="orb-i" type="number" step="any" value="51.6"></label>
      <label>Raan Degrees<input id="orb-raan" type="number" step="any" value="0"></label>
      <label>Argument of Periapsis<input id="orb-arg" type="number" step="any" value="0"></label>
      <label>Mean anamooy at Epoch degrees<input id="orb-mean" type="number" step="any" value="0"></label>
      <label>Elapsed time from epoch hours<input id="orb-hours" type="number" step="any" value="0"></label>
      <button id="orb-run">Propagate State</button>
    </div>

    <p id="orb-status" class="dim">READY // ENTER ORBITAL ELEMENTS</p>
    <canvas id="orb-map" class="orbit-canvas" height="360"></canvas>
    <p class="dim">PLOT: Perifocal plane schematic // distances not to scale</p>
    <div id="orb-results"></div>

    <hr>
    <p class="section-title">2 ~ Hohmann Transfer Analysis</p>

    <div class="orbit-form">
      <label>Central Body<select id="hoh-body">${transferOptions}</select></label>
      <label>Initial Orbit Radius KM<input id="hoh-r1" type="number" min="0.001" step="any" value="149597870.7"></label>
      <label>Final Orbit Radius KM<input id="hoh-r2" type="number" min="0.001" step="any" value="227939200"></label>
      <button id="hoh-run">Calc</button>
    </div>

    <p id="hoh-status" class="dim">Ready // Default heliocentric(sun) example</p>
    <div id="hoh-results"></div>

    <hr>
    <p class="dim">GM CONSTANTS: NASA/JPL SOLAR SYSTEM DYNAMICS // DE440 FAMILY</p>`;

  const $ = id => page.querySelector(`#${id}`);
  const val = id => Number($(id).value);

  
  const row = (name,value) => `<div><span>${esc(name)}</span><b>${esc(value)}</b></div>`;
  
  const details = items => `<div class="sky-details">${items.map(([k,v])=>row(k,v)).join("")}</div>`;

  let lastOrbit = null;

  function runPropagation() {
    const body=$("orb-body").value, a=val("orb-a"), e=val("orb-e");
    const inc=val("orb-i"), raan=val("orb-raan"), arg=val("orb-arg");
    const mean=val("orb-mean"), hours=val("orb-hours");
    const status=$("orb-status"), out=$("orb-results");

    if (![a,e,inc,raan,arg,mean,hours].every(Number.isFinite) || a<=0 || e<0 || e>=1) 
    {
      status.textContent="Error with input grr // a MUST BE POSITIVE; ECCENTRICITY MUST BE 0 ≤ e < 1";
      out.innerHTML="";
      return;
    }

    const s=propagate({mu:MU[body],a,e,inc,raan,arg,mean,hours});
    lastOrbit = {a,e,E:s.E};
    drawOrbit($("orb-map"),a,e,s.E);

    status.textContent=`Propagatiom complete // ${body.toUpperCase()}-centered two body solution`;

    out.innerHTML=`
      <p class="section-title">State</p>
      ${details([
        ["Orbital period",fmt(s.period/3600,4)+" h"],
        ["Mean motion",fmt(s.n*86400*180/Math.PI,5)+" deg/day"],
        ["Mean anomaly",fmt(deg(s.M),5)+" deg"],
        ["Eccentric anomaly",fmt(deg(s.E),5)+" deg"],
        ["True anomaly",fmt(deg(s.nu),5)+" deg"],
        ["Current radius",fmt(s.r,3)+" km"],
        ["Periapsis radius",fmt(a*(1-e),3)+" km"],
        ["Apoapsis radius",fmt(a*(1+e),3)+" km"],
        ["Speed",fmt(s.speed,6)+" km/s"],
        ["Specific orbital energy",fmt(s.energy,6)+" km²/s²"]
      ])}

      
      <p class="section-title">Inertial Position KM</p>
      ${details([["X",fmt(s.pos[0],3)],["Y",fmt(s.pos[1],3)],["Z",fmt(s.pos[2],3)]])}
      
      <p class="section-title">Inertial velpcity KM/S</p>
      ${details([["VX",fmt(s.vel[0],6)],["VY",fmt(s.vel[1],6)],["VZ",fmt(s.vel[2],6)]])}`;
  }

  function runHohmann() {
    const body=$("hoh-body").value, r1=val("hoh-r1"), r2=val("hoh-r2"), mu=MU[body];
    const status=$("hoh-status"), out=$("hoh-results");

    if (![r1,r2].every(Number.isFinite) || r1<=0 || r2<=0 || Math.abs(r1-r2)<1e-9) {
      status.textContent="error with inout grrrr // RADII MUST BE POSITIVE AND DIFFERENT";

      
      out.innerHTML="";
      return;
    }

    const at=(r1+r2)/2, v1=Math.sqrt(mu/r1), v2=Math.sqrt(mu/r2);
    const vt1=Math.sqrt(mu*(2/r1-1/at)), vt2=Math.sqrt(mu*(2/r2-1/at));
    const dv1=Math.abs(vt1-v1), dv2=Math.abs(v2-vt2);
    const total=dv1+dv2, tof=Math.PI*Math.sqrt(at**3/mu);

    status.textContent=`calculation complete yay :D // ${r2>r1?"OUTWARD":"INWARD"} Transfer about ${body.toUpperCase()}`;

    out.innerHTML=`
      <p class="section-title">Transfer simulation</p>
      
      ${details([
        ["Transfer semi-major axis",fmt(at,3)+" km"],
        ["Initial circular speed",fmt(v1,6)+" km/s"],
        ["Final circular speed",fmt(v2,6)+" km/s"],
        ["Burn 1 Δv",fmt(dv1,6)+" km/s"],
        ["Burn 2 Δv",fmt(dv2,6)+" km/s"],
        ["Total ideal Δv",fmt(total,6)+" km/s"],
        ["Transfer time",fmt(tof/86400,4)+" days"],
        ["Transfer time",fmt(tof/3600,3)+" hours"]])}
        
      <p class="dim">Δv values are magnitudes. Assumes instantaneous tangential burns and circular coplanar start/end orbits.</p>`;
  }

  $("orb-run").onclick=runPropagation;
  $("hoh-run").onclick=runHohmann;
  runPropagation();
  runHohmann();

  if ("ResizeObserver" in window) 
  {
    new ResizeObserver(() => {if (lastOrbit) drawOrbit($("orb-map"),lastOrbit.a,lastOrbit.e,lastOrbit.E);}).observe($("orb-map"));
  }
}