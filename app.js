import {mountSky} from "./instruments/sky/sky.js";
import {mountNavigator} from "./instruments/navigator/navigator.js";
import {mountOrbital} from "./instruments/orbital/orbital.js";
import {mountRadio} from "./instruments/solar/radio.js";
import {mountGaia} from "./instruments/navigator/gaia.js";
import {mountPlanner} from "./instruments/planner/planner.js";
import {mountMission} from "./instruments/mission/mission.js";
import {mountSeti} from "./instruments/seti/seti.js";
import {mountJ2} from "./instruments/orbital/j2.js";

const page=document.querySelector("#page");

const modules={live:mountSky, navigator:mountNavigator, orbital:mountOrbital, solar:mountRadio, gaia:mountGaia, planner:mountPlanner, mission:mountMission, seti:mountSeti, j2:mountJ2};

function route()
{
  const raw=location.hash.slice(1)||"home";
  const [name,query=""]=raw.split("?",2);
  const params=new URLSearchParams(query);

  if(name==="home"){
    page.innerHTML=`
      <p class="section-title">SYSTEM</p>
      <p>select instrument</p>
      <p><a href="#live">[ CELESTIAL OBSERVATORY ]</a></p>
      <p><a href="#navigator">[ DEEP SPACE NAVIGATOR ]</a></p>
      <p><a href="#orbital">[ ASTRODYNAMICS WORKSTATION ]</a></p>
      <p><a href="#solar">[ SOLAR RADIO OBSERVATORY ]</a></p>
      <p><a href="#gaia">[ GAIA STELLAR CARTOGRAPHY ]</a></p>
      <p><a href="#planner">[ SHARED OBSERVING PLANNER ]</a></p>
      <p><a href="#j2">[ EARTH J₂ PROPAGATOR ]</a></p>
      <p><a href="#mission">[ MISSION ENGINEERING ]</a></p>
      <p><a href="#seti">[ SETI SIGNAL LAB ]</a></p>
      <p class="dim">making sum other stuff too that might come soon</p>`;
  }else if(modules[name]){
    try{
      modules[name](page,params);
    }catch(error){
      console.error(error);
      page.innerHTML=`
        <p class="section-title">INSTRUMENT ERROR</p>
        <p>${name.toUpperCase()} failed to initialise.</p>
        <p class="dim">${String(error.message)}</p>`;
    }
  }else{
    page.innerHTML=`<p>instrument not found</p>`;
  }

  window.scrollTo(0,0);
}

function updateClock(){
  const clock=document.querySelector("#clock");
  if(clock)clock.textContent=new Date().toLocaleTimeString();
}

updateClock();
setInterval(updateClock,1000);
window.addEventListener("hashchange",route);
route();