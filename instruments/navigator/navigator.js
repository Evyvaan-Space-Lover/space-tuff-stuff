import {getExoplanets, groupSystems} from "./catalogue.js";
import {drawSystem} from "./renderer.js";

export function mountNavigator(page) {
  page.innerHTML = `
    <p class="section-title">deep space navigator</p>
    <p>NASA Archive // CONFIRMED Systems '_'</p>
    <hr>
    <label>Search Host Star
      <input id="nav-search" placeholder="e.g. TRAPPIST-1">
    </label>
    <label>Select System
      <select id="nav-system"><option>LOADING...</option></select>
    </label>
    <p id="nav-status" class="dim">Connecting to archive...</p>
    <hr>
    <p class="section-title">Star Systme View</p>
    <canvas id="nav-map" style="width:100%" height="390"></canvas>
    <hr>
    <p class="section-title">Planet Inspector</p>
    <div id="nav-details">Select a planet from the orbital view.</div>
    <hr>
    <p class="dim">SOURCE: NASA Exoplanet Archive</p>`;

  const $ = id => page.querySelector("#" + id);
  const search = $("nav-search");
  const select = $("nav-system");
  const status = $("nav-status");
  const canvas = $("nav-map");
  const details = $("nav-details");

  let systems = [];
  let current = [];

  const esc = value => String(value ?? "N/A").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[c]);

  const fmt = (value, unit = "") =>
    Number.isFinite(Number(value)) ? Number(value).toLocaleString(undefined, {maximumFractionDigits:4}) + unit : "N/A";

  function inspect(p)
  {
    details.innerHTML = `
      <p class="section-title">${esc(p.pl_name)}</p>
      <div class="sky-details">
        ${row("Host star", p.hostname)}
        ${row("Orbital period", fmt(p.pl_orbper, " days"))}
        ${row("Semi-major axis", fmt(p.pl_orbsmax, " AU"))}
        ${row("Eccentricity", fmt(p.pl_orbeccen))}
        ${row("Mass", fmt(p.pl_bmasse, " Earth masses"))}
        ${row("Radius", fmt(p.pl_rade, " Earth radii"))}
        ${row("Equilibrium temperature", fmt(p.pl_eqt, " K"))}
        ${row("System distance", fmt(p.sy_dist, " pc"))}
        ${row("Discovery year", fmt(p.disc_year))}
        ${row("Discovery method", p.discoverymethod)}
      </div>`;
  }

  function row(name, value)
  {
    return `<div><span>${esc(name)}</span><b>${esc(value)}</b></div>`;
  }

  function showSystem(name)
  {
    const system = systems.find(s => s.name === name);
    if (!system) return;

    current = system.planets;
    
    status.textContent = `${name} // ${current.length} PLANETS`;
    drawSystem(canvas, current, inspect);


    
    details.textContent = "Select a planet from the orbital view.";
  }

  function populate(filter = "") {
    const matches = systems.filter(s =>
      s.name.toLowerCase().includes(filter.toLowerCase()));

    select.replaceChildren();

    for (const system of matches) 
    {
      
      const option = document.createElement("option");
      option.value = system.name;

      
      option.textContent = `${system.name} (${system.planets.length})`;
      select.append(option);
    }

    if (matches.length) showSystem(matches[0].name);
    else {
      status.textContent = "system not found :(";
      current = [];
      drawSystem(canvas, [], () => {});
    }
  }

  search.oninput = () => populate(search.value);
  select.onchange = () => showSystem(select.value);

  getExoplanets().then(data => 
    {
    systems = groupSystems(data.planets);
    status.textContent = `${data.count} planet records // ${systems.length} host system`;
    populate();
  }).catch(error => {status.textContent = "error: " + error.message;});

  window.addEventListener("resize", () => {if (current.length) drawSystem(canvas, current, inspect);});
}