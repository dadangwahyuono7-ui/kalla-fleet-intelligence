/* js/mod-logistik.js - Logistik CPK, Tarif Ritase/Tonase PP, BEP Fixed Cost & Profit Simulator */
window.KallaModLogistik = (() => {
  const { formatRp, formatNumber, num, esc, copyText, toast } = window.KallaUtils;
  const { KEYS, readJSON, writeJSON } = window.KallaStore;

  const DEFAULT_PROFILES = {
    traga:   { label: 'Pick Up / Traga',       bbmType: 'biosolar', fuelPrice: 6800,  kmPerLiter: 9.0, svcKm: 140, banKm: 60,  fixedMonth: 6000000,  driver: 120000, uangJalan: 75000,  toll: 30000,  margin: 20, distance: 60,  payload: 1500,  minPayload: 1500,  profitTarget: 4000000 },
    engkel:  { label: 'Engkel / CDE',          bbmType: 'biosolar', fuelPrice: 6800,  kmPerLiter: 7.0, svcKm: 180, banKm: 110, fixedMonth: 9000000,  driver: 150000, uangJalan: 100000, toll: 80000,  margin: 20, distance: 120, payload: 3000,  minPayload: 3000,  profitTarget: 8000000 },
    cdd:     { label: 'CDD / CDDL Box',        bbmType: 'biosolar', fuelPrice: 6800,  kmPerLiter: 5.8, svcKm: 200, banKm: 160, fixedMonth: 12500000, driver: 200000, uangJalan: 150000, toll: 120000, margin: 20, distance: 120, payload: 5000,  minPayload: 5000,  profitTarget: 12000000 },
    fuso:    { label: 'Fuso / Box FVM',        bbmType: 'dexlite',  fuelPrice: 14300, kmPerLiter: 4.0, svcKm: 240, banKm: 260, fixedMonth: 20000000, driver: 350000, uangJalan: 300000, toll: 250000, margin: 22, distance: 300, payload: 10000, minPayload: 10000, profitTarget: 18000000 },
    tronton: { label: 'Wingbox Tronton (Axor)', bbmType: 'dexlite', fuelPrice: 14300, kmPerLiter: 3.2, svcKm: 280, banKm: 420, fixedMonth: 32000000, driver: 500000, uangJalan: 450000, toll: 450000, margin: 25, distance: 350, payload: 20000, minPayload: 20000, profitTarget: 28000000 }
  };

  const BUILTIN_ROUTES = {
    'sby_sidoarjo': { name: 'Surabaya – Sidoarjo / Gresik (Dalam Kota)', distance: 60,  distanceBack: 60,  toll: 30000,  tonaseRate: 450,  tonaseMinWeight: 2000, loadHours: 2 },
    'sby_pasuruan': { name: 'Surabaya – Pasuruan / Mojokerto',           distance: 120, distanceBack: 120, toll: 80000,  tonaseRate: 650,  tonaseMinWeight: 3000, loadHours: 3 },
    'sby_semarang': { name: 'Surabaya – Semarang (Tol Trans-Jawa)',       distance: 350, distanceBack: 350, toll: 380000, tonaseRate: 1100, tonaseMinWeight: 5000, loadHours: 4 },
    'sby_jakarta':  { name: 'Surabaya – Jakarta (Tol Trans-Jawa)',        distance: 780, distanceBack: 780, toll: 820000, tonaseRate: 1850, tonaseMinWeight: 10000, loadHours: 5 },
    'sby_bali':     { name: 'Surabaya – Denpasar Bali (Lintas Selat)',   distance: 420, distanceBack: 420, toll: 240000, tonaseRate: 1450, tonaseMinWeight: 8000, loadHours: 5 },
    'sby_lombok':   { name: 'Surabaya – Mataram Lombok (NTB)',           distance: 520, distanceBack: 520, toll: 240000, tonaseRate: 1800, tonaseMinWeight: 8000, loadHours: 6 }
  };

  let truckProfiles = { ...DEFAULT_PROFILES, ...(readJSON(KEYS.TRUCK_PROFILES, {}) || {}) };
  let routePresets = { ...BUILTIN_ROUTES, ...(readJSON(KEYS.ROUTE_PRESETS, {}) || {}) };
  let latestCalc = null;
  let mounted = false;

  const g = id => document.getElementById(id);

  function renderMarkup(root) {
    root.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Logistik CPK, Tarif PP &amp; Profit Simulator <span class="tag green">Belajar &amp; Simulasi</span></div>
            <div class="card-sub">Simulasi biaya operasional truk per KM &amp; per Ritase (BBM, Supir, Uang Jalan, Service, Ban, Biaya Tetap Bulanan) hingga tarif jual/kg dan titik impas (BEP).</div>
          </div>
          <div class="btn-row">
            <select id="lgTruckProfile" style="width:auto;">
              <option value="traga">Profil: Pick Up / Traga</option>
              <option value="engkel" selected>Profil: Engkel / CDE</option>
              <option value="cdd">Profil: CDD / CDDL Box</option>
              <option value="fuso">Profil: Fuso / Box FVM</option>
              <option value="tronton">Profil: Wingbox Tronton (Axor)</option>
              <option value="custom">Custom</option>
            </select>
            <button type="button" class="btn btn-sm" id="lgSaveProfBtn">Simpan Profil</button>
            <button type="button" class="btn btn-sm" id="lgResetProfBtn">Reset Profil</button>
            <button type="button" class="btn btn-sm btn-gold" id="lgPdfBtn">Download PDF</button>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div>
          <!-- RUTE & PRESET -->
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">1. Rute Simulasi &amp; Preset Surabaya/Luar Kota</div></div>
              <span class="tag">Rute</span>
            </div>
            <div class="form-grid">
              <div class="field">
                <label for="lgRouteName">Nama Rute</label>
                <input id="lgRouteName" type="text" placeholder="Contoh: Surabaya - Semarang" value="Surabaya – Pasuruan / Mojokerto" />
              </div>
              <div class="field">
                <label for="lgRoutePreset">Muat Preset Rute (Klik untuk Belajar)</label>
                <select id="lgRoutePreset"><option value="none">-- Pilih Rute --</option></select>
              </div>
            </div>
            <div class="btn-row" style="margin-top:8px;">
              <button type="button" class="btn btn-sm btn-primary" id="lgSaveRouteBtn">Simpan Rute Ini</button>
              <button type="button" class="btn btn-sm btn-danger" id="lgDelRouteBtn">Hapus Preset</button>
            </div>
          </div>

          <!-- PARAMETER BBM & MARGIN -->
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">2. BBM, Konsumsi &amp; Aturan Tarif PP</div></div>
              <div class="seg-group" id="lgBbmPills">
                <button type="button" class="seg-btn active" data-bbm="biosolar">Biosolar</button>
                <button type="button" class="seg-btn" data-bbm="dexlite">Dexlite</button>
                <button type="button" class="seg-btn" data-bbm="pertaminaDex">Pert. Dex</button>
                <button type="button" class="seg-btn" data-bbm="custom">Custom</button>
              </div>
            </div>
            <div class="form-grid">
              <div class="field"><label for="lgFuelPrice">Harga BBM / Liter</label><input id="lgFuelPrice" type="number" value="6800" /></div>
              <div class="field"><label for="lgKmPerLiter">Konsumsi (KM / Liter)</label><input id="lgKmPerLiter" type="number" step="0.1" value="7" /></div>
              <div class="field"><label for="lgMargin">Target Margin (%)</label><input id="lgMargin" type="number" step="0.5" value="20" /></div>
              <div class="field"><label for="lgFuelInc">Simulasi BBM Naik (%)</label><input id="lgFuelInc" type="number" step="1" value="10" /></div>
            </div>
            <div class="form-grid">
              <div class="field">
                <label for="lgTripPayMode">Sistem Supir &amp; Uang Jalan</label>
                <select id="lgTripPayMode">
                  <option value="paket_pp" selected>Paket PP (Supir &amp; UJ 1&times;/PP, Tol 2&times;)</option>
                  <option value="per_arah">Per Arah (Supir, UJ &amp; Tol 2&times; untuk PP)</option>
                </select>
              </div>
              <div class="field">
                <label for="lgBackhaulRule">Perhitungan Tarif Saat Pulang Kosong</label>
                <select id="lgBackhaulRule">
                  <option value="cover_pp" selected>Tarif Pergi Menanggung Pulang PP (Aman)</option>
                  <option value="one_way">Hitung Biaya Searah Saja (Ada muatan balik)</option>
                </select>
              </div>
            </div>
          </div>

          <!-- BIAYA NON-BBM & FIXED BULANAN -->
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">3. Operasional Non-BBM, Maint &amp; Biaya Tetap Unit</div></div>
              <span class="tag">Cost Structure</span>
            </div>
            <div class="form-grid cols-3">
              <div class="field"><label for="lgDriver">Supir / Rit (Rp)</label><input id="lgDriver" type="number" value="150000" /></div>
              <div class="field"><label for="lgUangJalan">Uang Jalan / Rit</label><input id="lgUangJalan" type="number" value="100000" /></div>
              <div class="field"><label for="lgToll">Tol + Parkir / Arah</label><input id="lgToll" type="number" value="80000" /></div>
              <div class="field"><label for="lgSvcKm">Cadangan Service / KM</label><input id="lgSvcKm" type="number" value="180" /></div>
              <div class="field"><label for="lgOtherKm">Cadangan Ban / KM</label><input id="lgOtherKm" type="number" value="110" /></div>
              <div class="field"><label for="lgFixedMonth">Biaya Tetap Unit / Bln</label><input id="lgFixedMonth" type="number" value="9000000" /></div>
              <div class="field"><label for="lgHoursDay">Jam Kerja / Hari</label><input id="lgHoursDay" type="number" value="14" /></div>
              <div class="field"><label for="lgAvgSpeed">Kecepatan (km/jam)</label><input id="lgAvgSpeed" type="number" value="40" /></div>
              <div class="field"><label for="lgLoadHours">Bongkar Muat (jam)</label><input id="lgLoadHours" type="number" step="0.5" value="3" /></div>
            </div>
            <div class="form-grid">
              <div class="field"><label for="lgDemurrageHrs">Demurrage / Tunggu (jam)</label><input id="lgDemurrageHrs" type="number" step="0.5" value="0" /></div>
              <div class="field"><label for="lgDemurrageRate">Biaya Demurrage / Jam</label><input id="lgDemurrageRate" type="number" value="50000" /></div>
            </div>
            <div class="hint">Biaya Tetap / Bln = Sewa / Cicilan unit + STNK/KIR + Asuransi + GPS (isi 0 jika hanya ingin hitung biaya jalan).</div>
          </div>

          <!-- MUATAN, TONASE & TARGET -->
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">4. Jarak (PP), Muatan &amp; Target Bulanan</div></div>
              <span class="tag gold">Revenue</span>
            </div>
            <div class="form-grid cols-3">
              <div class="field"><label for="lgDistGo">Jarak Pergi (km)</label><input id="lgDistGo" type="number" value="120" /></div>
              <div class="field"><label for="lgDistBack">Jarak Pulang (km)</label><input id="lgDistBack" type="number" value="120" /></div>
              <div class="field"><label for="lgFullLoad">Kapasitas Full (kg)</label><input id="lgFullLoad" type="number" value="3000" /></div>
              <div class="field"><label for="lgPayGo">Muatan Pergi (kg)</label><input id="lgPayGo" type="number" value="3000" /></div>
              <div class="field"><label for="lgPayBack">Muatan Pulang (kg)</label><input id="lgPayBack" type="number" value="0" /></div>
              <div class="field"><label for="lgTonRate">Tarif Tonase (Rp/kg)</label><input id="lgTonRate" type="number" value="650" /></div>
              <div class="field"><label for="lgTonMin">Min. Berat Tonase (kg)</label><input id="lgTonMin" type="number" value="0" /></div>
              <div class="field"><label for="lgProfitTarget">Target Profit / Bln</label><input id="lgProfitTarget" type="number" value="8000000" /></div>
              <div class="field"><label for="lgWorkDays">Hari Kerja / Bln</label><input id="lgWorkDays" type="number" value="24" /></div>
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="lgTripsDay">Rata-rata Ritase PP per Hari</label>
              <input id="lgTripsDay" type="number" value="1" step="0.5" />
            </div>
          </div>
        </div>

        <div>
          <!-- HERO CPK OUTPUT -->
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Hasil Hitungan Tarif &amp; Kelayakan Kontrak</div>
                <div class="card-sub">Kombinasi Biaya Variabel (BBM + Svc + Ban), Biaya Langsung Ritase, &amp; Biaya Tetap Bulanan.</div>
              </div>
              <span class="tag green" id="lgBbmChip">BBM: Rp 0/km</span>
            </div>

            <div class="hero-result">
              <div class="metric-grid cols-4" style="margin-top:0;">
                <div class="metric-box"><div class="metric-lbl">Variabel / KM (BBM+Maint)</div><div class="metric-val num" id="lgOutCpk">Rp 0 <small>/km</small></div></div>
                <div class="metric-box"><div class="metric-lbl">Modal Penuh / Rit PP</div><div class="metric-val num" id="lgOutTripCost">Rp 0</div></div>
                <div class="metric-box"><div class="metric-lbl">Modal / kg (Basis Muatan)</div><div class="metric-val num" id="lgOutCostKg">Rp 0</div></div>
                <div class="metric-box" style="border-color:rgba(16,185,129,0.5);"><div class="metric-lbl">Tarif Jual / kg (+Margin)</div><div class="metric-val num" id="lgOutSellKg" style="color:var(--kalla-emerald-bright);">Rp 0</div></div>
              </div>
              <div class="metric-grid cols-4">
                <div class="metric-box"><div class="metric-lbl">BBM / km</div><div class="metric-val num" id="lgOutFuelKm">Rp 0</div></div>
                <div class="metric-box"><div class="metric-lbl">Maint (Svc+Ban) / km</div><div class="metric-val num" id="lgOutNonFuelKm">Rp 0</div></div>
                <div class="metric-box"><div class="metric-lbl">Waktu 1 Rit PP</div><div class="metric-val num" id="lgOutHours">0 jam</div></div>
                <div class="metric-box"><div class="metric-lbl">Kapasitas Max / Hari</div><div class="metric-val num" id="lgOutMaxTrips">0 rit</div></div>
              </div>
            </div>

            <!-- EDUKATIF: BEDAH RUMUS & LOGIKA SAAT INI -->
            <div class="callout ok" id="lgExplainBox" style="margin-bottom:10px;">Memuat penjelasan rumus...</div>

            <!-- ROUND TRIP & TONASE VS RETASE -->
            <div class="grid-equal">
              <div class="metric-box" style="padding:12px;">
                <div class="card-title" style="margin-bottom:6px;">Simulasi 1× Round Trip (PP)</div>
                <div class="metric-lbl">Total Jarak PP: <strong id="lgPpDist">0 km</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Biaya Jalan PP (BBM+Maint+Rit): <strong id="lgPpCost">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Beban Fixed Unit / Rit: <strong id="lgPpFixedRit">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Est. Revenue Jual PP: <strong id="lgPpRev">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Net Profit PP (Setelah Fixed): <strong id="lgPpProfit" style="color:var(--kalla-emerald-bright);">Rp 0</strong></div>
              </div>

              <div class="metric-box" style="padding:12px;">
                <div class="card-title" style="margin-bottom:6px;">Komparasi Tonase vs Retase</div>
                <div class="metric-lbl">Berat Ditagih: <strong id="lgTonWeight">0 kg</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Pendapatan Tarif Tonase: <strong id="lgTonPrice">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Tarif Rekomendasi PP (+Margin): <strong id="lgRetPrice">Rp 0</strong></div>
                <div class="callout" id="lgCompareNote" style="margin-top:8px;padding:6px 8px;">-</div>
              </div>
            </div>
          </div>

          <!-- TARGET PROFIT BULANAN, BEP & SENSITIVITAS BBM -->
          <div class="card">
            <div class="grid-equal">
              <div>
                <div class="card-title" style="margin-bottom:6px;">Proyeksi Bulanan &amp; BEP (<span id="lgTripsMoTag">24</span> Rit/Bln)</div>
                <div class="metric-lbl">Est. Omzet / Bln (Tarif Rekom.): <strong id="lgMoRev">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Est. Net Profit / Bln: <strong id="lgMoProfit">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">BEP Titik Impas (Tutup Fixed): <strong id="lgBepRit">0 rit/bln</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Tarif Min/kg Capai Target Profit: <strong id="lgNeedSellKg">Rp 0</strong></div>
              </div>
              <div>
                <div class="card-title" style="margin-bottom:6px;">Sensitivitas Kenaikan BBM (+<span id="lgIncTag">10</span>%)</div>
                <div class="metric-lbl">Variabel/KM Awal: <strong id="lgScenCpkOld">Rp 0/km</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Variabel/KM Baru: <strong id="lgScenCpkNew" style="color:var(--kalla-amber);">Rp 0/km</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Jual/kg Awal: <strong id="lgScenSellOld">Rp 0/kg</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Jual/kg Wajib Baru: <strong id="lgScenSellNew" style="color:var(--kalla-amber);">Rp 0/kg</strong></div>
              </div>
            </div>
          </div>

          <!-- LOAD FACTOR & FLEET COMPARE -->
          <div class="card">
            <div class="card-title" style="margin-bottom:8px;">Simulasi Load Factor &amp; Perbandingan 5 Kelas Truk (Rute Ini)</div>
            <div class="grid-equal">
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Load Factor (Pergi)</th><th class="num">Modal/kg</th><th class="num">Jual/kg</th></tr></thead>
                  <tbody id="lgLfBody"></tbody>
                </table>
              </div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Kelas Truk</th><th class="num">Var/KM</th><th class="num">Tarif/Rit PP</th><th class="num">Jual/kg</th></tr></thead>
                  <tbody id="lgFleetBody"></tbody>
                </table>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div><div class="card-title">Ringkasan WhatsApp Logistik</div></div>
              <button type="button" class="btn btn-sm btn-primary" id="lgCopyWaBtn">Copy WhatsApp</button>
            </div>
            <textarea id="lgWaText" class="wa-box" readonly></textarea>
          </div>
        </div>
      </div>
    `;
  }

  function refreshRouteOptions() {
    const sel = g('lgRoutePreset');
    while (sel.options.length > 1) sel.remove(1);
    Object.keys(routePresets).forEach(k => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = routePresets[k].name || k;
      sel.appendChild(opt);
    });
  }

  function applyProfile(name) {
    const p = truckProfiles[name];
    if (!p) return;
    setBbmType(p.bbmType || 'custom', false);
    if (p.fuelPrice != null) g('lgFuelPrice').value = p.fuelPrice;
    if (p.kmPerLiter != null) g('lgKmPerLiter').value = p.kmPerLiter;
    if (p.svcKm != null) g('lgSvcKm').value = p.svcKm;
    if (p.banKm != null) g('lgOtherKm').value = p.banKm;
    if (p.fixedMonth != null) g('lgFixedMonth').value = p.fixedMonth;
    if (p.driver != null) g('lgDriver').value = p.driver;
    if (p.uangJalan != null) g('lgUangJalan').value = p.uangJalan;
    if (p.toll != null) g('lgToll').value = p.toll;
    if (p.margin != null) g('lgMargin').value = p.margin;
    if (p.distance != null) {
      g('lgDistGo').value = p.distance;
      g('lgDistBack').value = p.distance;
    }
    if (p.payload != null) g('lgPayGo').value = p.payload;
    if (p.minPayload != null) g('lgFullLoad').value = p.minPayload;
    if (p.profitTarget != null) g('lgProfitTarget').value = p.profitTarget;
    compute();
  }

  function setBbmType(type, updatePrice = true) {
    document.querySelectorAll('#lgBbmPills .seg-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-bbm') === type);
    });
    if (updatePrice) {
      if (type === 'biosolar') g('lgFuelPrice').value = 6800;
      else if (type === 'dexlite') g('lgFuelPrice').value = 14300;
      else if (type === 'pertaminaDex') g('lgFuelPrice').value = 15000;
      compute();
    }
  }

  function compute() {
    const fuelPrice = num(g('lgFuelPrice').value);
    const kmPerLiter = Math.max(0.1, num(g('lgKmPerLiter').value));
    const marginPct = num(g('lgMargin').value);
    const fuelIncPct = num(g('lgFuelInc').value);
    const tripPayMode = g('lgTripPayMode').value;
    const backhaulRule = g('lgBackhaulRule').value;

    const driver = num(g('lgDriver').value);
    const uangJalan = num(g('lgUangJalan').value);
    const toll = num(g('lgToll').value);
    const svcKm = num(g('lgSvcKm').value);
    const banKm = num(g('lgOtherKm').value);
    const fixedMonth = num(g('lgFixedMonth').value);
    const hoursDay = num(g('lgHoursDay').value);
    const avgSpeed = num(g('lgAvgSpeed').value);
    const loadHrs = num(g('lgLoadHours').value);
    const demHrs = num(g('lgDemurrageHrs').value);
    const demRate = num(g('lgDemurrageRate').value);

    const distGo = Math.max(0, num(g('lgDistGo').value));
    const distBack = Math.max(0, num(g('lgDistBack').value));
    const fullLoad = num(g('lgFullLoad').value);
    const payGo = Math.max(0, num(g('lgPayGo').value));
    const payBack = Math.max(0, num(g('lgPayBack').value));
    const tonRate = num(g('lgTonRate').value);
    const tonMin = num(g('lgTonMin').value);

    const profitTarget = num(g('lgProfitTarget').value);
    const workDays = Math.max(1, num(g('lgWorkDays').value));
    const tripsDay = Math.max(0.1, num(g('lgTripsDay').value));
    const tripsMonth = workDays * tripsDay;

    // 1. Variable cost per KM (BBM + Service + Ban)
    const fuelPerKm = fuelPrice > 0 && kmPerLiter > 0 ? fuelPrice / kmPerLiter : 0;
    const maintPerKm = svcKm + banKm;
    const varPerKm = fuelPerKm + maintPerKm;

    // 2. Round Trip vs One-way trip costs (Driver/UJ + Toll + Demurrage)
    const distPP = distGo + distBack;
    const ppTripDirectCost = tripPayMode === 'paket_pp'
      ? (driver + uangJalan + toll * (distBack > 0 ? 2 : 1) + demHrs * demRate)
      : ((driver + uangJalan + toll) * (distBack > 0 ? 2 : 1) + demHrs * demRate);
    const goTripDirectCost = driver + uangJalan + toll + demHrs * demRate;

    const varRoadCostPP = varPerKm * distPP + ppTripDirectCost;
    const varRoadCostGo = varPerKm * distGo + goTripDirectCost;
    const fixedPerRit = tripsMonth > 0 ? fixedMonth / tripsMonth : 0;

    // Cost basis for pricing tariff per kg
    const pricingModalTotal = backhaulRule === 'cover_pp'
      ? (varRoadCostPP + fixedPerRit)
      : (varRoadCostGo + fixedPerRit);
    const pricingWeight = backhaulRule === 'cover_pp'
      ? (payGo + payBack)
      : payGo;

    const marginFactor = 1 + Math.max(0, marginPct) / 100;
    const costPerKg = pricingWeight > 0 ? pricingModalTotal / pricingWeight : 0;
    const sellPerKg = costPerKg * marginFactor;

    // Time & max capacity
    const travelHrsPP = avgSpeed > 0 && distPP > 0 ? distPP / avgSpeed : 0;
    const totalHrsPP = travelHrsPP + loadHrs * (payBack > 0 ? 2 : 1) + demHrs;
    const maxTrips = hoursDay > 0 && totalHrsPP > 0 ? Math.max(1, Math.floor(hoursDay / totalHrsPP)) : 0;

    g('lgBbmChip').textContent = `BBM: ${formatRp(fuelPerKm)}/km`;
    g('lgOutCpk').innerHTML = `${formatRp(varPerKm)} <small>/km</small>`;
    g('lgOutTripCost').textContent = formatRp(varRoadCostPP + fixedPerRit);
    g('lgOutCostKg').textContent = formatRp(costPerKg);
    g('lgOutSellKg').textContent = formatRp(sellPerKg);
    g('lgOutFuelKm').textContent = formatRp(fuelPerKm);
    g('lgOutNonFuelKm').textContent = formatRp(maintPerKm);
    g('lgOutHours').textContent = `${totalHrsPP.toFixed(1)} jam`;
    g('lgOutMaxTrips').textContent = `${maxTrips} rit/hr`;

    // Round Trip realization
    const revGoRecommend = sellPerKg * (payGo + payBack);
    const netProfitPP = revGoRecommend - varRoadCostPP - fixedPerRit;
    g('lgPpDist').textContent = `${distPP} km (${distGo} + ${distBack})`;
    g('lgPpCost').textContent = formatRp(varRoadCostPP);
    g('lgPpFixedRit').textContent = formatRp(fixedPerRit);
    g('lgPpRev').textContent = formatRp(revGoRecommend);
    g('lgPpProfit').style.color = netProfitPP >= 0 ? 'var(--kalla-emerald-bright)' : 'var(--kalla-red)';
    g('lgPpProfit').textContent = formatRp(netProfitPP);

    // Educational dynamic explanation
    g('lgExplainBox').innerHTML = `
      <strong>Cara Baca Hitungan Ini (Rumus Praktis Logistik):</strong><br/>
      1) <strong>Variabel/KM:</strong> BBM ${formatRp(fuelPrice)} &divide; ${kmPerLiter} km/L = <strong>${formatRp(fuelPerKm)}/km</strong> + Maint (Svc ${formatRp(svcKm)} + Ban ${formatRp(banKm)}) = <strong>${formatRp(varPerKm)}/km</strong>.<br/>
      2) <strong>Biaya PP (${distPP} km):</strong> (${formatRp(varPerKm)} &times; ${distPP} km) + Supir/UJ/Tol PP (${formatRp(ppTripDirectCost)}) = <strong>${formatRp(varRoadCostPP)}</strong> + Fixed Unit/Rit <strong>${formatRp(fixedPerRit)}</strong> = Total Modal <strong>${formatRp(varRoadCostPP + fixedPerRit)}</strong>.<br/>
      3) <strong>Pembagi Muatan:</strong> ${backhaulRule === 'cover_pp' && payBack === 0 ? `Karena pulang kosong (0 kg), modal penuh PP dibagi muatan pergi <strong>${formatNumber(payGo)} kg</strong> → Modal <strong>${formatRp(costPerKg)}/kg</strong> &rarr; Jual (+${marginPct}%) = <strong>${formatRp(sellPerKg)}/kg</strong> (aman tidak tombok solar pulang!).` : `Total modal dibagi total muatan <strong>${formatNumber(pricingWeight)} kg</strong> → Jual <strong>${formatRp(sellPerKg)}/kg</strong>.`}
    `;

    // Tonase vs Retase
    let billWeight = payGo;
    if (tonMin > 0 && payGo > 0 && payGo < tonMin) billWeight = tonMin;
    if (payGo <= 0) billWeight = 0;
    const tonRevPP = tonRate * (billWeight + payBack);
    const cmpNote = g('lgCompareNote');
    g('lgTonWeight').textContent = `${formatNumber(billWeight + payBack)} kg`;
    g('lgTonPrice').textContent = formatRp(tonRevPP);
    g('lgRetPrice').textContent = formatRp(revGoRecommend);

    if (tonRevPP > 0 && revGoRecommend > 0) {
      const diffTon = tonRevPP - (varRoadCostPP + fixedPerRit);
      if (diffTon >= 0 && tonRevPP >= revGoRecommend) {
        cmpNote.className = 'callout ok';
        cmpNote.textContent = `Tarif pasar ${formatRp(tonRate)}/kg sudah UNTUNG (+${formatRp(diffTon)} net per PP) di atas tarif minimal.`;
      } else if (diffTon >= 0) {
        cmpNote.className = 'callout warn';
        cmpNote.textContent = `Tarif pasar ${formatRp(tonRate)}/kg masih profit (+${formatRp(diffTon)}/PP), tapi di bawah target margin ${marginPct}%.`;
      } else {
        cmpNote.className = 'callout danger';
        cmpNote.textContent = `HATI-HATI: Tarif ${formatRp(tonRate)}/kg RUGI ${formatRp(Math.abs(diffTon))}/PP terhadap modal penuh (BBM+Maint+Fixed).`;
      }
    } else {
      cmpNote.className = 'callout';
      cmpNote.textContent = 'Isi tarif tonase pasar & berat muatan untuk uji kelayakan.';
    }

    // Monthly projection & BEP
    const moRev = revGoRecommend * tripsMonth;
    const moNetProfit = (revGoRecommend - varRoadCostPP) * tripsMonth - fixedMonth;
    const contribMarginPerRit = revGoRecommend - varRoadCostPP;
    const bepRit = contribMarginPerRit > 0 && fixedMonth > 0 ? Math.ceil(fixedMonth / contribMarginPerRit) : 0;
    const needRevForTargetProfit = (varRoadCostPP * tripsMonth + fixedMonth + profitTarget) / (tripsMonth || 1);
    const needSellKg = pricingWeight > 0 ? needRevForTargetProfit / pricingWeight : 0;

    g('lgTripsMoTag').textContent = formatNumber(tripsMonth, 0);
    g('lgMoRev').textContent = formatRp(moRev);
    g('lgMoProfit').style.color = moNetProfit >= 0 ? 'var(--kalla-emerald-bright)' : 'var(--kalla-red)';
    g('lgMoProfit').textContent = formatRp(moNetProfit);
    g('lgBepRit').textContent = fixedMonth > 0 ? `${bepRit} rit PP/bln (tutup fixed ${formatRp(fixedMonth)})` : '0 (tanpa fixed cost)';
    g('lgNeedSellKg').textContent = `${formatRp(needSellKg)}/kg`;

    // BBM sensitivity
    const fuelKmNew = (fuelPrice * (1 + fuelIncPct / 100)) / kmPerLiter;
    const varKmNew = fuelKmNew + maintPerKm;
    const distUsed = backhaulRule === 'cover_pp' ? distPP : distGo;
    const roadNew = varKmNew * distUsed + (backhaulRule === 'cover_pp' ? ppTripDirectCost : goTripDirectCost) + fixedPerRit;
    const sellKgNew = pricingWeight > 0 ? (roadNew / pricingWeight) * marginFactor : 0;

    g('lgIncTag').textContent = fuelIncPct;
    g('lgScenCpkOld').textContent = `${formatRp(varPerKm)}/km`;
    g('lgScenCpkNew').textContent = `${formatRp(varKmNew)}/km`;
    g('lgScenSellOld').textContent = `${formatRp(sellPerKg)}/kg`;
    g('lgScenSellNew').textContent = `${formatRp(sellKgNew)}/kg`;

    // Load Factor table
    g('lgLfBody').innerHTML = [0.4, 0.6, 0.8, 1.0].map(f => {
      const kg = (fullLoad * f) + payBack;
      const mKg = kg > 0 ? pricingModalTotal / kg : 0;
      const sKg = mKg * marginFactor;
      return `<tr><td>${Math.round(f * 100)}% (${formatNumber(Math.round(fullLoad * f))} kg)</td><td class="num">${formatRp(mKg)}</td><td class="num">${formatRp(sKg)}</td></tr>`;
    }).join('');

    // Fleet Comparison (each truck uses ITS OWN Service/Ban/Driver/Fixed Cost!)
    g('lgFleetBody').innerHTML = ['traga', 'engkel', 'cdd', 'fuso', 'tronton'].map(k => {
      const p = truckProfiles[k] || DEFAULT_PROFILES[k];
      const fKmP = (p.fuelPrice || fuelPrice) / (p.kmPerLiter || 1);
      const varKmP = fKmP + (p.svcKm || svcKm) + (p.banKm || banKm);
      const tripDirP = tripPayMode === 'paket_pp'
        ? ((p.driver || driver) + (p.uangJalan || uangJalan) + (p.toll || toll) * (distBack > 0 ? 2 : 1) + demHrs * demRate)
        : (((p.driver || driver) + (p.uangJalan || uangJalan) + (p.toll || toll)) * (distBack > 0 ? 2 : 1) + demHrs * demRate);
      const fixedRitP = tripsMonth > 0 ? ((p.fixedMonth != null ? p.fixedMonth : fixedMonth) / tripsMonth) : 0;
      const modalPP_P = varKmP * (backhaulRule === 'cover_pp' ? distPP : distGo) + tripDirP + fixedRitP;
      const loadP = (p.payload || fullLoad || 1) + (backhaulRule === 'cover_pp' ? payBack : 0);
      const sellKgP = (modalPP_P / loadP) * (1 + (p.margin || marginPct) / 100);
      const sellRitP = sellKgP * loadP;
      return `<tr><td><strong>${esc(p.label)}</strong></td><td class="num">${formatRp(varKmP)}</td><td class="num">${formatRp(sellRitP)}</td><td class="num">${formatRp(sellKgP)}</td></tr>`;
    }).join('');

    const waText = [
      `🚚 *ANALISA TARIF & KELAYAKAN LOGISTIK KALLA (CAB. SURABAYA)*`,
      `Rute : ${g('lgRouteName').value || '-'} (${g('lgTruckProfile').selectedOptions[0]?.textContent || g('lgTruckProfile').value})`,
      `Jarak PP : ${distPP} km (${distGo} pergi + ${distBack} pulang) | Muatan: ${formatNumber(payGo)} kg pergi / ${formatNumber(payBack)} kg pulang`,
      `Variabel/KM : ${formatRp(varPerKm)}/km (BBM ${formatRp(fuelPerKm)} + Service ${formatRp(svcKm)} + Ban ${formatRp(banKm)})`,
      `Modal Penuh PP : *${formatRp(varRoadCostPP + fixedPerRit)}* (Jalan ${formatRp(varRoadCostPP)} + Fixed ${formatRp(fixedPerRit)}/rit)`,
      `Tarif Jual (+${marginPct}%) : *${formatRp(sellPerKg)}/kg* (atau *${formatRp(revGoRecommend)}/rit PP*)`,
      `Est. Profit PP : ${formatRp(netProfitPP)} | Est. Net/Bln (${formatNumber(tripsMonth, 0)} rit): *${formatRp(moNetProfit)}*`,
      `BEP Tutup Fixed Cost : ${fixedMonth > 0 ? `${bepRit} rit/bln` : 'Non-fixed'} | Uji Tonase (${formatRp(tonRate)}/kg): ${cmpNote.textContent}`
    ].join('\n');
    g('lgWaText').value = waText;

    latestCalc = {
      routeName: g('lgRouteName').value || '-',
      truckLabel: g('lgTruckProfile').selectedOptions[0]?.textContent || g('lgTruckProfile').value,
      distGo, distBack, distPP, payGo, payBack, fullLoad,
      fuelPrice, kmPerLiter, fuelPerKm, svcKm, banKm, varPerKm,
      driver, uangJalan, toll, fixedMonth, fixedPerRit,
      ppTripDirectCost, varRoadCostPP, costPerKg, sellPerKg, marginPct,
      revGoRecommend, netProfitPP, tripsMonth, moRev, moNetProfit, bepRit,
      tonRate, tonRevPP, cmpText: cmpNote.textContent,
      fuelIncPct, varKmNew, sellKgNew,
      fleetHtml: g('lgFleetBody').innerHTML,
      lfHtml: g('lgLfBody').innerHTML
    };
  }

  function exportLogistikPdf() {
    if (!latestCalc) compute();
    const d = latestCalc;
    const win = window.open('', '_blank');
    if (!win) return toast('Popup diblokir browser. Izinkan popup untuk download PDF.', true);
    const todayStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    win.document.write(`<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8" />
