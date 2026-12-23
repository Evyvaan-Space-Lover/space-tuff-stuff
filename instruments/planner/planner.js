import {toHorizontal} from "../sky/coordinates.js";

export function mountPlanner(page,params=new URLSearchParams()){
  page.innerHTML=`
    <p class="section-title">OBSERVING PLANNER</p>
    <p>Fixed-target visibility // local horizon coordinates</p>
    <hr>
    <div class="sky-form">
      <label>Target name<input id="plan-name" value="Target"></label>
      <label>Right ascension (degrees)<input id="plan-ra" type="number" step="any" value="${Number(params.get("ra"))||0}"></label>
      <label>Declination (degrees)<input id="plan-dec" type="number" step="any" value="${Number(params.get("dec"))||0}"></label>
      <label>Observer latitude<input id="plan-lat" type="number" step="any" min="-90" max="90" placeholder="degrees"></label>
      <label>Observer longitude<input id="plan-lon" type="number" step="any" min="-180" max="180" placeholder="degrees"></label>
      <label>Start time<input id="plan-start" type="datetime-local"></label>
      <label>Duration (hours)<input id="plan-hours" type="number" min=".25" max="48" step=".25" value="12"></label>
      <label>Minimum altitude (degrees)<input id="plan-min" type="number" min="-10" max="90" step="1" value="20"></label>
      <label>Sampling interval (minutes)<input id="plan-step" type="number" min="1" max="60" step="1" value="5"></label>
      <button id="plan-location">Use device location</button>
      <button id="plan-calculate">Calculate visibility</button>
    </div>
    <p id="plan-status" class="dim">Enter the observer coordinates and calculate.</p>
    <canvas id="plan-chart" height="300"></canvas>
    <div id="plan-results" class="sky-details"></div>`;

  const $=id=>page.querySelector(`#${id}`);
  const canvas=$("plan-chart");
  let lastSamples=[];

  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

  function draw(samples)
  {
    lastSamples=samples;
    const w=Math.max(1,canvas.clientWidth);
    const h=300;
    const d=window.devicePixelRatio||1;

    canvas.width=Math.round(w*d);
    canvas.height=Math.round(h*d);
    canvas.style.height=h+"px";

    const ctx=canvas.getContext("2d");
    ctx.setTransform(d,0,0,d,0,0);
    ctx.fillStyle="#030a05";
    ctx.fillRect(0,0,w,h);

    const left=42,right=12,top=15,bottom=30;
    const pw=w-left-right,ph=h-top-bottom;

    ctx.strokeStyle="#355b3d";
    ctx.fillStyle="#83b58b";
    ctx.font="10px Courier New";

    for(let alt=-10;alt<=90;alt+=20){
      const y=top+(90-alt)/100*ph;
      ctx.beginPath();
      ctx.moveTo(left,y);
      ctx.lineTo(w-right,y);
      ctx.stroke();
      ctx.fillText(`${alt}°`,5,y+3);
    }

    if(!samples.length)return;

    const maxTime=samples[samples.length-1].hours||1;
    const x=t=>left+t/maxTime*pw;
    const y=a=>top+(90-a)/100*ph;

    ctx.strokeStyle="#b0e6b5";
    ctx.lineWidth=1.5;
    ctx.beginPath();

    samples.forEach((p,i)=>{
      if(i===0)ctx.moveTo(x(p.hours),y(p.alt));
      else ctx.lineTo(x(p.hours),y(p.alt));});

    ctx.stroke();

    ctx.fillStyle="#83b58b";
    ctx.fillText("Hours after start",w/2-35,h-7);
  }

  function calculate()
  {
    const values=["plan-ra","plan-dec","plan-lat","plan-lon","plan-hours","plan-min","plan-step"];
    if(values.some(id=>$(id).value.trim()==="")){
      $("plan-status").textContent="Fill in all numerical fields.";
      return;
    }

    const ra=Number($("plan-ra").value);
    const dec=Number($("plan-dec").value);
    const lat=Number($("plan-lat").value);
    const lon=Number($("plan-lon").value);
    const hours=Number($("plan-hours").value);
    const minimum=Number($("plan-min").value);
    const step=Number($("plan-step").value);
    const start=new Date($("plan-start").value);

    if(![ra,dec,lat,lon,hours,minimum,step].every(Number.isFinite)|| ra<0||ra>360||dec< -90||dec>90||lat< -90||lat>90|| lon< -180||lon>180||hours<=0||hours>48|| minimum< -10||minimum>90||step<1||step>60|| !Number.isFinite(start.getTime())){
      $("plan-status").textContent="Invalid parameters.";
      return;
    }

    const count=Math.ceil(hours*60/step);
    if(count>3000){
      $("plan-status").textContent="Too many samples. Increase the sampling interval.";
      return;
    }

    const samples=[];
    for(let i=0;i<=count;i++)
    {
      const elapsed=Math.min(hours,i*step/60);
      const date=new Date(start.getTime()+elapsed*3600000);
      const pos=toHorizontal(ra%360,dec,lat,lon,date);
      samples.push({hours:elapsed,alt:pos.alt,az:pos.az,date});
    }

    const visible=samples.filter(p=>p.alt>=minimum);
    const windows=[];
    let open=null;

    for(let i=0;i<samples.length;i++){
      const p=samples[i];
      if(p.alt>=minimum&&open===null)open=p.date;

      if(open&&((p.alt<minimum)||i===samples.length-1)){
        windows.push({start:open,end:p.date});
        open=null;
      }
    }

    $("plan-status").textContent=`${visible.length} of ${samples.length} samples above ${minimum}° altitude.`;
    $("plan-results").innerHTML=`
      <div><span>Target</span><b>${esc($("plan-name").value||"Target")}</b></div>
      <div><span>Maximum altitude</span><b>${Math.max(...samples.map(p=>p.alt)).toFixed(2)}°</b></div>
      <div><span>Minimum altitude</span><b>${Math.min(...samples.map(p=>p.alt)).toFixed(2)}°</b></div>
      <div><span>Visibility windows</span><b>${windows.length}</b></div>
      ${windows.map((v,i)=>`<div><span>Window ${i+1}</span><b>${v.start.toLocaleString()} – ${v.end.toLocaleString()}</b></div>`).join("")}
      <div><span>Final azimuth</span><b>${samples.at(-1).az.toFixed(2)}°</b></div>`;

    draw(samples);
  }

  $("plan-calculate").onclick=calculate;

  $("plan-location").onclick=()=>{
    if(!navigator.geolocation)
    {
      $("plan-status").textContent="Geolocation is unavailable in this browser.";
      return;
    }

    $("plan-status").textContent="Requesting device location...";

    navigator.geolocation.getCurrentPosition(
      p=>{
        $("plan-lat").value=p.coords.latitude.toFixed(5);
        $("plan-lon").value=p.coords.longitude.toFixed(5);
        $("plan-status").textContent="Observer coordinates filled.";
      },
      e=>$("plan-status").textContent=`Location unavailable: ${e.message}`,
      {enableHighAccuracy:false,timeout:10000}
    );
  };

  const start=new Date();
  start.setMinutes(Math.ceil(start.getMinutes()/5)*5,0,0);
  $("plan-start").value=new Date(start.getTime()-start.getTimezoneOffset()*60000).toISOString().slice(0,16);

  if(params.has("name"))$("plan-name").value=params.get("name");

  if("ResizeObserver" in window){
    new ResizeObserver(()=>draw(lastSamples)).observe(canvas);
  }else{
    window.addEventListener("resize",()=>draw(lastSamples));
  }

  draw([]);
}