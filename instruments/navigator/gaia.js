import {propagateFromEpoch} from "../sky/astrometry.js";

export function mountGaia(page)
{
  page.innerHTML=`
    <p class="section-title">Gaia stellar cartography</p>
    <p>ESA Gaia DR4 // gaiadr4.gaia_source</p>
    <hr>
    <div class="sky-form">
      <label>Centre RA (degrees)<input id="gaia-ra" type="number" min="0" max="360" step="any" value="0"></label>
      <label>Centre Dec (degrees)<input id="gaia-dec" type="number" min="-90" max="90" step="any" value="0"></label>
      <label>Search radius (degrees)<input id="gaia-radius" type="number" min=".01" max="5" step="any" value="1"></label>
      <label>Maximum G magnitude<input id="gaia-mag" type="number" min="3" max="20" step="any" value="13"></label>
      <label>Maximum results<input id="gaia-limit" type="number" min="1" max="5000" step="1" value="1000"></label>
      <button id="gaia-search">Query Gaia DR4</button>
    </div>
    <p id="gaia-status" class="dim">Enter a sky position to search.</p>
    <canvas id="gaia-map" height="480"></canvas>
    <p class="dim">Gnomonic field projection // positions propagated from each source reference epoch.</p>
    <div id="gaia-details" class="sky-details">Select a source.</div>
    <hr>
    <p class="section-title">Brightest returned sources</p>
    <div id="gaia-table"></div>
    <p class="dim">Parallax distance is shown as 1/π only when parallax is positive. It is not a posterior distance estimate.</p>
    <p><a href="https://gea.esac.esa.int/archive/" target="_blank" rel="noopener">[ OPEN ESA GAIA ARCHIVE ]</a></p>`;

  const $=id=>page.querySelector(`#${id}`);
  const canvas=$("gaia-map");

  let sources=[];
  let chartSources=[];
  let selected=null;
  let centerRA=0;
  let centerDec=0;
  let fieldRadius=1;

  const esc=v=>String(v??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

  const fmt=(v,d=3)=>{
    if(v===null||v===undefined||v==="")return "N/A";
    const n=Number(v);
    return Number.isFinite(n)?n.toLocaleString(undefined,{maximumFractionDigits:d}):"N/A";
  };

  const row=(k,v)=>`<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`;

  function project(star,w,h){
    const a=star.ra*Math.PI/180;
    const d=star.dec*Math.PI/180;
    const a0=centerRA*Math.PI/180;
    const d0=centerDec*Math.PI/180;
    let da=a-a0;
    da=((da+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;

    const den=Math.sin(d0)*Math.sin(d)+Math.cos(d0)*Math.cos(d)*Math.cos(da);
    if(den<=0)return null;

    const x=Math.cos(d)*Math.sin(da)/den*180/Math.PI;
    const y=(Math.cos(d0)*Math.sin(d)-Math.sin(d0)*Math.cos(d)*Math.cos(da))/den*180/Math.PI;
    const scale=Math.min(w,h)*.44/fieldRadius;

    return {x:w/2+x*scale,y:h/2-y*scale};
  }

  function draw(){
    const w=Math.max(1,canvas.clientWidth);
    const h=480;
    const d=window.devicePixelRatio||1;

    canvas.width=Math.round(w*d);
    canvas.height=Math.round(h*d);
    canvas.style.height=h+"px";

    const ctx=canvas.getContext("2d");
    ctx.setTransform(d,0,0,d,0,0);
    ctx.fillStyle="#030a05";
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="#24432c";
    ctx.fillStyle="#83b58b";
    ctx.lineWidth=1;
    ctx.font="10px Courier New";

    for(const r of [.25,.5,.75,1]){
      const radius=Math.min(w,h)*.44*r;
      ctx.beginPath();
      ctx.arc(w/2,h/2,radius,0,Math.PI*2);
      ctx.stroke();
      ctx.fillText(`${(fieldRadius*r).toFixed(2)}°`,w/2+radius+3,h/2-3);
    }

    ctx.beginPath();
    ctx.moveTo(w/2,0);
    ctx.lineTo(w/2,h);
    ctx.moveTo(0,h/2);
    ctx.lineTo(w,h/2);
    ctx.stroke();

    const hits=[];

    for(const star of chartSources){
      const p=project(star,w,h);
      if(!p||p.x<0||p.x>w||p.y<0||p.y>h)continue;

      const mag=Number(star.phot_g_mean_mag);
      const radius=Math.max(.55,Math.min(3.2,3.2-mag/7));

      ctx.fillStyle="#c5f5c9";
      ctx.beginPath();
      ctx.arc(p.x,p.y,radius,0,Math.PI*2);
      ctx.fill();

      if(String(star.source_id)===String(selected?.source_id)){
        ctx.strokeStyle="#ffffff";
        ctx.beginPath();
        ctx.arc(p.x,p.y,7,0,Math.PI*2);
        ctx.stroke();
      }

      hits.push({...p,star});
    }

    ctx.fillStyle="#83b58b";
    ctx.fillText(`Gaia DR4 // ${chartSources.length} sources`,8,h-9);

    canvas.onclick=event=>{
      const rect=canvas.getBoundingClientRect();
      const x=event.clientX-rect.left;
      const y=event.clientY-rect.top;
      let best=13,hit=null;

      for(const item of hits){
        const gap=Math.hypot(item.x-x,item.y-y);
        if(gap<best){best=gap;hit=item.star;}
      }

      if(hit)inspect(hit);
    };
  }

  function inspect(star){
    selected=star;

    const parallax=Number(star.parallax);
    const distance=Number.isFinite(parallax)&&parallax>0?1000/parallax:null;

    const bp=Number(star.phot_bp_mean_mag);
    const rp=Number(star.phot_rp_mean_mag);
    const colour=Number.isFinite(bp)&&Number.isFinite(rp)?bp-rp:null;

    const position=chartSources.find(s=>String(s.source_id)===String(star.source_id))||star;

    $("gaia-details").innerHTML=`
      <p class="section-title">Gaia DR4 ${esc(star.source_id)}</p>
      ${row("Reference epoch",`${fmt(star.ref_epoch,2)} (Gaia catalogue)`)}
      ${row("RA",`${fmt(position.ra,7)}°`)}
      ${row("Dec",`${fmt(position.dec,7)}°`)}
      ${row("RA uncertainty",`${fmt(star.ra_error,3)} mas`)}
      ${row("Dec uncertainty",`${fmt(star.dec_error,3)} mas`)}
      ${row("Parallax",`${fmt(star.parallax,3)} mas`)}
      ${row("Parallax uncertainty",`${fmt(star.parallax_error,3)} mas`)}
      ${row("Parallax S/N",fmt(star.parallax_over_error,2))}
      ${row("Inverse-parallax distance",distance?`${fmt(distance,2)} pc`:"Unavailable")}
      ${row("Proper motion RA*",`${fmt(star.pmra,3)} mas/yr`)}
      ${row("Proper motion Dec",`${fmt(star.pmdec,3)} mas/yr`)}
      ${row("G magnitude",fmt(star.phot_g_mean_mag,3))}
      ${row("BP − RP colour",colour===null?"Unavailable":fmt(colour,3))}
      ${row("Radial velocity",star.radial_velocity==null?"Unavailable":`${fmt(star.radial_velocity,2)} km/s`)}
      ${row("RUWE",fmt(star.ruwe,3))}
      <button id="gaia-plan">Send this star to observing planner</button>
      <p class="dim">Propagation uses linear proper motion and precession. Perspective acceleration, full covariance propagation and a complete apparent-place transformation are not included.</p>`;

    $("gaia-plan").onclick=()=>{
      const params=new URLSearchParams({
        ra:String(position.ra),
        dec:String(position.dec),
        name:`Gaia DR4 ${star.source_id}`,
        pmra:String(star.pmra??0),
        pmdec:String(star.pmdec??0),
        epoch:String(star.ref_epoch)
      });

      location.hash=`planner?${params.toString()}`;
    };

    draw();
  }

  function renderTable(){
    const ordered=[...chartSources]
      .sort((a,b)=>Number(a.phot_g_mean_mag)-Number(b.phot_g_mean_mag))
      .slice(0,30);

    $("gaia-table").innerHTML=`
      <table>
        <thead><tr><th>Source ID</th><th>G mag</th><th>Parallax (mas)</th></tr></thead>
        <tbody>${ordered.map(s=>`
          <tr data-source="${esc(s.source_id)}">
            <td>${esc(s.source_id)}</td>
            <td>${fmt(s.phot_g_mean_mag,2)}</td>
            <td>${fmt(s.parallax,2)}</td>
          </tr>`).join("")}</tbody>
      </table>`;

    $("gaia-table").querySelectorAll("tr[data-source]").forEach(tr=>{
      tr.onclick=()=>{
        const star=chartSources.find(s=>String(s.source_id)===tr.dataset.source);
        if(star)inspect(star);
      };
    });
  }

  async function search(){
    const raw={
      ra:$("gaia-ra").value,
      dec:$("gaia-dec").value,
      radius:$("gaia-radius").value,
      magnitude:$("gaia-mag").value,
      limit:$("gaia-limit").value
    };

    if(Object.values(raw).some(v=>v.trim()==="")){
      $("gaia-status").textContent="Fill in every search parameter.";
      return;
    }

    const ra=Number(raw.ra);
    const dec=Number(raw.dec);
    const radius=Number(raw.radius);
    const mag=Number(raw.magnitude);
    const limit=Number(raw.limit);

    if(![ra,dec,radius,mag,limit].every(Number.isFinite)||ra<0||ra>360||dec< -90||dec>90||radius<=0||radius>5||mag<3||mag>20||limit<1||limit>5000){
      $("gaia-status").textContent="Invalid search parameters.";
      return;
    }

    $("gaia-search").disabled=true;
    $("gaia-status").textContent="Querying ESA Gaia DR4...";

    centerRA=ra%360;
    centerDec=dec;
    fieldRadius=radius;

    try{
      const params=new URLSearchParams({
        ra:centerRA,
        dec:centerDec,
        radius,
        magnitude:mag,
        limit
      });

      const response=await fetch(`/api/gaia/cone?${params}`,{cache:"no-store"});
      const data=await response.json();

      if(!response.ok)throw Error(data.detail||`HTTP ${response.status}`);

      sources=data.stars||[];
      const date=new Date();

      chartSources=sources.map(star=>({
        ...star,
        ...propagateFromEpoch(star,date)
      }));

      selected=null;
      $("gaia-details").textContent="Select a source.";
      $("gaia-status").textContent=`${data.count} sources returned // ${data.source} // reference positions propagated for display`;

      draw();
      renderTable();
    }catch(error){
      $("gaia-status").textContent=`Gaia query failed: ${error.message}`;
      sources=[];
      chartSources=[];
      draw();
      $("gaia-table").textContent="";
    }finally{
      $("gaia-search").disabled=false;
    }
  }

  $("gaia-search").onclick=search;
  $("gaia-ra").onkeydown=e=>{if(e.key==="Enter")search();};
  $("gaia-dec").onkeydown=e=>{if(e.key==="Enter")search();};

  if("ResizeObserver" in window){
    new ResizeObserver(draw).observe(canvas);
  }else{
    window.addEventListener("resize",draw);
  }

  draw();
}