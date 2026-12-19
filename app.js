import {mountSky} from "./instruments/sky/sky.js";
import {mountNavigator} from "./instruments/navigator/navigator.js";
import {mountOrbital} from "./instruments/orbital/orbital.js";
import {mountRadio} from "./instruments/solar/radio.js";

const page = document.querySelector("#page");
const status = document.querySelector("#status");
const connection = document.querySelector("#connection");

const modules = {live: mountSky, navigator: mountNavigator, orbital: mountOrbital, solar: mountRadio};

function route() 
{
  const name = location.hash.slice(1) || "home";

  if (name === "home") {
    page.innerHTML = `
      <p class="section-title">SYSTEM</p>
      <p>select instrument</p>
      <p><a href="#live">[ CELESTIAL OBSERVATORY ]</a></p>
      <p><a href="#navigator">[ DEEP SPACE NAVIGATOR ]</a></p>
      <p><a href="#orbital">[ ASTRODYNAMICS WORKSTATION ]</a></p>
      <p><a href="#solar">[ SOLAR RADIO OBSERVATORY ]</a></p>
      <p class="dim">other instruments under development</p>`;
  } else if (modules[name]) 
  {
    try 
    {
      modules[name](page);
    } catch (error) 
    {
      console.error(`Instrument ${name} failed:`, error);
      page.innerHTML = `<p class="section-title">error</p>
        <p>${name.toUpperCase()} failed to initialise.</p>
        <p class="dim">${String(error.message)}</p>`;
    }
  } else 
  {
    page.innerHTML = `<p>instrument not found</p>`;
  }

  if (status) status.textContent = name.toUpperCase();
  document.querySelector("#connection").textContent = name.toUpperCase(); 
}

function updateClock() 
{
  const clock = document.querySelector("#clock");
  if (clock) clock.textContent = new Date().toLocaleTimeString();
}

updateClock();
setInterval(updateClock, 1000);

window.addEventListener("hashchange", route);
route();
