let catalogue = null;

export async function getStars(force = false) 
{
  if (catalogue && !force) return catalogue;

  const response = await fetch("/api/stars");
  const data = await response.json();

  if (!response.ok) throw Error(
    typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail));

  if (!Array.isArray(data.stars)) throw Error("Invalid star catalogue");

  catalogue = data;
  return catalogue;}