<base href="${esc(window.location.href)}" />
<title>Analisa Tarif &amp; Kelayakan Logistik – Team Maintenance Support Cabang Surabaya</title>
<style>
  @page { size: A4 landscape; margin: 11mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 14px 18px; font-size: 10.5px; line-height: 1.4; }
  .no-print-bar { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #f8fafc; padding: 9px 14px; border-radius: 6px; margin-bottom: 12px; gap: 12px; }
  .btn-dl { background: #10b981; color: #042f2e; border: none; padding: 8px 15px; border-radius: 5px; font-weight: bold; font-size: 12px; cursor: pointer; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #006837; padding-bottom: 9px; margin-bottom: 10px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { height: 42px; width: auto; object-fit: contain; }
  .brand h1 { margin: 0; font-size: 16px; color: #006837; }
  .doc-meta { text-align: right; font-size: 10px; color: #334155; }
  .badge-cabang { display: inline-block; background: #006837; color: #fff; font-weight: bold; padding: 3px 9px; border-radius: 4px; font-size: 9.5px; margin-bottom: 3px; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
  h2 { font-size: 11.5px; margin: 10px 0 5px; color: #006837; text-transform: uppercase; border-left: 4px solid #eab308; padding-left: 7px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
  th { background: #0f172a; color: #fff; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .sign-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 16px; padding-top: 8px; border-top: 1px solid #cbd5e1; }
  .sign-box { text-align: center; min-width: 260px; }
  .sign-space { height: 36px; }
  .sign-name { font-weight: bold; font-size: 11px; color: #006837; border-top: 1px solid #334155; padding-top: 4px; }
  @media print { body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .no-print-bar { display: none !important; } }
</style></head><body>
  <div class="no-print-bar">
    <div><strong>Pratinjau Dokumen PDF Logistik</strong> &mdash; Pilih <strong>Destination: Save as PDF</strong> saat mencetak.</div>
    <button type="button" class="btn-dl" id="pdfDownloadNowBtn" onclick="window.print()">⬇️ Download / Simpan PDF</button>
  </div>
  <div class="header">
    <div class="brand">
      <img src="assets/logo-kalla.png" alt="KALLA" onerror="this.style.display='none'" />
      <div>
        <h1>ANALISA TARIF &amp; KELAYAKAN OPERASIONAL LOGISTIK</h1>
        <div>Rute: <strong>${esc(d.routeName)}</strong> &bull; Armada: <strong>${esc(d.truckLabel)}</strong></div>
      </div>
    </div>
    <div class="doc-meta">
      <div class="badge-cabang">CABANG SURABAYA</div><br/>
      <strong>Jarak PP:</strong> ${d.distPP} km &bull; <strong>Tanggal:</strong> ${esc(todayStr)}
    </div>
  </div>
  <div class="two-col">
    <div>
      <h2>1. Struktur Biaya &amp; Tarif per Rit PP</h2>
      <table>
        <tbody>
          <tr><td>BBM (${d.kmPerLiter} km/L @ ${formatRp(d.fuelPrice)})</td><td class="num">${formatRp(d.fuelPerKm)}/km</td></tr>
          <tr><td>Cadangan Service + Ban</td><td class="num">${formatRp(d.svcKm)} + ${formatRp(d.banKm)} = <strong>${formatRp(d.svcKm + d.banKm)}/km</strong></td></tr>
          <tr><td>Supir, Uang Jalan, Tol PP &amp; Demurrage</td><td class="num">${formatRp(d.ppTripDirectCost)}</td></tr>
          <tr><td><strong>Biaya Jalan PP (${d.distPP} km)</strong></td><td class="num"><strong>${formatRp(d.varRoadCostPP)}</strong></td></tr>
          <tr><td>Fixed Cost Unit / Rit (dari ${formatRp(d.fixedMonth)}/bln)</td><td class="num">${formatRp(d.fixedPerRit)}</td></tr>
          <tr><td><strong>Total Modal Penuh / Rit PP</strong></td><td class="num"><strong>${formatRp(d.varRoadCostPP + d.fixedPerRit)}</strong></td></tr>
          <tr style="background:#f0fdf4;"><td><strong>Tarif Jual Rekomendasi (+${d.marginPct}%)</strong></td><td class="num"><strong>${formatRp(d.sellPerKg)}/kg (${formatRp(d.revGoRecommend)}/rit PP)</strong></td></tr>
          <tr><td>Net Profit / Bln (${formatNumber(d.tripsMonth, 0)} rit) &amp; BEP</td><td class="num"><strong>${formatRp(d.moNetProfit)}</strong> (BEP ${d.bepRit} rit/bln)</td></tr>
          <tr><td>Sensitivitas BBM +${d.fuelIncPct}%</td><td class="num">Var ${formatRp(d.varKmNew)}/km &rarr; Jual ${formatRp(d.sellKgNew)}/kg</td></tr>
        </tbody>
      </table>
    </div>
    <div>
      <h2>2. Perbandingan 5 Kelas Truk &amp; Load Factor</h2>
      <table><thead><tr><th>Kelas Truk</th><th class="num">Var/KM</th><th class="num">Tarif/Rit PP</th><th class="num">Jual/kg</th></tr></thead><tbody>${d.fleetHtml}</tbody></table>
      <table><thead><tr><th>Load Factor (Pergi)</th><th class="num">Modal/kg</th><th class="num">Jual/kg</th></tr></thead><tbody>${d.lfHtml}</tbody></table>
    </div>
  </div>
  <div class="sign-row">
    <div style="font-size:9.5px;color:#64748b;">Dihasilkan melalui KALLA Fleet &amp; Maintenance Intelligence Suite V2.</div>
    <div class="sign-box">
      <div style="font-size:10px;color:#475569;">Disiapkan oleh,</div>
      <div class="sign-space"></div>
      <div class="sign-name">Team Maintenance Support – Cabang Surabaya</div>
      <div style="font-size:9.5px;color:#475569;">KALLA Transport &amp; Logistics</div>
    </div>
  </div>
</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  }

  function bindEvents() {
    document.querySelectorAll('#lgBbmPills .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => setBbmType(btn.getAttribute('data-bbm'), true));
    });

    [
      'lgRouteName', 'lgFuelPrice', 'lgKmPerLiter', 'lgMargin', 'lgFuelInc',
      'lgTripPayMode', 'lgBackhaulRule',
      'lgDriver', 'lgUangJalan', 'lgToll', 'lgSvcKm', 'lgOtherKm', 'lgFixedMonth',
      'lgHoursDay', 'lgAvgSpeed', 'lgLoadHours', 'lgDemurrageHrs', 'lgDemurrageRate',
      'lgDistGo', 'lgDistBack', 'lgFullLoad', 'lgPayGo', 'lgPayBack',
      'lgTonRate', 'lgTonMin', 'lgProfitTarget', 'lgWorkDays', 'lgTripsDay'
    ].forEach(id => {
      g(id).addEventListener('input', compute);
      g(id).addEventListener('change', compute);
    });

    g('lgTruckProfile').addEventListener('change', () => {
      const v = g('lgTruckProfile').value;
      if (v === 'custom') compute();
      else applyProfile(v);
    });

    g('lgSaveProfBtn').addEventListener('click', () => {
      const k = g('lgTruckProfile').value;
      if (k === 'custom' || !DEFAULT_PROFILES[k]) return toast('Pilih salah satu profil truk untuk disimpan.', true);
      const activeBbmBtn = document.querySelector('#lgBbmPills .seg-btn.active');
      truckProfiles[k] = {
        label: DEFAULT_PROFILES[k].label,
        bbmType: activeBbmBtn ? activeBbmBtn.getAttribute('data-bbm') : 'custom',
        fuelPrice: num(g('lgFuelPrice').value),
        kmPerLiter: num(g('lgKmPerLiter').value),
        svcKm: num(g('lgSvcKm').value),
        banKm: num(g('lgOtherKm').value),
        fixedMonth: num(g('lgFixedMonth').value),
        driver: num(g('lgDriver').value),
        uangJalan: num(g('lgUangJalan').value),
        toll: num(g('lgToll').value),
        margin: num(g('lgMargin').value),
        distance: num(g('lgDistGo').value),
        payload: num(g('lgPayGo').value),
        minPayload: num(g('lgFullLoad').value),
        profitTarget: num(g('lgProfitTarget').value)
      };
      writeJSON(KEYS.TRUCK_PROFILES, truckProfiles);
      toast(`Profil ${DEFAULT_PROFILES[k].label} diperbarui.`);
      compute();
    });

    g('lgResetProfBtn').addEventListener('click', () => {
      truckProfiles = { ...DEFAULT_PROFILES };
      writeJSON(KEYS.TRUCK_PROFILES, truckProfiles);
      const k = g('lgTruckProfile').value;
      if (k !== 'custom') applyProfile(k);
      else compute();
      toast('Semua profil truk di-reset ke standar.');
    });

    g('lgRoutePreset').addEventListener('change', () => {
      const r = routePresets[g('lgRoutePreset').value];
      if (!r) return;
      g('lgRouteName').value = r.name || '';
      g('lgDistGo').value = r.distance ?? g('lgDistGo').value;
      g('lgDistBack').value = r.distanceBack ?? r.distance ?? g('lgDistBack').value;
      if (r.toll != null) g('lgToll').value = r.toll;
      if (r.loadHours != null) g('lgLoadHours').value = r.loadHours;
      g('lgTonRate').value = r.tonaseRate ?? g('lgTonRate').value;
      g('lgTonMin').value = r.tonaseMinWeight ?? g('lgTonMin').value;
      compute();
    });

    g('lgSaveRouteBtn').addEventListener('click', () => {
      const name = g('lgRouteName').value.trim();
      if (!name) return toast('Isi Nama Rute terlebih dahulu.', true);
      routePresets[name] = {
        name,
        distance: num(g('lgDistGo').value),
        distanceBack: num(g('lgDistBack').value),
        toll: num(g('lgToll').value),
        loadHours: num(g('lgLoadHours').value),
        tonaseRate: num(g('lgTonRate').value),
        tonaseMinWeight: num(g('lgTonMin').value)
      };
      writeJSON(KEYS.ROUTE_PRESETS, routePresets);
      refreshRouteOptions();
      g('lgRoutePreset').value = name;
      toast(`Preset rute "${name}" disimpan.`);
    });

    g('lgDelRouteBtn').addEventListener('click', () => {
      const k = g('lgRoutePreset').value;
      if (!k || k === 'none' || !routePresets[k]) return;
      if (BUILTIN_ROUTES[k]) return toast('Preset rute bawaan pembelajaran tidak dihapus; pilih rute simpanan sendiri.', true);
      delete routePresets[k];
      writeJSON(KEYS.ROUTE_PRESETS, routePresets);
      refreshRouteOptions();
      toast(`Preset rute "${k}" dihapus.`);
    });

    g('lgCopyWaBtn').addEventListener('click', () => copyText(g('lgWaText').value));
    g('lgPdfBtn').addEventListener('click', exportLogistikPdf);
  }

  function init(containerId) {
    if (mounted) return;
    const root = g(containerId);
    if (!root) return;
    renderMarkup(root);
    refreshRouteOptions();
    bindEvents();
    applyProfile('engkel');
    mounted = true;
  }

  return { init };
})();
