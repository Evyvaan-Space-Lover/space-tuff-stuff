export function drawSystem(canvas, planets, onSelect) {
  const ctx = canvas.getContext("2d");
  const w = canvas.clientWidth;
  const h = 390;
  const d = window.devicePixelRatio || 1;
  const cx = w / 2, cy = h / 2;
  const maxR = Math.min(w / 2 - 35, h / 2 - 35);
  const hits = [];

  canvas.width = w * d;
  canvas.height = h * d;
  canvas.style.height = h + "px";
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

  for (const [i, planet] of usable.entries()) 
  {
    const a = Number(planet.pl_orbsmax);
    const e = Math.min(.95, Math.max(0, Number(planet.pl_orbeccen) || 0));
    const orbit = Math.min(maxR, 25 + (Math.log10(a) + 2) * 42);
    const ry = orbit * Math.sqrt(1 - e * e);
    const angle = i * 2.399;
    const x = cx + orbit * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);

    ctx.strokeStyle = "#355b3d";
    ctx.lineWidth = 1;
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
  ctx.fillText("orbit distances are logirithmically compress// scale nope", 8, h - 10);

  canvas.onclick = event => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const hit = hits.find(p => Math.hypot(p.x - x, p.y - y) < 13);
    if (hit) onSelect(hit.planet);
  };}