/* js/mod-maintenance.js - Maintenance & Rental Cost Calculator (Per 1 Unit / Per Merek) + Habit Benchmark */
window.KallaModMaintenance = (() => {
  const { formatRp, formatNumber, num, esc, copyText, printDocument, toast } = window.KallaUtils;

  const CATEGORY_MAP = {
    lcgc:          { label: 'LCGC / Hatchback (Ayla, Agya, Brio)',          cpkNormal: 90,  tireDefault: 650000,  defaultTires: 4, note: 'Part kecil, ringan, biaya servis paling rendah.' },
    mpv_kecil:     { label: 'MPV Kecil (Avanza, Xenia, Ertiga)',             cpkNormal: 110, tireDefault: 900000,  defaultTires: 4, note: 'Mobil operasional paling stabil untuk corporate.' },
    mpv_suv:       { label: 'MPV Medium / Hybrid (Innova, Veloz, Zenix)',    cpkNormal: 130, tireDefault: 1200000, defaultTires: 4, note: 'Part lebih mahal, teknologi lebih kompleks.' },
    suv_crossover: { label: 'SUV / Crossover (HRV, Fortuner, Pajero)',       cpkNormal: 150, tireDefault: 1500000, defaultTires: 4, note: 'Biaya service & ban besar, sering di area berat.' },
    pickup:        { label: 'Pickup / Double Cabin (L300, GranMax PU, Hilux)',cpkNormal: 140, tireDefault: 1100000, defaultTires: 4, note: 'Dipakai angkut barang, suspensi & ban cepat habis.' },
    light_truck:   { label: 'Light Truck (Engkel – Dutro/Elf 4 roda)',       cpkNormal: 180, tireDefault: 1800000, defaultTires: 6, note: 'Beban angkut tinggi, maintenance rem & ban besar.' },
    medium_truck:  { label: 'Medium Truck (Fuso FM, FE, FN)',                cpkNormal: 220, tireDefault: 2500000, defaultTires: 6, note: 'Gearbox, brake, dan suspensi berat.' },
    heavy_truck:   { label: 'Heavy Truck / Tronton / Trailer',               cpkNormal: 260, tireDefault: 3500000, defaultTires: 10, note: 'Part raksasa, ban banyak, wear & tear ekstrem.' }
  };

  let mode = 'new'; // 'new' | 'used' | 'habit'
  let mounted = false;
  let lphsPctManualOverride = false;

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
                <div class="card-title">Data Unit &amp; Budget LPHS <span class="tag green">Auto 55 km/hr</span></div>
                <div class="card-sub">Pilih kategori &amp; isi OTR untuk hitung otomatis % LPHS standar dealer (55 km/hr) &amp; simulasi habit user.</div>
              </div>
              <span class="tag">Per Merek</span>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="mcUnitName">Merek / Tipe Unit</label>
                <input id="mcUnitName" type="text" placeholder="Contoh: Hilux 4x4 DC / Innova" />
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
                  <input id="mcOtr" type="number" placeholder="Contoh: 450000000" />
                  <span class="suffix">Rp</span>
                </div>
                <div class="hint" id="mcBudgetPreviewHint">Isi nominal OTR penuh (mis. 450000000).</div>
              </div>
              <div class="field">
                <label for="mcLphsPct">Persentase Budget LPHS</label>
                <div class="input-wrap has-suffix">
                  <input id="mcLphsPct" type="number" placeholder="Auto 55 km/hr" step="0.01" min="0.05" />
                  <span class="suffix">% OTR</span>
                </div>
                <div class="hint" id="mcLphsBasisHint">Terisi otomatis dari standar 55 km/hr (bisa edit manual).</div>
              </div>
            </div>

            <div class="form-section-title">Kontrak &amp; Aturan LPHS</div>

            <div class="form-grid cols-3">
              <div class="field">
                <label for="mcLphsBasis">Basis % LPHS</label>
                <select id="mcLphsBasis">
                  <option value="total_contract" selected>Total Sewa (% kontrak)</option>
                  <option value="per_year">Per Tahun × Durasi</option>
                </select>
              </div>
              <div class="field">
                <label for="mcDuration">Durasi Sewa</label>
                <select id="mcDuration">
                  <option value="1">1 tahun</option>
                  <option value="2">2 tahun</option>
                  <option value="3" selected>3 tahun</option>
                  <option value="4">4 tahun</option>
                  <option value="5">5 tahun</option>
                </select>
              </div>
              <div class="field">
                <label for="mcLphsTireQuota">Jatah Ban LPHS</label>
                <div class="input-wrap has-suffix">
                  <input id="mcLphsTireQuota" type="number" value="4" min="0" />
                  <span class="suffix">pcs</span>
                </div>
              </div>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="mcLphsScope">Acuan Plafon LPHS</label>
                <select id="mcLphsScope">
                  <option value="service_only" selected>Service saja masuk LPHS (Ban terpisah)</option>
                  <option value="all">Service + Ban digabung ke LPHS</option>
                </select>
              </div>
              <div class="field">
                <label for="mcMinSvcRule">Aturan Service Dealer</label>
                <select id="mcMinSvcRule">
                  <option value="min_6mo">Wajib min. 2× / thn (10rb / 6 bln)</option>
                  <option value="pure_km">Murni sesuai KM (tanpa min. 6 bln)</option>
                </select>
              </div>
            </div>

            <div class="form-section-title">Parameter CPK &amp; Ban</div>

            <div class="form-grid">
              <div class="field">
                <label for="mcCpkCustom">CPK Service Normal</label>
                <div class="input-wrap has-suffix">
                  <input id="mcCpkCustom" type="number" placeholder="Auto kategori" />
                  <span class="suffix">Rp/km</span>
                </div>
                <div class="hint">Otomatis dari tabel CPK (bisa edit manual).</div>
              </div>
              <div class="field">
                <label for="mcTirePrice">Harga Ban / 1 pcs (Satuan)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcTirePrice" type="number" placeholder="Auto kategori" />
                  <span class="suffix">Rp/ban</span>
                </div>
                <div class="hint" id="mcTireSetHint">Isi harga 1 ban satuan (bukan 1 set).</div>
              </div>
            </div>

            <div class="form-grid cols-3">
              <div class="field">
                <label for="mcTireMode">Metode Hitung Ban</label>
                <select id="mcTireMode">
                  <option value="per_set">Full Set (Qty × KM ÷ umur)</option>
                  <option value="per_pcs">Standar Awal (1 pcs / umur)</option>
                </select>
              </div>
              <div class="field">
                <label for="mcTireQty">Jumlah Ban</label>
                <div class="input-wrap has-suffix">
                  <input id="mcTireQty" type="number" value="4" min="2" max="22" />
                  <span class="suffix">pcs</span>
                </div>
              </div>
              <div class="field">
                <label for="mcTireLife">Umur Pakai Ban</label>
                <div class="input-wrap has-suffix">
                  <input id="mcTireLife" type="number" value="40000" step="5000" />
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
                  <input id="mcKmYearNew" type="number" placeholder="20000" min="0" />
                  <span class="suffix">km/thn</span>
                </div>
                <div class="hint" id="mcKmYearHint">Default 20.000 km/thn (≈ 55 km/hari).</div>
              </div>
              <div class="field">
                <label for="mcKmDayShortcut">Atau Isi KM / Hari (Maks 800)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcKmDayShortcut" type="number" placeholder="Contoh: 55 atau 150" min="0" max="800" />
                  <span class="suffix">km/hr</span>
                </div>
                <div class="hint">Isi rata-rata km harian (wajar 20–300 km/hr).</div>
              </div>
            </div>
            <div class="callout danger" id="mcKmTypoGuard" style="display:none;margin-top:6px;"></div>
            <div class="btn-row" style="margin-top:8px;">
              <span class="hint" style="margin:0;">Preset cepat:</span>
              <button type="button" class="btn btn-sm" data-km-yr="20000">20rb/thn (55/hr)</button>
              <button type="button" class="btn btn-sm" data-km-yr="36500">36.5rb/thn (100/hr)</button>
              <button type="button" class="btn btn-sm" data-km-yr="60000">60rb/thn (164/hr)</button>
              <button type="button" class="btn btn-sm" data-km-yr="80000">80rb/thn (219/hr)</button>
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

          <div class="card" id="mcCpkRefCard">
            <div class="card-head">
              <div>
                <div class="card-title">Tabel Standar CPK Industri – Nasional <span class="tag">Acuan Resmi</span></div>
                <div class="card-sub">CPK = biaya service per km (oli, jasa, part rutin) sebagai dasar kalkulator. Klik baris untuk memilih kategori unit.</div>
              </div>
            </div>

            <div class="callout" style="margin-top:0;margin-bottom:10px;">
              <strong>Patokan Standar Management &amp; Aturan Dealer (10.000 KM / 6 Bulan):</strong><br/>
              Seluruh unit HO mengacu jadwal Dealer yaitu <strong>tiap 10.000 km atau 6 bulan</strong> (mana lebih dulu → <strong>min. 2&times;/thn tetap service walau KM belum tercapai</strong>). Dari sinilah muncul standar <strong>20.000 km/tahun</strong> (<code>20.000 &divide; 365 = 54,8 &approx; 55 km/hari</code>). Kalkulator ini mensimulasikan biaya jika habit user <strong>di atas standar 55 km/hari</strong> tersebut.<br/>
              <small style="color:var(--text-muted);">Batas Level: Normal &le;56 km/hr (&times;1.0) &bull; Medium 57–120 (&times;1.2) &bull; High 121–180 (&times;1.5) &bull; Very High &gt;180 km/hr (&times;2.0).</small>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kategori Unit</th>
                    <th class="num">Normal</th>
                    <th class="num">Med</th>
                    <th class="num">High</th>
                    <th class="num">V.High</th>
                    <th>Keterangan Singkat</th>
                  </tr>
                </thead>
                <tbody id="mcCpkStdBody">
                  ${Object.entries(CATEGORY_MAP).map(([k, v]) => `
                    <tr data-pick-cat="${k}" style="cursor:pointer;">
                      <td><strong>${esc(v.label)}</strong></td>
                      <td class="num">${v.cpkNormal}</td>
                      <td class="num">${Math.round(v.cpkNormal * 1.2)}</td>
                      <td class="num">${Math.round(v.cpkNormal * 1.5)}</td>
                      <td class="num">${Math.round(v.cpkNormal * 2.0)}</td>
                      <td style="font-size:11px;color:var(--text-muted);">${esc(v.note)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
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
                🔒 <strong>KUNCI STANDAR DEALER (10.000 KM / 6 BLN):</strong> Isi kategori &amp; OTR untuk melihat biaya minimum wajib dealer (55 km/hari) vs plafon LPHS &amp; batas kuota ban selama masa sewa.
              </div>

              <div class="metric-grid cols-4" style="margin-top:0;">
                <div class="metric-box">
                  <div class="metric-lbl" id="mcLblTotalBudget">Plafon LPHS (<span id="mcLblPct1">1</span>% OTR • 3 Thn)</div>
                  <div class="metric-val num" id="mcOutLphsTotal">Rp 0</div>
                </div>
                <div class="metric-box" style="border-color:rgba(245,158,11,0.45);">
                  <div class="metric-lbl" id="mcLblDealerMin">Biaya Min. Dealer (10rb/6bln)</div>
                  <div class="metric-val num" id="mcOutLphsBudget">Rp 0 <small>/kontrak</small></div>
                </div>
                <div class="metric-box" style="border-color:rgba(16,185,129,0.5);">
                  <div class="metric-lbl">🔒 Kunci KM / Hari (Dealer)</div>
                  <div class="metric-val num" id="mcOutMaxKmDay" style="color:var(--kalla-emerald-bright);">0 <small>km/hr</small></div>
                </div>
                <div class="metric-box" style="border-color:rgba(16,185,129,0.5);">
                  <div class="metric-lbl" id="mcLblMaxKmContract">🔒 Kunci Total KM (3 Thn)</div>
                  <div class="metric-val num" id="mcOutMaxKmContract" style="color:var(--kalla-emerald-bright);">0 <small>km</small></div>
                </div>
              </div>

              <div class="metric-grid cols-4">
                <div class="metric-box">
                  <div class="metric-lbl" id="mcOutSvcLbl">Simulasi Input: Service (3 Thn)</div>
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
                  <div class="metric-lbl" id="mcOutPctOtrLbl">% OTR Simulasi Input (vs Min. Dealer &amp; LPHS)</div>
                  <div class="metric-val num" id="mcOutPctOtr">0.00%</div>
                </div>
              </div>

              <div class="callout" id="mcRisk1PctBanner" style="margin-top:8px;border-left-color:var(--kalla-amber);background:rgba(245,158,11,0.08);">
                📌 <strong>LOCK PEMBANDING 1% OTR (Risiko Budget 1%):</strong> Akan menampilkan kuota teori 1% OTR vs risiko over di depan jika budget tetap ditetapkan 1%.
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
                      <th class="num" id="mcThSvcTotal">Total Svc Kontrak</th>
                      <th class="num">Ban Kontrak</th>
                      <th class="num" id="mcThPctSewa">% OTR (Selama Sewa)</th>
                    </tr>
                  </thead>
                  <tbody id="mcNewTbody"></tbody>
                </table>
              </div>

              <div class="card-title" style="font-size:12.5px;margin:4px 0 6px;">Referensi Habit KM Harian vs Standar Minimal Dealer (55 km/hr) &amp; Plafon LPHS (<span id="mcRefDurTag">3 Tahun</span> • Ban tiap <span id="mcRefTireTag">40.000</span> km)</div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Skenario Habit</th>
                      <th class="num">KM / Hari</th>
                      <th class="num">Total KM Kontrak</th>
                      <th class="num" id="mcThRefCost">Total Biaya Kontrak</th>
                      <th class="num">% OTR (Selama Sewa)</th>
                      <th class="num">Kebutuhan Ban Kontrak</th>
                      <th>Status Standar Dealer &amp; LPHS</th>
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
                <button type="button" class="btn btn-sm btn-primary" id="mcSaveBenchBtn">+ Tambah ke Paket Tender PDF</button>
                <button type="button" class="btn btn-sm btn-gold" id="mcPrintBtn">Download PDF Unit Ini</button>
              </div>
            </div>
            <textarea id="mcWaText" class="wa-box" readonly></textarea>
            <div class="btn-row" style="margin-top:8px;">
              <button type="button" class="btn btn-primary" id="mcCopyWaBtn">Copy Brief Unit &amp; Kuota</button>
              <button type="button" class="btn btn-gold" id="mcCopyMgmtBtn">Copy Panduan BD &amp; Marketing</button>
            </div>
          </div>

          <div class="card" id="mcMgmtCard" style="border-color:rgba(16,185,129,0.38);">
            <div class="card-head">
              <div>
                <div class="card-title">Panduan Hitung Mandiri BD &amp; Marketing <span class="tag green">Self-Service LPHS</span></div>
                <div class="card-sub">Acuan standar agar tim BD &amp; Marketing dapat menghitung sendiri kebutuhan budget maintenance &amp; ban sesuai habit user tanpa harus menunggu manual.</div>
              </div>
            </div>
            <div class="callout" style="margin-top:0;">
              <strong>1. Pola Biaya Periodik (10.000 KM / 6 Bln &amp; Ban 40.000 KM):</strong><br/>
              Perhitungan maintenance mengikuti frekuensi periodik jarak tempuh &amp; keausan ban (bukan pengeluaran rata bulanan), sehingga total biaya sewa berbanding lurus dengan KM harian user.
            </div>
            <div class="callout ok" style="margin-top:8px;">
              <strong>2. Langkah Cek Habit User Sebelum Finalisasi Harga:</strong><br/>
              Patokan kontrak minimal adalah <strong>Standar Dealer (maks. 10.000 km / 6 bulan &approx; 55 km/hari)</strong> dengan biaya minimum tetap (min. 2&times;/thn service). Jika estimasi jarak tempuh user melebihi 55 km/hari, tim BD/Marketing cukup memilih level pemakaian (Medium / High / Very High) di tabel atas untuk menyesuaikan budget service &amp; ban.
            </div>
            <div class="callout warn" id="mcMgmtDynamicBox" style="margin-top:8px;">
              <strong>3. Simulasi Cek Cepat BD &harr; User:</strong><br/>
              Pilih kategori &amp; isi OTR untuk membuat kalimat cek cepat siap pakai dengan user.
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

      <!-- MULTI-UNIT TENDER PACKAGE (1 PDF EXPORT) -->
      <div class="card" style="margin-top:12px;">
        <div class="card-head">
          <div>
            <div class="card-title">Daftar Unit Paket Tender / LPHS (Multi-Unit &rarr; 1 PDF Profesional) <span class="tag green">Cabang Surabaya</span></div>
            <div class="card-sub">Tambahkan beberapa tipe unit (mis. Hilux + Avanza + Innova + Fuso) lalu klik <strong>Download 1 PDF Paket Tender</strong> untuk dikirim ke Marketing / Management.</div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-sm btn-gold" id="mcExportTenderPdfBtn">Download 1 PDF Paket Tender</button>
            <button type="button" class="btn btn-sm btn-danger" id="mcClearBenchBtn">Hapus Semua Daftar</button>
          </div>
        </div>

        <div class="form-grid" style="margin-bottom:10px;">
          <div class="field">
            <label for="mcTenderTitle">Nama Customer / Paket Tender (Untuk Header PDF)</label>
            <input id="mcTenderTitle" type="text" placeholder="Contoh: Penawaran Pengadaan Armada PT ... – Periode 2027" />
          </div>
          <div class="field">
            <label for="mcTeamSign">Tim Penanggung Jawab &amp; Cabang (Untuk Footer PDF)</label>
            <input id="mcTeamSign" type="text" value="Team Maintenance Support – Cabang Surabaya" />
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Merek / Tipe Unit</th>
                <th class="num">OTR</th>
                <th class="num">Sewa</th>
                <th>Kunci Standar Dealer</th>
                <th>Habit Input</th>
                <th class="num">Service Kontrak</th>
                <th class="num">Ban Kontrak</th>
                <th class="num">% OTR</th>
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
    const lphsBasis = getEl('mcLphsBasis').value;
    const years = Math.max(1, num(getEl('mcDuration').value) || 3);
    const lphsTireQuota = Math.max(0, num(getEl('mcLphsTireQuota').value));

    const cat = CATEGORY_MAP[catKey];
    document.querySelectorAll('#mcCpkStdBody tr[data-pick-cat]').forEach(tr => {
      tr.classList.toggle('selected', tr.getAttribute('data-pick-cat') === catKey);
    });
    if (!cat || otr <= 0) {
      if (!lphsPctManualOverride) {
        getEl('mcLphsPct').value = '';
      }
      const rawPct = num(getEl('mcLphsPct').value);
      const dispTotalPct = rawPct > 0 ? (lphsBasis === 'per_year' ? rawPct * years : rawPct) : 0;
      getEl('mcUnitCaption').textContent = 'Pilih kategori unit dan isi harga OTR terlebih dahulu.';
      getEl('mcLphsBasisHint').textContent = rawPct > 0
        ? `Manual ${rawPct}% (${dispTotalPct.toFixed(2)}% total) • menunggu OTR & kategori.`
        : 'Terisi otomatis dari standar 55 km/hr (bisa edit manual).';
      getEl('mcBudgetPreviewHint').innerHTML = otr > 0
        ? `OTR = <strong>${formatRp(otr)}</strong>${otr < 50000000 ? ' <span style="color:var(--kalla-amber);">(cek nol?)</span>' : ''}`
        : 'Isi nominal OTR penuh (mis. 450000000).';
      getEl('mcKmBadge').textContent = 'KM/thn: -';
      const lockBannerEl = getEl('mcLockBanner');
      lockBannerEl.className = 'callout ok';
      lockBannerEl.innerHTML = '🔒 <strong>KUNCI STANDAR DEALER (10.000 KM / 6 BLN):</strong> Pilih kategori &amp; isi OTR untuk melihat biaya minimum wajib dealer (55 km/hari) vs plafon LPHS.';
      getEl('mcRisk1PctBanner').innerHTML = '📌 <strong>LOCK PEMBANDING 1% OTR (Risiko Budget 1%):</strong> Pilih kategori &amp; isi OTR untuk melihat kuota teori 1% OTR dan potensi selisih over di depan.';
      getEl('mcLblTotalBudget').innerHTML = `Plafon LPHS (<span id="mcLblPct1">${dispTotalPct.toFixed(2)}</span>% OTR • ${years} Thn)`;
      getEl('mcOutLphsTotal').textContent = 'Rp 0';
      getEl('mcLblDealerMin').textContent = 'Biaya Min. Dealer (10rb/6bln)';
      getEl('mcOutLphsBudget').innerHTML = 'Rp 0 <small>/kontrak</small>';
      getEl('mcOutMaxKmDay').innerHTML = '0 <small>km/hr</small>';
      getEl('mcLblMaxKmContract').textContent = `🔒 Kunci Total KM (${years} Thn)`;
      getEl('mcOutMaxKmContract').innerHTML = '0 <small>km</small>';
      getEl('mcOutSvcLbl').textContent = `Simulasi Input: Service (${years} Thn)`;
      getEl('mcOutSvc').textContent = 'Rp 0';
      getEl('mcOutTireLbl').textContent = `Kebutuhan Ban (${years} Thn)`;
      getEl('mcOutTire').textContent = '0 pcs • Rp 0';
      getEl('mcOutKmKontrakLbl').textContent = `Simulasi KM (${years} Thn)`;
      getEl('mcOutKmKontrak').innerHTML = '0 <small>km</small>';
      getEl('mcOutTireGap').innerHTML = '0 <small>pcs</small>';
      getEl('mcOutKmDay').innerHTML = '0 <small>km/hr</small>';
      getEl('mcOutPctOtrLbl').textContent = `% OTR Selama ${years} Thn`;
      getEl('mcOutPctOtr').textContent = '0.00%';
      getEl('mcNewTbody').innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-dim);">Belum ada perhitungan.</td></tr>';
      getEl('mcHabitRefTbody').innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-dim);">Belum ada referensi habit.</td></tr>';
      getEl('mcUsedTbody').innerHTML = '<tr><td colspan="2" style="text-align:center;color:var(--text-dim);">Belum ada perhitungan.</td></tr>';
      getEl('mcWaText').value = 'Pilih kategori & isi OTR unit untuk melihat kunci standar dealer (10rb km/6bln) vs plafon LPHS & kebutuhan ban aktual.';
      getEl('mcMgmtDynamicBox').innerHTML = '<strong>3. Simulasi Cek Cepat BD &harr; User:</strong><br/>Pilih kategori &amp; isi OTR untuk membuat kalimat cek cepat siap pakai dengan user.';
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

    // Kunci Standar Minimal Dealer: maks. 10.000 km / 6 bulan = 20.000 km/thn (~55 km/hari), min. 2x/thn service
    const dealerMaxKmDay = 55;
    const dealerMaxKmYear = 20000;
    const dealerMaxKmContract = dealerMaxKmYear * years;
    const dealerSvcObj = calcServiceCost(dealerMaxKmYear, cpkBase, 1.0, minSvcRule);
    const dealerTireObj = calcTireCost(dealerMaxKmYear, tirePrice, tireMode, tireQty, tireLife);
    const dealerMinCostYear = lphsScope === 'service_only' ? dealerSvcObj.svcYear : (dealerSvcObj.svcYear + dealerTireObj.costYear);
    const dealerMinCostContract = dealerMinCostYear * years;
    const dealerMinPctOtr = otr > 0 ? (dealerMinCostContract / otr) * 100 : 0;
    const dealerMinPctYear = otr > 0 ? (dealerMinCostYear / otr) * 100 : 0;
    const dealerBanContract = dealerTireObj.pcsYear * years;
    const dealerFullSwaps = Math.floor(dealerMaxKmContract / tireLife);
    const dealerFullBan = dealerFullSwaps * (tireMode === 'per_set' ? tireQty : 1);

    // Auto-fill Persentase Budget LPHS from 55 km/hr standard unless manually overridden by user
    const recommendedLphsPct = lphsBasis === 'per_year' ? dealerMinPctYear : dealerMinPctOtr;
    if (!lphsPctManualOverride) {
      getEl('mcLphsPct').value = recommendedLphsPct.toFixed(2);
    }
    const lphsPct = Math.max(0.01, num(getEl('mcLphsPct').value) || recommendedLphsPct);
    const targetPctTotal = lphsBasis === 'per_year' ? lphsPct * years : lphsPct;

    getEl('mcTireSetHint').textContent = `Satuan ${formatRp(tirePrice)} → 1 set (${tireQty} ban) = ${formatRp(tirePrice * tireQty)}`;
    if (!lphsPctManualOverride) {
      getEl('mcLphsBasisHint').innerHTML = `<span style="color:var(--kalla-emerald-bright);">Auto 55 km/hr</span> (${targetPctTotal.toFixed(2)}%/${years} thn) &bull; bisa edit manual`;
    } else {
      getEl('mcLphsBasisHint').innerHTML = `Manual (${targetPctTotal.toFixed(2)}%/${years} thn) &bull; <button type="button" class="link-btn" id="mcResetLphsPctBtn">Reset Auto (${recommendedLphsPct.toFixed(2)}%)</button>`;
    }

    const tireCostPerKm = (tireMode === 'per_set' ? tireQty : 1) * (tirePrice / tireLife);
    const lphsBudgetTotal = otr * (targetPctTotal / 100);
    const lphsBudgetYear = lphsBudgetTotal / years;
    const cpkAgainstLphs = lphsScope === 'service_only' ? cpkBase : (cpkBase + tireCostPerKm);
    const maxKmContractLphs = cpkAgainstLphs > 0 ? lphsBudgetTotal / cpkAgainstLphs : 0;
    const maxKmYearLphs = maxKmContractLphs / years;
    const maxKmDayLphs = maxKmContractLphs / (years * 365);

    const rawDealerGap = dealerMinCostContract - lphsBudgetTotal;
    const isGapNegligible = !lphsPctManualOverride || Math.abs(rawDealerGap) <= otr * 0.0002;
    const dealerVsLphsGap = isGapNegligible ? 0 : rawDealerGap;

    // Lock Pembanding Tetap 1% OTR (agar risiko over jika memilih budget 1% terlihat di depan tanpa debat)
    const onePctBudgetTotal = otr * 0.01;
    const onePctBudgetYear = onePctBudgetTotal / years;
    const onePctMaxKmContract = cpkAgainstLphs > 0 ? onePctBudgetTotal / cpkAgainstLphs : 0;
    const onePctMaxKmYear = onePctMaxKmContract / years;
    const onePctMaxKmDay = onePctMaxKmContract / (years * 365);
    const onePctTireObj = calcTireCost(onePctMaxKmYear, tirePrice, tireMode, tireQty, tireLife);
    const onePctBanContract = onePctTireObj.pcsYear * years;
    const onePctFullSwaps = Math.floor(onePctMaxKmContract / tireLife);
    const onePctFullBan = onePctFullSwaps * (tireMode === 'per_set' ? tireQty : 1);
    const dealerOverOnePct = dealerMinCostContract - onePctBudgetTotal;

    getEl('mcBudgetPreviewHint').innerHTML = `OTR = <strong>${formatRp(otr)}</strong>${otr < 50000000 ? ' <span style="color:var(--kalla-amber);">(cek nol?)</span>' : ''}`;
    getEl('mcUnitCaption').textContent = `${unitName} (${cat.label}) • OTR: ${formatRp(otr)} • Budget LPHS ${targetPctTotal.toFixed(2)}%: ${formatRp(lphsBudgetTotal)} | Min. Dealer (55 km/hr): ${formatRp(dealerMinCostContract)} (${dealerMinPctOtr.toFixed(2)}% OTR)`;
    getEl('mcLblTotalBudget').innerHTML = `Plafon LPHS (<span id="mcLblPct1">${targetPctTotal.toFixed(2)}</span>% OTR • ${years} Thn)`;
    getEl('mcOutLphsTotal').innerHTML = `${formatRp(lphsBudgetTotal)} <small>(${formatRp(lphsBudgetYear)}/thn)</small>`;
    getEl('mcLblDealerMin').textContent = `Biaya Min. Dealer (${dealerMinPctOtr.toFixed(2)}% OTR)`;
    if (dealerVsLphsGap > 0) {
      getEl('mcOutLphsBudget').innerHTML = `${formatRp(dealerMinCostContract)} <small style="color:var(--kalla-red);">Kurang ${formatRp(dealerVsLphsGap)} vs LPHS</small>`;
    } else if (dealerVsLphsGap === 0) {
      getEl('mcOutLphsBudget').innerHTML = `${formatRp(dealerMinCostContract)} <small style="color:var(--kalla-emerald-bright);">Pas Standar Dealer (55 km/hr)</small>`;
    } else {
      getEl('mcOutLphsBudget').innerHTML = `${formatRp(dealerMinCostContract)} <small style="color:var(--kalla-emerald-bright);">Masuk plafon (sisa ${formatRp(Math.abs(dealerVsLphsGap))})</small>`;
    }
    getEl('mcOutMaxKmDay').innerHTML = `&le; ${dealerMaxKmDay} <small>km/hr (10rb/6bln)</small>`;
    getEl('mcLblMaxKmContract').textContent = `🔒 Kunci Total KM (${years} Thn)`;
    getEl('mcOutMaxKmContract').innerHTML = `${formatNumber(dealerMaxKmContract)} <small>km (20rb/thn)</small>`;

    const tireLockKm = lphsTireQuota > 0 ? (lphsTireQuota / (tireMode === 'per_set' ? tireQty : 1)) * tireLife : 0;
    const tireLockDay = tireLockKm / years / 365;
    const lockBannerEl = getEl('mcLockBanner');
    lockBannerEl.className = `callout ${dealerVsLphsGap > 0 ? 'warn' : 'ok'}`;
    const lphsCompareText = dealerVsLphsGap > 0
      ? `<strong style="color:#fca5a5;">Plafon LPHS ${targetPctTotal.toFixed(2)}% KURANG ${formatRp(dealerVsLphsGap)}</strong> untuk menutup jadwal wajib 6 bulanan (secara teori CPK tanpa jadwal 6 bln, plafon ${targetPctTotal.toFixed(2)}% hanya setara ${maxKmDayLphs.toFixed(1)} km/hr = ${formatNumber(Math.round(maxKmContractLphs))} km)`
      : (dealerVsLphsGap === 0
        ? `<strong style="color:#6ee7b7;">Budget LPHS ${targetPctTotal.toFixed(2)}% (${formatRp(lphsBudgetTotal)}) otomatis mengunci di Standar Dealer 55 km/hr</strong>`
        : `<strong style="color:#6ee7b7;">Plafon LPHS ${targetPctTotal.toFixed(2)}% CUKUP</strong> menutup biaya minimal dealer (sisa ${formatRp(Math.abs(dealerVsLphsGap))})`);
    lockBannerEl.innerHTML = `🔒 <strong>KUNCI KONTRAK STANDAR DEALER (Maks. 10.000 km / 6 bulan &approx; ${dealerMaxKmDay} km/hari &bull; Total ${formatNumber(dealerMaxKmContract)} km / ${years} thn):</strong> Service berkala wajib minimal 2&times;/thn (20.000 km/thn &times; CPK ${formatRp(cpkAgainstLphs)}) membutuhkan biaya minimum <strong>${formatRp(dealerMinCostContract)}</strong> (<strong>${dealerMinPctOtr.toFixed(2)}% OTR</strong> &approx; ${formatRp(dealerMinCostYear)}/thn). <br><small style="color:#cbd5e1;">Status Budget LPHS: ${lphsCompareText}. Jatah ${lphsTireQuota} ban (@ ${formatNumber(tireLife)} km/ganti) = maks. ${formatNumber(Math.round(tireLockKm))} km / ${years} thn (&approx; ${tireLockDay.toFixed(1)} km/hr).</small>`;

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

      getEl('mcThSvcTotal').textContent = `Total Svc (${years} Thn)`;
      getEl('mcThPctSewa').textContent = `% OTR (${years} Thn)`;
      getEl('mcThRefCost').textContent = lphsScope === 'service_only' ? `Total Svc (${years} Thn)` : `Total Maint (${years} Thn)`;

      levels.forEach(lv => {
        const svcObj = calcServiceCost(kmYear, cpkBase, lv.mult, minSvcRule);
        const svcYear = svcObj.svcYear;
        const svcTotal = svcYear * years;
        const totYear = svcYear + tire.costYear;
        const compareTotal = (lphsScope === 'service_only' ? svcTotal : totYear * years);
        const pctOtrContract = (compareTotal / otr) * 100;
        const banKontrak = tire.pcsYear * years;
        if (lv.name === 'Normal') normalResult = { svcYear, svcTotal, svcCount: svcObj.svcCount, totYear, pctOtrContract };

        tbodyHtml += `
          <tr>
            <td><strong>${lv.name}</strong> <small style="color:var(--text-dim);">(×${lv.mult.toFixed(1)} • ${svcObj.svcCount.toFixed(1)}×/thn)</small></td>
            <td class="num">${formatRp(svcYear)}</td>
            <td class="num"><strong>${formatRp(svcTotal)}</strong></td>
            <td class="num">${banKontrak.toFixed(1)} pcs (${formatRp(tire.costYear * years)})</td>
            <td class="num">${pctOtrContract.toFixed(2)}%</td>
          </tr>
        `;
      });

      // Realistic field habit reference matrix: Permanent 1% OTR Lock row + Dealer Standard 55 km/hr Lock row + above-standard tiers
      const gapBanDealer = dealerBanContract - lphsTireQuota;
      const dealerStatusNotes = [];
      if (dealerOverOnePct > 0) dealerStatusNotes.push(`Over +${formatRp(dealerOverOnePct)} vs 1% OTR`);
      if (dealerVsLphsGap > 0) dealerStatusNotes.push(`Kurang ${formatRp(dealerVsLphsGap)} vs LPHS ${targetPctTotal.toFixed(2)}%`);
      if (gapBanDealer > 0.5) dealerStatusNotes.push(`Kurang ${gapBanDealer.toFixed(1)} pcs ban`);

      const habitRefs = [
        { label: 'Di Atas Standar — Medium (100 km/hr)',  kmDay: 100, mult: 1.2 },
        { label: 'Di Atas Standar — High (150 km/hr)',    kmDay: 150, mult: 1.5 },
        { label: 'Di Atas Standar — V.High (220 km/hr)',  kmDay: 220, mult: 2.0 }
      ];
      let habitRowsHtml = `
        <tr style="background:rgba(245,158,11,0.10);">
          <td><strong>📌 LOCK 1% OTR (Patokan Manajemen)</strong></td>
          <td class="num"><strong>${onePctMaxKmDay.toFixed(1)} km/hr</strong></td>
          <td class="num"><strong>${formatNumber(Math.round(onePctMaxKmContract))} km</strong></td>
          <td class="num"><strong>${formatRp(onePctBudgetTotal)}</strong><br><small style="color:var(--text-dim);">(${formatRp(onePctBudgetYear)}/thn)</small></td>
          <td class="num"><strong>1.00%</strong></td>
          <td class="num"><strong>${onePctBanContract.toFixed(1)} pcs</strong><br><small style="color:var(--text-dim);">(${onePctFullSwaps}&times; ganti = ${onePctFullBan} ban)</small></td>
          <td><span class="badge badge-yellow">Kunci Kuota 1% OTR</span>${dealerOverOnePct > 0 ? `<br><span class="badge badge-red" style="margin-top:4px;">Risiko Over +${formatRp(dealerOverOnePct)} jika kena wajib 6 bln</span>` : '<br><span class="badge badge-green" style="margin-top:4px;">Tutup Min. Dealer</span>'}</td>
        </tr>
        <tr style="background:rgba(16,185,129,0.12);">
          <td><strong>🔒 KUNCI STANDAR DEALER (10.000 km / 6 bln &bull; 2&times;/thn)</strong></td>
          <td class="num"><strong>&le; ${dealerMaxKmDay} km/hr</strong></td>
          <td class="num"><strong>${formatNumber(dealerMaxKmContract)} km</strong></td>
          <td class="num"><strong>${formatRp(dealerMinCostContract)}</strong><br><small style="color:var(--text-dim);">(${formatRp(dealerMinCostYear)}/thn)</small></td>
          <td class="num"><strong>${dealerMinPctOtr.toFixed(2)}%</strong></td>
          <td class="num"><strong>${dealerBanContract.toFixed(1)} pcs</strong><br><small style="color:var(--text-dim);">(${dealerFullSwaps}&times; ganti = ${dealerFullBan} ban)</small></td>
          <td><span class="badge badge-green">Batas Kunci Kontrak</span>${dealerStatusNotes.length ? `<br><span class="badge badge-yellow" style="margin-top:4px;">${dealerStatusNotes.join(' • ')}</span>` : ''}</td>
        </tr>
      `;
      const waRefLines = [
        `- 📌 LOCK 1% OTR: Maks ${onePctMaxKmDay.toFixed(1)} km/hr (${formatNumber(Math.round(onePctMaxKmContract))} km/${years}thn) → Plafon ${formatRp(onePctBudgetTotal)}${dealerOverOnePct > 0 ? ` (Risiko over +${formatRp(dealerOverOnePct)} di min. dealer)` : ''}`,
        `- 🔒 KUNCI STANDAR DEALER (10.000 km/6 bln): Maks ${dealerMaxKmDay} km/hr (${formatNumber(dealerMaxKmContract)} km/${years}thn) → Min. Wajib ${formatRp(dealerMinCostContract)} (${dealerMinPctOtr.toFixed(2)}% OTR) • Ban ${dealerBanContract.toFixed(1)} pcs`
      ];

      habitRefs.forEach(hr => {
        const kmYrRef = hr.kmDay * 365;
        const kmTotalRef = kmYrRef * years;
        const svcObj = calcServiceCost(kmYrRef, cpkBase, hr.mult, minSvcRule);
        const svcRef = svcObj.svcYear;
        const tireRef = calcTireCost(kmYrRef, tirePrice, tireMode, tireQty, tireLife);
        const compareTotalRef = (lphsScope === 'service_only' ? svcRef : (svcRef + tireRef.costYear)) * years;
        const banKontrakPcs = tireRef.pcsYear * years;
        const fullSwapsRef = Math.floor(kmTotalRef / tireLife);
        const banPenuhRef = fullSwapsRef * (tireMode === 'per_set' ? tireQty : 1);
        const pctCompare = (compareTotalRef / otr) * 100;
        const gapBanRef = banKontrakPcs - lphsTireQuota;

        let badge = '';
        const notes = [];
        if (compareTotalRef > dealerMinCostContract * 1.01) notes.push('Di atas Standar Dealer');
        if (pctCompare > targetPctTotal) notes.push(`Over ${targetPctTotal.toFixed(1)}% LPHS`);
        if (gapBanRef > 0.5) notes.push(`Kurang ${gapBanRef.toFixed(1)} pcs ban`);
        if (notes.length) {
          badge = `<span class="badge ${pctCompare > dealerMinPctOtr * 1.35 || gapBanRef >= 4 ? 'badge-red' : 'badge-yellow'}">${notes.join(' • ')}</span>`;
        } else {
          badge = '<span class="badge badge-green">Masuk LPHS &amp; Jatah Ban</span>';
        }

        habitRowsHtml += `
          <tr>
            <td><strong>${hr.label}</strong></td>
            <td class="num">${hr.kmDay} km/hr</td>
            <td class="num">${formatNumber(kmTotalRef)} km</td>
            <td class="num"><strong>${formatRp(compareTotalRef)}</strong><br><small style="color:var(--text-dim);">(${formatRp(compareTotalRef / years)}/thn)</small></td>
            <td class="num">${pctCompare.toFixed(2)}%</td>
            <td class="num"><strong>${banKontrakPcs.toFixed(1)} pcs</strong><br><small style="color:var(--text-dim);">(${fullSwapsRef}× ganti = ${banPenuhRef} ban)</small></td>
            <td>${badge}</td>
          </tr>
        `;
        waRefLines.push(`- ${hr.label}: ${formatNumber(kmTotalRef)} km/${years}thn → Svc ${formatRp(compareTotalRef)} (${pctCompare.toFixed(2)}% OTR) • Ban ${banKontrakPcs.toFixed(1)} pcs (${fullSwapsRef}× ganti = ${banPenuhRef} ban)`);
      });

      const totalKmContract = kmYear * years;
      const totalTirePcsContract = tire.pcsYear * years;
      const fullTireSwaps = Math.floor(totalKmContract / tireLife);
      const fullTirePcs = fullTireSwaps * (tireMode === 'per_set' ? tireQty : 1);
      const tireCostContract = totalTirePcsContract * tirePrice;
      const gapTirePcs = totalTirePcsContract - lphsTireQuota;
      const normalCompareTotal = (lphsScope === 'service_only' ? normalResult.svcYear : normalResult.totYear) * years;
      const normalComparePct = (normalCompareTotal / otr) * 100;

      getEl('mcKmBadge').textContent = `${formatNumber(kmYear)} km/thn • Svc ${normalResult.svcCount.toFixed(1)}×/thn`;
      getEl('mcKmInputTag').textContent = `${formatNumber(kmYear)} km/thn • ${Math.round(kmDay)} km/hr`;
      getEl('mcRefDurTag').textContent = `${years} Tahun`;
      getEl('mcRefTireTag').textContent = formatNumber(tireLife);
      getEl('mcOutSvcLbl').textContent = `Simulasi Input: Service (${years} Thn)`;
      getEl('mcOutSvc').innerHTML = `${formatRp(normalResult.svcTotal)} <small>(${formatRp(normalResult.svcYear)}/thn)</small>`;
      getEl('mcOutTireLbl').textContent = `Kebutuhan Ban (${years} Thn)`;
      getEl('mcOutTire').innerHTML = `${totalTirePcsContract.toFixed(1)} pcs <small>(${fullTireSwaps}× ganti=${fullTirePcs}) • ${formatRp(tireCostContract)}</small>`;
      getEl('mcOutKmKontrakLbl').textContent = `Simulasi KM (${years} Thn)`;
      getEl('mcOutKmKontrak').innerHTML = `${formatNumber(totalKmContract)} <small>km</small>`;
      getEl('mcOutTireGap').innerHTML = gapTirePcs > 0
        ? `<span style="color:var(--kalla-red);">Kurang ${gapTirePcs.toFixed(1)} pcs</span>`
        : `<span style="color:var(--kalla-emerald-bright);">Cukup (${Math.abs(gapTirePcs).toFixed(1)} sisa)</span>`;
      getEl('mcOutKmDay').innerHTML = `${Math.round(kmDay)} <small>km/hr</small>`;
      getEl('mcOutPctOtrLbl').textContent = `% OTR Simulasi Input (Min. Dealer ${dealerMinPctOtr.toFixed(2)}% | LPHS ${targetPctTotal.toFixed(2)}%)`;
      getEl('mcOutPctOtr').textContent = `${normalComparePct.toFixed(2)}%`;
      getEl('mcNewTbody').innerHTML = tbodyHtml;
      getEl('mcHabitRefTbody').innerHTML = habitRowsHtml;

      const simOverOnePct = normalCompareTotal - onePctBudgetTotal;
      getEl('mcRisk1PctBanner').innerHTML = dealerOverOnePct > 0 || simOverOnePct > 0
        ? `📌 <strong>PEMBANDING LOCK 1% OTR (${formatRp(onePctBudgetTotal)} / ${years} thn = Maks ${onePctMaxKmDay.toFixed(1)} km/hr atau ${formatNumber(Math.round(onePctMaxKmContract))} km):</strong> Jika kontrak memakai plafon <strong>1% OTR</strong>, risiko over sudah terlihat di depan: di Standar Minimal Dealer (55 km/hr) berpotensi <strong style="color:#fca5a5;">OVER +${formatRp(Math.max(0, dealerOverOnePct))}</strong> (${dealerMinPctOtr.toFixed(2)}% OTR), dan pada habit input (${Math.round(kmDay)} km/hr) berpotensi <strong style="color:#fca5a5;">OVER +${formatRp(Math.max(0, simOverOnePct))}</strong> (${normalComparePct.toFixed(2)}% OTR).`
        : `📌 <strong>PEMBANDING LOCK 1% OTR (${formatRp(onePctBudgetTotal)} / ${years} thn = Maks ${onePctMaxKmDay.toFixed(1)} km/hr):</strong> Plafon 1% OTR masih menutup Standar Minimal Dealer (55 km/hr) selama habit aktual &le; ${onePctMaxKmDay.toFixed(1)} km/hr.`;

      const box = getEl('mcStatusCallout');
      const scopeLabel = lphsScope === 'service_only' ? 'Service saja (Ban terpisah)' : 'Service + Ban gabungan';
      const dealerLockText = `≤ ${dealerMaxKmDay} km/hari (${formatNumber(dealerMaxKmContract)} km / ${years} thn • 10rb/6bln)`;
      const minSvcNote = minSvcRule === 'min_6mo' && kmYear < 20000
        ? ` Aturan min. 6 bulan aktif: walau input ${formatNumber(kmYear)} km/thn, biaya tetap mengikuti standar dealer min. 20.000 km/thn (${formatRp(dealerMinCostContract)} total).`
        : '';
      if (normalComparePct <= targetPctTotal && gapTirePcs <= 0) {
        box.className = 'callout ok';
        box.textContent = `[${scopeLabel}] Sesuai Standar Dealer (${dealerLockText}) dan masuk Budget LPHS ${targetPctTotal.toFixed(2)}% OTR (${formatRp(lphsBudgetTotal)}) serta jatah ${lphsTireQuota} ban.${minSvcNote}`;
      } else {
        box.className = gapTirePcs > 0 || normalComparePct > Math.max(targetPctTotal, dealerMinPctOtr) * 1.2 ? 'callout danger' : 'callout warn';
        const banMsg = gapTirePcs > 0
          ? `Jatah LPHS ${lphsTireQuota} ban KURANG ${gapTirePcs.toFixed(1)} pcs (${fullTireSwaps}× ganti penuh = ${fullTirePcs} ban di ${formatNumber(totalKmContract)} km, defisit ≈ ${formatRp(gapTirePcs * tirePrice)}).`
          : `Jatah ${lphsTireQuota} ban cukup.`;
        const dealerVsLphsMsg = dealerVsLphsGap > 0
          ? `Patokan Min. Dealer (${dealerMinPctOtr.toFixed(2)}% = ${formatRp(dealerMinCostContract)}) sudah di atas budget LPHS ${targetPctTotal.toFixed(2)}% (${formatRp(lphsBudgetTotal)}, selisih kurang ${formatRp(dealerVsLphsGap)}).`
          : `Masih dalam Budget LPHS ${targetPctTotal.toFixed(2)}%.`;
        const simMsg = normalCompareTotal > dealerMinCostContract * 1.01
          ? `Habit simulasi (${Math.round(kmDay)} km/hr) membutuhkan ${formatRp(normalCompareTotal)} (${normalComparePct.toFixed(2)}% OTR) — naik +${formatRp(normalCompareTotal - dealerMinCostContract)} di atas Standar Dealer.`
          : `Biaya simulasi ${normalComparePct.toFixed(2)}% OTR (${formatRp(normalCompareTotal)}).`;
        box.textContent = `[${scopeLabel}] ${simMsg} ${dealerVsLphsMsg} ${banMsg}${minSvcNote}`;
      }

      const cpkEffNormal = kmYear > 0 ? normalResult.totYear / kmYear : 0;
      getEl('mcWaText').value = [
        `🧮 *KUNCI STANDAR DEALER (55 KM/HR) & PEMBANDING LOCK 1% OTR (${years} THN)*`,
        `Merek/Tipe     : ${unitName} (${cat.label})`,
        `OTR            : ${formatRp(otr)} | Durasi Kontrak: ${years} Thn`,
        `🔒 *KUNCI STANDAR DEALER:* Wajib / Maks. *${dealerMaxKmDay} km/hari* (10.000 km / 6 bln = 20.000 km/thn → Total *${formatNumber(dealerMaxKmContract)} km* / ${years} thn)`,
        `- Biaya Min. Wajib Dealer : *${formatRp(dealerMinCostContract)}* (${dealerMinPctOtr.toFixed(2)}% OTR | ${formatRp(dealerMinCostYear)}/thn)`,
        `- Budget LPHS Dipilih (${targetPctTotal.toFixed(2)}% OTR) : ${formatRp(lphsBudgetTotal)} (${formatRp(lphsBudgetYear)}/thn) → ${dealerVsLphsGap > 0 ? `*Kurang ${formatRp(dealerVsLphsGap)}* vs Min. Dealer` : (dealerVsLphsGap === 0 ? `Pas Standar Dealer` : `Cukup (sisa ${formatRp(Math.abs(dealerVsLphsGap))})`)}`,
        `⚠️ *LOCK PEMBANDING 1% OTR:* ${formatRp(onePctBudgetTotal)} hanya cukup kuota teori *${onePctMaxKmDay.toFixed(1)} km/hr* (${formatNumber(Math.round(onePctMaxKmContract))} km) → Risiko over di depan jika dipatok 1%: *${dealerOverOnePct > 0 ? `+${formatRp(dealerOverOnePct)}` : 'Rp 0'}* pada min. dealer (dan *${simOverOnePct > 0 ? `+${formatRp(simOverOnePct)}` : 'Rp 0'}* pada habit input ${Math.round(kmDay)} km/hr).`,
        ``,
        `📍 *Simulasi Habit Input (${Math.round(kmDay)} km/hari):*`,
        `- Jarak / Thn      : ${formatNumber(kmYear)} km/thn`,
        `- Total KM (${years} Thn) : *${formatNumber(totalKmContract)} km*`,
        `- Service (${years} Thn)  : ${formatRp(normalResult.svcTotal)} (${formatRp(normalResult.svcYear)}/thn | ${(normalResult.svcTotal / otr * 100).toFixed(2)}% OTR)`,
        `- Ban (tiap ${formatNumber(tireLife)} km): *${(totalKmContract / tireLife).toFixed(2)} set = ${totalTirePcsContract.toFixed(1)} pcs* (${fullTireSwaps}× ganti penuh = ${fullTirePcs} ban)`,
        `- Vs Jatah LPHS (${lphsTireQuota} ban): ${gapTirePcs > 0 ? `*KURANG ${gapTirePcs.toFixed(1)} pcs* (≈ ${formatRp(gapTirePcs * tirePrice)})` : 'Cukup'}`,
        ``,
        `📊 *Referensi Lock 1% OTR, Standar Dealer & Habit Lapangan (${years} Thn):*`,
        ...waRefLines,
        ``,
        `📌 *CATATAN RISIKO DEPAN:* Rekomendasi aman sesuai jadwal Dealer adalah *≤ ${dealerMaxKmDay} km/hari* (${formatRp(dealerMinCostContract)} / ${dealerMinPctOtr.toFixed(2)}% OTR). Apabila kontrak dipatok di *1% OTR* (${formatRp(onePctBudgetTotal)}), potensi selisih over *${dealerOverOnePct > 0 ? `+${formatRp(dealerOverOnePct)}` : 'Rp 0'}* (min. dealer) hingga *${simOverOnePct > 0 ? `+${formatRp(simOverOnePct)}` : 'Rp 0'}* (habit ${Math.round(kmDay)} km/hr) sudah teridentifikasi sejak awal.`
      ].join('\n');

      getEl('mcMgmtDynamicBox').innerHTML = `<strong>3. Simulasi Cek Cepat BD &harr; User (${esc(unitName)} • ${years} Thn):</strong><br/><em>&ldquo;Patokan aman minimal unit ini mengikuti jadwal wajib dealer <strong>10.000 km / 6 bulan (&le; ${dealerMaxKmDay} km/hari = ${formatNumber(dealerMaxKmContract)} km)</strong> dengan biaya <strong>${formatRp(dealerMinCostContract)} (${dealerMinPctOtr.toFixed(2)}% OTR)</strong>. Sebagai pembanding manajemen, jika tetap memakai patokan <strong>1% OTR (${formatRp(onePctBudgetTotal)})</strong>, kuota teorinya hanya <strong>${onePctMaxKmDay.toFixed(1)} km/hr</strong> sehingga risiko over di depan adalah <strong>${dealerOverOnePct > 0 ? `+${formatRp(dealerOverOnePct)}` : 'Rp 0'}</strong> (atau <strong>${simOverOnePct > 0 ? `+${formatRp(simOverOnePct)}` : 'Rp 0'}</strong> di habit ${Math.round(kmDay)} km/hari dengan kebutuhan ban <strong>${totalTirePcsContract.toFixed(1)} pcs</strong>).&rdquo;</em>`;

      latestSnapshot = {
        unitName,
        category: cat.label,
        otr,
        years,
        lphsPct: targetPctTotal,
        lphsBudgetTotal,
        onePctBudgetTotal,
        onePctMaxKmDay,
        onePctMaxKmContract,
        dealerOverOnePct,
        dealerMaxKmDay,
        dealerMaxKmContract,
        dealerMinCost: dealerMinCostContract,
        dealerMinPctOtr,
        maxKmDay: dealerMaxKmDay,
        maxKmContract: dealerMaxKmContract,
        lphsTheoryMaxKmDay: maxKmDayLphs,
        kmDay,
        kmYear,
        totalKmContract,
        svcTotal: normalResult.svcTotal,
        svcYear: normalResult.svcYear,
        tirePcsContract: totalTirePcsContract,
        tireCostContract,
        fullTireSwaps,
        fullTirePcs,
        lphsTireQuota,
        tireLife,
        cpkBase,
        tirePrice,
        tireMode,
        tireQty,
        lphsScope,
        minSvcRule,
        maintYear: normalResult.totYear,
        cpk: cpkEffNormal,
        pctOtr: normalComparePct
      };
    } else if (mode === 'used') {
      const odo = num(getEl('mcOdo').value);
      const age = num(getEl('mcUnitAge').value);
      if (odo <= 0 || age <= 0) {
        getEl('mcUsedTbody').innerHTML = '<tr><td colspan="2" style="text-align:center;color:var(--text-dim);">Isi ODO dan Umur Pemakaian Unit.</td></tr>';
        getEl('mcWaText').value = `Isi ODO & umur unit untuk menghitung habit & perbandingan dengan LPHS ${lphsPct}% OTR selama ${years} thn.`;
        latestSnapshot = null;
        return;
      }

      const kmYear = odo / age;
      const kmDay = kmYear / 365;
      const lvl = getLevelInfo(kmDay);
      const svcObj = calcServiceCost(kmYear, cpkBase, lvl.mult, minSvcRule);
      const svcYear = svcObj.svcYear;
      const svcTotal = svcYear * years;
      const tire = calcTireCost(kmYear, tirePrice, tireMode, tireQty, tireLife);
      const totYear = svcYear + tire.costYear;
      const cpkEff = kmYear > 0 ? totYear / kmYear : 0;
      const compareTotal = (lphsScope === 'service_only' ? svcYear : totYear) * years;
      const pctCompare = (compareTotal / otr) * 100;
      const diffLphs = compareTotal - lphsBudgetTotal;
      const scopeLabel = lphsScope === 'service_only' ? 'Service saja (Ban terpisah)' : 'Service + Ban gabungan';

      const totalKmContract = kmYear * years;
      const totalTirePcsContract = tire.pcsYear * years;
      const fullTireSwaps = Math.floor(totalKmContract / tireLife);
      const fullTirePcs = fullTireSwaps * (tireMode === 'per_set' ? tireQty : 1);
      const gapTirePcs = totalTirePcsContract - lphsTireQuota;

      getEl('mcKmBadge').textContent = `${formatNumber(kmYear)} km/thn (${lvl.name} • Svc ${svcObj.svcCount.toFixed(1)}×/thn)`;
      getEl('mcOutSvcLbl').textContent = `Kebutuhan Service (${years} Thn)`;
      getEl('mcOutSvc').innerHTML = `${formatRp(svcTotal)} <small>(${formatRp(svcYear)}/thn)</small>`;
      getEl('mcOutTireLbl').textContent = `Kebutuhan Ban (${years} Thn)`;
      getEl('mcOutTire').innerHTML = `${totalTirePcsContract.toFixed(1)} pcs <small>(${fullTireSwaps}× ganti=${fullTirePcs}) • ${formatRp(totalTirePcsContract * tirePrice)}</small>`;
      getEl('mcOutKmKontrakLbl').textContent = `Proyeksi KM (${years} Thn)`;
      getEl('mcOutKmKontrak').innerHTML = `${formatNumber(totalKmContract)} <small>km</small>`;
      getEl('mcOutTireGap').innerHTML = gapTirePcs > 0
        ? `<span style="color:var(--kalla-red);">Kurang ${gapTirePcs.toFixed(1)} pcs</span>`
        : `<span style="color:var(--kalla-emerald-bright);">Cukup</span>`;
      const usedCostCompare = (lphsScope === 'service_only' ? svcTotal : totYear * years);
      const usedOverOnePct = usedCostCompare - onePctBudgetTotal;
      getEl('mcOutPctOtrLbl').textContent = `% OTR Selama ${years} Thn (Min. Dealer ${dealerMinPctOtr.toFixed(2)}% | LPHS ${targetPctTotal.toFixed(2)}%)`;
      getEl('mcOutPctOtr').textContent = `${pctCompare.toFixed(2)}%`;
      getEl('mcRisk1PctBanner').innerHTML = `📌 <strong>PEMBANDING LOCK 1% OTR (${formatRp(onePctBudgetTotal)} / ${years} thn = Maks ${onePctMaxKmDay.toFixed(1)} km/hr):</strong> Pada unit Used Car habit ${Math.round(kmDay)} km/hr (${pctCompare.toFixed(2)}% OTR), memakai budget 1% OTR berisiko <strong style="color:${usedOverOnePct > 0 ? '#fca5a5' : '#6ee7b7'};">${usedOverOnePct > 0 ? `OVER +${formatRp(usedOverOnePct)}` : 'Masih Aman'}</strong> (dan di Min. Dealer ${dealerMaxKmDay} km/hr = ${dealerOverOnePct > 0 ? `OVER +${formatRp(dealerOverOnePct)}` : 'Aman'}).`;

      getEl('mcUsedTbody').innerHTML = `
        <tr><td>Level Habit Pemakaian</td><td class="num"><strong>${lvl.name}</strong> (${Math.round(kmDay)} km/hr &bull; ×${lvl.mult.toFixed(1)})</td></tr>
        <tr><td>Patokan Lock 1% OTR (${years} Thn) [${scopeLabel}]</td><td class="num"><strong>${formatRp(onePctBudgetTotal)}</strong> (Kuota teori ${onePctMaxKmDay.toFixed(1)} km/hr)</td></tr>
        <tr><td>Budget LPHS Dipilih (${targetPctTotal.toFixed(2)}% OTR • ${years} Thn)</td><td class="num"><strong>${formatRp(lphsBudgetTotal)}</strong> (${formatRp(lphsBudgetYear)}/thn)</td></tr>
        <tr><td>Service Rekomendasi (${years} Thn • ${svcObj.svcCount.toFixed(1)}×/thn)</td><td class="num">${formatRp(svcTotal)} (${formatRp(svcYear)}/thn)</td></tr>
        <tr><td>Kebutuhan Ban Kontrak (${years} thn @ ${formatNumber(tireLife)} km)</td><td class="num">${totalTirePcsContract.toFixed(1)} pcs (${fullTireSwaps}× ganti = ${fullTirePcs} ban) vs Jatah ${lphsTireQuota}</td></tr>
        <tr><td><strong>Total Maint + Ban (${years} Thn)</strong></td><td class="num"><strong>${formatRp(totYear * years)}</strong> (${formatRp(totYear)}/thn)</td></tr>
        <tr><td>Risiko Over vs Patokan 1% OTR</td><td class="num" style="color:${usedOverOnePct > 0 ? 'var(--kalla-red)' : 'var(--kalla-emerald-bright)'};">${usedOverOnePct > 0 ? '+' : ''}${formatRp(usedOverOnePct)}</td></tr>
        <tr><td>Selisih vs Budget LPHS ${targetPctTotal.toFixed(2)}% OTR</td><td class="num" style="color:${diffLphs > 0 ? 'var(--kalla-red)' : 'var(--kalla-emerald-bright)'};">${diffLphs > 0 ? '+' : ''}${formatRp(diffLphs)}</td></tr>
        <tr><td>% OTR Selama ${years} Thn (${lphsScope === 'service_only' ? 'Service saja' : 'Service+Ban'})</td><td class="num">${pctCompare.toFixed(2)}%</td></tr>
      `;

      const box = getEl('mcStatusCallout');
      if (pctCompare <= targetPctTotal) {
        box.className = 'callout ok';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR selama ${years} thn. Masuk Budget LPHS ${targetPctTotal.toFixed(2)}% OTR (${formatRp(lphsBudgetTotal)}).${usedOverOnePct > 0 ? ` Pembanding: terhadap patokan 1% OTR (${formatRp(onePctBudgetTotal)}), selisihnya +${formatRp(usedOverOnePct)}.` : ''}`;
      } else if (pctCompare <= targetPctTotal * 1.2) {
        box.className = 'callout warn';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR selama ${years} thn. Melebihi batas ${targetPctTotal.toFixed(2)}% (${maxKmDayLphs.toFixed(1)} km/hr); perlu penyesuaian tarif.`;
      } else {
        box.className = 'callout danger';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR selama ${years} thn (+${formatRp(diffLphs)} di atas plafon LPHS ${targetPctTotal.toFixed(2)}% = ${formatRp(lphsBudgetTotal)}). Patokan 1% OTR berisiko over +${formatRp(usedOverOnePct)}; perlu penyesuaian tarif sewa & kuota ban.`;
      }

      getEl('mcWaText').value = [
        `🧮 *ANALISA STANDAR DEALER & PEMBANDING LOCK 1% OTR USED CAR (${years} THN)*`,
        `Merek/Tipe     : ${unitName}`,
        `OTR            : ${formatRp(otr)} | Budget LPHS ${targetPctTotal.toFixed(2)}% (${years} thn): ${formatRp(lphsBudgetTotal)}`,
        `🔒 *KUNCI STANDAR DEALER:* Maks. *${dealerMaxKmDay} km/hr* (10rb/6bln = ${formatNumber(dealerMaxKmContract)} km/${years}thn) → Biaya Min. *${formatRp(dealerMinCostContract)}* (${dealerMinPctOtr.toFixed(2)}% OTR)`,
        `⚠️ *PEMBANDING LOCK 1% OTR:* ${formatRp(onePctBudgetTotal)} (hanya ${onePctMaxKmDay.toFixed(1)} km/hr) → Risiko over di unit ini *${usedOverOnePct > 0 ? `+${formatRp(usedOverOnePct)}` : 'Rp 0'}*`,
        `ODO Aktual     : ${formatNumber(odo)} km (Umur ${age} thn)`,
        `Habit Aktual   : ${formatNumber(kmYear)} km/thn (${Math.round(kmDay)} km/hr • Level ${lvl.name})`,
        ``,
        `Kebutuhan Selama ${years} Thn : ${formatRp(totYear * years)} (Service ${formatRp(svcTotal)} + Ban ${formatRp(tire.costYear * years)})`,
        `- CPK Efektif : ${formatRp(cpkEff)}/km | % OTR (${years} thn): ${pctCompare.toFixed(2)}%`,
        ``,
        `📌 *Catatan:* ${box.textContent}`
      ].join('\n');

      getEl('mcMgmtDynamicBox').innerHTML = `<strong>3. Simulasi Cek Cepat BD &harr; User (${esc(unitName)} • Used Car):</strong><br/><em>&ldquo;Berdasarkan ODO aktual, habit unit ini adalah <strong>${Math.round(kmDay)} km/hari</strong> (${formatNumber(kmYear)} km/thn) dengan estimasi kebutuhan service ${years} thn sebesar <strong>${formatRp(svcTotal)}</strong> (${(svcTotal / otr * 100).toFixed(2)}% OTR) dan ban <strong>${totalTirePcsContract.toFixed(1)} pcs</strong>. Sebagai pembanding manajemen, jika tetap memakai patokan <strong>1% OTR (${formatRp(onePctBudgetTotal)})</strong>, kuota teorinya hanya <strong>${onePctMaxKmDay.toFixed(1)} km/hr</strong> sehingga potensi risiko over-nya sebesar <strong>${usedOverOnePct > 0 ? `+${formatRp(usedOverOnePct)}` : 'Rp 0'}</strong> sudah terlihat sejak awal.&rdquo;</em>`;

      latestSnapshot = {
        unitName,
        category: `${cat.label} (Used)`,
        otr,
        years,
        lphsPct: targetPctTotal,
        lphsBudgetTotal,
        onePctBudgetTotal,
        onePctMaxKmDay,
        onePctMaxKmContract,
        dealerOverOnePct,
        dealerMaxKmDay,
        dealerMaxKmContract,
        dealerMinCost: dealerMinCostContract,
        dealerMinPctOtr,
        maxKmDay: dealerMaxKmDay,
        maxKmContract: dealerMaxKmContract,
        lphsTheoryMaxKmDay: maxKmDayLphs,
        kmDay,
        kmYear,
        totalKmContract,
        svcTotal,
        svcYear,
        tirePcsContract: totalTirePcsContract,
        tireCostContract: tire.costYear * years,
        fullTireSwaps,
        fullTirePcs,
        lphsTireQuota,
        tireLife,
        cpkBase,
        tirePrice,
        tireMode,
        tireQty,
        lphsScope,
        minSvcRule,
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
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--text-dim);">Belum ada unit dalam paket tender. Hitung unit di atas lalu klik "+ Tambah ke Paket Tender PDF".</td></tr>';
      return;
    }
    tbody.innerHTML = items.map((it, idx) => {
      const yrs = it.years || 3;
      const kmD = it.kmDay != null ? Math.round(it.kmDay) : Math.round((it.kmYear || 20000) / 365);
      const maxD = it.dealerMaxKmDay != null ? it.dealerMaxKmDay : (it.maxKmDay != null ? Math.round(it.maxKmDay) : 55);
      const maxContract = it.dealerMaxKmContract || it.maxKmContract || 20000 * yrs;
      const minDealerStr = it.dealerMinCost != null ? ` • Min ${formatRp(it.dealerMinCost)} (${(it.dealerMinPctOtr || 0).toFixed(2)}%)` : '';
      const svcTot = it.svcTotal != null ? it.svcTotal : (it.maintYear || 0) * yrs;
      const tirePcs = it.tirePcsContract != null ? `${it.tirePcsContract.toFixed(1)} pcs` : '-';
      const targetPct = it.lphsPct || 1;
      return `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${esc(it.unitName)}</strong><br><small style="color:var(--text-dim);">${esc(it.category)}</small></td>
          <td class="num">${formatRp(it.otr)}</td>
          <td class="num">${yrs} Thn</td>
          <td style="color:var(--kalla-emerald-bright);"><strong>&le; ${maxD} km/hr</strong> (10rb/6bln)<br><small style="color:var(--text-dim);">${formatNumber(Math.round(maxContract))} km${minDealerStr}</small></td>
          <td class="num">${kmD} km/hr<br><small style="color:var(--text-dim);">${formatNumber(Math.round(it.totalKmContract || (it.kmYear || 0) * yrs))} km</small></td>
          <td class="num"><strong>${formatRp(svcTot)}</strong><br><small style="color:var(--text-dim);">${formatRp(it.svcYear || svcTot / yrs)}/thn</small></td>
          <td class="num">${tirePcs}<br><small style="color:var(--text-dim);">${it.tireCostContract != null ? formatRp(it.tireCostContract) : ''}</small></td>
          <td class="num"><span class="badge ${it.pctOtr <= targetPct ? 'badge-green' : it.pctOtr <= (it.dealerMinPctOtr || targetPct) * 1.15 ? 'badge-yellow' : 'badge-red'}">${it.pctOtr.toFixed(2)}%</span></td>
          <td><button type="button" class="btn btn-sm btn-danger" data-del-bench="${idx}">Hapus</button></td>
        </tr>
      `;
    }).join('');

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

  function exportTenderPdf(items) {
    if (!items || !items.length) {
      toast('Tambahkan minimal 1 unit ke Paket Tender atau hitung unit terlebih dahulu.', true);
      return;
    }
    const tenderTitle = (getEl('mcTenderTitle').value || '').trim() || 'Analisa Budget Maintenance & Kuota KM LPHS (Multi-Unit)';
    const teamSign = (getEl('mcTeamSign').value || '').trim() || 'Team Maintenance Support – Cabang Surabaya';

    let sumOtr = 0, sumSvc = 0, sumTire = 0, sumLphs = 0;
    const rowsHtml = items.map((it, idx) => {
      const yrs = it.years || 3;
      const lphsPctVal = it.lphsPct || 1;
      const lphsTot = it.lphsBudgetTotal != null ? it.lphsBudgetTotal : (it.otr * lphsPctVal / 100);
      const onePctTot = it.onePctBudgetTotal != null ? it.onePctBudgetTotal : (it.otr * 0.01);
      const onePctDayTxt = it.onePctMaxKmDay != null ? `${it.onePctMaxKmDay.toFixed(1)} km/hr` : 'Teori 1%';
      const kmD = it.kmDay != null ? Math.round(it.kmDay) : Math.round((it.kmYear || 20000) / 365);
      const totKm = it.totalKmContract != null ? it.totalKmContract : (it.kmYear || 20000) * yrs;
      const maxD = it.dealerMaxKmDay != null ? it.dealerMaxKmDay : (it.maxKmDay != null ? Math.round(it.maxKmDay) : 55);
      const maxKmC = formatNumber(Math.round(it.dealerMaxKmContract || it.maxKmContract || 20000 * yrs)) + ' km';
      const dealerMinTxt = it.dealerMinCost != null ? `Min. ${formatRp(it.dealerMinCost)} (${(it.dealerMinPctOtr || 0).toFixed(2)}%)` : maxKmC;
      const svcTot = it.svcTotal != null ? it.svcTotal : (it.maintYear || 0) * yrs;
      const svcYr = it.svcYear != null ? it.svcYear : svcTot / yrs;
      const tirePcs = it.tirePcsContract != null ? it.tirePcsContract.toFixed(1) + ' pcs' : '-';
      const tireCost = it.tireCostContract != null ? it.tireCostContract : 0;
      const minDealer = it.dealerMinCost != null ? it.dealerMinCost : svcTot;
      const over1Pct = svcTot - onePctTot;
      const statusTxt = it.pctOtr <= lphsPctVal
        ? `Sesuai Standar Dealer (${over1Pct > 0 ? `+${formatRp(over1Pct)} vs 1% OTR` : 'Aman vs 1%'})`
        : (minDealer > lphsTot && kmD <= 56 ? `Min. Dealer > Plafon (${over1Pct > 0 ? `Over +${formatRp(over1Pct)} vs 1%` : ''})` : `Di Atas Standar (Over +${formatRp(Math.max(0, over1Pct))} vs 1%)`);

      sumOtr += it.otr || 0;
      sumSvc += svcTot;
      sumTire += tireCost;
      sumLphs += lphsTot;

      return `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${esc(it.unitName)}</strong><br><small style="color:#475569;">${esc(it.category)}</small></td>
          <td class="num">${formatRp(it.otr)}</td>
          <td class="num">${yrs} Thn</td>
          <td class="num"><strong>${formatRp(lphsTot)}</strong> (${lphsPctVal.toFixed(2)}%)<br><small style="color:#b45309;">Lock 1%: ${formatRp(onePctTot)} (${onePctDayTxt})</small></td>
          <td class="num" style="background:#f0fdf4;"><strong>&le; ${maxD} km/hr</strong><br><small style="color:#166534;">${maxKmC} &bull; ${dealerMinTxt}</small></td>
          <td class="num">${kmD} km/hr<br><small style="color:#475569;">${formatNumber(Math.round(totKm))} km</small></td>
          <td class="num"><strong>${formatRp(svcTot)}</strong><br><small style="color:#475569;">${formatRp(svcYr)}/thn</small></td>
          <td class="num">${tirePcs}<br><small style="color:#475569;">${formatRp(tireCost)}</small></td>
          <td class="num"><strong>${it.pctOtr.toFixed(2)}%</strong></td>
          <td>${statusTxt}</td>
        </tr>
      `;
    }).join('');

    const habitSimHtml = items.map(it => {
      const yrs = it.years || 3;
      const uCpkBase = it.cpkBase || 140;
      const uTirePrice = it.tirePrice || 1100000;
      const uTireMode = it.tireMode || 'per_set';
      const uTireQty = it.tireQty || 4;
      const uTireLife = Math.max(5000, it.tireLife || 40000);
      const uScope = it.lphsScope || 'service_only';
      const uMinSvc = it.minSvcRule || 'min_6mo';
      const uTireQuota = it.lphsTireQuota != null ? it.lphsTireQuota : 4;
      const uTireCostKm = (uTireMode === 'per_set' ? uTireQty : 1) * (uTirePrice / uTireLife);
      const uCpkLphs = uScope === 'service_only' ? uCpkBase : (uCpkBase + uTireCostKm);
      const uOnePctTot = (it.otr || 0) * 0.01;
      const uOnePctKm = uCpkLphs > 0 ? uOnePctTot / uCpkLphs : 0;
      const uOnePctDay = uOnePctKm / (yrs * 365);
      const uOnePctTire = calcTireCost(uOnePctKm / yrs, uTirePrice, uTireMode, uTireQty, uTireLife);
      const uOnePctBan = uOnePctTire.pcsYear * yrs;
      const uOnePctSwaps = Math.floor(uOnePctKm / uTireLife);

      const tiers = [
        { name: '🔒 Standar Min. Dealer (55 km/hr • 10rb/6bln)', kmDay: 55, mult: 1.0, rowBg: 'background:#f0fdf4;' },
        { name: 'Habit Medium (100 km/hr • ×1.2)', kmDay: 100, mult: 1.2, rowBg: '' },
        { name: 'Habit High (150 km/hr • ×1.5)', kmDay: 150, mult: 1.5, rowBg: '' },
        { name: 'Habit Very High (220 km/hr • ×2.0)', kmDay: 220, mult: 2.0, rowBg: 'background:#fef2f2;' }
      ];

      const tierRows = tiers.map(t => {
        const kmYrT = t.kmDay === 55 ? 20000 : t.kmDay * 365;
        const kmTotT = kmYrT * yrs;
        const svcT = calcServiceCost(kmYrT, uCpkBase, t.mult, uMinSvc);
        const tireT = calcTireCost(kmYrT, uTirePrice, uTireMode, uTireQty, uTireLife);
        const costTotT = (uScope === 'service_only' ? svcT.svcYear : (svcT.svcYear + tireT.costYear)) * yrs;
        const pctT = it.otr > 0 ? (costTotT / it.otr) * 100 : 0;
        const overOnePctT = costTotT - uOnePctTot;
        const banPcsT = tireT.pcsYear * yrs;
        const swapsT = Math.floor(kmTotT / uTireLife);
        const banSetPcsT = swapsT * (uTireMode === 'per_set' ? uTireQty : 1);
        const gapBanT = banPcsT - uTireQuota;
        const banRiskTxt = gapBanT > 0.5 ? `Kurang ${gapBanT.toFixed(1)} pcs (${formatRp(gapBanT * uTirePrice)})` : 'Cukup';
        return `
          <tr style="${t.rowBg}">
            <td><strong>${t.name}</strong></td>
            <td class="num">${t.kmDay} km/hr</td>
            <td class="num">${formatNumber(kmTotT)} km</td>
            <td class="num"><strong>${formatRp(costTotT)}</strong> (${pctT.toFixed(2)}%)</td>
            <td class="num" style="color:${overOnePctT > 0 ? '#b91c1c' : '#166534'};font-weight:bold;">${overOnePctT > 0 ? `+${formatRp(overOnePctT)}` : 'Aman'}</td>
            <td class="num">${banPcsT.toFixed(1)} pcs (${swapsT}× ganti = ${banSetPcsT})</td>
            <td style="color:${gapBanT > 0.5 ? '#b91c1c' : '#166534'};">${banRiskTxt}</td>
          </tr>
        `;
      }).join('');

      return `
        <div class="unit-risk-block">
          <div class="unit-risk-title">${esc(it.unitName)} (${esc(it.category)} • OTR ${formatRp(it.otr)} • ${yrs} Thn • Jatah LPHS ${uTireQuota} ban)</div>
          <table>
            <thead>
              <tr>
                <th>Skenario Pemakaian Lapangan</th>
                <th class="num">KM / Hari</th>
                <th class="num">Total KM (${yrs} Thn)</th>
                <th class="num">Est. Biaya (${uScope === 'service_only' ? 'Service' : 'Svc+Ban'})</th>
                <th class="num">Potensi Over vs 1% OTR</th>
                <th class="num">Kebutuhan Ban Kontrak</th>
                <th>Selisih vs Jatah ${uTireQuota} Ban</th>
              </tr>
            </thead>
            <tbody>
              <tr style="background:#fffbeb;">
                <td><strong>📌 Patokan Lock 1% OTR (Teori Non-6 Bln)</strong></td>
                <td class="num"><strong>${uOnePctDay.toFixed(1)} km/hr</strong></td>
                <td class="num"><strong>${formatNumber(Math.round(uOnePctKm))} km</strong></td>
                <td class="num"><strong>${formatRp(uOnePctTot)}</strong> (1.00%)</td>
                <td class="num">Rp 0 (Batas 1%)</td>
                <td class="num">${uOnePctBan.toFixed(1)} pcs (${uOnePctSwaps}× ganti)</td>
                <td>Batas kuota manajemen 1%</td>
              </tr>
              ${tierRows}
            </tbody>
          </table>
        </div>
      `;
    }).join('');

    const cpkRefHtml = Object.values(CATEGORY_MAP).map(v => `
      <tr>
        <td>${esc(v.label)}</td>
        <td class="num">${v.cpkNormal}</td>
        <td class="num">${Math.round(v.cpkNormal * 1.2)}</td>
        <td class="num">${Math.round(v.cpkNormal * 1.5)}</td>
        <td class="num">${Math.round(v.cpkNormal * 2.0)}</td>
        <td>${esc(v.note)}</td>
      </tr>
    `).join('');

    const win = window.open('', '_blank');
    if (!win) {
      toast('Popup diblokir browser. Izinkan popup untuk download PDF.', true);
      return;
    }
    const todayStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    win.document.write(`<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8" />
<base href="${esc(window.location.href)}" />
<title>${esc(tenderTitle)} – ${esc(teamSign)}</title>
<style>
  @page { size: A4 landscape; margin: 11mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 14px 18px; font-size: 10.5px; line-height: 1.38; }
  .no-print-bar { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #f8fafc; padding: 9px 14px; border-radius: 6px; margin-bottom: 12px; gap: 12px; }
  .btn-dl { background: #10b981; color: #042f2e; border: none; padding: 8px 15px; border-radius: 5px; font-weight: bold; font-size: 12px; cursor: pointer; }
  .btn-dl:hover { background: #34d399; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #006837; padding-bottom: 10px; margin-bottom: 10px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { height: 44px; width: auto; object-fit: contain; }
  .brand h1 { margin: 0; font-size: 16.5px; color: #006837; letter-spacing: 0.4px; }
  .brand .sub { font-size: 10.5px; color: #475569; margin-top: 2px; }
  .doc-meta { text-align: right; font-size: 10.5px; color: #334155; }
  .doc-meta .badge-cabang { display: inline-block; background: #006837; color: #fff; font-weight: bold; padding: 3px 9px; border-radius: 4px; font-size: 10px; margin-bottom: 4px; }
  .banner { background: #fffbeb; border: 1px solid #f59e0b; border-left: 4px solid #d97706; padding: 8px 12px; border-radius: 4px; margin-bottom: 10px; font-size: 10.5px; }
  h2 { font-size: 12px; margin: 12px 0 6px; color: #006837; text-transform: uppercase; border-left: 4px solid #eab308; padding-left: 8px; }
  .unit-risk-block { margin-bottom: 9px; page-break-inside: avoid; }
  .unit-risk-title { font-weight: bold; font-size: 10.5px; color: #0f172a; background: #e2e8f0; padding: 4px 8px; border: 1px solid #cbd5e1; border-bottom: none; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #0f172a; color: #fff; font-weight: 700; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  tr.tot-row td { background: #f1f5f9; font-weight: bold; border-top: 2px solid #0f172a; }
  .two-col { display: grid; grid-template-columns: 1.15fr 1fr; gap: 12px; margin-top: 8px; page-break-inside: avoid; }
  .notes-box { background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 11px; border-radius: 5px; font-size: 10px; }
  .notes-box ul { margin: 4px 0 0 15px; padding: 0; }
  .notes-box li { margin-bottom: 4px; }
  .sign-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 14px; padding-top: 8px; border-top: 1px solid #cbd5e1; page-break-inside: avoid; }
  .sign-box { text-align: center; min-width: 260px; }
  .sign-space { height: 38px; }
  .sign-name { font-weight: bold; font-size: 11px; color: #006837; border-top: 1px solid #334155; padding-top: 4px; }
  @media print {
    body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print-bar { display: none !important; }
  }
</style></head><body>
  <div class="no-print-bar">
    <div>
      <strong>Pratinjau Dokumen PDF</strong> &mdash; Untuk menyimpan file PDF ke laptop/HP: klik tombol di kanan lalu pilih <strong>Destination: Save as PDF (Simpan sebagai PDF)</strong>.
    </div>
    <button type="button" class="btn-dl" id="pdfDownloadNowBtn" onclick="window.print()">⬇️ Download / Simpan PDF</button>
  </div>

  <div class="header">
    <div class="brand">
      <img src="assets/logo-kalla.png" alt="KALLA" onerror="this.style.display='none'" />
      <div>
        <h1>KALLA TRANSPORT &amp; LOGISTICS</h1>
        <div class="sub">Analisa Budget Maintenance, Kebutuhan Ban &amp; Pemetaan Risiko Habit Customer (Per 1 Unit / Tipe)</div>
      </div>
    </div>
    <div class="doc-meta">
      <div class="badge-cabang">CABANG SURABAYA</div><br/>
      <strong>Perihal:</strong> ${esc(tenderTitle)}<br/>
      <strong>Tanggal:</strong> ${esc(todayStr)}
    </div>
  </div>

  <div class="banner">
    <strong>Prinsip Operasional &amp; Mitigasi Risiko Kontrak (${items.length} Tipe Unit):</strong> Biaya perawatan periodik (10.000 KM / 6 bln) dan pergantian ban (kelipatan &plusmn;40.000 KM, berlangsung serentak sesuai jarak tempuh aktual) <strong>bergantung pada habit pemakaian customer dan tidak dapat disamaratakan sebagai angka flat</strong>. Apabila data <strong>aktual KM unit eksisting calon customer</strong> belum diperoleh sebelum kontrak berjalan dan penawaran mengacu pada batas <strong>1% OTR &amp; 4 ban</strong>, maka simulasi potensi over di bawah menjadi referensi resmi risiko operasional sejak awal kontrak.
  </div>

  <h2>1. Rekapitulasi Perhitungan Per Tipe Unit</h2>
  <table>
    <thead>
      <tr>
        <th>No</th>
        <th>Merek / Tipe Unit</th>
        <th class="num">OTR (Rp)</th>
        <th class="num">Durasi</th>
        <th class="num">Plafon LPHS</th>
        <th class="num">Kunci Standar Dealer</th>
        <th class="num">Est. Habit User</th>
        <th class="num">Service Kontrak</th>
        <th class="num">Ban Kontrak</th>
        <th class="num">% OTR</th>
        <th>Rekomendasi &amp; Catatan 1%</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr class="tot-row">
        <td colspan="2">Total Nilai Referensi (${items.length} Tipe Unit, @ 1 Unit)</td>
        <td class="num">${formatRp(sumOtr)}</td>
        <td>-</td>
        <td class="num">${formatRp(sumLphs)}</td>
        <td>-</td>
        <td>-</td>
        <td class="num">${formatRp(sumSvc)}</td>
        <td class="num">${formatRp(sumTire)}</td>
        <td>-</td>
        <td>Sum per 1 unit/tipe</td>
      </tr>
    </tbody>
  </table>

  <h2>2. Simulasi Potensi Over vs Plafon 1% OTR &amp; Jatah Ban (Jika Aktual KM Customer Belum Diketahui)</h2>
  ${habitSimHtml}

  <div class="two-col">
    <div>
      <h2>3. Acuan Standar CPK Industri Nasional</h2>
      <table>
        <thead>
          <tr><th>Kategori Unit</th><th class="num">Normal</th><th class="num">Med</th><th class="num">High</th><th class="num">V.High</th><th>Keterangan</th></tr>
        </thead>
        <tbody>${cpkRefHtml}</tbody>
      </table>
    </div>
    <div>
      <h2>4. Ketentuan Teknis &amp; Pengamanan Risiko Akhir Kontrak</h2>
      <div class="notes-box">
        <ul>
          <li><strong>Bergantung Habit Customer (Bukan Flat):</strong> Service berkala dealer wajib minimal tiap 10.000 km atau 6 bulan (min. 2&times;/thn = 55 km/hari), sedangkan pergantian ban mengikuti keausan aktual tiap &plusmn;40.000 km secara periodik sehingga total biaya menyesuaikan pemakaian di lapangan.</li>
          <li><strong>Mitigasi Risiko Apabila Data KM Eksisting Tidak Tersedia:</strong> Jika tim Marketing/BD belum memperoleh data aktual kilometer eksisting calon customer namun tetap menetapkan plafon maksimal <strong>1% OTR</strong> dan jatah <strong>4 ban</strong> selama kontrak, potensi selisih over biaya &amp; ban pada Tabel 2 sudah tercatat sejak awal sebelum penandatanganan kontrak.</li>
          <li><strong>Acuan Pengendalian Operasional:</strong> Disarankan konfirmasi estimasi KM harian &amp; medan operasi customer pada tahap awal, atau mengunci minimal kuota pada <strong>Standar Dealer (&le; 55 km/hari)</strong> dengan klausul adjustment apabila pemakaian aktual melebihi kuota kontrak.</li>
        </ul>
      </div>
    </div>
  </div>

  <div class="sign-row">
    <div style="font-size:10px;color:#64748b;">
      Dokumen internal untuk koordinasi Business Development, Marketing &amp; Management.<br/>
      Dihasilkan melalui KALLA Fleet &amp; Maintenance Intelligence Suite V2.
    </div>
    <div class="sign-box">
      <div style="font-size:10.5px;color:#475569;">Disiapkan oleh,</div>
      <div class="sign-space"></div>
      <div class="sign-name">${esc(teamSign)}</div>
      <div style="font-size:10px;color:#475569;">KALLA Transport &amp; Logistics</div>
    </div>
  </div>
</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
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

    function applyCategoryDefaults(key) {
      const cat = CATEGORY_MAP[key];
      if (!cat) return;
      getEl('mcTireQty').value = cat.defaultTires;
      getEl('mcCpkCustom').value = cat.cpkNormal;
    }

    getEl('mcCategory').addEventListener('change', () => {
      applyCategoryDefaults(getEl('mcCategory').value);
      computeMaintenance();
    });

    document.querySelectorAll('#mcCpkStdBody tr[data-pick-cat]').forEach(tr => {
      tr.addEventListener('click', () => {
        const key = tr.getAttribute('data-pick-cat');
        getEl('mcCategory').value = key;
        applyCategoryDefaults(key);
        computeMaintenance();
      });
    });

    getEl('mcKmYearNew').addEventListener('input', () => {
      const y = num(getEl('mcKmYearNew').value);
      getEl('mcKmTypoGuard').style.display = 'none';
      getEl('mcKmDayShortcut').value = y > 0 ? Math.round(y / 365) : '';
      getEl('mcKmYearHint').textContent = y > 0
        ? `${formatNumber(y)} km/thn (≈ ${(y / 365).toFixed(1)} km/hari)`
        : 'Default 20.000 km/thn (≈ 55 km/hari).';
      computeMaintenance();
    });

    getEl('mcKmDayShortcut').addEventListener('input', () => {
      const d = num(getEl('mcKmDayShortcut').value);
      const guard = getEl('mcKmTypoGuard');
      if (d > 800) {
        guard.style.display = 'block';
        guard.innerHTML = `⚠️ Angka <strong>${formatNumber(d)}</strong> di kotak <strong>KM / Hari</strong> terlalu besar (setara ${formatNumber(d * 365)} km/thn!). Kemungkinan maksud Anda adalah <strong>${formatNumber(d)} km/Tahun</strong>. <button type="button" class="btn btn-sm btn-primary" id="mcMoveToYearBtn" style="margin-left:6px;">Pindahkan ke KM / Tahun</button>`;
        const moveBtn = getEl('mcMoveToYearBtn');
        if (moveBtn) {
          moveBtn.addEventListener('click', () => {
            getEl('mcKmYearNew').value = Math.round(d);
            getEl('mcKmDayShortcut').value = Math.round(d / 365);
            guard.style.display = 'none';
            getEl('mcKmYearHint').textContent = `${formatNumber(Math.round(d))} km/thn (≈ ${(d / 365).toFixed(1)} km/hari)`;
            computeMaintenance();
          });
        }
        return; // Prevent absurd calculation from overwriting valid values
      }
      guard.style.display = 'none';
      if (d > 0) {
        const y = Math.round(d * 365);
        getEl('mcKmYearNew').value = y;
        getEl('mcKmYearHint').textContent = `${formatNumber(y)} km/thn (≈ ${d} km/hari)`;
      } else {
        getEl('mcKmYearNew').value = '';
        getEl('mcKmYearHint').textContent = 'Default 20.000 km/thn (≈ 55 km/hari).';
      }
      computeMaintenance();
    });

    document.querySelectorAll('[data-km-yr]').forEach(btn => {
      btn.addEventListener('click', () => {
        const y = num(btn.getAttribute('data-km-yr'));
        getEl('mcKmYearNew').value = y;
        getEl('mcKmDayShortcut').value = Math.round(y / 365);
        getEl('mcKmTypoGuard').style.display = 'none';
        getEl('mcKmYearHint').textContent = `${formatNumber(y)} km/thn (≈ ${(y / 365).toFixed(1)} km/hari)`;
        computeMaintenance();
      });
    });

    getEl('mcLphsPct').addEventListener('input', () => {
      const v = getEl('mcLphsPct').value.trim();
      lphsPctManualOverride = v !== '';
      computeMaintenance();
    });
    getEl('mcLphsPct').addEventListener('change', () => {
      const v = getEl('mcLphsPct').value.trim();
      lphsPctManualOverride = v !== '';
      computeMaintenance();
    });

    const resetLphsAuto = e => {
      if (e.target && e.target.id === 'mcResetLphsPctBtn') {
        if (e.type === 'mousedown') e.preventDefault(); // Prevent blur from rebuilding the button mid-click
        lphsPctManualOverride = false;
        computeMaintenance();
      }
    };
    getEl('mcLphsBasisHint').addEventListener('mousedown', resetLphsAuto);
    getEl('mcLphsBasisHint').addEventListener('click', resetLphsAuto);

    [
      'mcUnitName', 'mcOtr', 'mcLphsBasis', 'mcDuration', 'mcLphsTireQuota', 'mcCpkCustom',
      'mcTirePrice', 'mcTireMode', 'mcTireQty', 'mcTireLife',
      'mcLphsScope', 'mcMinSvcRule',
      'mcOdo', 'mcUnitAge'
    ].forEach(id => {
      getEl(id).addEventListener('input', computeMaintenance);
      getEl(id).addEventListener('change', computeMaintenance);
    });

    ['hbUnit', 'hbOtr', 'hbBudget', 'hbNameA', 'hbKmDayA', 'hbCostA', 'hbNameB', 'hbKmDayB', 'hbCostB'].forEach(id => {
      getEl(id).addEventListener('input', computeHabitCompare);
    });

    getEl('mcCopyWaBtn').addEventListener('click', () => copyText(getEl('mcWaText').value));
    getEl('mcCopyMgmtBtn').addEventListener('click', () => {
      const cap = getEl('mcUnitCaption').textContent || '';
      const lockTxt = getEl('mcLockBanner').innerText || '';
      const dynTxt = getEl('mcMgmtDynamicBox').innerText || '';
      const memo = [
        `📋 *PANDUAN HITUNG MANDIRI BD & MARKETING – LPHS MAINTENANCE (KALLA)*`,
        cap,
        ``,
        `1️⃣ *Pola Biaya Periodik (Bukan Bulanan Flat):*`,
        `Biaya service dihitung periodik mengikuti jarak tempuh (10.000 KM / 6 bulan) & ban tiap 40.000 KM, sehingga total biaya sewa berbanding lurus dengan habit KM harian user.`,
        ``,
        `2️⃣ *Panduan Konfirmasi Habit User:*`,
        `Jika estimasi jarak tempuh user melebihi kuota standar LPHS, tim BD/Marketing dapat memvalidasi KM/hari & medan operasional dengan user lalu memilih level rekomendasi (Normal / Medium / High / Very High) yang sesuai.`,
        ``,
        `3️⃣ *Simulasi & Kunci Kuota:*`,
        lockTxt,
        ``,
        dynTxt,
        ``,
        `_Kalkulator Mandiri KALLA Fleet & Maintenance Intelligence Suite V2_`
      ].join('\n');
      copyText(memo);
    });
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
      if (!confirm('Hapus semua daftar unit dalam paket tender?')) return;
      window.KallaStore.saveBenchmarks([]);
      renderBenchmarks();
    });

    getEl('mcExportTenderPdfBtn').addEventListener('click', () => {
      const saved = window.KallaStore.getBenchmarks();
      if (saved.length) {
        exportTenderPdf(saved);
      } else if (latestSnapshot) {
        exportTenderPdf([latestSnapshot]);
      } else {
        toast('Tambahkan minimal 1 tipe unit ke Paket Tender atau hitung unit terlebih dahulu.', true);
      }
    });

    getEl('mcPrintBtn').addEventListener('click', () => {
      if (latestSnapshot) {
        exportTenderPdf([latestSnapshot]);
      } else {
        toast('Isi kategori & OTR unit terlebih dahulu.', true);
      }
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

  function loadFromHistori(payload) {
    if (!payload) return;
    if (!mounted) init('pane-maintenance');
    setMode('new');
    if (payload.unitName) getEl('mcUnitName').value = payload.unitName;
    if (payload.categoryKey && CATEGORY_MAP[payload.categoryKey]) {
      const cat = CATEGORY_MAP[payload.categoryKey];
      getEl('mcCategory').value = payload.categoryKey;
      getEl('mcTireQty').value = cat.defaultTires;
      getEl('mcCpkCustom').value = cat.cpkNormal;
      getEl('mcTirePrice').value = '';
    }
    if (payload.otr > 0) getEl('mcOtr').value = Math.round(payload.otr);
    if (payload.kmYear > 0) {
      const y = Math.round(payload.kmYear);
      getEl('mcKmYearNew').value = y;
      getEl('mcKmDayShortcut').value = Math.round(y / 365);
      getEl('mcKmTypoGuard').style.display = 'none';
      getEl('mcKmYearHint').textContent = `${formatNumber(y)} km/thn (≈ ${(y / 365).toFixed(1)} km/hari)`;
    }
    lphsPctManualOverride = false;
    computeMaintenance();
  }

  return { init, loadFromHistori };
})();

