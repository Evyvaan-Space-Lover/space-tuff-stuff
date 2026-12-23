export function mountJ2(page){
  page.innerHTML=`
    <p class="section-title">J2 ORBIT PROPAGATOR</p>
    <p>Earth oblateness // numerical Cartesian propagation</p>
    <hr>
    <div class="sky-form">
      <label>Semi-major axis (km)<input id="j2-a" type="number" min="6500" step="any" value="7000"></label>
      <label>Eccentricity<input id="j2-e" type="number" min="0" max=".8" step="any" value=".01"></label>
      <label>Inclination (degrees)<input id="j2-i" type="number" min="0" max="180" step="any" value="45"></label>
      <label>RAAN (degrees)<input id="j2-raan" type="number" step="any" value="0"></label>
      <label>Argument of periapsis (degrees)<input id="j2-arg" type="number" step="any" value="0"></label>
      <label>True anomaly (degrees)<input id="j2-nu" type="number" step="any" value="0"></label>
      <label>Propagation duration (hours)<input id="j2-hours" type="number" min=".01" max="48" step="any" value="3"></label>
      <label>Integration step (seconds)<input id="j2-step" type="number" min=".1" max="120" step="any" value="10"></label>
      <button id="j2-run">Propagate orbit</button>
    </div>
    <p id="j2-status" class="dim"></p>
    <canvas id="j2-chart" height="320"></canvas>
    <div id="j2-results" class="sky-details"></div>`;

  const $=id=>page.querySelector(`#${id}`);
  const canvas=$("j2-chart");
  const MU=398600.435507;
  const RE=6378.137;
  const J2=1.08263e-3;
  const rad=Math.PI/180;

  let lastPoints=[];

  function acceleration(r)
  {
    const [x,y,z]=r;
    const radius=Math.hypot(x,y,z);
    const z2=z*z;
    const r2=radius*radius;
    const factor=1.5*J2*RE*RE/r2;
    const common=-MU/(radius*r2);
    const q=5*z2/r2;

    return [
      common*x*(1-factor*(q-1)),
      common*y*(1-factor*(q-1)),
      common*z*(1-factor*(q-3))
    ];
  }

  function add(a,b,scale=1){
    return a.map((v,i)=>v+b[i]*scale);
  }

  function derivative(s){
    return [...s.slice(3),...acceleration(s.slice(0,3))];
  }

  function rk4(s,dt){
    const k1=derivative(s);
    const k2=derivative(add(s,k1,dt/2));
    const k3=derivative(add(s,k2,dt/2));
    const k4=derivative(add(s,k3,dt));

    return s.map((v,i)=>v+dt/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]));
  }

  function initialState(a,e,inc,raan,arg,nu){
    const p=a*(1-e*e);
    const radius=p/(1+e*Math.cos(nu));
    const r=[radius*Math.cos(nu),radius*Math.sin(nu),0];
    const speed=Math.sqrt(MU/p);
    const v=[-speed*Math.sin(nu),speed*(e+Math.cos(nu)),0];

    const O=raan,I=inc,W=arg;
    const rotate=q=>{
      const [x,y,z]=q;
      return [
        (Math.cos(O)*Math.cos(W)-Math.sin(O)*Math.sin(W)*Math.cos(I))*x+
        (-Math.cos(O)*Math.sin(W)-Math.sin(O)*Math.cos(W)*Math.cos(I))*y,
        (Math.sin(O)*Math.cos(W)+Math.cos(O)*Math.sin(W)*Math.cos(I))*x+
        (-Math.sin(O)*Math.sin(W)+Math.cos(O)*Math.cos(W)*Math.cos(I))*y,
        Math.sin(W)*Math.sin(I)*x+Math.cos(W)*Math.sin(I)*y+Math.cos(I)*z
      ];
    };

    return [...rotate(r),...rotate(v)];
  }

  function energy(s){
    const r=s.slice(0,3);
    const radius=Math.hypot(...r);
    const z=r[2];
    const speed2=s.slice(3).reduce((sum,v)=>sum+v*v,0);
    const j2potential=MU*J2*RE*RE*(3*z*z-radius*radius)/(2*Math.pow(radius,5));
    return speed2/2-MU/radius+j2potential;
  }

  function draw(points){
    lastPoints=points;

    const w=Math.max(1,canvas.clientWidth);
    const h=320;
    const d=window.devicePixelRatio||1;

    canvas.width=Math.round(w*d);
    canvas.height=Math.round(h*d);
    canvas.style.height=h+"px";

    const ctx=canvas.getContext("2d");
    ctx.setTransform(d,0,0,d,0,0);
    ctx.fillStyle="#030a05";
    ctx.fillRect(0,0,w,h);

    ctx.strokeStyle="#355b3d";
    ctx.fillStyle="#83b58b";
    ctx.font="10px Courier New";

    if(!points.length)return;

    const values=points.map(p=>p.alt);
    const min=Math.min(...values);
    const max=Math.max(...values);
    const range=Math.max(1,max-min);

    const left=42,right=12,top=15,bottom=28;
    const pw=w-left-right,ph=h-top-bottom;

    for(let i=0;i<=4;i++){
      const y=top+i*ph/4;
      ctx.beginPath();
      ctx.moveTo(left,y);
      ctx.lineTo(w-right,y);
      ctx.stroke();
    }

    ctx.strokeStyle="#b0e6b5";
    ctx.beginPath();

    points.forEach((p,i)=>{
      const x=left+i/(points.length-1||1)*pw;
      const y=top+(max-p.alt)/range*ph;
      if(i===0)ctx.moveTo(x,y);
      else ctx.lineTo(x,y);
    });

    ctx.stroke();
    ctx.fillStyle="#83b58b";
    ctx.fillText(`Altitude ${min.toFixed(1)}–${max.toFixed(1)} km`,left+5,h-7);
  }

  function run(){
    const ids=["j2-a","j2-e","j2-i","j2-raan","j2-arg","j2-nu","j2-hours","j2-step"];

    if(ids.some(id=>$(id).value.trim()==="")){
      $("j2-status").textContent="Fill in all orbital parameters.";
      return;
    }

    const [a,e,inc,raan,arg,nu,hours,dt]=ids.map(id=>Number($(id).value));

    if(![a,e,inc,raan,arg,nu,hours,dt].every(Number.isFinite)||
      a<=0||e<0||e>=.8||inc<0||inc>180||
      hours<=0||hours>48||dt<=0||dt>120){
      $("j2-status").textContent="Invalid orbital parameters.";
      return;
    }

    if(a*(1-e)<RE+50){
      $("j2-status").textContent="Perigee is too close to Earth for this simplified model.";
      return;
    }

    const total=hours*3600;
    const steps=Math.ceil(total/dt);

    if(steps>200000){
      $("j2-status").textContent="Too many integration steps. Increase the step size.";
      return;
    }

    let state=initialState(a,e,inc*rad,raan*rad,arg*rad,nu*rad);
    const initialEnergy=energy(state);
    const points=[];
    let elapsed=0;

    for(let i=0;i<=steps;i++){
      const radius=Math.hypot(state[0],state[1],state[2]);
      points.push({time:elapsed,alt:radius-RE});

      if(i===steps)break;

      const h=Math.min(dt,total-elapsed);
      state=rk4(state,h);
      elapsed+=h;
    }

    const finalEnergy=energy(state);
    const drift=(finalEnergy-initialEnergy)/Math.abs(initialEnergy)*100;

    $("j2-status").textContent=`Propagation complete // ${steps} integration steps`;

    $("j2-results").innerHTML=`
      <div><span>Initial altitude</span><b>${points[0].alt.toFixed(3)} km</b></div>
      <div><span>Final altitude</span><b>${points.at(-1).alt.toFixed(3)} km</b></div>
      <div><span>Minimum altitude</span><b>${Math.min(...points.map(p=>p.alt)).toFixed(3)} km</b></div>
      <div><span>Maximum altitude</span><b>${Math.max(...points.map(p=>p.alt)).toFixed(3)} km</b></div>
      <div><span>Initial specific energy</span><b>${initialEnergy.toFixed(6)} km²/s²</b></div>
      <div><span>Final specific energy</span><b>${finalEnergy.toFixed(6)} km²/s²</b></div>
      <div><span>Relative energy change</span><b>${drift.toExponential(4)} %</b></div>
      <div><span>Model</span><b>Earth J2 perturbation</b></div>`;

    draw(points);
  }

  $("j2-run").onclick=run;

  if("ResizeObserver" in window){
    new ResizeObserver(()=>draw(lastPoints)).observe(canvas);
  }else{
    window.addEventListener("resize",()=>draw(lastPoints));
  }

  draw([]);
}