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
                <div class="card-title">Data Unit &amp; Plafon LPHS (1% OTR)</div>
                <div class="card-sub">Pilih kategori &amp; isi harga OTR untuk kalkulasi biaya maintenance per 1 unit + batas komitmen KM LPHS.</div>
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
                  <input id="mcOtr" type="number" placeholder="Contoh: 100000000 atau 491000000" />
                  <span class="suffix">Rp</span>
                </div>
                <div class="hint" id="mcBudgetPreviewHint">Budget LPHS = 1% × OTR / tahun.</div>
              </div>
              <div class="field">
                <label for="mcLphsPct">Persentase Budget LPHS / Tahun</label>
                <div class="input-wrap has-suffix">
                  <input id="mcLphsPct" type="number" value="1" step="0.1" min="0.1" />
                  <span class="suffix">% OTR</span>
                </div>
                <div class="hint">Standar server/LPHS = 1% OTR/thn.</div>
              </div>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="mcDuration">Durasi Sewa (Tahun)</label>
                <select id="mcDuration">
                  <option value="1">1 tahun</option>
                  <option value="2">2 tahun</option>
                  <option value="3" selected>3 tahun</option>
                  <option value="4">4 tahun</option>
                  <option value="5">5 tahun</option>
                </select>
                <div class="hint">Untuk hitung total kuota KM &amp; ban kontrak.</div>
              </div>
              <div class="field">
                <label for="mcLphsTireQuota">Jatah Ban LPHS (Masa Sewa)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcLphsTireQuota" type="number" value="4" min="0" />
                  <span class="suffix">pcs</span>
                </div>
                <div class="hint">Standar LPHS rata-rata kasih 4 ban.</div>
              </div>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="mcCpkCustom">CPK Service Normal</label>
                <div class="input-wrap has-suffix">
                  <input id="mcCpkCustom" type="number" placeholder="Auto kategori" />
                  <span class="suffix">Rp/km</span>
                </div>
              </div>
              <div class="field">
                <label for="mcTirePrice">Harga Ban / 1 pcs (Satuan)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcTirePrice" type="number" placeholder="Auto kategori" />
                  <span class="suffix">Rp/ban</span>
                </div>
                <div class="hint" id="mcTireSetHint">Isi harga 1 ban satuan (bukan harga 1 set).</div>
              </div>
            </div>

            <div class="form-grid cols-3">
              <div class="field">
                <label for="mcTireMode">Metode Hitung Ban</label>
                <select id="mcTireMode">
                  <option value="per_set">Full Set (Jumlah ban × KM ÷ umur ban)</option>
                  <option value="per_pcs">Standar Awal (1 pcs / umur ban)</option>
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
                <label for="mcTireLife">Umur Pakai Ban (SOP 40rb km)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcTireLife" type="number" value="40000" step="5000" />
                  <span class="suffix">km</span>
                </div>
              </div>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="mcLphsScope">Acuan Plafon 1% OTR</label>
                <select id="mcLphsScope">
                  <option value="service_only" selected>Service saja masuk 1% OTR (Ban terpisah LPHS)</option>
                  <option value="all">Service + Ban digabung ke 1% OTR</option>
                </select>
              </div>
              <div class="field">
                <label for="mcMinSvcRule">Aturan Service (10.000 KM / 6 Bulan)</label>
                <select id="mcMinSvcRule">
                  <option value="min_6mo">Wajib min. 2× / thn (6 bln = min. 20rb km/thn)</option>
                  <option value="pure_km">Murni sesuai KM (tanpa minimum 6 bulanan)</option>
                </select>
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
              <div class="callout ok" id="mcLockBanner" style="margin-top:0;margin-bottom:10px;border-left-width:4px;">
                🔒 <strong>KUNCI KUOTA KM KONTRAK:</strong> Isi kategori &amp; OTR untuk melihat batas KM/hari &amp; total KM selama masa sewa yang menyentuh budget LPHS.
              </div>

              <div class="metric-grid cols-4" style="margin-top:0;">
                <div class="metric-box">
                  <div class="metric-lbl">Budget LPHS / Thn (<span id="mcLblPct1">1</span>%)</div>
                  <div class="metric-val num" id="mcOutLphsBudget">Rp 0 <small>/thn</small></div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl" id="mcLblTotalBudget">Total Budget Sewa (3 Thn)</div>
                  <div class="metric-val num" id="mcOutLphsTotal">Rp 0</div>
                </div>
                <div class="metric-box" style="border-color:rgba(16,185,129,0.5);">
                  <div class="metric-lbl">🔒 Kunci KM / Hari (Max)</div>
                  <div class="metric-val num" id="mcOutMaxKmDay" style="color:var(--kalla-emerald-bright);">0 <small>km/hr</small></div>
                </div>
                <div class="metric-box" style="border-color:rgba(16,185,129,0.5);">
                  <div class="metric-lbl" id="mcLblMaxKmContract">🔒 Kunci Total KM (3 Thn)</div>
                  <div class="metric-val num" id="mcOutMaxKmContract" style="color:var(--kalla-emerald-bright);">0 <small>km</small></div>
                </div>
              </div>

              <div class="metric-grid cols-4">
                <div class="metric-box">
                  <div class="metric-lbl">Simulasi Input: Service / Thn</div>
                  <div class="metric-val num" id="mcOutSvc">Rp 0</div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl" id="mcOutTireLbl">Kebutuhan Ban Kontrak</div>
                  <div class="metric-val num" id="mcOutTire">0 pcs &bull; Rp 0</div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl" id="mcOutKmKontrakLbl">Simulasi KM (3 Thn)</div>
                  <div class="metric-val num" id="mcOutKmKontrak">0 <small>km</small></div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">Gap vs Jatah Ban LPHS</div>
                  <div class="metric-val num" id="mcOutTireGap">0 <small>pcs</small></div>
                </div>
              </div>

              <div class="metric-grid" style="margin-top:8px;">
                <div class="metric-box">
                  <div class="metric-lbl">Habit Input User</div>
                  <div class="metric-val num" id="mcOutKmDay">0 <small>km/hr</small></div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">% OTR Terukur (Simulasi Input)</div>
                  <div class="metric-val num" id="mcOutPctOtr">0.00%</div>
                </div>
              </div>

              <div class="callout" id="mcStatusCallout">Isi kategori unit dan harga OTR untuk melihat plafon LPHS, kunci kuota KM/hari, &amp; proyeksi ban selama kontrak.</div>
            </div>

            <!-- TABLE FOR NEW UNIT 4 LEVELS -->
            <div id="mcNewTableWrap">
              <div class="card-title" style="font-size:12.5px;margin:4px 0 6px;">Simulasi 4 Level Faktor di KM Input (<span id="mcKmInputTag">20.000 km/thn</span>)</div>
              <div class="table-wrap" style="margin-bottom:12px;">
                <table>
                  <thead>
                    <tr>
                      <th>Level Faktor</th>
                      <th class="num">Service / Thn</th>
                      <th class="num">Ban / Thn</th>
                      <th class="num">Total / Thn</th>
                      <th class="num">% OTR Svc</th>
                      <th class="num">Total Ban Kontrak</th>
                    </tr>
                  </thead>
                  <tbody id="mcNewTbody"></tbody>
                </table>
              </div>

              <div class="card-title" style="font-size:12.5px;margin:4px 0 6px;">Referensi Habit KM Harian vs Service 1% OTR &amp; Kebutuhan Ban Kontrak (<span id="mcRefDurTag">3 Tahun</span>, Ganti tiap <span id="mcRefTireTag">40.000</span> km)</div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Skenario Habit</th>
                      <th class="num">KM / Hari</th>
                      <th class="num">Total KM Kontrak</th>
                      <th class="num">Service / Thn</th>
                      <th class="num">% OTR LPHS</th>
                      <th class="num">Kebutuhan Ban Kontrak</th>
                      <th>Status LPHS &amp; Jatah Ban</th>
                    </tr>
                  </thead>
                  <tbody id="mcHabitRefTbody"></tbody>
                </table>
              </div>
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
    const safeLife = tireLife > 0 ? tireLife : 40000;
    const qtyMult = tireMode === 'per_set' ? Math.max(1, tireQty) : 1;
    const pcsYear = (kmYear / safeLife) * qtyMult;
    const costYear = pcsYear * tirePrice;
    return { pcsYear, costYear };
  }

  function calcServiceCost(kmYear, cpkBase, mult, minSvcRule) {
    const effKm = minSvcRule === 'min_6mo' ? Math.max(20000, kmYear) : kmYear;
    const svcCount = minSvcRule === 'min_6mo' ? Math.max(2, kmYear / 10000) : kmYear / 10000;
    return { svcYear: cpkBase * mult * effKm, svcCount, effKm };
  }

  let latestSnapshot = null;

  function computeMaintenance() {
    const unitName = getEl('mcUnitName').value.trim() || '-';
    const catKey = getEl('mcCategory').value;
    const otr = num(getEl('mcOtr').value);
    const lphsPct = Math.max(0.1, num(getEl('mcLphsPct').value) || 1);
    const years = Math.max(1, num(getEl('mcDuration').value) || 3);
    const lphsTireQuota = Math.max(0, num(getEl('mcLphsTireQuota').value));

    const cat = CATEGORY_MAP[catKey];
    if (!cat || otr <= 0) {
      getEl('mcUnitCaption').textContent = 'Pilih kategori unit dan isi harga OTR terlebih dahulu.';
      getEl('mcBudgetPreviewHint').textContent = `Budget LPHS = ${lphsPct}% × OTR / tahun.`;
      getEl('mcKmBadge').textContent = 'KM/thn: -';
      getEl('mcLockBanner').innerHTML = '🔒 <strong>KUNCI KUOTA KM KONTRAK:</strong> Pilih kategori &amp; isi OTR untuk melihat batas KM/hari &amp; total KM selama masa sewa.';
      getEl('mcLblPct1').textContent = lphsPct;
      getEl('mcOutLphsBudget').innerHTML = 'Rp 0 <small>/thn</small>';
      getEl('mcLblTotalBudget').textContent = `Total Budget Sewa (${years} Thn)`;
      getEl('mcOutLphsTotal').textContent = 'Rp 0';
      getEl('mcOutMaxKmDay').innerHTML = '0 <small>km/hr</small>';
      getEl('mcLblMaxKmContract').textContent = `🔒 Kunci Total KM (${years} Thn)`;
      getEl('mcOutMaxKmContract').innerHTML = '0 <small>km</small>';
      getEl('mcOutSvc').textContent = 'Rp 0';
      getEl('mcOutTireLbl').textContent = `Kebutuhan Ban (${years} Thn)`;
      getEl('mcOutTire').textContent = '0 pcs • Rp 0';
      getEl('mcOutKmKontrakLbl').textContent = `Simulasi KM (${years} Thn)`;
      getEl('mcOutKmKontrak').innerHTML = '0 <small>km</small>';
      getEl('mcOutTireGap').innerHTML = '0 <small>pcs</small>';
      getEl('mcOutKmDay').innerHTML = '0 <small>km/hr</small>';
      getEl('mcOutPctOtr').textContent = '0.00%';
      getEl('mcNewTbody').innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-dim);">Belum ada perhitungan.</td></tr>';
      getEl('mcHabitRefTbody').innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-dim);">Belum ada referensi habit.</td></tr>';
      getEl('mcUsedTbody').innerHTML = '<tr><td colspan="2" style="text-align:center;color:var(--text-dim);">Belum ada perhitungan.</td></tr>';
      getEl('mcWaText').value = 'Pilih kategori & isi OTR unit untuk melihat kunci kuota KM LPHS & kebutuhan ban aktual.';
      latestSnapshot = null;
      return;
    }

    const cpkBase = num(getEl('mcCpkCustom').value) > 0 ? num(getEl('mcCpkCustom').value) : cat.cpkNormal;
    const tirePrice = num(getEl('mcTirePrice').value) > 0 ? num(getEl('mcTirePrice').value) : cat.tireDefault;
    const tireMode = getEl('mcTireMode').value;
    const tireQty = Math.max(1, num(getEl('mcTireQty').value) || cat.defaultTires);
    const tireLife = Math.max(5000, num(getEl('mcTireLife').value) || 40000);
    const lphsScope = getEl('mcLphsScope').value;
    const minSvcRule = getEl('mcMinSvcRule').value;

    getEl('mcTireSetHint').textContent = `Satuan ${formatRp(tirePrice)}/pcs → 1 set (${tireQty} ban) = ${formatRp(tirePrice * tireQty)}`;

    const tireCostPerKm = (tireMode === 'per_set' ? tireQty : 1) * (tirePrice / tireLife);
    const lphsBudgetYear = otr * (lphsPct / 100);
    const lphsBudgetTotal = lphsBudgetYear * years;
    const cpkAgainstLphs = lphsScope === 'service_only' ? cpkBase : (cpkBase + tireCostPerKm);
    const maxKmYearLphs = cpkAgainstLphs > 0 ? lphsBudgetYear / cpkAgainstLphs : 0;
    const maxKmContractLphs = maxKmYearLphs * years;
    const maxKmDayLphs = maxKmYearLphs / 365;

    getEl('mcBudgetPreviewHint').textContent = `${lphsPct}% OTR = ${formatRp(lphsBudgetYear)}/thn (${formatRp(lphsBudgetTotal)} / ${years} thn)`;
    getEl('mcUnitCaption').textContent = `${unitName} (${cat.label}) • OTR: ${formatRp(otr)} • Budget ${lphsPct}%: ${formatRp(lphsBudgetYear)}/thn`;
    getEl('mcLblPct1').textContent = lphsPct;
    getEl('mcOutLphsBudget').innerHTML = `${formatRp(lphsBudgetYear)} <small>/thn</small>`;
    getEl('mcLblTotalBudget').textContent = `Total Budget Sewa (${years} Thn)`;
    getEl('mcOutLphsTotal').textContent = formatRp(lphsBudgetTotal);
    getEl('mcOutMaxKmDay').innerHTML = `${maxKmDayLphs.toFixed(1)} <small>km/hr</small>`;
    getEl('mcLblMaxKmContract').textContent = `🔒 Kunci Total KM (${years} Thn)`;
    getEl('mcOutMaxKmContract').innerHTML = `${formatNumber(Math.round(maxKmContractLphs))} <small>km</small>`;

    const tireLockKm = lphsTireQuota > 0 ? (lphsTireQuota / (tireMode === 'per_set' ? tireQty : 1)) * tireLife : 0;
    const tireLockDay = tireLockKm / years / 365;
    getEl('mcLockBanner').innerHTML = `🔒 <strong>KUNCI KUOTA KM AGAR MENYENTUH BUDGET ${lphsPct}% OTR (${formatRp(lphsBudgetTotal)} / ${years} Thn):</strong> Unit hanya boleh jalan <strong>${maxKmDayLphs.toFixed(1)} km/hari</strong> (${formatNumber(Math.round(maxKmYearLphs))} km/thn → Total <strong>${formatNumber(Math.round(maxKmContractLphs))} km</strong> selama ${years} thn, pada CPK ${formatRp(cpkAgainstLphs)}/km). <br><small style="color:#cbd5e1;">Batas jatah ${lphsTireQuota} ban (@ ${formatNumber(tireLife)} km/ganti) = maks. ${formatNumber(Math.round(tireLockKm))} km / ${years} thn (≈ ${Math.floor(tireLockDay)} km/hr).</small>`;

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

      levels.forEach(lv => {
        const svcObj = calcServiceCost(kmYear, cpkBase, lv.mult, minSvcRule);
        const svcYear = svcObj.svcYear;
        const totYear = svcYear + tire.costYear;
        const pctOtr = (totYear / otr) * 100;
        const banKontrak = tire.pcsYear * years;
        if (lv.name === 'Normal') normalResult = { svcYear, svcCount: svcObj.svcCount, totYear, pctOtr };

        tbodyHtml += `
          <tr>
            <td><strong>${lv.name}</strong> <small style="color:var(--text-dim);">(×${lv.mult.toFixed(1)} • ${svcObj.svcCount.toFixed(1)}×/thn)</small></td>
            <td class="num">${formatRp(svcYear)}</td>
            <td class="num">${formatRp(tire.costYear)}</td>
            <td class="num"><strong>${formatRp(totYear)}</strong></td>
            <td class="num">${pctOtr.toFixed(2)}%</td>
            <td class="num">${banKontrak.toFixed(2)} pcs</td>
          </tr>
        `;
      });

      // Realistic field habit reference matrix: Locked LPHS row first, then 4 usage tiers
      const lockedTire = calcTireCost(maxKmYearLphs, tirePrice, tireMode, tireQty, tireLife);
      const lockedBanKontrak = lockedTire.pcsYear * years;
      const lockedFullSwaps = Math.floor(maxKmContractLphs / tireLife);
      const lockedBanPenuh = lockedFullSwaps * (tireMode === 'per_set' ? tireQty : 1);

      const habitRefs = [
        { label: 'Normal (Kota/Ringan)', kmDay: 55,  mult: 1.0 },
        { label: 'Medium (100 km/hr)',   kmDay: 100, mult: 1.2 },
        { label: 'High (Antar Kota/Site)', kmDay: 150, mult: 1.5 },
        { label: 'Very High (Tol/Tambang)', kmDay: 220, mult: 2.0 }
      ];
      let habitRowsHtml = `
        <tr style="background:rgba(16,185,129,0.12);">
          <td><strong>🔒 KUNCI ${lphsPct}% OTR (Pas Kuota)</strong></td>
          <td class="num"><strong>${maxKmDayLphs.toFixed(1)} km/hr</strong></td>
          <td class="num"><strong>${formatNumber(Math.round(maxKmContractLphs))} km</strong></td>
          <td class="num"><strong>${formatRp(lphsBudgetYear)}</strong>/thn</td>
          <td class="num">${lphsPct.toFixed(2)}%</td>
          <td class="num"><strong>${lockedBanKontrak.toFixed(1)} pcs</strong><br><small style="color:var(--text-dim);">(${lockedFullSwaps}× ganti = ${lockedBanPenuh} ban)</small></td>
          <td><span class="badge badge-green">Batas Kunci Kontrak</span></td>
        </tr>
      `;
      const waRefLines = [
        `- 🔒 KUNCI ${lphsPct}% OTR: Maks ${maxKmDayLphs.toFixed(1)} km/hr (${formatNumber(Math.round(maxKmContractLphs))} km/${years}thn) → Budget PAS ${formatRp(lphsBudgetYear)}/thn`
      ];

      habitRefs.forEach(hr => {
        const kmYrRef = hr.kmDay * 365;
        const kmTotalRef = kmYrRef * years;
        const svcObj = calcServiceCost(kmYrRef, cpkBase, hr.mult, minSvcRule);
        const svcRef = svcObj.svcYear;
        const tireRef = calcTireCost(kmYrRef, tirePrice, tireMode, tireQty, tireLife);
        const banKontrakPcs = tireRef.pcsYear * years;
        const fullSwapsRef = Math.floor(kmTotalRef / tireLife);
        const banPenuhRef = fullSwapsRef * (tireMode === 'per_set' ? tireQty : 1);
        const compareCost = lphsScope === 'service_only' ? svcRef : (svcRef + tireRef.costYear);
        const pctCompare = (compareCost / otr) * 100;
        const gapBanRef = banKontrakPcs - lphsTireQuota;

        let badge = '';
        if (pctCompare > 1.2 || gapBanRef > 0.5) {
          const notes = [];
          if (pctCompare > 1.0) notes.push(`Svc &gt;1% LPHS`);
          if (gapBanRef > 0.5) notes.push(`Kurang ${gapBanRef.toFixed(1)} pcs ban`);
          badge = `<span class="badge ${pctCompare > 1.2 || gapBanRef >= 4 ? 'badge-red' : 'badge-yellow'}">${notes.join(' • ')}</span>`;
        } else {
          badge = '<span class="badge badge-green">Masuk LPHS &amp; Jatah Ban</span>';
        }

        habitRowsHtml += `
          <tr>
            <td><strong>${hr.label}</strong></td>
            <td class="num">${hr.kmDay} km/hr</td>
            <td class="num">${formatNumber(kmTotalRef)} km</td>
            <td class="num"><strong>${formatRp(compareCost)}</strong>/thn</td>
            <td class="num">${pctCompare.toFixed(2)}%</td>
            <td class="num"><strong>${banKontrakPcs.toFixed(1)} pcs</strong><br><small style="color:var(--text-dim);">(${fullSwapsRef}× ganti = ${banPenuhRef} ban)</small></td>
            <td>${badge}</td>
          </tr>
        `;
        waRefLines.push(`- ${hr.label}: ${formatNumber(kmTotalRef)} km/${years}thn → Svc ${formatRp(svcRef)}/thn (${pctCompare.toFixed(2)}%) • Ban butuh ${banKontrakPcs.toFixed(1)} pcs (${fullSwapsRef}× ganti = ${banPenuhRef} ban) vs jatah ${lphsTireQuota} ban`);
      });

      const totalKmContract = kmYear * years;
      const totalTirePcsContract = tire.pcsYear * years;
      const fullTireSwaps = Math.floor(totalKmContract / tireLife);
      const fullTirePcs = fullTireSwaps * (tireMode === 'per_set' ? tireQty : 1);
      const tireCostContract = totalTirePcsContract * tirePrice;
      const gapTirePcs = totalTirePcsContract - lphsTireQuota;
      const normalCompareCost = lphsScope === 'service_only' ? normalResult.svcYear : normalResult.totYear;
      const normalComparePct = (normalCompareCost / otr) * 100;

      getEl('mcKmBadge').textContent = `${formatNumber(kmYear)} km/thn • Svc ${normalResult.svcCount.toFixed(1)}×/thn`;
      getEl('mcKmInputTag').textContent = `${formatNumber(kmYear)} km/thn • ${Math.round(kmDay)} km/hr`;
      getEl('mcRefDurTag').textContent = `${years} Tahun`;
      getEl('mcRefTireTag').textContent = formatNumber(tireLife);
      getEl('mcOutSvc').textContent = formatRp(normalResult.svcYear);
      getEl('mcOutTireLbl').textContent = `Kebutuhan Ban (${years} Thn)`;
      getEl('mcOutTire').innerHTML = `${totalTirePcsContract.toFixed(1)} pcs <small>(${fullTireSwaps}× ganti=${fullTirePcs}) • ${formatRp(tireCostContract)}</small>`;
      getEl('mcOutKmKontrakLbl').textContent = `Total KM Kontrak (${years} Thn)`;
      getEl('mcOutKmKontrak').innerHTML = `${formatNumber(totalKmContract)} <small>km</small>`;
      getEl('mcOutTireGap').innerHTML = gapTirePcs > 0
        ? `<span style="color:var(--kalla-red);">Kurang ${gapTirePcs.toFixed(1)} pcs</span>`
        : `<span style="color:var(--kalla-emerald-bright);">Cukup (${Math.abs(gapTirePcs).toFixed(1)} sisa)</span>`;
      getEl('mcOutKmDay').innerHTML = `${Math.round(kmDay)} <small>km/hr</small>`;
      getEl('mcOutPctOtr').textContent = `${normalComparePct.toFixed(2)}%`;
      getEl('mcNewTbody').innerHTML = tbodyHtml;
      getEl('mcHabitRefTbody').innerHTML = habitRowsHtml;

      const box = getEl('mcStatusCallout');
      const scopeLabel = lphsScope === 'service_only' ? 'Service saja (Ban terpisah)' : 'Service + Ban gabungan';
      const maxKmText = `${Math.floor(maxKmDayLphs)} km/hari (${formatNumber(Math.round(maxKmYearLphs))} km/thn)`;
      if (normalComparePct <= 1 && gapTirePcs <= 0) {
        box.className = 'callout ok';
        box.textContent = `[${scopeLabel}] Masuk LPHS 1% OTR (${formatRp(lphsBudgetYear)}/thn) & jatah ${lphsTireQuota} ban masih mencukupi untuk ${formatNumber(totalKmContract)} km (${years} thn). Batas komitmen 1% OTR: ≤ ${maxKmText}.`;
      } else {
        box.className = gapTirePcs > 0 || normalComparePct > 1.2 ? 'callout danger' : 'callout warn';
        const banMsg = gapTirePcs > 0
          ? `Jatah LPHS ${lphsTireQuota} ban KURANG ${gapTirePcs.toFixed(1)} pcs (${fullTireSwaps}× ganti penuh = ${fullTirePcs} ban di ${formatNumber(totalKmContract)} km, defisit ≈ ${formatRp(gapTirePcs * tirePrice)}).`
          : `Jatah ${lphsTireQuota} ban cukup.`;
        const svcMsg = normalComparePct > 1
          ? `Service ${normalComparePct.toFixed(2)}% OTR (> 1% LPHS; batas 1% OTR = ≤ ${maxKmText}).`
          : `Service ${normalComparePct.toFixed(2)}% OTR (Masuk LPHS 1%).`;
        box.textContent = `[${scopeLabel}] ${svcMsg} ${banMsg}`;
      }

      const cpkEffNormal = kmYear > 0 ? normalResult.totYear / kmYear : 0;
      getEl('mcWaText').value = [
        `🧮 *KUNCI KUOTA KM LPHS (${lphsPct}% OTR) & KEBUTUHAN BAN (${years} TAHUN)*`,
        `Merek/Tipe     : ${unitName} (${cat.label})`,
        `OTR            : ${formatRp(otr)}`,
        `Budget ${lphsPct}% OTR : ${formatRp(lphsBudgetYear)}/thn (${formatRp(lphsBudgetTotal)} total ${years} thn)`,
        `🔒 *KUNCI KM KONTRAK:* Wajib / Maks. *${maxKmDayLphs.toFixed(1)} km/hari* (${formatNumber(Math.round(maxKmYearLphs))} km/thn → Total *${formatNumber(Math.round(maxKmContractLphs))} km* / ${years} thn)`,
        ``,
        `📍 *Simulasi Habit Input (${Math.round(kmDay)} km/hari):*`,
        `- Jarak / Thn      : ${formatNumber(kmYear)} km/thn`,
        `- Total KM (${years} Thn) : *${formatNumber(totalKmContract)} km*`,
        `- Service (${normalResult.svcCount.toFixed(1)}×/thn): ${formatRp(normalResult.svcYear)}/thn (${(normalResult.svcYear / otr * 100).toFixed(2)}% OTR)`,
        `- Ban (tiap ${formatNumber(tireLife)} km): *${(totalKmContract / tireLife).toFixed(2)} set = ${totalTirePcsContract.toFixed(1)} pcs* (${fullTireSwaps}× ganti penuh = ${fullTirePcs} ban)`,
        `- Vs Jatah LPHS (${lphsTireQuota} ban): ${gapTirePcs > 0 ? `*KURANG ${gapTirePcs.toFixed(1)} pcs* (≈ ${formatRp(gapTirePcs * tirePrice)})` : 'Cukup'}`,
        ``,
        `📊 *Referensi Kuota Kunci vs Habit Lapangan (${years} Thn):*`,
        ...waRefLines,
        ``,
        `📌 *KOMITMEN LPHS:* Budget ${lphsPct}% OTR (${formatRp(lphsBudgetTotal)}/${years} thn) hanya cukup untuk total jalan *${formatNumber(Math.round(maxKmContractLphs))} km* (${maxKmDayLphs.toFixed(1)} km/hari). Jika user jalan ${Math.round(kmDay)} km/hari (${formatNumber(totalKmContract)} km/${years} thn), jatah ban wajib *${Math.ceil(totalTirePcsContract)} pcs* dan budget/tarif wajib menyesuaikan.`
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
        getEl('mcWaText').value = 'Isi ODO & umur unit untuk menghitung habit & perbandingan dengan LPHS 1% OTR.';
        latestSnapshot = null;
        return;
      }

      const kmYear = odo / age;
      const kmDay = kmYear / 365;
      const lvl = getLevelInfo(kmDay);
      const svcObj = calcServiceCost(kmYear, cpkBase, lvl.mult, minSvcRule);
      const svcYear = svcObj.svcYear;
      const tire = calcTireCost(kmYear, tirePrice, tireMode, tireQty, tireLife);
      const totYear = svcYear + tire.costYear;
      const cpkEff = kmYear > 0 ? totYear / kmYear : 0;
      const compareCost = lphsScope === 'service_only' ? svcYear : totYear;
      const pctCompare = (compareCost / otr) * 100;
      const diffLphs = compareCost - lphsBudgetYear;
      const scopeLabel = lphsScope === 'service_only' ? 'Service saja (Ban terpisah)' : 'Service + Ban gabungan';

      const totalKmContract = kmYear * years;
      const totalTirePcsContract = tire.pcsYear * years;
      const fullTireSwaps = Math.floor(totalKmContract / tireLife);
      const fullTirePcs = fullTireSwaps * (tireMode === 'per_set' ? tireQty : 1);
      const gapTirePcs = totalTirePcsContract - lphsTireQuota;

      getEl('mcKmBadge').textContent = `${formatNumber(kmYear)} km/thn (${lvl.name} • Svc ${svcObj.svcCount.toFixed(1)}×/thn)`;
      getEl('mcOutSvc').textContent = formatRp(svcYear);
      getEl('mcOutTireLbl').textContent = `Kebutuhan Ban (${years} Thn)`;
      getEl('mcOutTire').innerHTML = `${totalTirePcsContract.toFixed(1)} pcs <small>(${fullTireSwaps}× ganti=${fullTirePcs}) • ${formatRp(totalTirePcsContract * tirePrice)}</small>`;
      getEl('mcOutKmKontrakLbl').textContent = `Total KM Kontrak (${years} Thn)`;
      getEl('mcOutKmKontrak').innerHTML = `${formatNumber(totalKmContract)} <small>km</small>`;
      getEl('mcOutTireGap').innerHTML = gapTirePcs > 0
        ? `<span style="color:var(--kalla-red);">Kurang ${gapTirePcs.toFixed(1)} pcs</span>`
        : `<span style="color:var(--kalla-emerald-bright);">Cukup</span>`;
      getEl('mcOutKmDay').innerHTML = `${Math.round(kmDay)} <small>km/hr</small>`;
      getEl('mcOutPctOtr').textContent = `${pctCompare.toFixed(2)}%`;

      getEl('mcUsedTbody').innerHTML = `
        <tr><td>Level Habit Pemakaian</td><td class="num"><strong>${lvl.name}</strong> (${Math.round(kmDay)} km/hr &bull; ×${lvl.mult.toFixed(1)})</td></tr>
        <tr><td>Plafon LPHS (1% OTR) [${scopeLabel}]</td><td class="num">${formatRp(lphsBudgetYear)} / thn (Maks &le; ${Math.floor(maxKmDayLphs)} km/hr)</td></tr>
        <tr><td>Service Rekomendasi (${svcObj.svcCount.toFixed(1)}× / thn)</td><td class="num">${formatRp(svcYear)}</td></tr>
        <tr><td>Kebutuhan Ban Kontrak (${years} thn @ ${formatNumber(tireLife)} km)</td><td class="num">${totalTirePcsContract.toFixed(1)} pcs (${fullTireSwaps}× ganti = ${fullTirePcs} ban) vs Jatah ${lphsTireQuota}</td></tr>
        <tr><td><strong>Total Maint + Ban / Tahun</strong></td><td class="num"><strong>${formatRp(totYear)}</strong></td></tr>
        <tr><td>Selisih vs Plafon LPHS 1% OTR</td><td class="num" style="color:${diffLphs > 0 ? 'var(--kalla-red)' : 'var(--kalla-emerald-bright)'};">${diffLphs > 0 ? '+' : ''}${formatRp(diffLphs)}</td></tr>
        <tr><td>% OTR (${lphsScope === 'service_only' ? 'Service saja' : 'Service+Ban'})</td><td class="num">${pctCompare.toFixed(2)}%</td></tr>
      `;

      const box = getEl('mcStatusCallout');
      if (pctCompare <= 1) {
        box.className = 'callout ok';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR/thn. Masih masuk plafon LPHS 1% OTR.`;
      } else if (pctCompare <= 1.2) {
        box.className = 'callout warn';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR/thn. Melebihi batas LPHS 1% (≤ ${Math.floor(maxKmDayLphs)} km/hr); perlu penyesuaian tarif.`;
      } else {
        box.className = 'callout danger';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR/thn (+${formatRp(diffLphs)} di atas LPHS 1%). Wajib tambah budget / adjust harga sewa atau batasi KM ≤ ${Math.floor(maxKmDayLphs)} km/hr!`;
      }

      getEl('mcWaText').value = [
        `🧮 *ANALISA LPHS USED CAR & HABIT KM (Per 1 Unit)*`,
        `Merek/Tipe     : ${unitName}`,
        `OTR            : ${formatRp(otr)} | Plafon LPHS 1%: ${formatRp(lphsBudgetYear)}/thn [${scopeLabel}]`,
        `ODO Aktual     : ${formatNumber(odo)} km (Umur ${age} thn)`,
        `Habit Aktual   : ${formatNumber(kmYear)} km/thn (${Math.round(kmDay)} km/hr • Level ${lvl.name})`,
        ``,
        `Kebutuhan Budget/Tahun : ${formatRp(totYear)} (Service ${formatRp(svcYear)} + Ban ${formatRp(tire.costYear)})`,
        `- CPK Efektif : ${formatRp(cpkEff)}/km | % OTR terukur: ${pctCompare.toFixed(2)}%`,
        `- Batas LPHS 1% OTR hanya cukup sampai *${Math.floor(maxKmDayLphs)} km/hari*`,
        ``,
        `📌 *Catatan:* ${box.textContent}`
      ].join('\n');

      latestSnapshot = {
        unitName,
        category: `${cat.label} (Used)`,
        otr,
        kmYear,
        maintYear: totYear,
        cpk: cpkEff,
        pctOtr: pctCompare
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
      'mcUnitName', 'mcOtr', 'mcLphsPct', 'mcDuration', 'mcLphsTireQuota', 'mcCpkCustom',
      'mcTirePrice', 'mcTireMode', 'mcTireQty', 'mcTireLife',
      'mcLphsScope', 'mcMinSvcRule', 'mcKmYearNew',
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

