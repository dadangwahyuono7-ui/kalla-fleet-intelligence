/* js/mod-maintenance.js - Maintenance & Rental Cost Calculator (Per 1 Unit / Per Merek) + Habit Benchmark */
window.KallaModMaintenance = (() => {
  const { formatRp, formatNumber, num, esc, copyText, printDocument, toast } = window.KallaUtils;

  const CATEGORY_MAP = {
    lcgc:         { label: 'LCGC / Hatchback (Ayla, Agya, Brio)', cpkNormal: 90,  tireDefault: 650000,  defaultTires: 4 },
    mpv_kecil:    { label: 'MPV Kecil (Avanza, Xenia, Ertiga)',    cpkNormal: 110, tireDefault: 900000,  defaultTires: 4 },
    mpv_suv:      { label: 'MPV Medium / SUV (Innova, Fortuner)',  cpkNormal: 130, tireDefault: 1200000, defaultTires: 4 },
    pickup:       { label: 'Pickup / Double Cabin (Hilux, Triton)',cpkNormal: 140, tireDefault: 1100000, defaultTires: 4 },
    light_truck:  { label: 'Light Truck (Engkel / Canter / Elf)',  cpkNormal: 180, tireDefault: 1800000, defaultTires: 6 },
    medium_truck: { label: 'Medium Truck (Fuso / Fighter)',        cpkNormal: 220, tireDefault: 2500000, defaultTires: 6 },
    heavy_truck:  { label: 'Heavy Truck / Tronton (Axor / FN)',    cpkNormal: 260, tireDefault: 3500000, defaultTires: 10 }
  };

  let mode = 'new'; // 'new' | 'used' | 'habit'
  let mounted = false;

  function renderMarkup(root) {
    root.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Maintenance &amp; Habit Calculator <span class="tag green">Per 1 Unit / Per Merek</span></div>
            <div class="card-sub">Analisa biaya perawatan per 1 unit kendaraan (Service + Ban), evaluasi 1% OTR, CPK aktual, &amp; kewajaran habit antar site.</div>
          </div>
          <div class="seg-group" id="mcModeGroup">
            <button type="button" class="seg-btn active" data-mode="new">Unit Baru (4 Level)</button>
            <button type="button" class="seg-btn" data-mode="used">Used Car (ODO/Umur)</button>
            <button type="button" class="seg-btn" data-mode="habit">Bandingkan Habit Site</button>
          </div>
        </div>
      </div>

      <!-- MODE NEW & USED -->
      <div id="mcMainGrid" class="grid-2">
        <div>
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Data Unit &amp; Parameter Kontrak</div>
                <div class="card-sub">Pilih kategori &amp; isi harga OTR untuk kalkulasi per 1 unit kendaraan.</div>
              </div>
              <span class="tag">Per Merek</span>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="mcUnitName">Merek / Tipe Unit</label>
                <input id="mcUnitName" type="text" placeholder="Contoh: Hilux 4x4 DC / Innova Reborn" />
              </div>
              <div class="field">
                <label for="mcCategory">Kategori Unit</label>
                <select id="mcCategory">
                  <option value="">Pilih kategori...</option>
                  ${Object.entries(CATEGORY_MAP).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="mcOtr">Harga OTR Unit (1 Unit)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcOtr" type="number" placeholder="Contoh: 480000000" />
                  <span class="suffix">Rp</span>
                </div>
                <div class="hint">Patokan batas ideal internal ≈ 1% OTR / tahun.</div>
              </div>
              <div class="field">
                <label for="mcProjectValue">Nilai Kontrak Total (Opsional)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcProjectValue" type="number" placeholder="Total nilai sewa" />
                  <span class="suffix">Rp</span>
                </div>
              </div>
            </div>

            <div class="form-grid cols-3">
              <div class="field">
                <label for="mcDuration">Durasi Kontrak</label>
                <select id="mcDuration">
                  <option value="1">1 tahun</option>
                  <option value="2">2 tahun</option>
                  <option value="3" selected>3 tahun</option>
                  <option value="4">4 tahun</option>
                  <option value="5">5 tahun</option>
                </select>
              </div>
              <div class="field">
                <label for="mcCpkCustom">CPK Service Normal</label>
                <div class="input-wrap has-suffix">
                  <input id="mcCpkCustom" type="number" placeholder="Auto kategori" />
                  <span class="suffix">Rp/km</span>
                </div>
              </div>
              <div class="field">
                <label for="mcTirePrice">Harga Ban / pcs</label>
                <div class="input-wrap has-suffix">
                  <input id="mcTirePrice" type="number" placeholder="Auto kategori" />
                  <span class="suffix">Rp/ban</span>
                </div>
              </div>
            </div>

            <div class="form-grid cols-3">
              <div class="field">
                <label for="mcTireMode">Metode Hitung Ban</label>
                <select id="mcTireMode">
                  <option value="per_pcs">Standar Awal (1 pcs / umur ban)</option>
                  <option value="per_set">Full Set (Jumlah ban × KM ÷ umur ban)</option>
                </select>
              </div>
              <div class="field">
                <label for="mcTireQty">Jumlah Ban / Kendaraan</label>
                <div class="input-wrap has-suffix">
                  <input id="mcTireQty" type="number" value="4" min="2" max="22" />
                  <span class="suffix">pcs</span>
                </div>
              </div>
              <div class="field">
                <label for="mcTireLife">Umur Pakai Ban</label>
                <div class="input-wrap has-suffix">
                  <input id="mcTireLife" type="number" value="50000" step="5000" />
                  <span class="suffix">km</span>
                </div>
              </div>
            </div>
          </div>

          <div class="card" id="mcNewInputs">
            <div class="card-head">
              <div>
                <div class="card-title">Estimasi Pemakaian (Unit Baru)</div>
                <div class="card-sub">Kosongkan KM/tahun untuk default 20.000 km/thn (≈ 55 km/hari).</div>
              </div>
              <span class="tag green">Unit Baru</span>
            </div>
            <div class="form-grid">
              <div class="field">
                <label for="mcKmYearNew">Estimasi KM / Tahun</label>
                <div class="input-wrap has-suffix">
                  <input id="mcKmYearNew" type="number" placeholder="20000" />
                  <span class="suffix">km/thn</span>
                </div>
              </div>
              <div class="field">
                <label for="mcKmDayShortcut">Atau Isi KM / Hari (otomatis ×365)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcKmDayShortcut" type="number" placeholder="Opsional: mis. 150" />
                  <span class="suffix">km/hr</span>
                </div>
              </div>
            </div>
            <div class="callout">
              Multiplier level pemakaian: <strong>Normal ×1.0</strong> (&le;56 km/hr) &bull; <strong>Medium ×1.2</strong> (&le;120 km/hr) &bull; <strong>High ×1.5</strong> (&le;180 km/hr) &bull; <strong>Very High ×2.0</strong> (&gt;180 km/hr).
            </div>
          </div>

          <div class="card" id="mcUsedInputs" style="display:none;">
            <div class="card-head">
              <div>
                <div class="card-title">Data Odometer Aktual (Used Car)</div>
                <div class="card-sub">Engine membaca habit pemakaian (KM/hari) otomatis dari ODO &divide; umur unit.</div>
              </div>
              <span class="tag gold">Used Car</span>
            </div>
            <div class="form-grid">
              <div class="field">
                <label for="mcOdo">Odometer Saat Ini</label>
                <div class="input-wrap has-suffix">
                  <input id="mcOdo" type="number" placeholder="Contoh: 120000" />
                  <span class="suffix">km</span>
                </div>
              </div>
              <div class="field">
                <label for="mcUnitAge">Umur Pemakaian Unit</label>
                <div class="input-wrap has-suffix">
                  <input id="mcUnitAge" type="number" step="0.1" placeholder="Contoh: 2" />
                  <span class="suffix">tahun</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Ringkasan Biaya Per 1 Unit</div>
                <div class="card-sub" id="mcUnitCaption">Pilih kategori &amp; isi OTR terlebih dahulu.</div>
              </div>
              <span class="tag" id="mcKmBadge">KM/thn: -</span>
            </div>

            <div class="hero-result" id="mcHeroBox">
              <div class="metric-grid cols-4" style="margin-top:0;">
                <div class="metric-box">
                  <div class="metric-lbl">Service / Tahun</div>
                  <div class="metric-val num" id="mcOutSvc">Rp 0</div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">Ban / Tahun</div>
                  <div class="metric-val num" id="mcOutTire">0 pcs &bull; Rp 0</div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">Total Maint / Tahun</div>
                  <div class="metric-val num" id="mcOutTotalYear">Rp 0</div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">CPK Efektif</div>
                  <div class="metric-val num" id="mcOutCpk">- <small>Rp/km</small></div>
                </div>
              </div>

              <div class="metric-grid cols-4">
                <div class="metric-box">
                  <div class="metric-lbl">Habit Harian</div>
                  <div class="metric-val num" id="mcOutKmDay">0 <small>km/hr</small></div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">Total KM Kontrak</div>
                  <div class="metric-val num" id="mcOutKmKontrak">0 <small>km</small></div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">% OTR / Tahun</div>
                  <div class="metric-val num" id="mcOutPctOtr">0.00%</div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">Porsi vs Kontrak</div>
                  <div class="metric-val num" id="mcOutPctProj">0.00%</div>
                </div>
              </div>

              <div class="callout" id="mcStatusCallout">Isi kategori unit dan harga OTR untuk melihat kelayakan % OTR (target &le; 1%/thn).</div>
            </div>

            <!-- TABLE FOR NEW UNIT 4 LEVELS -->
            <div id="mcNewTableWrap" class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Level Pemakaian</th>
                    <th class="num">Service / Thn</th>
                    <th class="num">Ban / Thn</th>
                    <th class="num">Total / Thn</th>
                    <th class="num">% OTR / Thn</th>
                    <th class="num">Ban Kontrak</th>
                  </tr>
                </thead>
                <tbody id="mcNewTbody"></tbody>
              </table>
            </div>

            <!-- TABLE FOR USED CAR -->
            <div id="mcUsedSummaryWrap" style="display:none;" class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Komponen Analisa Used Car</th>
                    <th class="num">Nilai</th>
                  </tr>
                </thead>
                <tbody id="mcUsedTbody"></tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Ringkasan WhatsApp &amp; Aksi</div>
                <div class="card-sub">Siap copy ke Marketing / Management atau simpan ke daftar perbandingan merek.</div>
              </div>
              <div class="btn-row">
                <button type="button" class="btn btn-sm btn-primary" id="mcSaveBenchBtn">+ Simpan ke Daftar Merek</button>
                <button type="button" class="btn btn-sm" id="mcPrintBtn">Cetak / PDF</button>
              </div>
            </div>
            <textarea id="mcWaText" class="wa-box" readonly></textarea>
            <div class="btn-row" style="margin-top:8px;">
              <button type="button" class="btn btn-primary" id="mcCopyWaBtn">Copy ke Clipboard</button>
            </div>
          </div>
        </div>
      </div>

      <!-- MODE HABIT BENCHMARK (SITE A VS SITE B) -->
      <div id="mcHabitGrid" style="display:none;">
        <div class="grid-2">
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Perbandingan Habit &amp; Kewajaran Budget (Site A vs Site B)</div>
                <div class="card-sub">Buktikan apakah biaya tinggi di suatu site disebabkan inefisiensi bengkel atau tingginya beban KM harian / habit.</div>
              </div>
              <span class="tag gold">Audit Kewajaran</span>
            </div>
            <div class="form-grid cols-3">
              <div class="field">
                <label for="hbUnit">Merek / Tipe Sama</label>
                <input id="hbUnit" type="text" value="Toyota Hilux 4x4 DC" />
              </div>
              <div class="field">
                <label for="hbOtr">Harga OTR Unit</label>
                <input id="hbOtr" type="number" value="480000000" />
              </div>
              <div class="field">
                <label for="hbBudget">Budget Maint. / Tahun</label>
                <input id="hbBudget" type="number" value="18000000" />
              </div>
            </div>

            <div class="grid-equal" style="margin-top:8px;">
              <div class="metric-box" style="padding:12px;">
                <div class="card-title" style="margin-bottom:8px; color:var(--kalla-emerald-bright);">Site / Unit A (Contoh: Normal)</div>
                <div class="field">
                  <label for="hbNameA">Nama Site / Nopol A</label>
                  <input id="hbNameA" type="text" value="Site Reguler / Kota" />
                </div>
                <div class="field">
                  <label for="hbKmDayA">Rata-rata KM / Hari (A)</label>
                  <input id="hbKmDayA" type="number" value="55" />
                </div>
                <div class="field">
                  <label for="hbCostA">Realisasi Biaya / Tahun (A)</label>
                  <input id="hbCostA" type="number" value="15000000" />
                </div>
              </div>

              <div class="metric-box" style="padding:12px;">
                <div class="card-title" style="margin-bottom:8px; color:var(--kalla-amber);">Site / Unit B (Contoh: JMTO / Medan Berat)</div>
                <div class="field">
                  <label for="hbNameB">Nama Site / Nopol B</label>
                  <input id="hbNameB" type="text" value="Site JMTO / High Mobility" />
                </div>
                <div class="field">
                  <label for="hbKmDayB">Rata-rata KM / Hari (B)</label>
                  <input id="hbKmDayB" type="number" value="185" />
                </div>
                <div class="field">
                  <label for="hbCostB">Realisasi Biaya / Tahun (B)</label>
                  <input id="hbCostB" type="number" value="38000000" />
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Hasil Audit Kewajaran Biaya Berbasis KM</div>
                <div class="card-sub">Perbandingan rasio KM, CPK aktual, dan budget proporsional.</div>
              </div>
              <span class="tag green">Fair Benchmark</span>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Indikator (Per 1 Unit)</th>
                    <th class="num" id="hbHeadA">Site A</th>
                    <th class="num" id="hbHeadB">Site B</th>
                  </tr>
                </thead>
                <tbody id="hbResultBody"></tbody>
              </table>
            </div>

            <div class="callout" id="hbVerdictBox" style="margin-top:12px;"></div>

            <div class="field" style="margin-top:12px;">
              <label for="hbWaOut">Narasi Siap Presentasi / WhatsApp</label>
              <textarea id="hbWaOut" class="wa-box" readonly></textarea>
            </div>
            <button type="button" class="btn btn-primary" id="hbCopyBtn">Copy Analisa Kewajaran</button>
          </div>
        </div>
      </div>

      <!-- SAVED BRAND BENCHMARKS -->
      <div class="card" style="margin-top:12px;">
        <div class="card-head">
          <div>
            <div class="card-title">Daftar Perbandingan Biaya Maintenance Per Merek / Tipe (Tersimpan)</div>
            <div class="card-sub">Bandingkan biaya tahunan, CPK, dan % OTR lintas merek untuk acuan Marketing &amp; Raker.</div>
          </div>
          <button type="button" class="btn btn-sm btn-danger" id="mcClearBenchBtn">Hapus Semua Daftar</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Merek / Tipe Unit</th>
                <th>Kategori</th>
                <th class="num">OTR</th>
                <th class="num">KM / Tahun</th>
                <th class="num">Maint. / Tahun</th>
                <th class="num">CPK</th>
                <th class="num">% OTR / Thn</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody id="mcBenchBody"></tbody>
          </table>
        </div>
      </div>
    `;
  }

  function getEl(id) {
    return document.getElementById(id);
  }

  function getLevelInfo(kmPerDay) {
    if (kmPerDay <= 56) return { name: 'Normal', mult: 1.0 };
    if (kmPerDay <= 120) return { name: 'Medium', mult: 1.2 };
    if (kmPerDay <= 180) return { name: 'High', mult: 1.5 };
    return { name: 'Very High', mult: 2.0 };
  }

  function calcTireCost(kmYear, tirePrice, tireMode, tireQty, tireLife) {
    const safeLife = tireLife > 0 ? tireLife : 50000;
    const qtyMult = tireMode === 'per_set' ? Math.max(1, tireQty) : 1;
    const pcsYear = (kmYear / safeLife) * qtyMult;
    const costYear = pcsYear * tirePrice;
    return { pcsYear, costYear };
  }

  let latestSnapshot = null;

  function computeMaintenance() {
    const unitName = getEl('mcUnitName').value.trim() || '-';
    const catKey = getEl('mcCategory').value;
    const otr = num(getEl('mcOtr').value);
    const projectVal = num(getEl('mcProjectValue').value);
    const years = Math.max(1, num(getEl('mcDuration').value) || 3);

    const cat = CATEGORY_MAP[catKey];
    if (!cat || otr <= 0) {
      getEl('mcUnitCaption').textContent = 'Pilih kategori unit dan isi harga OTR terlebih dahulu.';
      getEl('mcKmBadge').textContent = 'KM/thn: -';
      getEl('mcOutSvc').textContent = 'Rp 0';
      getEl('mcOutTire').textContent = '0 pcs • Rp 0';
      getEl('mcOutTotalYear').textContent = 'Rp 0';
      getEl('mcOutCpk').innerHTML = '- <small>Rp/km</small>';
      getEl('mcOutKmDay').innerHTML = '0 <small>km/hr</small>';
      getEl('mcOutKmKontrak').innerHTML = '0 <small>km</small>';
      getEl('mcOutPctOtr').textContent = '0.00%';
      getEl('mcOutPctProj').textContent = '0.00%';
      getEl('mcNewTbody').innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-dim);">Belum ada perhitungan.</td></tr>';
      getEl('mcUsedTbody').innerHTML = '<tr><td colspan="2" style="text-align:center;color:var(--text-dim);">Belum ada perhitungan.</td></tr>';
      getEl('mcWaText').value = 'Pilih kategori & isi OTR unit untuk melihat rangkuman otomatis.';
      latestSnapshot = null;
      return;
    }

    const cpkBase = num(getEl('mcCpkCustom').value) > 0 ? num(getEl('mcCpkCustom').value) : cat.cpkNormal;
    const tirePrice = num(getEl('mcTirePrice').value) > 0 ? num(getEl('mcTirePrice').value) : cat.tireDefault;
    const tireMode = getEl('mcTireMode').value;
    const tireQty = Math.max(1, num(getEl('mcTireQty').value) || cat.defaultTires);
    const tireLife = Math.max(5000, num(getEl('mcTireLife').value) || 50000);

    getEl('mcUnitCaption').textContent = `${unitName} (${cat.label}) • OTR: ${formatRp(otr)}`;

    if (mode === 'new') {
      const kmInput = num(getEl('mcKmYearNew').value);
      const kmYear = kmInput > 0 ? kmInput : 20000;
      const kmDay = kmYear / 365;
      const tire = calcTireCost(kmYear, tirePrice, tireMode, tireQty, tireLife);

      const levels = [
        { name: 'Normal', mult: 1.0 },
        { name: 'Medium', mult: 1.2 },
        { name: 'High', mult: 1.5 },
        { name: 'Very High', mult: 2.0 }
      ];

      let tbodyHtml = '';
      let normalResult = null;
      const waLevelLines = [];

      levels.forEach(lv => {
        const svcYear = cpkBase * lv.mult * kmYear;
        const totYear = svcYear + tire.costYear;
        const pctOtr = (totYear / otr) * 100;
        const banKontrak = tire.pcsYear * years;
        if (lv.name === 'Normal') normalResult = { svcYear, totYear, pctOtr };

        tbodyHtml += `
          <tr>
            <td><strong>${lv.name}</strong> <small style="color:var(--text-dim);">(×${lv.mult.toFixed(1)})</small></td>
            <td class="num">${formatRp(svcYear)}</td>
            <td class="num">${formatRp(tire.costYear)}</td>
            <td class="num"><strong>${formatRp(totYear)}</strong></td>
            <td class="num">${pctOtr.toFixed(2)}%</td>
            <td class="num">${banKontrak.toFixed(2)} pcs</td>
          </tr>
        `;
        waLevelLines.push(`- ${lv.name}: ${formatRp(totYear)}/thn (${pctOtr.toFixed(2)}% OTR)`);
      });

      const cpkEffNormal = kmYear > 0 ? normalResult.totYear / kmYear : 0;
      const projPerYear = projectVal > 0 ? projectVal / years : 0;
      const pctProj = projPerYear > 0 ? (normalResult.totYear / projPerYear) * 100 : 0;

      getEl('mcKmBadge').textContent = `${formatNumber(kmYear)} km/thn`;
      getEl('mcOutSvc').textContent = formatRp(normalResult.svcYear);
      getEl('mcOutTire').textContent = `${tire.pcsYear.toFixed(2)} pcs • ${formatRp(tire.costYear)}`;
      getEl('mcOutTotalYear').textContent = formatRp(normalResult.totYear);
      getEl('mcOutCpk').innerHTML = `${formatRp(cpkEffNormal)} <small>/km</small>`;
      getEl('mcOutKmDay').innerHTML = `${Math.round(kmDay)} <small>km/hr</small>`;
      getEl('mcOutKmKontrak').innerHTML = `${formatNumber(kmYear * years)} <small>km</small>`;
      getEl('mcOutPctOtr').textContent = `${normalResult.pctOtr.toFixed(2)}%`;
      getEl('mcOutPctProj').textContent = `${pctProj.toFixed(2)}%`;
      getEl('mcNewTbody').innerHTML = tbodyHtml;

      const box = getEl('mcStatusCallout');
      if (normalResult.pctOtr < 1) {
        box.className = 'callout ok';
        box.textContent = `Normal ≈ ${normalResult.pctOtr.toFixed(2)}% OTR/tahun (< 1%). Proyek sehat dari sisi budget maintenance.`;
      } else if (normalResult.pctOtr <= 1.2) {
        box.className = 'callout warn';
        box.textContent = `Normal ≈ ${normalResult.pctOtr.toFixed(2)}% OTR/tahun (sedikit di atas 1%). Pertimbangkan penyesuaian harga/durasi sewa.`;
      } else {
        box.className = 'callout danger';
        box.textContent = `Normal ≈ ${normalResult.pctOtr.toFixed(2)}% OTR/tahun (> 1.2%). Risiko over-budget tinggi bila kontrak tidak disesuaikan.`;
      }

      getEl('mcWaText').value = [
        `🧮 *Maintenance Support – UNIT BARU (Per 1 Unit)*`,
        `Merek/Tipe : ${unitName}`,
        `Kategori   : ${cat.label}`,
        `OTR        : ${formatRp(otr)}`,
        projectVal > 0 ? `Nilai Kontrak : ${formatRp(projectVal)} (${years} thn)` : `Durasi     : ${years} tahun`,
        `Est. Jarak : ${formatNumber(kmYear)} km/thn (≈ ${Math.round(kmDay)} km/hari)`,
        `Metode Ban : ${tireMode === 'per_set' ? `${tireQty} ban / ${formatNumber(tireLife)} km` : `1 pcs / ${formatNumber(tireLife)} km`} (${formatRp(tirePrice)}/pcs)`,
        ``,
        `Estimasi Biaya/Tahun:`,
        ...waLevelLines,
        ``,
        `Catatan: ${box.textContent}`
      ].join('\n');

      latestSnapshot = {
        unitName,
        category: cat.label,
        otr,
        kmYear,
        maintYear: normalResult.totYear,
        cpk: cpkEffNormal,
        pctOtr: normalResult.pctOtr
      };
    } else if (mode === 'used') {
      const odo = num(getEl('mcOdo').value);
      const age = num(getEl('mcUnitAge').value);
      if (odo <= 0 || age <= 0) {
        getEl('mcUsedTbody').innerHTML = '<tr><td colspan="2" style="text-align:center;color:var(--text-dim);">Isi ODO dan Umur Pemakaian Unit.</td></tr>';
        getEl('mcWaText').value = 'Isi ODO & umur unit untuk menghitung habit & rekomendasi biaya Used Car.';
        latestSnapshot = null;
        return;
      }

      const kmYear = odo / age;
      const kmDay = kmYear / 365;
      const lvl = getLevelInfo(kmDay);
      const svcYear = cpkBase * lvl.mult * kmYear;
      const tire = calcTireCost(kmYear, tirePrice, tireMode, tireQty, tireLife);
      const totYear = svcYear + tire.costYear;
      const cpkEff = kmYear > 0 ? totYear / kmYear : 0;
      const pctOtr = (totYear / otr) * 100;
      const projPerYear = projectVal > 0 ? projectVal / years : 0;
      const pctProj = projPerYear > 0 ? (totYear / projPerYear) * 100 : 0;

      getEl('mcKmBadge').textContent = `${formatNumber(kmYear)} km/thn (${lvl.name})`;
      getEl('mcOutSvc').textContent = formatRp(svcYear);
      getEl('mcOutTire').textContent = `${tire.pcsYear.toFixed(2)} pcs • ${formatRp(tire.costYear)}`;
      getEl('mcOutTotalYear').textContent = formatRp(totYear);
      getEl('mcOutCpk').innerHTML = `${formatRp(cpkEff)} <small>/km</small>`;
      getEl('mcOutKmDay').innerHTML = `${Math.round(kmDay)} <small>km/hr</small>`;
      getEl('mcOutKmKontrak').innerHTML = `${formatNumber(kmYear * years)} <small>km</small>`;
      getEl('mcOutPctOtr').textContent = `${pctOtr.toFixed(2)}%`;
      getEl('mcOutPctProj').textContent = `${pctProj.toFixed(2)}%`;

      getEl('mcUsedTbody').innerHTML = `
        <tr><td>Level Habit Pemakaian</td><td class="num"><strong>${lvl.name}</strong> (${Math.round(kmDay)} km/hr &bull; ×${lvl.mult.toFixed(1)})</td></tr>
        <tr><td>Service Rekomendasi / Tahun</td><td class="num">${formatRp(svcYear)}</td></tr>
        <tr><td>Estimasi Ban / Tahun (${tire.pcsYear.toFixed(2)} pcs)</td><td class="num">${formatRp(tire.costYear)}</td></tr>
        <tr><td><strong>Total Rekomendasi / Tahun</strong></td><td class="num"><strong>${formatRp(totYear)}</strong></td></tr>
        <tr><td>Estimasi Total Kontrak (${years} Tahun)</td><td class="num">${formatRp(totYear * years)}</td></tr>
        <tr><td>% OTR / Tahun</td><td class="num">${pctOtr.toFixed(2)}%</td></tr>
      `;

      const box = getEl('mcStatusCallout');
      if (pctOtr < 1) {
        box.className = 'callout ok';
        box.textContent = `Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctOtr.toFixed(2)}% OTR/thn. Masih aman.`;
      } else if (pctOtr <= 1.2) {
        box.className = 'callout warn';
        box.textContent = `Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctOtr.toFixed(2)}% OTR/thn. Perlu penyesuaian harga/durasi sewa.`;
      } else {
        box.className = 'callout danger';
        box.textContent = `Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctOtr.toFixed(2)}% OTR/thn. KM tinggi/berat; wajib adjust pricing sewa!`;
      }

      getEl('mcWaText').value = [
        `🧮 *Maintenance Intelligence – USED CAR (Per 1 Unit)*`,
        `Merek/Tipe : ${unitName}`,
        `OTR        : ${formatRp(otr)}`,
        `ODO Aktual : ${formatNumber(odo)} km (Umur ${age} thn)`,
        `Habit KM   : ${formatNumber(kmYear)} km/thn (${Math.round(kmDay)} km/hari • Level ${lvl.name})`,
        ``,
        `Rekomendasi Budget/Tahun : ${formatRp(totYear)} (${pctOtr.toFixed(2)}% OTR)`,
        `- Service : ${formatRp(svcYear)}`,
        `- Ban     : ${formatRp(tire.costYear)} (${tire.pcsYear.toFixed(2)} pcs)`,
        `- CPK Efektif : ${formatRp(cpkEff)}/km`,
        ``,
        `Catatan: ${box.textContent}`
      ].join('\n');

      latestSnapshot = {
        unitName,
        category: `${cat.label} (Used)`,
        otr,
        kmYear,
        maintYear: totYear,
        cpk: cpkEff,
        pctOtr
      };
    }
  }

  function computeHabitCompare() {
    const unit = getEl('hbUnit').value.trim() || 'Unit';
    const otr = num(getEl('hbOtr').value);
    const budget = num(getEl('hbBudget').value);

    const nameA = getEl('hbNameA').value.trim() || 'Site A';
    const kmDayA = num(getEl('hbKmDayA').value);
    const costA = num(getEl('hbCostA').value);

    const nameB = getEl('hbNameB').value.trim() || 'Site B';
    const kmDayB = num(getEl('hbKmDayB').value);
    const costB = num(getEl('hbCostB').value);

    getEl('hbHeadA').textContent = nameA;
    getEl('hbHeadB').textContent = nameB;

    const kmYrA = kmDayA * 365;
    const kmYrB = kmDayB * 365;
    const cpkA = kmYrA > 0 ? costA / kmYrA : 0;
    const cpkB = kmYrB > 0 ? costB / kmYrB : 0;
    const pctOtrA = otr > 0 ? (costA / otr) * 100 : 0;
    const pctOtrB = otr > 0 ? (costB / otr) * 100 : 0;

    // Fair pro-rata budget for B compared to A's CPK or A's budget basis
    const baseCpk = cpkA > 0 ? cpkA : (kmYrA > 0 && budget > 0 ? budget / kmYrA : 0);
    const fairBudgetB = baseCpk * kmYrB;
    const ratioKm = kmDayA > 0 ? kmDayB / kmDayA : 0;
    const ratioCost = costA > 0 ? costB / costA : 0;

    getEl('hbResultBody').innerHTML = `
      <tr><td>KM / Hari</td><td class="num">${formatNumber(kmDayA)} km/hr</td><td class="num">${formatNumber(kmDayB)} km/hr</td></tr>
      <tr><td>Estimasi KM / Tahun</td><td class="num">${formatNumber(kmYrA)} km</td><td class="num">${formatNumber(kmYrB)} km</td></tr>
      <tr><td>Realisasi Biaya / Tahun</td><td class="num">${formatRp(costA)}</td><td class="num">${formatRp(costB)}</td></tr>
      <tr><td><strong>CPK Aktual (Rp/km)</strong></td><td class="num"><strong>${formatRp(cpkA)}/km</strong></td><td class="num"><strong>${formatRp(cpkB)}/km</strong></td></tr>
      <tr><td>% Biaya vs OTR</td><td class="num">${pctOtrA.toFixed(2)}%</td><td class="num">${pctOtrB.toFixed(2)}%</td></tr>
      <tr><td>Variance vs Budget (${formatRp(budget)})</td><td class="num">${formatRp(costA - budget)}</td><td class="num">${formatRp(costB - budget)}</td></tr>
      <tr><td><strong>Budget Wajar Proporsional KM B</strong></td><td class="num">-</td><td class="num" style="color:var(--kalla-emerald-bright);"><strong>${formatRp(fairBudgetB)}</strong></td></tr>
    `;

    const verdict = getEl('hbVerdictBox');
    let summaryMsg = '';
    if (kmDayB > kmDayA && cpkB <= cpkA * 1.15) {
      verdict.className = 'callout ok';
      summaryMsg = `${nameB} menempuh jarak ${ratioKm.toFixed(1)}× lebih jauh (${kmDayB} vs ${kmDayA} km/hr) dengan CPK tetap efisien (${formatRp(cpkB)}/km vs ${formatRp(cpkA)}/km). Lonjakan biaya murni karena HABIT pemakaian, bukan inefisiensi maintenance.`;
    } else if (cpkB > cpkA * 1.15) {
      verdict.className = 'callout warn';
      summaryMsg = `${nameB} memiliki CPK lebih tinggi (${formatRp(cpkB)}/km vs ${formatRp(cpkA)}/km, naik ${((cpkB / (cpkA || 1) - 1) * 100).toFixed(0)}%). Faktor medan berat/overload/driver habit perlu diaudit selain jarak tempuh (${ratioKm.toFixed(1)}× KM).`;
    } else {
      verdict.className = 'callout';
      summaryMsg = `Rasio KM (${ratioKm.toFixed(2)}×) vs Rasio Biaya (${ratioCost.toFixed(2)}×). Budget wajar ${nameB} berdasar CPK ${nameA} adalah ${formatRp(fairBudgetB)}/tahun.`;
    }
    verdict.textContent = summaryMsg;

    getEl('hbWaOut').value = [
      `📊 *AUDIT KEWAJARAN BIAYA BERBASIS HABIT KM*`,
      `Unit Merek/Tipe : ${unit} (OTR ${formatRp(otr)})`,
      `Budget Standar  : ${formatRp(budget)}/thn`,
      ``,
      `1️⃣ *${nameA}*: ${kmDayA} km/hr (${formatNumber(kmYrA)} km/thn) → Biaya ${formatRp(costA)} → *CPK ${formatRp(cpkA)}/km*`,
      `2️⃣ *${nameB}*: ${kmDayB} km/hr (${formatNumber(kmYrB)} km/thn) → Biaya ${formatRp(costB)} → *CPK ${formatRp(cpkB)}/km*`,
      ``,
      `📌 *Kesimpulan:* ${summaryMsg}`
    ].join('\n');
  }

  function renderBenchmarks() {
    const tbody = getEl('mcBenchBody');
    const items = window.KallaStore.getBenchmarks();
    if (!items.length) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-dim);">Belum ada merek tersimpan. Hitung 1 unit lalu klik "+ Simpan ke Daftar Merek".</td></tr>';
      return;
    }
    tbody.innerHTML = items.map((it, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(it.unitName)}</strong></td>
        <td>${esc(it.category)}</td>
        <td class="num">${formatRp(it.otr)}</td>
        <td class="num">${formatNumber(it.kmYear)} km</td>
        <td class="num"><strong>${formatRp(it.maintYear)}</strong></td>
        <td class="num">${formatRp(it.cpk)}/km</td>
        <td class="num"><span class="badge ${it.pctOtr < 1 ? 'badge-green' : it.pctOtr <= 1.2 ? 'badge-yellow' : 'badge-red'}">${it.pctOtr.toFixed(2)}%</span></td>
        <td><button type="button" class="btn btn-sm btn-danger" data-del-bench="${idx}">Hapus</button></td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-del-bench]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-del-bench'));
        const list = window.KallaStore.getBenchmarks();
        list.splice(i, 1);
        window.KallaStore.saveBenchmarks(list);
        renderBenchmarks();
      });
    });
  }

  function setMode(nextMode) {
    mode = nextMode;
    document.querySelectorAll('#mcModeGroup .seg-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });
    const isHabit = mode === 'habit';
    getEl('mcMainGrid').style.display = isHabit ? 'none' : '';
    getEl('mcHabitGrid').style.display = isHabit ? '' : 'none';
    getEl('mcNewInputs').style.display = mode === 'new' ? '' : 'none';
    getEl('mcUsedInputs').style.display = mode === 'used' ? '' : 'none';
    getEl('mcNewTableWrap').style.display = mode === 'new' ? '' : 'none';
    getEl('mcUsedSummaryWrap').style.display = mode === 'used' ? '' : 'none';

    if (isHabit) computeHabitCompare();
    else computeMaintenance();
  }

  function bindEvents() {
    document.querySelectorAll('#mcModeGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => setMode(btn.getAttribute('data-mode')));
    });

    getEl('mcCategory').addEventListener('change', () => {
      const cat = CATEGORY_MAP[getEl('mcCategory').value];
      if (cat) {
        getEl('mcTireQty').value = cat.defaultTires;
      }
      computeMaintenance();
    });

    getEl('mcKmDayShortcut').addEventListener('input', () => {
      const d = num(getEl('mcKmDayShortcut').value);
      if (d > 0) getEl('mcKmYearNew').value = Math.round(d * 365);
      computeMaintenance();
    });

    [
      'mcUnitName', 'mcOtr', 'mcProjectValue', 'mcDuration', 'mcCpkCustom',
      'mcTirePrice', 'mcTireMode', 'mcTireQty', 'mcTireLife', 'mcKmYearNew',
      'mcOdo', 'mcUnitAge'
    ].forEach(id => {
      getEl(id).addEventListener('input', computeMaintenance);
      getEl(id).addEventListener('change', computeMaintenance);
    });

    ['hbUnit', 'hbOtr', 'hbBudget', 'hbNameA', 'hbKmDayA', 'hbCostA', 'hbNameB', 'hbKmDayB', 'hbCostB'].forEach(id => {
      getEl(id).addEventListener('input', computeHabitCompare);
    });

    getEl('mcCopyWaBtn').addEventListener('click', () => copyText(getEl('mcWaText').value));
    getEl('hbCopyBtn').addEventListener('click', () => copyText(getEl('hbWaOut').value));

    getEl('mcSaveBenchBtn').addEventListener('click', () => {
      if (!latestSnapshot) {
        toast('Isi kategori & OTR terlebih dahulu sebelum menyimpan.', true);
        return;
      }
      const list = window.KallaStore.getBenchmarks();
      list.unshift(latestSnapshot);
      window.KallaStore.saveBenchmarks(list.slice(0, 30));
      renderBenchmarks();
      toast(`Disimpan: ${latestSnapshot.unitName}`);
    });

    getEl('mcClearBenchBtn').addEventListener('click', () => {
      if (!confirm('Hapus semua daftar perbandingan merek tersimpan?')) return;
      window.KallaStore.saveBenchmarks([]);
      renderBenchmarks();
    });

    getEl('mcPrintBtn').addEventListener('click', () => {
      const html = `
        <p><strong>${esc(getEl('mcUnitCaption').textContent)}</strong></p>
        <pre style="font-family:monospace;white-space:pre-wrap;background:#f8fafc;padding:12px;border:1px solid #cbd5e1;border-radius:6px;">${esc(getEl('mcWaText').value)}</pre>
      `;
      printDocument('Ringkasan Analisa Maintenance Per Unit', html);
    });
  }

  function init(containerId) {
    if (mounted) return;
    const root = document.getElementById(containerId);
    if (!root) return;
    renderMarkup(root);
    bindEvents();
    renderBenchmarks();
    computeMaintenance();
    computeHabitCompare();
    mounted = true;
  }

  return { init };
})();

