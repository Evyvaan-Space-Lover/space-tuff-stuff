export function drawStarChart(canvas, stars, constellations, selectedConstellation = "", selectedHip = null, onSelect = () => {}) {
  const ctx = canvas.getContext("2d");
  const w = Math.max(1, canvas.clientWidth || 700), h = 480;
  const d = window.devicePixelRatio || 1;
  const xOf = ra => (360 - ((Number(ra) % 360 + 360) % 360)) / 360 * w;
  const yOf = dec => (90 - Number(dec)) / 180 * h;
  const positions = new Map();
  const hits = [];

  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  canvas.style.height = `${h}px`;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = "#030a05";
  ctx.fillRect(0, 0, w, h);
  ctx.font = "10px Courier New";
  ctx.lineWidth = 1;

  // Equatorial graticule: RA increases from right to left.
  ctx.strokeStyle = "#24432c";
  ctx.fillStyle = "#83b58b";

  for (let dec = -75; dec <= 75; dec += 15) 
  {
    const y = yOf(dec);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.fillText(`${dec > 0 ? "+" : ""}${dec}°`, 5, y - 3);
  }

  for (let ra = 0; ra < 360; ra += 30) 
  {
    const x = xOf(ra);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.fillText(
      `${String(ra / 15).padStart(2, "0")}h`,
      Math.min(w - 26, Math.max(2, x + 3)),
      12
    );
  }

  for (const star of stars) 
  {
    const x = Math.min(w - .5, xOf(star.ra));
    const y = Math.min(h - .5, yOf(star.dec));

    if (!Number.isFinite(x) || !Number.isFinite(y) || y < 0 || y > h)
      continue;

    positions.set(Number(star.hip), {x, y, star});
    hits.push({x, y, star});
  }

  const constellation = constellations.find(item => item.id === selectedConstellation);

  if (constellation) 
  {
    ctx.strokeStyle = "#91d99c";
    ctx.globalAlpha = .78;
    ctx.lineWidth = 1.1;

    const edge = (a, b) => {
      const dx = b.x - a.x;

      if (Math.abs(dx) <= w * .5) 
      {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        return;
      }

      // Split connections crossing the RA=0/24h map boundary.
      const bx = dx < 0 ? b.x + w : b.x - w;
      const boundary = dx < 0 ? w : 0;
      const t = (boundary - a.x) / (bx - a.x);
      const y = a.y + (b.y - a.y) * t;

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(boundary, y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(dx < 0 ? 0 : w, y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();};

    for (const line of constellation.lines) 
    {
      for (let i = 1; i < line.length; i++) 
      {
        const a = positions.get(Number(line[i - 1]));
        const b = positions.get(Number(line[i]));
        if (a && b) edge(a, b);
      }
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = "#d7ffdc";
    ctx.font = "12px Courier New";
    ctx.fillText(`PATTERN: ${constellation.name.toUpperCase()}`, 12, h - 25);
  }

  // fainty dainty stars bois first
  const ordered = [...hits].sort((a, b) => Number(b.star.magnitude) - Number(a.star.magnitude));

  for (const hit of ordered) 
  {
    const mag = Number(hit.star.magnitude);
    const radius = Math.max(.45, Math.min(3.1, 2.55 - (mag + 1) * .25));

    ctx.globalAlpha = Math.max(.28, Math.min(1, 1.12 - (mag + 1) * .11));
    ctx.fillStyle = "#c5f5c9";
    ctx.beginPath();
    ctx.arc(hit.x, hit.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (mag < .15) 
    {
      ctx.fillStyle = "#b0e6b5";
      ctx.fillText(`HIP ${hit.star.hip}`, hit.x + 5, hit.y - 5);
    }

    if (Number(hit.star.hip) === Number(selectedHip)) 
    {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.fillStyle = "#83b58b";
  ctx.font = "10px Courier New";
  ctx.fillText("equatorial // HIPPARCOS EPOCH J1991.25 // RA increases left", 10, h - 8);

  canvas.onclick = event => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let closest = null, distance = 12;

    for (const hit of hits) 
    {
      const gap = Math.hypot(hit.x - x, hit.y - y);
      if (gap < distance) {
        closest = hit.star;
        distance = gap;}
    }

    if (closest) onSelect(closest);
  };
}

export function drawSystem(canvas, planets, onSelect) 
{
  const ctx = canvas.getContext("2d");
  const w = Math.max(1, canvas.clientWidth);
  const h = 390;
  const d = window.devicePixelRatio || 1;
  const cx = w / 2, cy = h / 2;
  const maxR = Math.min(w / 2 - 35, h / 2 - 35);
  const hits = [];

  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  canvas.style.height = `${h}px`;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = "#030a05";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#e0ffe2";
  ctx.shadowColor = "#aaffb0";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  const usable = planets.filter(p => Number(p.pl_orbsmax) > 0);

  for (const [i, planet] of usable.entries()) {
    const a = Number(planet.pl_orbsmax);
    const e = Math.min(.95, Math.max(0, Number(planet.pl_orbeccen) || 0));
    const orbit = Math.min(maxR, 25 + (Math.log10(a) + 2) * 42);
    const ry = orbit * Math.sqrt(1 - e * e);
    const angle = i * 2.399;
    const x = cx + orbit * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);

    ctx.strokeStyle = "#355b3d";
    ctx.beginPath();
    ctx.ellipse(cx, cy, orbit, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = i % 3 === 0 ? "#c5e8d0" : "#9bc8aa";
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#b0e6b5";
    ctx.font = "10px Courier New";
    ctx.fillText(planet.pl_name, x + 7, y - 6);

    hits.push({x, y, planet});
  }

  ctx.fillStyle = "#83b58b";
  ctx.font = "10px Courier New";
  ctx.fillText("orbit distances logarithmically conpressed // SCHEMATIC", 8,h - 10);

  canvas.onclick = event => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const hit = hits.find(p => Math.hypot(p.x - x, p.y - y) < 13);
    if (hit) onSelect(hit.planet);
  };}