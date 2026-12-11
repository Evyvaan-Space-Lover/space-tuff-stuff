export function project(azimuth, altitude, cx, cy, radius) 
{
  const r = radius * (90 - altitude) / 90;
  const angle = azimuth * Math.PI / 180;

  return {
    x: cx + r * Math.sin(angle),
    y: cy - r * Math.cos(angle)
  };
}
