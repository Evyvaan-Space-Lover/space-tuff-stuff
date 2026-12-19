let exoplanetCatalogue = null;
let starCatalogue = null;
let constellationCatalogue = null;

async function fetchJSON(url, label) 
{
  const response = await fetch(url);
  let data;
  try { data = await response.json(); }
  catch { throw Error(`${label}: invalid JSON response`); }
  if (!response.ok) throw Error(data.detail || `${label} unavailable (${response.status})`);
  return data;
}

export async function getExoplanets(force = false) 
{
  if (exoplanetCatalogue && !force) return exoplanetCatalogue;
  const data = await fetchJSON("/api/exoplanets", "NASA Exoplanet Archive");
  if (!Array.isArray(data.planets)) throw Error("Invalid exoplanet catalogue");
  exoplanetCatalogue = data;
  return data;
}

export async function getStars(force = false) 
{
  if (starCatalogue && !force) return starCatalogue;
  const data = await fetchJSON("/api/stars", "Hipparcos catalogue");
  if (!Array.isArray(data.stars)) throw Error("Invalid Hipparcos catalogue");
  starCatalogue = data;
  return data;
}

// Stellarium modern_st sky culture, using Hipparcos identifiers.
// These connecting lines are Sky & Telescope-style asterisms, not IAU boundaries.
export async function getConstellations(force = false) 
{
  if (constellationCatalogue && !force) return constellationCatalogue;

  const url = "https://raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/modern_st/index.json";
  const data = await fetchJSON(url, "Constellation line catalogue");

  if (!Array.isArray(data.constellations))
    throw Error("Invalid constellation line catalogue");

  constellationCatalogue = data.constellations.map(item => ({id: item.id, code: String(item.id || "").split(" ").pop(), name: item.common_name?.native || String(item.id || "").split(" ").pop(), english: item.common_name?.english || "", lines: Array.isArray(item.lines) ? item.lines : []})).filter(item => item.lines.length);

  return constellationCatalogue;
}

export function groupSystems(planets) 
{
  const systems = new Map();

  for (const planet of planets) {if (!systems.has(planet.hostname)) systems.set(planet.hostname, []);
    systems.get(planet.hostname).push(planet);}

  return [...systems.entries()]
    .map(([name, planets]) => ({name, planets}))
    .sort((a, b) => a.name.localeCompare(b.name));}