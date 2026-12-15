import {mountSky} from "./instruments/sky/sky.js";
import {mountNavigator} from "./instruments/navigator/navigator.js";
import {mountOrbital} from "./instruments/orbital/orbital.js";
import {mountRadio} from "./instruments/solar/radio.js";

const page = document.querySelector("#page");
const status = document.querySelector("#status");


const modules = {live: mountSky, navigator: mountNavigator, orbital: mountOrbital, solar: mountRadio};


function route() {
  const name = location.hash.slice(1) || "home";

  if (name === "home") 
  {
    page.innerHTML = `
      <p class="section-title">SYSTEM</p>
      <p>select instrument</p>
      <p><a href="#live">[ CELESTIAL OBSERVATORY ]</a></p>
      <p><a href="#navigator">[ DEEP SPACE NAVIGATOR ]</a></p>
      <p><a href="#orbital">[ ASTRODYNAMICS WORKSTATION ]</a></p>
      <p><a href="#solar">[ SOLAR RADIO OBSERVATORY ]</a></p>
      <p class="dim">other instruments under development</p>`;
  } else if (modules[name]) {
    
    modules[name](page);
  } else {
    page.innerHTML = `<p>instrument not found</p>`;
  }

  if (status) status.textContent = name.toUpperCase();
  document.querySelector("#connection").textContent = name.toUpperCase();
}

document.querySelector("#clock").textContent = new Date().toLocaleTimeString();

setInterval(() => {document.querySelector("#clock").textContent = new Date().toLocaleTimeString();}, 1000);

window.addEventListener("hashchange", route);
route();