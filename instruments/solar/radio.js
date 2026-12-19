
export function mountRadio(page) {
  if (window.__solarRadioTimer) clearInterval(window.__solarRadioTimer);

  page.innerHTML = `
    <p class="section-title">SOLAR RADIO OBSERVATORY</p>
    <p>live solar measurements // source timestamps in UTC</p>
    <div class="solar-toolbar">
      <span id="solar-status" class="dim">Connecting to observatories...</span>
      <button id="solar-refresh">refresh</button>
    </div>
    <p id="solar-checked" class="dim"></p>

    <hr>
    <p class="section-title">01 // e-CALLISTO radio network</p>
    <p class="dim">Latest uploaded ground-based solar radio observation</p>
    <p id="solar-radio-status" class="dim">Waiting for data...</p>
    <select id="solar-radio-select" disabled>
      <option>No observations loaded</option>
    </select>
    <div id="solar-radio-details"></div>
    <div id="solar-radio-preview">
      <p class="dim">No spectrogram loaded.</p>
    </div>
    <p>
      <a id="solar-radio-archive" href="https://soleil.i4ds.ch/solarradio/callistoQuicklooks/" target="_blank" rel="noopener">[ OPEN e-CALLISTO ARCHIVE ]</a>
      ·
      <a id="solar-radio-files" href="https://soleil80.cs.technik.fhnw.ch/solarradio/" target="_blank" rel="noopener">[ OPEN DATA SERVER ]</a>
    </p>

    <hr>
    <p class="section-title">02 // GOES X-RAY monitor</p>
    <p class="dim">NOAA X-ray Sensor // 1–8 Å / 0.1–0.8 nm</p>
    <div id="goes-current" class="solar-reading">Waiting for NOAA data... do you want a cookie?</div>
    <canvas id="goes-chart" width="900" height="270"></canvas>
    <p class="dim">X-ray flux // W m⁻² // logarithmic vertical axis</p>
    <p id="goes-details" class="dim"></p>
    <p>
      <a href="https://www.spaceweather.gov/products/goes-x-ray-flux" target="_blank" rel="noopener">[ NOAA PRODUCT ]</a>
      ·
      <a href="https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json" target="_blank" rel="noopener">[ RAW JSON ]</a>
    </p>

    <hr>
    <p class="section-title">03 // SDO atmospheric imaging assembly</p>
    <p class="dim">NASA near-real-time solar imagery</p>
    <label class="solar-channel-label">Wavelength
      <select id="solar-aia-channel">
        <option value="0171">171 Å</option>
        <option value="0193">193 Å</option>
        <option value="0304">304 Å</option>
      </select>
    </label>
    <div id="solar-sdo-status" class="dim">Waiting for NASA image source...</div>
    <img id="solar-sdo-image" class="solar-image" alt="Latest NASA SDO AIA solar image">
    <p class="dim">The observation timestamp is printed on the original image.</p>
    <p>
      <a href="https://sdo.gsfc.nasa.gov/data/dataaccess.php" target="_blank" rel="noopener">[ NASA SDO DATA ACCESS ]</a>
    </p>

    <hr>`;

  const $ = id => page.querySelector(`#${id}`);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);

  let observations = [];
  let aiaChannels = [];
  let activeRadio = 0;
  let lastAiaLoad = 0;
  let busy = false;

  function utc(value) 
  {
    if (!value) return "time unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? String(value)
      : date.toLocaleString(undefined, {
          timeZone: "UTC",
          dateStyle: "medium",
          timeStyle: "medium"}) + " UTC";}

  function age(value) 
  {
    const seconds = Math.max(0, (Date.now() - Date.parse(value)) / 1000);
    if (!Number.isFinite(seconds)) return "age unavailable";
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min old`;
    return `${(seconds / 3600).toFixed(1)} hours old`;
  }

  function renderRadio() {
    const selector = $("solar-radio-select");

    selector.innerHTML = observations.map((item, i) => `<option value="${i}">${esc(item.station)} — ${esc(item.time_utc)} UTC</option>`).join("");

    selector.disabled = !observations.length;
    selector.value = String(activeRadio);

    const item = observations[activeRadio];

    if (!item) 
    {
      $("solar-radio-details").innerHTML = "";
      $("solar-radio-preview").innerHTML = `<p class="dim">No recent e-CALLISTO observation was found in the checked directories.</p>`;
      return;
    }

    $("solar-radio-details").innerHTML = `
      <div class="solar-details">
        <div><span>station</span><b>${esc(item.station)}</b></div>
        <div><span>observation</span><b>${esc(utc(item.observed_at))}</b></div>
        <div><span>age</span><b>${esc(age(item.observed_at))}</b></div>
        <div><span>instrument code</span><b>${esc(item.code)}</b></div>
      </div>`;

    let html = "";

    if (item.quicklook_url) 
    {
      html += `<img id="solar-radio-image" class="solar-image"
          src="${esc(item.quicklook_url)}"
          alt="Original e-CALLISTO radio spectrogram">
        <p class="dim">Original e-CALLISTO quicklook // observed data</p>
      `;
    } else {html += `<p class="dim">No quicklook image was found for this FITS observation.</p>`;}

    if (item.fits_url) 
    {
      html += `<p><a href="${esc(item.fits_url)}" target="_blank" rel="noopener">[ DOWNLOAD ORIGINAL FITS ]</a></p>`;
    }

    $("solar-radio-preview").innerHTML = html;

    const image = $("solar-radio-image");

    if (image) image.onerror = () => {
      image.replaceWith(Object.assign(document.createElement("p"), {
        className: "dim",
        textContent: "The archive quicklook could not be loaded."}));
    };}

  function drawGoes(samples)
  {
    const canvas = $("goes-chart");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const data = (samples || []).filter(row => Number(row.flux) > 0 && Number.isFinite(Date.parse(row.time)));

    const width = canvas.width;
    const height = canvas.height;
    const left = 78;
    const right = 18;
    const top = 15;
    const bottom = 38;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;

    ctx.clearRect(0, 0, width, height);
    ctx.font = "13px monospace";
    ctx.lineWidth = 1;

    if (!data.length)
    {
      ctx.fillStyle = "#83b58b";
      ctx.fillText("NO MEASUREMENTS", left, 40);
      return;
    }

    const fluxes = data.map(row => Number(row.flux));
    let low = Math.floor(Math.log10(Math.min(...fluxes)));
    let high = Math.ceil(Math.log10(Math.max(...fluxes)));

    if (low === high) 
    {
      low -= 1;
      high += 1;
    }

    const start = Date.parse(data[0].time);
    const end = Date.parse(data[data.length - 1].time);
    const duration = Math.max(1, end - start);

    ctx.strokeStyle = "#355b3d";
    ctx.fillStyle = "#83b58b";

    for (let power = low; power <= high; power++) 
    {
      const y = top + (high - power) / (high - low) * plotHeight;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(width - right, y);
      ctx.stroke();
      ctx.fillText(`1e${power}`, 8, y + 4);
    }

    ctx.strokeStyle = "#b0e6b5";
    ctx.lineWidth = 2;
    ctx.beginPath();

    data.forEach((row, i) => 
      {
      const x = left + (Date.parse(row.time) - start) / duration * plotWidth;
      const y = top + (high - Math.log10(Number(row.flux))) / (high - low) * plotHeight;

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });

    ctx.stroke();
    ctx.fillStyle = "#83b58b";
    ctx.lineWidth = 1;

    for (let i = 0; i < 4; i++) 
    {
      const index = Math.round((data.length - 1) * i / 3);
      const x = left + (Date.parse(data[index].time) - start) / duration * plotWidth;
      const label = new Date(data[index].time).toISOString().slice(11, 16);
      ctx.fillText(label, x - 18, height - 12);
    }
  }

  function renderGoes(goes) 
  {
    if (!goes || goes.status !== "available") 
    {
      $("goes-current").textContent = "NO NOAA MEASUREMENTS AVAILABLE";
      $("goes-details").textContent = goes?.errors?.join(" // ") || "";
      drawGoes([]);
      return;
    }

    const latest = goes.latest_long;

    $("goes-current").innerHTML = `
      <div class="solar-reading-main">${esc(latest.flare_class)}</div>
      <div>${Number(latest.flux).toExponential(3)} W m⁻²</div>
      <div class="dim">1–8 Å flux // satellite ${esc(latest.satellite)}</div>
      <div class="dim">${esc(utc(latest.time))} // ${esc(age(latest.time))}</div>`;

    const short = goes.latest_short;

    $("goes-details").textContent = short
      ? `0.5–4 Å latest: ${Number(short.flux).toExponential(3)} W m⁻² at ${utc(short.time)}. Feed: ${goes.feed}.`
      : `Feed: ${goes.feed}. 0.5–4 Å values unavailable.`;

    drawGoes(goes.long_samples);}

  function renderSdo(sdo, force = false) 
  {
    if (!sdo?.channels?.length) {
      $("solar-sdo-status").textContent = "NASA image source unavailable.";
      return;
    }

    aiaChannels = sdo.channels;

    const channel = $("solar-aia-channel").value;
    const entry = aiaChannels.find(item => item.channel === channel);

    if (!entry) return;

    if (force || !lastAiaLoad || Date.now() - lastAiaLoad > 15 * 60 * 1000) {
      $("solar-sdo-image").src = `${entry.url}?cache=${Date.now()}`;

      $("solar-sdo-image").onerror = () => {
        $("solar-sdo-status").textContent = "NASA image could not be loaded.";
        lastAiaLoad = 0;};

      lastAiaLoad = Date.now();
    }

    $("solar-sdo-status").textContent =
      `${entry.label} // NASA SDO/AIA // latest-image endpoint`;
  }

  async function refresh() 
  {
    if (busy) return;

    busy = true;
    $("solar-status").textContent = "cooking...";
    $("solar-refresh").disabled = true;

    try {
      const response = await fetch("/api/solar/live", {cache: "no-store", headers: { "Accept": "application/json" }});

      const raw = await response.text();
      let data;

      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(`HTTP ${response.status}: server did not return JSON`);
      }

      if (!response.ok) {
        throw new Error(data.detail || `HTTP ${response.status}`);
      }

      observations = data.callisto?.observations || [];
      activeRadio = 0;

      $("solar-radio-archive").href = data.callisto?.archive_url || "https://soleil.i4ds.ch/solarradio/callistoQuicklooks/";

      $("solar-radio-files").href = data.callisto?.daily_data_url || "https://soleil80.cs.technik.fhnw.ch/solarradio/";

      if (observations.length) {
        const latest = observations[0];

        $("solar-radio-status").textContent = `${observations.length} recent observations indexed // newest: ${latest.station} // ${age(latest.observed_at)}`;
      } else {
        $("solar-radio-status").textContent ="No recent observations found in the last three UTC day directories.";}

      renderRadio();
      renderGoes(data.goes);
      renderSdo(data.sdo);

      $("solar-status").textContent = [`e-CALLISTO: ${data.callisto?.status || "unknown"}`, `GOES: ${data.goes?.status || "unknown"}`, "SDO: latest image endpoint"].join(" // ");

      $("solar-checked").textContent = `Last checked: ${utc(data.checked_at)}`;

    } catch (error) {
      $("solar-status").textContent = `ERROR: ${error.message}`;
    } finally {
      busy = false;
      $("solar-refresh").disabled = false;
    }
  }

  $("solar-radio-select").onchange = () => {activeRadio = Number($("solar-radio-select").value); renderRadio();};

  $("solar-aia-channel").onchange = () => {lastAiaLoad = 0; renderSdo({ channels: aiaChannels }, true);};

  

  $("solar-refresh").onclick = refresh;

  window.__solarRadioTimer = setInterval(refresh, 60_000);

  window.addEventListener("hashchange", () => {clearInterval(window.__solarRadioTimer);window.__solarRadioTimer = null;}, { once: true });

  refresh();
}
