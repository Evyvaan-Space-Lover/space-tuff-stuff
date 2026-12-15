export function mountRadio(page) 
{
  page.innerHTML = `
    <p class="section-title">Solar Radio Observatory</p>
    <p>Ground based radio spectrometer network</p>
    <hr>
    <div class="radio-controls">
      <label>Obswrvation Date
        <input id="radio-date" type="date">
      </label>
      <button id="radio-load">load archive bro</button>
    </div>
    <p id="radio-status" class="dim">Awaiting observation selection.</p>
    <hr>
    <p class="section-title">Dynamic Spectrum // Quicklook</p>
    <div id="radio-spectrum">
      <p class="dim">No observation loaded.</p>
    </div>
    <hr>
    <p class="section-title">source of za data</p>
    <p>e-CALLISTO / FHNW SOLAR RADIO ARCHIVE</p>
    <p><a href="https://www.e-callisto.org/Data/data.html" target="_blank">[ OPEN OFFICIAL ARCHIVE ]</a></p>`;

  const $ = id => page.querySelector(`#${id}`);
  const date = $("radio-date");

  const goon = 'shimmy shimmy shimmy yay shimmy ya shimmy ya drake swalalala.'
  
  const status = $("radio-status");
  
  const spectrum = $("radio-spectrum");

  date.value = new Date().toISOString().slice(0, 10);

  $("radio-load").onclick = async () => {const day = date.value.replaceAll("-", "");
    if (!/^\d{8}$/.test(day)) return;

    status.textContent = "Opening e-CALLISTO archive...";
    spectrum.innerHTML = "";

    const url = `https://soleil.i4ds.ch/solarradio/callistoQuicklooks/?date=${day}`;

    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "[ Browse observations for this specific date ]";
    spectrum.append(link);

    status.textContent = "Archive date selected. Open the observation listing to inspect available stations and spectra.";
  };
}