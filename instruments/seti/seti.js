export function mountSeti(page){
  page.innerHTML=`
    <p class="section-title">SETI Signal Laboratory</p>
    <p>Digital signal processing // </p>
    <hr>
    <div class="sky-form">
      <label>Sample file (.txt or .csv)<input id="seti-file" type="file" accept=".txt,.csv,.dat,text/plain"></label>
      <label>Sampling rate (samples per second)<input id="seti-rate" type="number" min="0.000001" step="any" value="1000000"></label>
      <label>Peak threshold above median (dB)<input id="seti-threshold" type="number" min="3" max="60" step="1" value="10"></label>
      <button id="seti-run">Run FFT analysis</button>
    </div>
    <p class="dim">Input format: one numeric sample per line, uniformly sampled in time. Maximum file size: 8 MB. The analyser uses at most 65,536 samples.</p>
    <p id="seti-status" class="dim">WAITING FOR DATA</p>
    <canvas id="seti-chart" height="300"></canvas>
    <div id="seti-results" class="sky-details"></div>`;

  const $=id=>page.querySelector(`#${id}`);
  const canvas=$("seti-chart");
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const fmt=(v,d=3)=>Number.isFinite(v)?v.toLocaleString(undefined,{maximumFractionDigits:d}):"N/A";

  function fft(real,imag)
  {
    const n=real.length;
    for(let i=1,j=0;i<n;i++)
    {
      let bit=n>>1;
      for(;j&bit;bit>>=1)j^=bit;
      j^=bit;
      if(i<j){[real[i],real[j]]=[real[j],real[i]]; [imag[i],imag[j]]=[imag[j],imag[i]];}
    }

    for(let len=2;len<=n;len<<=1)
    {
      const angle=-2*Math.PI/len;
      const wr=Math.cos(angle),wi=Math.sin(angle);
      for(let i=0;i<n;i+=len)
      {
        let ur=1,ui=0;
        for(let j=0;j<len/2;j++)
        {
          const even=i+j,odd=even+len/2;
          const tr=ur*real[odd]-ui*imag[odd];
          const ti=ur*imag[odd]+ui*real[odd];
          
          real[odd]=real[even]-tr;
          imag[odd]=imag[even]-ti;
          real[even]+=tr;
          imag[even]+=ti;

          
          const next=ur*wr-ui*wi;

          
          ui=ur*wi+ui*wr;
          ur=next;
        }
      }
    }
  }

  function median(values)
  {
    const a=[...values].sort((x,y)=>x-y);
    const m=Math.floor(a.length/2);
    return a.length%2?a[m]:(a[m-1]+a[m])/2;
  }

  function parseSamples(text)
  {
    const values=[];
    for(const line of text.split(/\r?\n/)){
      const cell=line.trim().split(/[,\t; ]+/)[0];
      if(!cell)continue;
      const value=Number(cell);
      if(Number.isFinite(value))values.push(value);
    }
    return values;
  }

  function draw(spectrum,threshold)
  {
    const w=Math.max(1,canvas.clientWidth),h=300,d=window.devicePixelRatio||1;
    canvas.width=Math.round(w*d);
    canvas.height=Math.round(h*d);
    canvas.style.height=h+"px";
    const ctx=canvas.getContext("2d");
    ctx.setTransform(d,0,0,d,0,0);
    ctx.fillStyle="#030a05";ctx.fillRect(0,0,w,h);
    ctx.font="10px Courier New";
    const left=48,right=12,top=14,bottom=30;
    const pw=w-left-right,ph=h-top-bottom;
    const maxX=spectrum.length-1;
    const maxY=Math.max(20,...spectrum.map(s=>s.db));
    const minY=Math.min(-20,...spectrum.map(s=>s.db));
    const x=i=>left+i/maxX*pw;
    const y=v=>top+(maxY-v)/(maxY-minY)*ph;

    ctx.strokeStyle="#24432c";ctx.fillStyle="#83b58b";
    for(let db=Math.ceil(minY/10)*10;db<=maxY;db+=10)
    {
      ctx.beginPath();ctx.moveTo(left,y(db));ctx.lineTo(w-right,y(db));ctx.stroke();
      ctx.fillText(`${db} dB`,3,y(db)+3);
    }
    ctx.strokeStyle="#c5f5c9";ctx.lineWidth=1.5;ctx.beginPath();
    const stride=Math.max(1,Math.ceil(spectrum.length/2500));
    for(let i=0;i<spectrum.length;i+=stride)
    {
      if(i===0)ctx.moveTo(x(i),y(spectrum[i].db));
      else ctx.lineTo(x(i),y(spectrum[i].db));
    }
    
    ctx.stroke();
    ctx.strokeStyle="#91d99c";ctx.setLineDash([4,4]);
    ctx.beginPath();ctx.moveTo(left,y(threshold));ctx.lineTo(w-right,y(threshold));ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle="#83b58b";
    ctx.fillText("Frequency: 0 Hz",left,h-9);
    ctx.fillText("Nyquist",Math.max(left,w-right-50),h-9);
  }

  async function analyze()
  {
    const file=$("seti-file").files[0];
    const rate=Number($("seti-rate").value);
    const threshold=Number($("seti-threshold").value);
    if(!file){$("seti-status").textContent="Choose a sample file first.";return;}
    if(file.size>8*1024*1024){$("seti-status").textContent="File exceeds the 8 MB limit.";return;}
    if(!Number.isFinite(rate)||rate<=0||!Number.isFinite(threshold)||threshold<3||threshold>60){
      $("seti-status").textContent="Invalid sampling rate or threshold.";
      return;
    }

    $("seti-run").disabled=true;
    $("seti-status").textContent="Reading samples...";
    try{
      const values=parseSamples(await file.text());
      let n=1;
      while((n<<1)<=Math.min(values.length,65536))n<<=1;
      if(n<8)throw Error("At least eight numeric samples are required.");

      const real=new Float64Array(n),imag=new Float64Array(n);
      const mean=values.slice(0,n).reduce((a,b)=>a+b,0)/n;
      let windowSum=0;
      for(let i=0;i<n;i++){
        const window=.5*(1-Math.cos(2*Math.PI*i/(n-1)));
        real[i]=(values[i]-mean)*window;
        windowSum+=window;
      }


      fft(real,imag);
      const powers=[];
      for(let k=1;k<=n/2;k++)
      {
        const power=(real[k]*real[k]+imag[k]*imag[k])/(windowSum*windowSum);
        powers.push({bin:k,frequency:k*rate/n,power});
      }

      const baseline=median(powers.slice(1).map(p=>p.power).filter(v=>v>0));
      if(!Number.isFinite(baseline)||baseline<=0)throw Error("Spectrum contains no measurable power.");

      const spectrum=powers.map(p=>({...p,db:10*Math.log10(Math.max(p.power,1e-300)/baseline)}));
      
      const peaks=[];
      for(let i=1;i<spectrum.length-1;i++)
      {
        const p=spectrum[i];
        if(p.db>=threshold&&p.power>=spectrum[i-1].power&&p.power>spectrum[i+1].power)peaks.push(p);
      }
      
      peaks.sort((a,b)=>b.db-a.db);
      draw(spectrum,threshold);

      const resolution=rate/n;
      $("seti-status").textContent=`FFT complete // ${n.toLocaleString()} samples // ${fmt(resolution,6)} Hz/bin`;
      $("seti-results").innerHTML=`
        <div><span>Samples used</span><b>${n.toLocaleString()}</b></div>
        <div><span>Samples available</span><b>${values.length.toLocaleString()}</b></div>
        <div><span>Sample rate</span><b>${fmt(rate,3)} samples/s</b></div>
        <div><span>Frequency resolution</span><b>${fmt(resolution,6)} Hz</b></div>
        <div><span>Nyquist frequency</span><b>${fmt(rate/2,3)} Hz</b></div>
        <div><span>Median spectral power</span><b>${baseline.toExponential(4)}</b></div>
        <p class="section-title">Narrow local peaks above threshold</p>
        ${peaks.length?`<table><thead><tr><th>Frequency (Hz)</th><th>Excess (dB)</th><th>Bin</th></tr></thead><tbody>
        ${peaks.slice(0,25).map(p=>`<tr><td>${fmt(p.frequency,6)}</td><td>${fmt(p.db,2)}</td><td>${p.bin}</td></tr>`).join("")}
        </tbody></table>`:"<p>No local peaks passed the selected threshold.</p>"}
      `;
    }catch(error){
      $("seti-status").textContent=`Analysis error: ${error.message}`;
      $("seti-results").textContent="";
    }finally{$("seti-run").disabled=false;}}

  $("seti-run").onclick=analyze;
  draw([],10);
}