import {getExoplanets,getStars,getConstellations,groupSystems} from "./catalogue.js";
import {drawStarChart,drawSystem} from "./renderer.js";
import {propagate} from "../sky/coordinates.js";

export function mountNavigator(page){
  page.innerHTML=`
    <p class="section-title">deep space navigator // stellar cartography</p>
    <p>HIPPARCOS main catalogue // bright star limit V &lt; 6.5</p>
    <hr>
    <p class="section-title">1 // all-sky star chart</p>
    <div class="sky-form">
      <label>Find star by HIP number<input id="nav-star-search" type="number" placeholder="e.g. 32349"></label>
      <button id="nav-star-find">find</button>
      <label>Constellation pattern<select id="nav-constellation"><option value="">LINES OFF</option></select></label>
    </div>
    <p id="nav-star-status" class="dim">Loading catalogues...</p>
    <canvas id="nav-star-map" height="480"></canvas>
    <p class="dim">Mean equatorial coordinates // propagated proper motion // IAU 2006 precession.</p>
    <div id="nav-star-details" class="sky-details">Select a star.</div>
    <hr>
    <p class="section-title">2 // exoplanet systems</p>
    <p class="dim">NASA Exoplanet Archive // PSCompPars</p>
    <div class="sky-form">
      <label>Search host star<input id="nav-search" placeholder="e.g. TRAPPIST-1"></label>
      <label>Select system<select id="nav-system"><option>LOADING...</option></select></label>
    </div>
    <p id="nav-status" class="dim">Connecting...</p>
    <canvas id="nav-map" height="390"></canvas>
    <div id="nav-details" class="sky-details">Select an orbit track.</div>
    <hr>`;

  const $=id=>page.querySelector(`#${id}`);
  const starCanvas=$("nav-star-map"),starStatus=$("nav-star-status");
  const starSearch=$("nav-star-search"),starDetails=$("nav-star-details");
  const constellationSelect=$("nav-constellation");
  const systemSearch=$("nav-search"),systemSelect=$("nav-system");
  const systemStatus=$("nav-status"),systemCanvas=$("nav-map");
  const planetDetails=$("nav-details");

  let stars=[],chartStars=[],constellations=[],systems=[],currentPlanets=[];
  let selectedHip=null,selectedConstellation="";

  const esc=value=>String(value??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

  const fmt=(value,digits=3)=>{
    if(value===null||value===undefined||value==="")return "N/A";
    const n=Number(value);
    return Number.isFinite(n)?n.toLocaleString(undefined,{maximumFractionDigits:digits}):"N/A";
  };

  function updateChartPositions(){
    const date=new Date();
    chartStars=stars.map(star=>({...star, catalogueRA:star.ra, catalogueDec:star.dec, ...propagate(star,date)}));
  }

  function redrawStars(){drawStarChart(starCanvas,chartStars,constellations,selectedConstellation,selectedHip,inspectStar);}

  const row=(name,value)=>`<div><span>${esc(name)}</span><b>${esc(value)}</b></div>`;

  function inspectStar(star)
  {
    if(!star)return;
    selectedHip=Number(star.hip);
    const parallax=Number(star.parallax);
    const distance=Number.isFinite(parallax)&&parallax>0?1000/parallax:null;

    starDetails.innerHTML=`
      <p class="section-title">HIP ${esc(star.hip)}</p>
      ${row("Catalogue","ESA Hipparcos Main Catalogue")}
      ${row("RA",`${fmt(star.ra,6)}° (propagated mean coordinates)`)}
      ${row("Dec",`${fmt(star.dec,6)}° (propagated mean coordinates)`)}
      ${row("Catalogue RA",`${fmt(star.catalogueRA,6)}°`)}
      ${row("Catalogue Dec",`${fmt(star.catalogueDec,6)}°`)}
      ${row("Catalogue epoch","J1991.25")}
      ${row("Visual magnitude",fmt(star.magnitude,2))}
      ${row("Parallax",parallax>0?`${fmt(parallax,3)} mas`:"Unavailable")}
      ${row("Inverse-parallax distance",distance?`${fmt(distance,2)} pc (1/π)`:"Unavailable")}
      ${row("Proper motion RA*",`${fmt(star.pmra,2)} mas/yr`)}
      ${row("Proper motion Dec",`${fmt(star.pmdec,2)} mas/yr`)}
      ${row("Propagation","Linear angular motion; radial velocity not applied")}`;
    redrawStars();
  }

  function findStar()
  {
    const hip=Number(starSearch.value);
    const star=chartStars.find(item=>Number(item.hip)===hip);
    if(!Number.isInteger(hip)||!star){
      starStatus.textContent=`HIP ${starSearch.value||"?"} not found in loaded catalogue.`;
      return;
    }
    inspectStar(star);
  }

  function showSystem(name)
  {
    const system=systems.find(item=>item.name===name);
    if(!system)return;
    currentPlanets=system.planets;
    systemStatus.textContent=`${name} // ${currentPlanets.length} PLANET RECORDS`;
    drawSystem(systemCanvas,currentPlanets,inspectPlanet);
    planetDetails.textContent="Select an orbit track to inspect its catalogue parameters.";
  }

  function inspectPlanet(p){
    const provenance=String(p.pl_bmassprov||"Unavailable");
    const massLabel=provenance.toLowerCase().includes("msini") ?"Minimum mass (M sin i)" :"Mass field (see provenance)";

    planetDetails.innerHTML=`
      <p class="section-title">${esc(p.pl_name)}</p>
      ${row("Host star",p.hostname)}
      ${row("Orbital period",`${fmt(p.pl_orbper)} days`)}
      ${row("Semi-major axis",`${fmt(p.pl_orbsmax)} AU`)}
      ${row("Eccentricity",fmt(p.pl_orbeccen))}
      ${row(massLabel,`${fmt(p.pl_bmasse)} Earth masses`)}
      ${row("Mass provenance",provenance)}
      ${row("Radius",`${fmt(p.pl_rade)} Earth radii`)}
      ${row("Inclination",p.pl_orbincl==null?"Unavailable":`${fmt(p.pl_orbincl)}°`)}
      ${row("Argument of periastron",p.pl_orblper==null?"Unavailable":`${fmt(p.pl_orblper)}°`)}
      ${row("Equilibrium temperature",`${fmt(p.pl_eqt)} K`)}
      ${row("System distance",`${fmt(p.sy_dist)} pc`)}
      ${row("Discovery year",fmt(p.disc_year))}
      ${row("Discovery method",p.discoverymethod)}
      <p class="dim">Composite archive parameters may come from different references. Orbit diagram is face-on, logarithmically compressed, and does not show current planet positions.</p>`;}

  function populateSystems(filter="")
  {
    const matches=systems.filter(item=>item.name.toLowerCase().includes(filter.toLowerCase()));
    systemSelect.replaceChildren();

    for(const system of matches)
    {
      const option=new Option(`${system.name} (${system.planets.length})`,system.name);
      systemSelect.add(option);
    }

    if(matches.length)showSystem(matches[0].name);
    else{
      systemStatus.textContent="No matching host star.";
      currentPlanets=[];
      drawSystem(systemCanvas,[],()=>{});
      planetDetails.textContent="No system selected.";
    }
  }

  starSearch.onkeydown=event=>{if(event.key==="Enter")findStar();};
  $("nav-star-find").onclick=findStar;
  constellationSelect.onchange=()=>{selectedConstellation=constellationSelect.value; redrawStars();};
  systemSearch.oninput=()=>populateSystems(systemSearch.value);
  systemSelect.onchange=()=>showSystem(systemSelect.value);

  Promise.allSettled([getStars(),getConstellations(),getExoplanets()]).then(results=>{
    const [sr,cr,er]=results;
    const messages=[];

    if(sr.status==="fulfilled")
    {
      stars=sr.value.stars;
      updateChartPositions();
      messages.push(`${stars.length.toLocaleString()} HIP stars loaded`);
    } else messages.push(`HIP error: ${sr.reason.message}`);

    if(cr.status==="fulfilled")
    {
      constellations=cr.value;
      constellationSelect.replaceChildren(new Option("LINES OFF",""));
      for(const item of constellations)
        constellationSelect.add(new Option(item.name,item.id));
      messages.push(`${constellations.length} patterns loaded`);
    } else messages.push(`Constellation error: ${cr.reason.message}`);

    redrawStars();
    starStatus.textContent=messages.join(" // ");

    if(er.status==="fulfilled")
    {
      systems=groupSystems(er.value.planets);
      systemStatus.textContent=`${er.value.count} planet records // ${systems.length} host systems`;
      populateSystems();
    }else systemStatus.textContent=`Archive error: ${er.reason.message}`;});

  window.addEventListener("resize",()=>{redrawStars(); if(currentPlanets.length)drawSystem(systemCanvas,currentPlanets,inspectPlanet);});
}
