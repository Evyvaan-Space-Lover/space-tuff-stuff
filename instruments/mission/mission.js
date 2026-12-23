export function mountMission(page){
  page.innerHTML=`
    <p class="section-title">MISSION ENGINEERING</p>
    <p>Spacecraft mass // power // propulsion budget</p>
    <hr>
    <div class="sky-form">
      <label>Bus dry mass (kg)<input id="m-bus" type="number" min="0" step="any" value="100"></label>
      <label>Mass margin (%)<input id="m-margin" type="number" min="0" max="100" step="any" value="20"></label>
      <label>Propellant mass (kg)<input id="m-prop" type="number" min="0" step="any" value="50"></label>
      <label>Launch mass limit (kg)<input id="m-limit" type="number" min="0" step="any" value="300"></label>
      <label>Bus power (W)<input id="m-buspower" type="number" min="0" step="any" value="100"></label>
      <label>Solar array output (W)<input id="m-solar" type="number" min="0" step="any" value="500"></label>
      <label>Battery capacity (Wh)<input id="m-battery" type="number" min="0" step="any" value="500"></label>
      <label>Usable battery fraction (%)<input id="m-dod" type="number" min="1" max="100" step="any" value="80"></label>
      <label>Eclipse duration (hours)<input id="m-eclipse" type="number" min="0" max="24" step="any" value="0.5"></label>
      <label>Specific impulse (s)<input id="m-isp" type="number" min="1" step="any" value="220"></label>
      <label>Target delta-v (m/s)<input id="m-dv" type="number" min="0" step="any" value="100"></label>
    </div>
    <hr>
    <p class="section-title">SUBSYSTEMS</p>
    <div id="m-items"></div>
    <button id="m-add">Add subsystem</button>
    <button id="m-calc">Calculate budget</button>
    <p id="m-status" class="dim"></p>
    <div id="m-results" class="sky-details"></div>`;

  const $=id=>page.querySelector(`#${id}`);
  let nextId=1;
  let components=[
    {id:nextId++,name:"Payload",mass:20,power:50},
    {id:nextId++,name:"Communications",mass:5,power:25},
    {id:nextId++,name:"Avionics",mass:8,power:30}
  ];

  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

  function renderItems(){
    $("m-items").innerHTML=components.map(c=>`
      <div class="sky-details" data-id="${c.id}">
        <label>Name <input class="m-name" value="${esc(c.name)}"></label>
        <label>Mass (kg) <input class="m-mass" type="number" min="0" step="any" value="${c.mass}"></label>
        <label>Power (W) <input class="m-power" type="number" min="0" step="any" value="${c.power}"></label>
        <button class="m-remove">Remove</button>
      </div>
    `).join("");

    $("m-items").querySelectorAll("[data-id]").forEach(el=>{
      const id=Number(el.dataset.id);
      const item=components.find(c=>c.id===id);

      el.querySelector(".m-name").onchange=e=>item.name=e.target.value;
      el.querySelector(".m-mass").onchange=e=>item.mass=Number(e.target.value);
      el.querySelector(".m-power").onchange=e=>item.power=Number(e.target.value);
      el.querySelector(".m-remove").onclick=()=>{
        components=components.filter(c=>c.id!==id);
        renderItems();
      };
    });
  }

  function calculate(){
    const ids=["m-bus","m-margin","m-prop","m-limit","m-buspower","m-solar","m-battery","m-dod","m-eclipse","m-isp","m-dv"];

    if(ids.some(id=>$(id).value.trim()==="")){
      $("m-status").textContent="Fill in all budget fields.";
      return;
    }

    const v=Object.fromEntries(ids.map(id=>[id,Number($(id).value)]));

    if(Object.values(v).some(n=>!Number.isFinite(n)||n<0)||
      v["m-dod"]>100||v["m-dod"]===0||v["m-margin"]>100||
      v["m-isp"]<=0){
      $("m-status").textContent="Invalid budget values.";
      return;
    }

    if(components.some(c=>!Number.isFinite(c.mass)||!Number.isFinite(c.power)||c.mass<0||c.power<0)){
      $("m-status").textContent="Check subsystem values.";
      return;
    }

    const subsystemMass=components.reduce((s,c)=>s+c.mass,0);
    const subsystemPower=components.reduce((s,c)=>s+c.power,0);
    const dry=v["m-bus"]+subsystemMass;
    const margin=dry*v["m-margin"]/100;
    const wet=dry+margin+v["m-prop"];
    const totalPower=v["m-buspower"]+subsystemPower;
    const powerMargin=v["m-solar"]-totalPower;
    const usableBattery=v["m-battery"]*v["m-dod"]/100;
    const eclipseEnergy=totalPower*v["m-eclipse"];
    const batteryMargin=usableBattery-eclipseEnergy;

    const ve=v["m-isp"]*9.80665;
    const massRatio=Math.exp(v["m-dv"]/ve);
    const requiredPropellant=wet*(1-1/massRatio);

    $("m-status").textContent="Budget calculated.";

    const row=(k,val)=>`<div><span>${k}</span><b>${val}</b></div>`;

    $("m-results").innerHTML=`
      ${row("Subsystem mass",`${subsystemMass.toFixed(2)} kg`)}
      ${row("Dry mass including bus",`${dry.toFixed(2)} kg`)}
      ${row("Mass contingency",`${margin.toFixed(2)} kg`)}
      ${row("Estimated wet mass",`${wet.toFixed(2)} kg`)}
      ${row("Launch mass margin",`${(v["m-limit"]-wet).toFixed(2)} kg`)}
      ${row("Launch mass check",wet<=v["m-limit"]?"WITHIN LIMIT":"OVER LIMIT")}
      <hr>
      ${row("Total estimated load",`${totalPower.toFixed(2)} W`)}
      ${row("Solar power margin",`${powerMargin.toFixed(2)} W`)}
      ${row("Eclipse energy required",`${eclipseEnergy.toFixed(2)} Wh`)}
      ${row("Usable battery energy",`${usableBattery.toFixed(2)} Wh`)}
      ${row("Battery energy margin",`${batteryMargin.toFixed(2)} Wh`)}
      <hr>
      ${row("Ideal exhaust velocity",`${ve.toFixed(2)} m/s`)}
      ${row("Propellant for target Δv",`${requiredPropellant.toFixed(2)} kg`)}
      ${row("Entered propellant",`${v["m-prop"].toFixed(2)} kg`)}
      ${row("Ideal propellant check",requiredPropellant<=v["m-prop"]?"WITHIN BUDGET":"INSUFFICIENT")}`;
  }

  $("m-add").onclick=()=>{
    const id=nextId++;
    components.push({id,name:`Subsystem ${id}`,mass:0,power:0});
    renderItems();
  };

  $("m-calc").onclick=calculate;
  renderItems();
}