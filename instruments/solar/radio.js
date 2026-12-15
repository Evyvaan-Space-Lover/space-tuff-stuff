export function mountRadio(page) {
  page.innerHTML = `
    <p class="section-title">e-CALLISTO</p>
    <p>solar radio spectrometer</p>
    <hr>
    <div class="radio-controls">
      <label>observarion time utc
        <input id="radio-date" type="date">
      </label>
      <button id="radio-load">LOAD</button>
    </div>
    <p id="radio-status" class="dim">Waiting for archive query...</p>
    <hr>
    <p class="section-title">Select</p>
    <select id="radio-observation" disabled>
      <option>No observations loaded</option>
    </select>
    <div id="radio-details"></div>
    <hr>
    <p class="section-title">Dynamic Spectrum</p>
    <div id="radio-preview">
      <p class="dim">Select an observation to inspect its spectrum.</p>
    </div>
    <hr>
    <p class="section-title">archive (you can make a committee out of this)</p>
    <p><a id="radio-archive" target="_blank" rel="noopener">[ OPEN ORIGINAL ARCHIVE ]</a></p>
    <p class="dim">Source: FHNW / e-CALLISTO. All observation times are UTC.</p>
  `;

  const $ = id => page.querySelector(`#${id}`);
  const date = $("radio-date");
  const status = $("radio-status");
  const selector = $("radio-observation");
  const details = $("radio-details");
  const preview = $("radio-preview");
  const archive = $("radio-archive");

  date.value = new Date().toISOString().slice(0, 10);

  let observations = [];

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

  function inspect(index) 
  {
    const item = observations[index];
    if (!item) return;

    details.innerHTML = `
      <div class="radio-details">
        <div><span>station</span><b>${esc(item.station)}</b></div>
        <div><span>utc time</span><b>${esc(item.time_utc)}</b></div>
        <div><span>date</span><b>${esc(item.date)}</b></div>
        <div><span>fronting ending</span><b>${esc(item.code)}</b></div>
      </div>
    `;

    if (item.quicklook_url) 
    {
      preview.innerHTML = `
        <img id="radio-image" src="${esc(item.quicklook_url)}"
          alt="Observed e-CALLISTO radio spectrogram">
        <p class="dim">Original archive quicklook // observed data</p>`;

      $("radio-image").onerror = () => {preview.textContent = "Quicklook image could not be loaded.";};
    } else {
      preview.innerHTML = `<p class="dim">No quicklook image is available for this observation atp.</p>`;
    }

    if (item.fits_url) 
    {
      preview.innerHTML += `
        <p><a href="${esc(item.fits_url)}" target="_blank" rel="noopener">
          [ OPEN ORIGINAL FITS DATA ]
        </a></p>
      `;
    }
  }

  async function load() 
  {
    if (!date.value) return;

    const day = date.value.replaceAll("-", "");
    status.textContent = "Querying e-CALLISTO archive...";
    selector.disabled = true;
    selector.innerHTML = "";
    details.innerHTML = "";
    preview.innerHTML = "";

    try {
      const response = await fetch(`/api/radio/observations?date=${day}`, {
        cache: "no-store"
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Archive request failed");

      observations = data.observations || [];
      archive.href = data.archive_url;

      if (!observations.length) 
      {
        status.textContent = "No indexed observations for this date. This does not mean the Sun was quiet.";
        selector.innerHTML = "<option>No observations found</option>";
        return;
      }

      selector.innerHTML = observations.map((item, i) =>`<option value="${i}">${esc(item.station)} — ${esc(item.time_utc)} UTC [${esc(item.code)}]</option>`).join("");

      selector.disabled = false;
      selector.value = "0";
      inspect(0);

      status.textContent = `${observations.length} observations indexed // ${day} UTC`;
    } catch (error) {
      status.textContent = `ERROR: ${error.message}`;
    }
  }

  $("radio-load").onclick = load;
  selector.onchange = () => inspect(Number(selector.value));

  load();
}