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
                <div class="hint" id="mcBudgetPreviewHint">Budget LPHS = 1% × OTR (Total selama masa sewa).</div>
              </div>
              <div class="field">
                <label for="mcLphsPct">Budget LPHS (Total Selama Sewa)</label>
                <div class="input-wrap has-suffix">
                  <input id="mcLphsPct" type="number" value="1" step="0.1" min="0.1" />
                  <span class="suffix">% OTR</span>
                </div>
                <div class="hint">1% OTR dibagi rata selama durasi sewa (bukan per tahun).</div>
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
              <strong>Darimana Asumsi Dasar 55 km/hari?</strong><br/>
              Mengacu pada standar garansi/kontrak kendaraan normal <strong>20.000 km/tahun</strong> (<code>20.000 &divide; 365 hari = 54,8 &approx; 55 km/hari</code> atau &plusmn; 1.667 km/bulan).<br/>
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
                🔒 <strong>KUNCI KUOTA KM KONTRAK:</strong> Isi kategori &amp; OTR untuk melihat batas KM/hari &amp; total KM selama masa sewa yang menyentuh budget LPHS.
              </div>

              <div class="metric-grid cols-4" style="margin-top:0;">
                <div class="metric-box">
                  <div class="metric-lbl" id="mcLblTotalBudget">Total Budget Sewa (<span id="mcLblPct1">1</span>% OTR • 3 Thn)</div>
                  <div class="metric-val num" id="mcOutLphsTotal">Rp 0</div>
                </div>
                <div class="metric-box">
                  <div class="metric-lbl">Jatah Budget / Tahun</div>
                  <div class="metric-val num" id="mcOutLphsBudget">Rp 0 <small>/thn</small></div>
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
                  <div class="metric-lbl" id="mcOutPctOtrLbl">% OTR Selama Sewa (Target &le; 1%)</div>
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
                      <th class="num" id="mcThSvcTotal">Total Svc Kontrak</th>
                      <th class="num">Ban Kontrak</th>
                      <th class="num" id="mcThPctSewa">% OTR (Selama Sewa)</th>
                    </tr>
                  </thead>
                  <tbody id="mcNewTbody"></tbody>
                </table>
              </div>

              <div class="card-title" style="font-size:12.5px;margin:4px 0 6px;">Referensi Habit KM Harian vs Budget LPHS Selama Sewa (<span id="mcRefDurTag">3 Tahun</span>) &amp; Ban (tiap <span id="mcRefTireTag">40.000</span> km)</div>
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
              Jika jarak tempuh user melebihi batas kuota 1% OTR, tim BD/Marketing cukup menanyakan estimasi <strong>KM/hari &amp; medan operasional</strong> lalu menyesuaikan budget menggunakan 4 pilihan level rekomendasi di atas.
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
    document.querySelectorAll('#mcCpkStdBody tr[data-pick-cat]').forEach(tr => {
      tr.classList.toggle('selected', tr.getAttribute('data-pick-cat') === catKey);
    });
    if (!cat || otr <= 0) {
      getEl('mcUnitCaption').textContent = 'Pilih kategori unit dan isi harga OTR terlebih dahulu.';
      getEl('mcBudgetPreviewHint').textContent = `Budget LPHS = ${lphsPct}% × OTR (Total selama ${years} tahun sewa).`;
      getEl('mcKmBadge').textContent = 'KM/thn: -';
      getEl('mcLockBanner').innerHTML = '🔒 <strong>KUNCI KUOTA KM KONTRAK:</strong> Pilih kategori &amp; isi OTR untuk melihat batas KM/hari &amp; total KM selama masa sewa.';
      getEl('mcLblTotalBudget').innerHTML = `Total Budget Sewa (<span id="mcLblPct1">${lphsPct}</span>% OTR • ${years} Thn)`;
      getEl('mcOutLphsTotal').textContent = 'Rp 0';
      getEl('mcOutLphsBudget').innerHTML = 'Rp 0 <small>/thn</small>';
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
      getEl('mcOutPctOtrLbl').textContent = `% OTR Selama ${years} Thn (Target ≤ ${lphsPct}%)`;
      getEl('mcOutPctOtr').textContent = '0.00%';
      getEl('mcNewTbody').innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-dim);">Belum ada perhitungan.</td></tr>';
      getEl('mcHabitRefTbody').innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-dim);">Belum ada referensi habit.</td></tr>';
      getEl('mcUsedTbody').innerHTML = '<tr><td colspan="2" style="text-align:center;color:var(--text-dim);">Belum ada perhitungan.</td></tr>';
      getEl('mcWaText').value = 'Pilih kategori & isi OTR unit untuk melihat kunci kuota KM LPHS & kebutuhan ban aktual.';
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

    getEl('mcTireSetHint').textContent = `Satuan ${formatRp(tirePrice)}/pcs → 1 set (${tireQty} ban) = ${formatRp(tirePrice * tireQty)}`;

    const tireCostPerKm = (tireMode === 'per_set' ? tireQty : 1) * (tirePrice / tireLife);
    // 1% OTR is TOTAL budget across the entire rental duration (NOT per year!)
    const lphsBudgetTotal = otr * (lphsPct / 100);
    const lphsBudgetYear = lphsBudgetTotal / years;
    const cpkAgainstLphs = lphsScope === 'service_only' ? cpkBase : (cpkBase + tireCostPerKm);
    const maxKmContractLphs = cpkAgainstLphs > 0 ? lphsBudgetTotal / cpkAgainstLphs : 0;
    const maxKmYearLphs = maxKmContractLphs / years;
    const maxKmDayLphs = maxKmContractLphs / (years * 365);

    getEl('mcBudgetPreviewHint').textContent = `Total ${years} thn = ${formatRp(lphsBudgetTotal)} (≈ ${formatRp(lphsBudgetYear)}/thn)`;
    getEl('mcUnitCaption').textContent = `${unitName} (${cat.label}) • OTR: ${formatRp(otr)} • Budget ${lphsPct}% (${years} Thn): ${formatRp(lphsBudgetTotal)}`;
    getEl('mcLblTotalBudget').innerHTML = `Total Budget Sewa (<span id="mcLblPct1">${lphsPct}</span>% OTR • ${years} Thn)`;
    getEl('mcOutLphsTotal').textContent = formatRp(lphsBudgetTotal);
    getEl('mcOutLphsBudget').innerHTML = `${formatRp(lphsBudgetYear)} <small>/thn</small>`;
    getEl('mcOutMaxKmDay').innerHTML = `${maxKmDayLphs.toFixed(1)} <small>km/hr</small>`;
    getEl('mcLblMaxKmContract').textContent = `🔒 Kunci Total KM (${years} Thn)`;
    getEl('mcOutMaxKmContract').innerHTML = `${formatNumber(Math.round(maxKmContractLphs))} <small>km</small>`;

    const tireLockKm = lphsTireQuota > 0 ? (lphsTireQuota / (tireMode === 'per_set' ? tireQty : 1)) * tireLife : 0;
    const tireLockDay = tireLockKm / years / 365;
    getEl('mcLockBanner').innerHTML = `🔒 <strong>KUNCI KUOTA KM AGAR MENYENTUH BUDGET ${lphsPct}% OTR SELAMA ${years} THN (${formatRp(lphsBudgetTotal)} total ≈ ${formatRp(lphsBudgetYear)}/thn):</strong> Unit hanya boleh jalan <strong>${maxKmDayLphs.toFixed(1)} km/hari</strong> (${formatNumber(Math.round(maxKmYearLphs))} km/thn → Total <strong>${formatNumber(Math.round(maxKmContractLphs))} km</strong> selama ${years} thn, pada CPK ${formatRp(cpkAgainstLphs)}/km). <br><small style="color:#cbd5e1;">Batas jatah ${lphsTireQuota} ban (@ ${formatNumber(tireLife)} km/ganti) = maks. ${formatNumber(Math.round(tireLockKm))} km / ${years} thn (≈ ${tireLockDay.toFixed(1)} km/hr).</small>`;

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
          <td class="num"><strong>${formatRp(lphsBudgetTotal)}</strong><br><small style="color:var(--text-dim);">(${formatRp(lphsBudgetYear)}/thn)</small></td>
          <td class="num">${lphsPct.toFixed(2)}%</td>
          <td class="num"><strong>${lockedBanKontrak.toFixed(1)} pcs</strong><br><small style="color:var(--text-dim);">(${lockedFullSwaps}× ganti = ${lockedBanPenuh} ban)</small></td>
          <td><span class="badge badge-green">Batas Kunci Kontrak</span></td>
        </tr>
      `;
      const waRefLines = [
        `- 🔒 KUNCI ${lphsPct}% OTR: Maks ${maxKmDayLphs.toFixed(1)} km/hr (${formatNumber(Math.round(maxKmContractLphs))} km/${years}thn) → Budget PAS ${formatRp(lphsBudgetTotal)} total`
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
        if (pctCompare > lphsPct * 1.2 || gapBanRef > 0.5) {
          const notes = [];
          if (pctCompare > lphsPct) notes.push(`Over ${lphsPct}% LPHS`);
          if (gapBanRef > 0.5) notes.push(`Kurang ${gapBanRef.toFixed(1)} pcs ban`);
          badge = `<span class="badge ${pctCompare > lphsPct * 1.2 || gapBanRef >= 4 ? 'badge-red' : 'badge-yellow'}">${notes.join(' • ')}</span>`;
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
      getEl('mcOutPctOtrLbl').textContent = `% OTR Selama ${years} Thn (Target ≤ ${lphsPct}%)`;
      getEl('mcOutPctOtr').textContent = `${normalComparePct.toFixed(2)}%`;
      getEl('mcNewTbody').innerHTML = tbodyHtml;
      getEl('mcHabitRefTbody').innerHTML = habitRowsHtml;

      const box = getEl('mcStatusCallout');
      const scopeLabel = lphsScope === 'service_only' ? 'Service saja (Ban terpisah)' : 'Service + Ban gabungan';
      const maxKmText = `${maxKmDayLphs.toFixed(1)} km/hari (${formatNumber(Math.round(maxKmContractLphs))} km / ${years} thn)`;
      if (normalComparePct <= lphsPct && gapTirePcs <= 0) {
        box.className = 'callout ok';
        box.textContent = `[${scopeLabel}] Masuk budget LPHS ${lphsPct}% OTR selama ${years} thn (${formatRp(lphsBudgetTotal)}) & jatah ${lphsTireQuota} ban cukup. Batas kunci kuota: ≤ ${maxKmText}.`;
      } else {
        box.className = gapTirePcs > 0 || normalComparePct > lphsPct * 1.2 ? 'callout danger' : 'callout warn';
        const banMsg = gapTirePcs > 0
          ? `Jatah LPHS ${lphsTireQuota} ban KURANG ${gapTirePcs.toFixed(1)} pcs (${fullTireSwaps}× ganti penuh = ${fullTirePcs} ban di ${formatNumber(totalKmContract)} km, defisit ≈ ${formatRp(gapTirePcs * tirePrice)}).`
          : `Jatah ${lphsTireQuota} ban cukup.`;
        const svcMsg = normalComparePct > lphsPct
          ? `Biaya ${years} thn mencapai ${normalComparePct.toFixed(2)}% OTR (melebihi plafon ${lphsPct}% = ${formatRp(lphsBudgetTotal)}; batas kunci kuota = ${maxKmText}).`
          : `Biaya ${years} thn ${normalComparePct.toFixed(2)}% OTR (Masuk plafon ${lphsPct}%).`;
        box.textContent = `[${scopeLabel}] ${svcMsg} ${banMsg}`;
      }

      const cpkEffNormal = kmYear > 0 ? normalResult.totYear / kmYear : 0;
      getEl('mcWaText').value = [
        `🧮 *KUNCI KUOTA KM LPHS (${lphsPct}% OTR SELAMA ${years} THN) & BAN AKTUAL*`,
        `Merek/Tipe     : ${unitName} (${cat.label})`,
        `OTR            : ${formatRp(otr)}`,
        `Budget ${lphsPct}% OTR : *${formatRp(lphsBudgetTotal)}* total ${years} thn (≈ ${formatRp(lphsBudgetYear)}/thn)`,
        `🔒 *KUNCI KM KONTRAK:* Wajib / Maks. *${maxKmDayLphs.toFixed(1)} km/hari* (${formatNumber(Math.round(maxKmYearLphs))} km/thn → Total *${formatNumber(Math.round(maxKmContractLphs))} km* selama ${years} thn)`,
        ``,
        `📍 *Simulasi Habit Input (${Math.round(kmDay)} km/hari):*`,
        `- Jarak / Thn      : ${formatNumber(kmYear)} km/thn`,
        `- Total KM (${years} Thn) : *${formatNumber(totalKmContract)} km*`,
        `- Service (${years} Thn)  : ${formatRp(normalResult.svcTotal)} (${formatRp(normalResult.svcYear)}/thn | ${(normalResult.svcTotal / otr * 100).toFixed(2)}% OTR)`,
        `- Ban (tiap ${formatNumber(tireLife)} km): *${(totalKmContract / tireLife).toFixed(2)} set = ${totalTirePcsContract.toFixed(1)} pcs* (${fullTireSwaps}× ganti penuh = ${fullTirePcs} ban)`,
        `- Vs Jatah LPHS (${lphsTireQuota} ban): ${gapTirePcs > 0 ? `*KURANG ${gapTirePcs.toFixed(1)} pcs* (≈ ${formatRp(gapTirePcs * tirePrice)})` : 'Cukup'}`,
        ``,
        `📊 *Referensi Kuota Kunci vs Habit Lapangan (${years} Thn):*`,
        ...waRefLines,
        ``,
        `📌 *KOMITMEN LPHS:* Budget ${lphsPct}% OTR selama ${years} thn (${formatRp(lphsBudgetTotal)}) hanya cukup untuk total jalan *${formatNumber(Math.round(maxKmContractLphs))} km* (${maxKmDayLphs.toFixed(1)} km/hari). Jika user jalan ${Math.round(kmDay)} km/hari (${formatNumber(totalKmContract)} km/${years} thn), jatah ban wajib *${Math.ceil(totalTirePcsContract)} pcs* dan budget/tarif wajib menyesuaikan.`
      ].join('\n');

      getEl('mcMgmtDynamicBox').innerHTML = `<strong>3. Simulasi Cek Cepat BD &harr; User (${esc(unitName)} • ${years} Thn):</strong><br/><em>&ldquo;Dengan budget standar ${lphsPct}% OTR (${formatRp(lphsBudgetTotal)} / ${years} thn), kuota optimal unit hanya <strong>${maxKmDayLphs.toFixed(1)} km/hari</strong> (${formatNumber(Math.round(maxKmContractLphs))} km). Jika habit pemakaian user di lapangan mencapai <strong>${Math.round(kmDay)} km/hari</strong> (${formatNumber(totalKmContract)} km / ${years} thn), maka estimasi budget service-nya menjadi <strong>${formatRp(normalResult.svcTotal)}</strong> (${(normalResult.svcTotal / otr * 100).toFixed(2)}% OTR) dan kebutuhan ban menjadi <strong>${totalTirePcsContract.toFixed(1)} pcs</strong> (${fullTireSwaps}× ganti penuh = ${fullTirePcs} ban vs jatah awal ${lphsTireQuota} ban).&rdquo;</em>`;

      latestSnapshot = {
        unitName,
        category: cat.label,
        otr,
        kmYear,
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
      getEl('mcOutKmDay').innerHTML = `${Math.round(kmDay)} <small>km/hr</small>`;
      getEl('mcOutPctOtrLbl').textContent = `% OTR Selama ${years} Thn (Target ≤ ${lphsPct}%)`;
      getEl('mcOutPctOtr').textContent = `${pctCompare.toFixed(2)}%`;

      getEl('mcUsedTbody').innerHTML = `
        <tr><td>Level Habit Pemakaian</td><td class="num"><strong>${lvl.name}</strong> (${Math.round(kmDay)} km/hr &bull; ×${lvl.mult.toFixed(1)})</td></tr>
        <tr><td>Budget LPHS (${lphsPct}% OTR • ${years} Thn) [${scopeLabel}]</td><td class="num"><strong>${formatRp(lphsBudgetTotal)}</strong> (${formatRp(lphsBudgetYear)}/thn • Maks ${maxKmDayLphs.toFixed(1)} km/hr)</td></tr>
        <tr><td>Service Rekomendasi (${years} Thn • ${svcObj.svcCount.toFixed(1)}×/thn)</td><td class="num">${formatRp(svcTotal)} (${formatRp(svcYear)}/thn)</td></tr>
        <tr><td>Kebutuhan Ban Kontrak (${years} thn @ ${formatNumber(tireLife)} km)</td><td class="num">${totalTirePcsContract.toFixed(1)} pcs (${fullTireSwaps}× ganti = ${fullTirePcs} ban) vs Jatah ${lphsTireQuota}</td></tr>
        <tr><td><strong>Total Maint + Ban (${years} Thn)</strong></td><td class="num"><strong>${formatRp(totYear * years)}</strong> (${formatRp(totYear)}/thn)</td></tr>
        <tr><td>Selisih ${years} Thn vs Budget LPHS ${lphsPct}% OTR</td><td class="num" style="color:${diffLphs > 0 ? 'var(--kalla-red)' : 'var(--kalla-emerald-bright)'};">${diffLphs > 0 ? '+' : ''}${formatRp(diffLphs)}</td></tr>
        <tr><td>% OTR Selama ${years} Thn (${lphsScope === 'service_only' ? 'Service saja' : 'Service+Ban'})</td><td class="num">${pctCompare.toFixed(2)}%</td></tr>
      `;

      const box = getEl('mcStatusCallout');
      if (pctCompare <= lphsPct) {
        box.className = 'callout ok';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR selama ${years} thn. Masih masuk plafon LPHS ${lphsPct}% OTR (${formatRp(lphsBudgetTotal)}).`;
      } else if (pctCompare <= lphsPct * 1.2) {
        box.className = 'callout warn';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR selama ${years} thn. Melebihi batas ${lphsPct}% (${maxKmDayLphs.toFixed(1)} km/hr); perlu penyesuaian tarif.`;
      } else {
        box.className = 'callout danger';
        box.textContent = `[${scopeLabel}] Used Car habit ${lvl.name} (${Math.round(kmDay)} km/hr) → ${pctCompare.toFixed(2)}% OTR selama ${years} thn (+${formatRp(diffLphs)} di atas plafon ${lphsPct}% = ${formatRp(lphsBudgetTotal)}). Wajib tambah budget / adjust harga sewa atau batasi KM ≤ ${maxKmDayLphs.toFixed(1)} km/hr!`;
      }

      getEl('mcWaText').value = [
        `🧮 *ANALISA LPHS USED CAR (${lphsPct}% OTR SELAMA ${years} THN) & HABIT KM*`,
        `Merek/Tipe     : ${unitName}`,
        `OTR            : ${formatRp(otr)} | Budget LPHS ${lphsPct}% (${years} thn): ${formatRp(lphsBudgetTotal)} (${formatRp(lphsBudgetYear)}/thn)`,
        `ODO Aktual     : ${formatNumber(odo)} km (Umur ${age} thn)`,
        `Habit Aktual   : ${formatNumber(kmYear)} km/thn (${Math.round(kmDay)} km/hr • Level ${lvl.name})`,
        ``,
        `Kebutuhan Selama ${years} Thn : ${formatRp(totYear * years)} (Service ${formatRp(svcTotal)} + Ban ${formatRp(tire.costYear * years)})`,
        `- CPK Efektif : ${formatRp(cpkEff)}/km | % OTR (${years} thn): ${pctCompare.toFixed(2)}%`,
        `- Kunci Kuota ${lphsPct}% OTR hanya cukup sampai *${maxKmDayLphs.toFixed(1)} km/hari* (${formatNumber(Math.round(maxKmContractLphs))} km/${years} thn)`,
        ``,
        `📌 *Catatan:* ${box.textContent}`
      ].join('\n');

      getEl('mcMgmtDynamicBox').innerHTML = `<strong>3. Simulasi Cek Cepat BD &harr; User (${esc(unitName)} • Used Car):</strong><br/><em>&ldquo;Berdasarkan ODO aktual, habit unit ini adalah <strong>${Math.round(kmDay)} km/hari</strong> (${formatNumber(kmYear)} km/thn). Pada plafon ${lphsPct}% OTR (${formatRp(lphsBudgetTotal)} / ${years} thn), kuota standarnya <strong>${maxKmDayLphs.toFixed(1)} km/hari</strong>. Dengan habit aktual tersebut, estimasi kebutuhan service ${years} thn adalah <strong>${formatRp(svcTotal)}</strong> (${(svcTotal / otr * 100).toFixed(2)}% OTR) dan kebutuhan ban <strong>${totalTirePcsContract.toFixed(1)} pcs</strong>.&rdquo;</em>`;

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

    document.querySelectorAll('#mcCpkStdBody tr[data-pick-cat]').forEach(tr => {
      tr.addEventListener('click', () => {
        const key = tr.getAttribute('data-pick-cat');
        getEl('mcCategory').value = key;
        const cat = CATEGORY_MAP[key];
        if (cat) getEl('mcTireQty').value = cat.defaultTires;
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

    [
      'mcUnitName', 'mcOtr', 'mcLphsPct', 'mcDuration', 'mcLphsTireQuota', 'mcCpkCustom',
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
      if (!confirm('Hapus semua daftar perbandingan merek tersimpan?')) return;
      window.KallaStore.saveBenchmarks([]);
      renderBenchmarks();
    });

    getEl('mcPrintBtn').addEventListener('click', () => {
      const html = `
        <p><strong>${esc(getEl('mcUnitCaption').textContent)}</strong></p>
        <div style="background:#f0fdf4;border:1px solid #86efac;padding:10px;border-radius:6px;margin-bottom:10px;">
          ${getEl('mcLockBanner').innerHTML}
        </div>
        <pre style="font-family:monospace;white-space:pre-wrap;background:#f8fafc;padding:12px;border:1px solid #cbd5e1;border-radius:6px;">${esc(getEl('mcWaText').value)}</pre>
        <h2>Panduan Hitung Mandiri BD &amp; Marketing</h2>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;padding:10px;border-radius:6px;">
          <p><strong>1. Pola Biaya Periodik:</strong> Service berjalan periodik (10.000 KM / 6 Bln) &amp; ban tiap 40.000 KM — total biaya mengikuti KM aktual selama masa sewa.</p>
          <p><strong>2. Validasi Habit User:</strong> Apabila pemakaian user melebihi batas kuota 1% OTR, tim BD/Marketing dapat mengonfirmasi KM/hari user lalu memilih level rekomendasi yang sesuai.</p>
          <p>${getEl('mcMgmtDynamicBox').innerHTML}</p>
        </div>
      `;
      printDocument('Panduan Hitung Mandiri BD & Rekomendasi Maintenance', html);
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

