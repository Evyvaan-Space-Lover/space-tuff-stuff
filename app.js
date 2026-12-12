
import { mountSky } from "./instruments/sky/sky.js";

const page = document.querySelector("#page");
const modules = { live: mountSky };

function route() 
{
  const name = location.hash.slice(1) || "home";

  if (name === "home") 
  {
    page.innerHTML = `
      <p class="section-title">System</p>
      <p>Select</p>
      <p><a href="#live">[ CELESTIAL OBSERVATORY ]</a></p>
      <p class="dim">others coming soon</p>`;
  } else if (modules[name]) 
  {
    modules[name](page);
  } else 
  {
    page.innerHTML = `<p>instrument not found</p>`;
  }

  document.querySelector("#status").textContent = name.toUpperCase();
}

document.querySelector("#clock").textContent = new Date().toLocaleTimeString();
setInterval(() => 
  {
  document.querySelector("#clock").textContent = new Date().toLocaleTimeString();
}, 1000);

window.addEventListener("hashchange", route);
route();
