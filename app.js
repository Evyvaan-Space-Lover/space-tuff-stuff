const $=s=>document.querySelector(s), page=$("#page");
const stars=[
 ["Sun",5772,1],["Sirius A",9940,25.4],["Vega",9602,40.1],
 ["Proxima Centauri",3042,.0017],["Barnard's Star",3224,.0035],
 ["Rigel",12100,120000],["Betelgeuse",3600,76000]
];
const sources=`<p class="section-title">REFERENCES</p>
<ul>
<li><a href="https://openstax.org/books/astronomy-2e/pages/18-4-the-h-r-diagram" target="_blank">OpenStax — The H-R Diagram</a></li>
<li><a href="https://www.cosmos.esa.int/web/gaia" target="_blank">ESA — Gaia mission</a></li>
<li><a href="https://simbad.cds.unistra.fr/" target="_blank">SIMBAD Astronomical Database</a></li>
</ul>
<p class="dim">Values in this initial sample are approximate reference values, not a homogeneous survey.</p>`;
function home(){page.innerHTML=`<p class="section-title">MAIN DIRECTORY</p>
<p>SELECT A RESEARCH FILE.</p><ul>
<li><a href="#hr">01. HERTZSPRUNG–RUSSELL DIAGRAM</a></li>
<li><a href="#atlas">02. STELLAR REFERENCE TABLE</a></li>
<li><a href="#about">03. DOCUMENTATION AND SOURCES</a></li>
</ul><hr><p class="dim">STS/OS 1.0 — LOCAL RESEARCH SYSTEM</p>`}
function atlas(){page.innerHTML=`<p class="section-title">STELLAR REFERENCE TABLE</p><table><thead><tr><th>OBJECT</th><th>TEFF (K)</th><th>L / L☉</th></tr></thead><tbody>${stars.map(s=>`<tr>${s.map(v=>`<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table><p class="dim">Approximate reference values. Consult individual catalogue entries before scientific use.</p>`}
function about(){page.innerHTML=sources}
function hr(){page.innerHTML=`<p class="section-title">HERTZSPRUNG–RUSSELL DIAGRAM</p>
<p>Effective temperature against bolometric luminosity.</p>
<canvas id="hr-chart"></canvas>
<p class="dim">Temperature decreases from left to right. Luminosity uses a logarithmic scale.</p>
<p>ADD A POINT</p>
<form id="plot"><label>NAME <input id="n" value="My star" maxlength="24"></label>
<label>TEMP K <input id="t" type="number" min="2500" max="40000" value="5772" required></label>
<label>L / L☉ <input id="l" type="number" min=".00001" max="1000000" step="any" value="1" required></label>
<button>PLOT</button></form><p id="result" class="dim"></p>`;
const c=$("#hr-chart"),ctx=c.getContext("2d"),custom=[];
function draw(){
 const w=c.clientWidth,h=390,d=devicePixelRatio||1;c.width=w*d;c.height=h*d;ctx.scale(d,d);
 const m={l:55,r:12,t:15,b:40},pw=w-m.l-m.r,ph=h-m.t-m.b;
 const x=t=>m.l+(40000-t)/37500*pw,y=l=>m.t+(6-Math.log10(l))/11*ph;
 ctx.font="11px Courier New";ctx.strokeStyle="#28452e";ctx.fillStyle="#91c99a";
 for(let p=-5;p<=6;p++){let yy=y(10**p);ctx.beginPath();ctx.moveTo(m.l,yy);ctx.lineTo(w-m.r,yy);ctx.stroke();ctx.fillText(`10^${p}`,3,yy+4)}
 [40000,30000,20000,10000,5000,2500].forEach(t=>ctx.fillText(t,x(t)-12,h-12));
 stars.concat(custom).forEach((s,i)=>{ctx.fillStyle=i>=stars.length?"#fff":"#91c99a";ctx.beginPath();ctx.arc(x(s[1]),y(s[2]),4,0,7);ctx.fill()});
}
draw();new ResizeObserver(draw).observe(c);
$("#plot").onsubmit=e=>{e.preventDefault();let s=[$("#n").value,+$("#t").value,+$("#l").value];if(s[1]<2500||s[1]>40000||s[2]<=0||s[2]>1e6)return;custom.push(s);draw();$("#result").textContent=`${s[0]} plotted. Values are user supplied; no classification inferred.`};
}
function route(){let r=location.hash.slice(1);({hr,atlas,about}[r]||home)()}
addEventListener("hashchange",route);route();
setInterval(()=>$("#clock").textContent=new Date().toLocaleTimeString(),1000);