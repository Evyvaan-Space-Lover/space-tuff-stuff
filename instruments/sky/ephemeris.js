
export async function getSky(latitude, longitude, datetime) {
  const date = new Date(datetime);
  if (!Number.isFinite(date.getTime())) throw Error("time invalid");

  const params = new URLSearchParams({
    lat: latitude,
    lon: longitude,
    time: date.toISOString()
  });

  const response = await fetch(`/api/sky?${params}`);
  const data = await response.json();

  if (!response.ok) 
  {
    const detail = data.detail;
    throw Error(typeof detail === "string" ? detail : JSON.stringify(detail || data));
  }

  return data;
}


//
// api: a pissy internet