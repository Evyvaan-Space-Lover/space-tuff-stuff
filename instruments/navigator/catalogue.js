let catalogue = null;




export async function getExoplanets(force = false) 
{
  if (catalogue && !force) return catalogue;

  
  const response = await fetch("/api/exoplanets");
  const data = await response.json();

  if (!response.ok) throw Error(data.detail || "Catalogue unavailable");
  if (!Array.isArray(data.planets)) throw Error("Invalid catalogue");

  catalogue = data;
  return data;
}

export function groupSystems(planets) 
{
  const systems = new Map();

  for (const planet of planets) 
  {
    if (!systems.has(planet.hostname))
      systems.set(planet.hostname, []);
    systems.get(planet.hostname).push(planet);
  }

  return [...systems.entries()]
    .map(([name, planets]) => ({name, planets}))
    .sort((a, b) => a.name.localeCompare(b.name));
}