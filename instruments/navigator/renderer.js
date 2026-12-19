export function drawStarChart(canvas, stars, constellations, selectedConstellation = "", selectedHip = null, onSelect = () => {}) {
  const ctx = canvas.getContext("2d");
  const w = Math.max(1, canvas.clientWidth || 700), h = 480;
  const d = window.devicePixelRatio || 1;
  const xOf = ra => (360 - ((Number(ra)%360+360)%360))/360*w;
  const yOf = dec => (90-Number(dec))/180*h;
  const positions = new Map(), hits = [];

  canvas.width = Math.round(w*d);
  canvas.height = Math.round(h*d);
  canvas.style.height = `${h}px`;
  ctx.setTransform(d,0,0,d,0,0);
  ctx.fillStyle = "#030a05";
  ctx.fillRect(0,0,w,h);
  ctx.font = "10px Courier New";
  ctx.lineWidth = 1;

  ctx.strokeStyle = "#24432c";
  ctx.fillStyle = "#83b58b";

  for (let dec=-75;dec<=75;dec+=15) 
  {
    const y=yOf(dec);
    ctx.beginPath();
    ctx.moveTo(0,y);
    ctx.lineTo(w,y);
    ctx.stroke();
    ctx.fillText(`${dec>0?"+":""}${dec}°`,5,y-3);
  }

  for (let ra=0;ra<360;ra+=30) 
  {
    const x=xOf(ra);
    ctx.beginPath();
    ctx.moveTo(x,0);
    ctx.lineTo(x,h);
    ctx.stroke();
    ctx.fillText(`${String(ra/15).padStart(2,"0")}h`,Math.min(w-26,Math.max(2,x+3)),12);
  }

  for (const star of stars) 
  {
    const x=xOf(star.ra), y=yOf(star.dec);
    if (!Number.isFinite(x)||!Number.isFinite(y)||y<0||y>h) continue;
    positions.set(Number(star.hip),{x,y,star});
    hits.push({x,y,star});
  }

  const constellation=constellations.find(item=>item.id===selectedConstellation);

  if (constellation) 
  {
    ctx.strokeStyle="#91d99c";
    ctx.globalAlpha=.78;
    ctx.lineWidth=1.1;

    const edge=(a,b)=>{
      const dx=b.x-a.x;
      if(Math.abs(dx)<=w*.5)
      {ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y);ctx.stroke(); return;}

      const bx=dx<0?b.x+w:b.x-w;
      const boundary=dx<0?w:0;
      const t=(boundary-a.x)/(bx-a.x);
      const y=a.y+(b.y-a.y)*t;

      ctx.beginPath();
      ctx.moveTo(a.x,a.y);
      ctx.lineTo(boundary,y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(dx<0?0:w,y);
      ctx.lineTo(b.x,b.y);
      ctx.stroke();};

    for(const line of constellation.lines)
    {
      for(let i=1;i<line.length;i++)
      {
        const a=positions.get(Number(line[i-1]));
        const b=positions.get(Number(line[i]));
        if(a&&b)edge(a,b);
      }
    }

    ctx.globalAlpha=1;
    ctx.fillStyle="#d7ffdc";
    ctx.font="12px Courier New";
    ctx.fillText(`pattern: ${constellation.name.toUpperCase()}`,12,h-25);}

  const ordered=[...hits].sort((a,b)=>Number(b.star.magnitude)-Number(a.star.magnitude));

  for(const hit of ordered)
  {
    const mag=Number(hit.star.magnitude);
    const radius=Math.max(.45,Math.min(3.1,2.55-(mag+1)*.25));
    ctx.globalAlpha=Math.max(.28,Math.min(1,1.12-(mag+1)*.11));
    ctx.fillStyle="#c5f5c9";
    ctx.beginPath();
    ctx.arc(hit.x,hit.y,radius,0,Math.PI*2);
    ctx.fill();
    ctx.globalAlpha=1;

    if(mag<.15)
    {
      ctx.fillStyle="#b0e6b5";
      ctx.fillText(`HIP ${hit.star.hip}`,hit.x+5,hit.y-5);
    }

    if(Number(hit.star.hip)===Number(selectedHip))
    {
      ctx.strokeStyle="#ffffff";
      ctx.lineWidth=1.2;
      ctx.beginPath();
      ctx.arc(hit.x,hit.y,7,0,Math.PI*2);
      ctx.stroke();
    }
  }

  ctx.fillStyle="#83b58b";
  ctx.font="10px Courier New";
  ctx.fillText("HIPPARCOS // propagated mean equatorial // RA increases left",10,h-8);

  canvas.onclick=event=>{const rect=canvas.getBoundingClientRect();const x=event.clientX-rect.left,y=event.clientY-rect.top;
    let closest=null,distance=12;

    for(const hit of hits)
    {
      const gap=Math.hypot(hit.x-x,hit.y-y);
      if(gap<distance){closest=hit.star;distance=gap;}
    }

    if(closest)onSelect(closest);
  };}

