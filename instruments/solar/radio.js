export function mountRadio(page) 
{
  page.innerHTML = `
    <p class="section-title">e-CALLISTO</p>
    <p>solar radio spectrometer</p>
    <hr>
    <div class="radio-controls">
      <label>observation date (UTC)
        <input id="radio-date" type="date">
      </label>
      <button id="radio-load">LOAD</button>
    </div>
    <p id="radio-status" class="dim">Waiting for archive query...</p>
    <p id="radio-debug" class="dim"></p>
    <hr>
    <p class="section-title">Select observation</p>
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
    <p class="section-title">Archive</p>
    <p><a id="radio-archive" target="_blank" rel="noopener">[ OPEN ORIGINAL ARCHIVE ]</a></p>
    <p class="dim">Source: FHNW / e-CALLISTO. All observation times are UTC.</p>
  `;

  const $ = id => page.querySelector(`#${id}`);
  const date = $("radio-date");
  const status = $("radio-status");
  const debug = $("radio-debug");
  const selector = $("radio-observation");
  const details = $("radio-details");
  const preview = $("radio-preview");
  const archive = $("radio-archive");

  date.value = new Date().toISOString().slice(0, 10);

  let observations = [];

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"})[c]);

  function inspect(index) 
  {
    const item = observations[index];
    if (!item) return;

    details.innerHTML = `
      <div class="radio-details">
        <div><span>station</span><b>${esc(item.station)}</b></div>
        <div><span>UTC time</span><b>${esc(item.time_utc)}</b></div>
        <div><span>date</span><b>${esc(item.date)}</b></div>
        <div><span>front-end code</span><b>${esc(item.code)}</b></div>
      </div>
    `;

    preview.innerHTML = "";

    if (item.quicklook_url) 
    {
      preview.innerHTML = `
        <img id="radio-image"
          src="${esc(item.quicklook_url)}"
          alt="Observed e-CALLISTO radio spectrogram">
        <p class="dim">Original archive quicklook // observed data</p>
      `;

      $("radio-image").onerror = () => {
        const message = document.createElement("p");
        message.className = "dim";
        message.textContent = "Quicklook image could not be loaded.";
        $("radio-image").replaceWith(message);
      };
    } else {
      preview.innerHTML = `<p class="dim">No quicklook image is available for this observation.</p>`;
    }

    if (item.fits_url) {
      preview.innerHTML += `
        <p>
          <a href="${esc(item.fits_url)}" target="_blank" rel="noopener">
            [ OPEN ORIGINAL FITS DATA ]
          </a>
        </p>`;
    }}

  async function load() {
    if (!date.value) return;

    const day = date.value.replaceAll("-", "");

    status.textContent = "Querying e-CALLISTO archive...";
    debug.textContent = "";
    selector.disabled = true;
    selector.innerHTML = "";
    details.innerHTML = "";
    preview.innerHTML = "";
    observations = [];

    try {
      const response = await fetch(`/api/radio/observations?date=${encodeURIComponent(day)}`,
        {
          cache: "no-store",
          headers: { "Accept": "application/json" }
        }
      );

      const raw = await response.text();
      let data;

      try {
        data = JSON.parse(raw);
      } catch {
        const sample = raw.trim().replace(/\s+/g, " ").slice(0, 180);
        throw new Error(`HTTP ${response.status}: expected JSON, received: ${sample || "empty response"}`);
      }

      if (!response.ok) 
      {
        const message = typeof data.detail === "string"
          ? data.detail
          : JSON.stringify(data.detail || data);

        throw new Error(`HTTP ${response.status}: ${message}`);
      }

      observations = data.observations || [];
      archive.href = data.archive_url || "#";

      const diag = data.debug || {};

      debug.textContent = `Archive links: ${diag.links_found ?? "?"} // ` + `Recognized filenames: ${diag.recognized_filenames ?? "?"} // ` + `Files for date: ${diag.files_for_requested_date ?? "?"}`;

      if (!observations.length) 
      {
        selector.innerHTML = "<option>No observations found</option>";

        status.textContent = `No matching observations for ${day} UTC.`;

        if (diag.sample_filenames?.length) {
          const sample = document.createElement("p");
          sample.className = "dim";
          sample.textContent = "Archive filename samples: " + diag.sample_filenames.join(" | ");
          details.append(sample);}

        return;
      }

      selector.innerHTML = observations.map((item, i) => `<option value="${i}">${esc(item.station)} — ${esc(item.time_utc)} UTC [${esc(item.code)}]</option>`).join("");

      selector.disabled = false;
      selector.value = "0";

      inspect(0);

      status.textContent = `${observations.length} observations indexed // ${day} UTC`;

    } catch (error) {
      status.textContent = `ERROR: ${error.message}`;
      debug.textContent = "Check the API response and server logs.";
    }
  }

  $("radio-load").onclick = load;
  selector.onchange = () => inspect(Number(selector.value));

  load();}
