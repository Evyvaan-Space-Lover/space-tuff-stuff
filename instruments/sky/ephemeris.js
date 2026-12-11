export async function getSky(latitude, longitude, datetime) 
{
  const params = new URLSearchParams({lat: latitude, lon: longitude, time: datetime});

  const response = await fetch(`/api/sky?${params}`);

  if (!response.ok) throw new Error(`EPHEMERIS ERROR: ${response.status}`);

  return response.json();
}

// api: a pissy internet