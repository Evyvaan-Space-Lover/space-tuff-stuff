import {getExoplanets, getStars, getConstellations, groupSystems} from "./catalogue.js";

import {drawStarChart, drawSystem} from "./renderer.js";

export function mountNavigator(page) {
  page.innerHTML = `
    <p class="section-title">deep space navigator for uh when you get lost in space jg</p>
    <p>HIPPARCIS main catalogue // brught star limit V &lt; 6.5 // epoch J1991.25</p>
    <hr>

    <p class="section-title">1 // all-sky star chart</p>

    <div class="sky-form">
      <label>Find star by HIP number
        <input id="nav-star-search" type="number" min="1" placeholder="e.g. 32349">
      </label>

      <button id="nav-star-find">find</button>

      <label>Constellation pattern
        <select id="nav-constellation">
          <option value="">LINES OFF</option>
        </select>
      </label>
    </div>

    <p id="nav-star-status" class="dim">
      Loading Hipparcos stars and constellation data...
    </p>

    <canvas id="nav-star-map" height="480"></canvas>

    <p class="dim">
      Equatorial coordinates // RA increases left //
      positions at Hipparcos epoch J1991.25.
    </p>

    <div id="nav-star-details" class="sky-details">
      Select a star on the chart or search by HIP number.
    </div>

    <hr>

    <p class="section-title">2 // confirmed exoplanet systems</p>
    <p class="dim">NASA Exoplanet Archive // Planet records grouped by host star</p>

    <div class="sky-form">
      <label>Search host star
        <input id="nav-search" placeholder="e.g. TRAPPIST-1">
      </label>

      <label>Select system
        <select id="nav-system">
          <option>LOADING...</option>
        </select>
      </label>
    </div>

    <p id="nav-status" class="dim">
      Connecting to NASA Exoplanet Archive...
    </p>

    <canvas id="nav-map" height="390"></canvas>

    <div id="nav-details" class="sky-details">
      Select a planet from the orbital view.
    </div>

    <hr>
    <p class="dim">
      SOURCES: ESA HIPPARCOS / CDS VizieR //
      STELLARIUM MODERN_ST // NASA EXOPLANET ARCHIVE
    </p>`;

  const $ = id => page.querySelector(`#${id}`);

  const starCanvas = $("nav-star-map");
  const starStatus = $("nav-star-status");
  const starSearch = $("nav-star-search");
  const starDetails = $("nav-star-details");
  const constellationSelect = $("nav-constellation");

  const systemSearch = $("nav-search");
  const systemSelect = $("nav-system");
  const systemStatus = $("nav-status");
  const systemCanvas = $("nav-map");
  const planetDetails = $("nav-details");

  let stars = [];
  let constellations = [];
  let systems = [];
  let currentPlanets = [];

  let selectedHip = null;
  let selectedConstellation = "";

  const esc = value =>
    String(value ?? "N/A").replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[c]);

  const fmt = (value, digits = 3) => 
    {
    if (value === null || value === undefined || value === "")
      return "N/A";

    const n = Number(value);

    return Number.isFinite(n)
      ? n.toLocaleString(undefined, {maximumFractionDigits:digits}) : "N/A";
  };

  const row = (name, value) =>
    `<div><span>${esc(name)}</span><b>${esc(value)}</b></div>`;

  function redrawStars() 
  {
    drawStarChart(starCanvas, stars, constellations, selectedConstellation, selectedHip, inspectStar);
  }

  function inspectStar(star) 
  {
    if (!star) return;

    selectedHip = Number(star.hip);

    const parallax = Number(star.parallax);
    const distance = Number.isFinite(parallax) && parallax > 0 ? 1000 / parallax : null;

    starDetails.innerHTML = `
      <p class="section-title">HIP ${esc(star.hip)}</p>
      ${row("Catalogue", "ESA Hipparcos Main Catalogue")}
      ${row("Right ascension", `${fmt(star.ra, 6)}°`)}
      ${row("Declination", `${fmt(star.dec, 6)}°`)}
      ${row("Visual magnitude (V)", fmt(star.magnitude, 2))}
      ${row("Parallax", parallax > 0 ? `${fmt(parallax, 3)} mas` : "Unavailable")}
      ${row("Distance estimate", distance ? `${fmt(distance, 2)} pc (1/π)` : "Unavailable (parallax ≤ 0)")}
      ${row("Proper motion in RA", `${fmt(star.pmra, 2)} mas/yr`)}
      ${row("Proper motion in Dec", `${fmt(star.pmdec, 2)} mas/yr`)}
      ${row("Catalogue coordinate epoch", "J1991.25")}`;

    redrawStars();
  }

  function findStar() 
  {
    const hip = Number(starSearch.value);
    const star = stars.find(item => Number(item.hip) === hip);

    if (!Number.isInteger(hip) || !star) 
    {
      starStatus.textContent = `HIP ${starSearch.value || "?"} not found in the loaded magnitude-limited catalogue.`;
      return;
    }

    inspectStar(star);
  }

  function showSystem(name) 
  {
    const system = systems.find(item => item.name === name);
    if (!system) return;

    currentPlanets = system.planets;

    systemStatus.textContent = `${name} // ${currentPlanets.length} planet records`;

    drawSystem(systemCanvas, currentPlanets, inspectPlanet);
    planetDetails.textContent = "Select a planet from the orbital view.";
  }

  function inspectPlanet(planet) {
    planetDetails.innerHTML = `
      <p class="section-title">${esc(planet.pl_name)}</p>
      ${row("Host star", planet.hostname)}
      ${row("Orbital period", `${fmt(planet.pl_orbper)} days`)}
      ${row("Semi-major axis", `${fmt(planet.pl_orbsmax)} AU`)}
      ${row("Eccentricity", fmt(planet.pl_orbeccen))}
      ${row("Mass", `${fmt(planet.pl_bmasse)} Earth masses`)}
      ${row("Radius", `${fmt(planet.pl_rade)} Earth radii`)}
      ${row("Equilibrium temperature", `${fmt(planet.pl_eqt)} K`)}
      ${row("System distance", `${fmt(planet.sy_dist)} pc`)}
      ${row("Discovery year", fmt(planet.disc_year))}
      ${row("Discovery method", planet.discoverymethod)}`;
  }

  function populateSystems(filter = "") {const matches = systems.filter(item => item.name.toLowerCase().includes(filter.toLowerCase()));

    systemSelect.replaceChildren();

    for (const system of matches) 
    {
      const option = document.createElement("option");
      option.value = system.name;
      option.textContent = `${system.name} (${system.planets.length})`;
      systemSelect.append(option);
    }

    if (matches.length) 
    {showSystem(matches[0].name);} else {
      systemStatus.textContent = "No matching host star.";
      currentPlanets = [];
      drawSystem(systemCanvas, [], () => {});
      planetDetails.textContent = "No system selected.";
    }
  }

  starSearch.onkeydown = event => {if (event.key === "Enter") findStar();};

  $("nav-star-find").onclick = findStar;

  constellationSelect.onchange = () => {selectedConstellation = constellationSelect.value; redrawStars();};

  systemSearch.oninput = () => populateSystems(systemSearch.value);
  systemSelect.onchange = () => showSystem(systemSelect.value);

  Promise.allSettled([getStars(), getConstellations(), getExoplanets()]).then(results => { const [starResult, constellationResult, exoplanetResult] = results; const messages = [];

    if (starResult.status === "fulfilled") 
    {
      stars = starResult.value.stars;
      messages.push(`${stars.length.toLocaleString()} HIP stars loaded`);
    } else {
      messages.push(`HIP catalogue error: ${starResult.reason.message}`);
    }

    if (constellationResult.status === "fulfilled") 
    {
      constellations = constellationResult.value;

      constellationSelect.replaceChildren(new Option("LINES OFF", ""));

      for (const item of constellations) 
      {
        constellationSelect.add(new Option(item.name, item.id));
      }

      messages.push(`${constellations.length} constellation patterns loaded`);
    } else {
      messages.push(`Constellation data error: ${constellationResult.reason.message}`);
    }

    redrawStars();
    starStatus.textContent = messages.join(" // ");

    if (exoplanetResult.status === "fulfilled") {
      systems = groupSystems(exoplanetResult.value.planets);

      systemStatus.textContent =`${exoplanetResult.value.count} planet records // ${systems.length} host systems`;

      populateSystems();
    } else {
      systemStatus.textContent = `Exoplanet Archive error: ${exoplanetResult.reason.message}`;
    }});

  window.addEventListener("resize", () => {
    redrawStars();

    if (currentPlanets.length) 
    {drawSystem(systemCanvas, currentPlanets, inspectPlanet);}
  });
}