export function drawSystem(canvas,planets,onSelect=()=>{}){
  const ctx=canvas.getContext("2d");
  const w=Math.max(1,canvas.clientWidth),h=390;
  const d=window.devicePixelRatio||1;
  const cx=w/2,cy=h/2;
  const maxR=Math.max(24,Math.min(w/2-38,h/2-48));
  const tracks=[];

  canvas.width=Math.round(w*d);
  canvas.height=Math.round(h*d);
  canvas.style.height=`${h}px`;
  ctx.setTransform(d,0,0,d,0,0);
  ctx.fillStyle="#030a05";
  ctx.fillRect(0,0,w,h);

  const usable=(planets||[]).filter(p=>{
    const a=Number(p.pl_orbsmax);
    const rawE=p.pl_orbeccen;
    const e=Number(rawE);
    const method=String(p.discoverymethod||"").toLowerCase();

    return p.pl_orbsmax!=null&&p.pl_orbsmax!==""
      &&rawE!=null&&rawE!==""
      &&Number.isFinite(a)&&a>0
      &&Number.isFinite(e)&&e>=0&&e<1
      &&!method.includes("microlensing")
      &&!method.includes("direct imaging");
  });

  ctx.strokeStyle="#355b3d";
  ctx.lineWidth=1;

  for(const [i,p] of usable.entries())
  {
    const a=Number(p.pl_orbsmax);
    const e=Number(p.pl_orbeccen);
    const omega=Number(p.pl_orblper);
    const angle=Number.isFinite(omega)?omega*Math.PI/180:0;

    // Logarithmically compressed display radius.
    const radius=Math.max(22,Math.min(maxR,30+(Math.log10(a)+2)*38));
    const minor=radius*Math.sqrt(1-e*e);

    // The star is the focus.
    const ox=cx-radius*e*Math.cos(angle);
    const oy=cy+radius*e*Math.sin(angle);

    ctx.strokeStyle=i%2===0?"#527d59":"#355b3d";
    ctx.beginPath();
    ctx.ellipse(ox,oy,radius,minor,-angle,0,Math.PI*2);
    ctx.stroke();

    tracks.push({planet:p,ox,oy,radius,minor,angle});
  }

  // Host star at the common focus.
  ctx.fillStyle="#e0ffe2";
  ctx.shadowColor="#aaffb0";
  ctx.shadowBlur=12;
  ctx.beginPath();
  ctx.arc(cx,cy,6,0,Math.PI*2);
  ctx.fill();
  ctx.shadowBlur=0;

  ctx.fillStyle="#b0e6b5";
  ctx.font="10px Courier New";
  ctx.fillText("HOST STAR / FOCUS",Math.min(w-115,cx+10),cy-10);

  ctx.fillStyle="#83b58b";
  ctx.fillText(`${tracks.length} valid orbit tracks`,8,16);

  const omitted=(planets||[]).length-tracks.length;
  if(omitted>0){ctx.fillText(`${omitted} not plotted: missing or unsuitable orbital data`,8,31);}

  canvas.onclick=event=>{
    const rect=canvas.getBoundingClientRect();
    const x=event.clientX-rect.left,y=event.clientY-rect.top;
    let selected=null,best=10;

    for(const track of tracks)
    {
      const dx=x-track.ox,dy=y-track.oy;
      const c=Math.cos(track.angle),s=Math.sin(track.angle);
      const localX=dx*c-dy*s;
      const localY=dx*s+dy*c;
      const rho=Math.sqrt((localX/track.radius)**2+(localY/track.minor)**2);
      const distance=Math.abs(rho-1)*Math.min(track.radius,track.minor);

      if(distance<best){best=distance;selected=track.planet;}
    }

    if(selected)onSelect(selected);
  };}
