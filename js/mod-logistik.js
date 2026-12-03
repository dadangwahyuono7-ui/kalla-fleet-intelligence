/* js/mod-logistik.js - Logistik CPK Suite (Retase vs Tonase, Round Trip, Load Factor, BBM Sensitivity, Fleet Comparison) */
window.KallaModLogistik = (() => {
  const { formatRp, num, esc, copyText, toast } = window.KallaUtils;
  const { KEYS, readJSON, writeJSON } = window.KallaStore;

  const DEFAULT_PROFILES = {
    engkel:  { label: 'Engkel',  bbmType: 'biosolar', fuelPrice: 6800,  kmPerLiter: 7,   margin: 20, distance: 120, payload: 3000,  minPayload: 3000 },
    cdd:     { label: 'CDD',     bbmType: 'biosolar', fuelPrice: 6800,  kmPerLiter: 6,   margin: 20, distance: 120, payload: 5000,  minPayload: 5000 },
    fuso:    { label: 'Fuso',    bbmType: 'dexlite',  fuelPrice: 14300, kmPerLiter: 4,   margin: 22, distance: 120, payload: 8000,  minPayload: 8000 },
    tronton: { label: 'Tronton', bbmType: 'dexlite',  fuelPrice: 14300, kmPerLiter: 3.5, margin: 25, distance: 120, payload: 15000, minPayload: 15000 }
  };

  let truckProfiles = { ...DEFAULT_PROFILES, ...(readJSON(KEYS.TRUCK_PROFILES, {}) || {}) };
  let routePresets = readJSON(KEYS.ROUTE_PRESETS, {}) || {};
  let mounted = false;

  const g = id => document.getElementById(id);

  function renderMarkup(root) {
    root.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Logistik CPK Suite &amp; Analisa Retase vs Tonase <span class="tag green">Multi-Truk</span></div>
            <div class="card-sub">Hitung CPK BBM + Non-BBM, tarif jual/kg, profit PP (Round Trip), simulasi load factor, sensitivitas kenaikan BBM, dan target profit bulanan.</div>
          </div>
          <div class="btn-row">
            <select id="lgTruckProfile" style="width:auto;">
              <option value="engkel">Profil: Engkel</option>
              <option value="cdd">Profil: CDD</option>
              <option value="fuso">Profil: Fuso</option>
              <option value="tronton">Profil: Tronton</option>
              <option value="custom">Custom</option>
            </select>
            <button type="button" class="btn btn-sm" id="lgSaveProfBtn">Simpan Profil</button>
            <button type="button" class="btn btn-sm" id="lgResetProfBtn">Reset Profil</button>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div>
          <!-- RUTE & PRESET -->
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">Rute &amp; Preset Rute</div></div>
              <span class="tag">Rute</span>
            </div>
            <div class="form-grid">
              <div class="field">
                <label for="lgRouteName">Nama Rute</label>
                <input id="lgRouteName" type="text" placeholder="Contoh: Makassar - Morowali" />
              </div>
              <div class="field">
                <label for="lgRoutePreset">Muat Preset Rute</label>
                <select id="lgRoutePreset"><option value="none">-- Pilih Rute Tersimpan --</option></select>
              </div>
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm btn-primary" id="lgSaveRouteBtn">Simpan Rute Ini</button>
              <button type="button" class="btn btn-sm btn-danger" id="lgDelRouteBtn">Hapus Preset</button>
            </div>
          </div>

          <!-- PARAMETER BBM & MARGIN -->
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">BBM, Konsumsi &amp; Margin</div></div>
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
          </div>

          <!-- BIAYA NON-BBM & WAKTU -->
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">Operasional Non-BBM &amp; Waktu Ritase</div></div>
              <span class="tag">Cost Structure</span>
            </div>
            <div class="form-grid cols-3">
              <div class="field"><label for="lgDriver">Supir / Rit</label><input id="lgDriver" type="number" value="150000" /></div>
              <div class="field"><label for="lgUangJalan">Uang Jalan / Rit</label><input id="lgUangJalan" type="number" value="100000" /></div>
              <div class="field"><label for="lgToll">Tol / Parkir / Rit</label><input id="lgToll" type="number" value="80000" /></div>
              <div class="field"><label for="lgSvcKm">Cadangan Service / KM</label><input id="lgSvcKm" type="number" value="300" /></div>
              <div class="field"><label for="lgOtherKm">Ban &amp; Lainnya / KM</label><input id="lgOtherKm" type="number" value="200" /></div>
              <div class="field"><label for="lgHoursDay">Jam Kerja / Hari</label><input id="lgHoursDay" type="number" value="14" /></div>
              <div class="field"><label for="lgAvgSpeed">Kecepatan Rata-rata (km/j)</label><input id="lgAvgSpeed" type="number" value="40" /></div>
              <div class="field"><label for="lgLoadHours">Bongkar Muat (jam)</label><input id="lgLoadHours" type="number" step="0.5" value="3" /></div>
              <div class="field"><label for="lgDemurrageHrs">Demurrage (jam)</label><input id="lgDemurrageHrs" type="number" step="0.5" value="0" /></div>
            </div>
            <div class="field"><label for="lgDemurrageRate">Biaya Demurrage / Jam</label><input id="lgDemurrageRate" type="number" value="50000" /></div>
          </div>

          <!-- MUATAN, TONASE & TARGET -->
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">Jarak, Muatan (PP) &amp; Target Profit</div></div>
              <span class="tag gold">Revenue</span>
            </div>
            <div class="form-grid cols-3">
              <div class="field"><label for="lgDistGo">Jarak Pergi (km)</label><input id="lgDistGo" type="number" value="120" /></div>
              <div class="field"><label for="lgDistBack">Jarak Pulang (km)</label><input id="lgDistBack" type="number" value="120" /></div>
              <div class="field"><label for="lgFullLoad">Kapasitas Full Load (kg)</label><input id="lgFullLoad" type="number" value="3000" /></div>
              <div class="field"><label for="lgPayGo">Muatan Pergi (kg)</label><input id="lgPayGo" type="number" value="3000" /></div>
              <div class="field"><label for="lgPayBack">Muatan Pulang (kg)</label><input id="lgPayBack" type="number" value="0" /></div>
              <div class="field"><label for="lgTonRate">Tarif Tonase (Rp/kg)</label><input id="lgTonRate" type="number" value="1500" /></div>
              <div class="field"><label for="lgTonMin">Min. Berat Tonase (kg)</label><input id="lgTonMin" type="number" value="0" /></div>
              <div class="field"><label for="lgProfitTarget">Target Profit / Bln</label><input id="lgProfitTarget" type="number" value="20000000" /></div>
              <div class="field"><label for="lgWorkDays">Hari Kerja / Bln</label><input id="lgWorkDays" type="number" value="24" /></div>
            </div>
            <div class="field">
              <label for="lgTripsDay">Ritase per Hari</label>
              <input id="lgTripsDay" type="number" value="1" step="0.5" />
            </div>
          </div>
        </div>

        <div>
          <!-- HERO CPK OUTPUT -->
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">CPK &amp; Tarif Pergi</div>
                <div class="card-sub">Modal dasar per kilometer, per ritase, dan tarif jual per kg.</div>
              </div>
              <span class="tag green" id="lgBbmChip">BBM: Rp 0/km</span>
            </div>

            <div class="hero-result">
              <div class="metric-grid cols-4" style="margin-top:0;">
                <div class="metric-box"><div class="metric-lbl">Total CPK</div><div class="metric-val num" id="lgOutCpk">Rp 0 <small>/km</small></div></div>
                <div class="metric-box"><div class="metric-lbl">Modal / Rit Pergi</div><div class="metric-val num" id="lgOutTripCost">Rp 0</div></div>
                <div class="metric-box"><div class="metric-lbl">Modal / kg</div><div class="metric-val num" id="lgOutCostKg">Rp 0</div></div>
                <div class="metric-box"><div class="metric-lbl">Jual / kg (+Margin)</div><div class="metric-val num" id="lgOutSellKg" style="color:var(--kalla-emerald-bright);">Rp 0</div></div>
              </div>
              <div class="metric-grid cols-4">
                <div class="metric-box"><div class="metric-lbl">BBM / km</div><div class="metric-val num" id="lgOutFuelKm">Rp 0</div></div>
                <div class="metric-box"><div class="metric-lbl">Non-BBM / km</div><div class="metric-val num" id="lgOutNonFuelKm">Rp 0</div></div>
                <div class="metric-box"><div class="metric-lbl">Waktu / Rit</div><div class="metric-val num" id="lgOutHours">0 jam</div></div>
                <div class="metric-box"><div class="metric-lbl">Max Rit / Hari</div><div class="metric-val num" id="lgOutMaxTrips">0 rit</div></div>
              </div>
            </div>

            <!-- ROUND TRIP & TONASE VS RETASE -->
            <div class="grid-equal">
              <div class="metric-box" style="padding:12px;">
                <div class="card-title" style="margin-bottom:6px;">Round Trip (PP)</div>
                <div class="metric-lbl">Total Jarak PP: <strong id="lgPpDist">0 km</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Modal PP: <strong id="lgPpCost">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Est. Revenue PP: <strong id="lgPpRev">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Profit PP: <strong id="lgPpProfit" style="color:var(--kalla-emerald-bright);">Rp 0</strong></div>
              </div>

              <div class="metric-box" style="padding:12px;">
                <div class="card-title" style="margin-bottom:6px;">Tonase vs Retase</div>
                <div class="metric-lbl">Berat Ditagih: <strong id="lgTonWeight">0 kg</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Total Tonase: <strong id="lgTonPrice">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Total Retase (CPK): <strong id="lgRetPrice">Rp 0</strong></div>
                <div class="callout" id="lgCompareNote" style="margin-top:8px;padding:6px 8px;">-</div>
              </div>
            </div>
          </div>

          <!-- TARGET PROFIT & SENSITIVITAS BBM -->
          <div class="card">
            <div class="grid-equal">
              <div>
                <div class="card-title" style="margin-bottom:6px;">Target Profit Bulanan</div>
                <div class="metric-lbl">Perlu Profit/Rit: <strong id="lgNeedProfitRit">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Profit/Rit Saat Ini: <strong id="lgCurrProfitRit">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Tarif Jual Min/kg: <strong id="lgNeedSellKg">Rp 0</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Margin Minimal: <strong id="lgNeedMargin">0%</strong></div>
              </div>
              <div>
                <div class="card-title" style="margin-bottom:6px;">Sensitivitas BBM Naik</div>
                <div class="metric-lbl">CPK Sekarang: <strong id="lgScenCpkOld">Rp 0/km</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">CPK Baru: <strong id="lgScenCpkNew" style="color:var(--kalla-amber);">Rp 0/km</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Jual/kg Sekarang: <strong id="lgScenSellOld">Rp 0/kg</strong></div>
                <div class="metric-lbl" style="margin-top:4px;">Jual/kg Baru: <strong id="lgScenSellNew" style="color:var(--kalla-amber);">Rp 0/kg</strong></div>
              </div>
            </div>
          </div>

          <!-- LOAD FACTOR & FLEET COMPARE -->
          <div class="card">
            <div class="card-title" style="margin-bottom:8px;">Simulasi Load Factor &amp; Perbandingan Kelas Truk (Jarak PP)</div>
            <div class="grid-equal">
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Load Factor</th><th class="num">Modal / kg</th><th class="num">Jual / kg</th></tr></thead>
                  <tbody id="lgLfBody"></tbody>
                </table>
              </div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Kelas Truk</th><th class="num">CPK</th><th class="num">Jual / kg</th></tr></thead>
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
    if (p.fuelPrice) g('lgFuelPrice').value = p.fuelPrice;
    if (p.kmPerLiter) g('lgKmPerLiter').value = p.kmPerLiter;
    if (p.margin != null) g('lgMargin').value = p.margin;
    if (p.distance) g('lgDistGo').value = p.distance;
    if (p.payload) g('lgPayGo').value = p.payload;
    if (p.minPayload) g('lgFullLoad').value = p.minPayload;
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
    }
    if (updatePrice) compute();
  }

  function compute() {
    const fuelPrice = num(g('lgFuelPrice').value);
    const kmPerLiter = Math.max(0.1, num(g('lgKmPerLiter').value));
    const marginPct = num(g('lgMargin').value);
    const fuelIncPct = num(g('lgFuelInc').value);

    const driver = num(g('lgDriver').value);
    const uangJalan = num(g('lgUangJalan').value);
    const toll = num(g('lgToll').value);
    const svcKm = num(g('lgSvcKm').value);
    const otherKm = num(g('lgOtherKm').value);
    const hoursDay = num(g('lgHoursDay').value);
    const avgSpeed = num(g('lgAvgSpeed').value);
    const loadHrs = num(g('lgLoadHours').value);
    const demHrs = num(g('lgDemurrageHrs').value);
    const demRate = num(g('lgDemurrageRate').value);

    const distGo = num(g('lgDistGo').value);
    const distBack = num(g('lgDistBack').value);
    const fullLoad = num(g('lgFullLoad').value);
    const payGo = num(g('lgPayGo').value);
    const payBack = num(g('lgPayBack').value);
    const tonRate = num(g('lgTonRate').value);
    const tonMin = num(g('lgTonMin').value);

    const profitTarget = num(g('lgProfitTarget').value);
    const workDays = num(g('lgWorkDays').value);
    const tripsDay = num(g('lgTripsDay').value);

    const fuelPerKm = fuelPrice > 0 && kmPerLiter > 0 ? fuelPrice / kmPerLiter : 0;
    const fixedTrip = driver + uangJalan + toll;
    const varTrip = (svcKm + otherKm) * distGo + demHrs * demRate;
    const nonFuelTrip = fixedTrip + varTrip;
    const nonFuelPerKm = distGo > 0 ? nonFuelTrip / distGo : (svcKm + otherKm);
    const cpk = fuelPerKm + nonFuelPerKm;

    const totalTripCost = cpk * distGo;
    const marginFactor = 1 + Math.max(0, marginPct) / 100;
    const costPerKg = payGo > 0 ? totalTripCost / payGo : 0;
    const sellPerKg = costPerKg * marginFactor;

    const travelHrs = avgSpeed > 0 && distGo > 0 ? distGo / avgSpeed : 0;
    const totalHrs = travelHrs + loadHrs + demHrs;
    const maxTrips = hoursDay > 0 && totalHrs > 0 ? Math.floor(hoursDay / totalHrs) : 0;

    g('lgBbmChip').textContent = `BBM: ${formatRp(fuelPerKm)}/km`;
    g('lgOutCpk').innerHTML = `${formatRp(cpk)} <small>/km</small>`;
    g('lgOutTripCost').textContent = formatRp(totalTripCost);
    g('lgOutCostKg').textContent = formatRp(costPerKg);
    g('lgOutSellKg').textContent = formatRp(sellPerKg);
    g('lgOutFuelKm').textContent = formatRp(fuelPerKm);
    g('lgOutNonFuelKm').textContent = formatRp(nonFuelPerKm);
    g('lgOutHours').textContent = `${totalHrs.toFixed(1)} jam`;
    g('lgOutMaxTrips').textContent = `${maxTrips} rit`;

    // PP
    const distPP = distGo + Math.max(0, distBack);
    const costPP = cpk * distPP;
    const revPP = sellPerKg * (payGo + payBack);
    const profitPP = revPP - costPP;
    g('lgPpDist').textContent = `${distPP} km`;
    g('lgPpCost').textContent = formatRp(costPP);
    g('lgPpRev').textContent = formatRp(revPP);
    g('lgPpProfit').textContent = formatRp(profitPP);

    // Tonase vs Retase
    let billWeight = payGo;
    if (tonMin > 0 && payGo > 0 && payGo < tonMin) billWeight = tonMin;
    if (payGo <= 0) billWeight = 0;
    const tonPrice = tonRate * billWeight;
    const retPrice = sellPerKg * payGo;
    g('lgTonWeight').textContent = `${billWeight} kg`;
    g('lgTonPrice').textContent = formatRp(tonPrice);
    g('lgRetPrice').textContent = formatRp(retPrice);

    const cmpNote = g('lgCompareNote');
    if (tonPrice > 0 && retPrice > 0) {
      if (tonPrice < retPrice) {
        cmpNote.className = 'callout ok';
        cmpNote.textContent = 'Tonase lebih ekonomis untuk muatan ini.';
      } else if (tonPrice > retPrice) {
        cmpNote.className = 'callout warn';
        cmpNote.textContent = 'Retase (CPK) lebih kompetitif dari tarif tonase.';
      } else {
        cmpNote.className = 'callout';
        cmpNote.textContent = 'Tonase dan Retase seimbang.';
      }
    } else {
      cmpNote.className = 'callout';
      cmpNote.textContent = 'Lengkapi tarif tonase & muatan.';
    }

    // Target profit
    const tripsMonth = workDays * tripsDay;
    const needProfitRit = tripsMonth > 0 ? profitTarget / tripsMonth : 0;
    const currProfitRit = (sellPerKg - costPerKg) * payGo;
    const needSellKg = payGo > 0 && costPerKg > 0 ? costPerKg + needProfitRit / payGo : 0;
    const needMargin = costPerKg > 0 && needSellKg > 0 ? ((needSellKg / costPerKg) - 1) * 100 : 0;

    g('lgNeedProfitRit').textContent = formatRp(needProfitRit);
    g('lgCurrProfitRit').textContent = formatRp(currProfitRit);
    g('lgNeedSellKg').textContent = formatRp(needSellKg);
    g('lgNeedMargin').textContent = `${needMargin.toFixed(1)}%`;

    // BBM sensitivity
    const fuelKmNew = (fuelPrice * (1 + fuelIncPct / 100)) / kmPerLiter;
    const cpkNew = fuelKmNew + nonFuelPerKm;
    const sellKgNew = payGo > 0 ? ((cpkNew * distGo) / payGo) * marginFactor : 0;
    g('lgScenCpkOld').textContent = `${formatRp(cpk)}/km`;
    g('lgScenCpkNew').textContent = `${formatRp(cpkNew)}/km`;
    g('lgScenSellOld').textContent = `${formatRp(sellPerKg)}/kg`;
    g('lgScenSellNew').textContent = `${formatRp(sellKgNew)}/kg`;

    // Load Factor table
    g('lgLfBody').innerHTML = [0.3, 0.5, 0.7, 1.0].map(f => {
      const kg = fullLoad * f;
      const mKg = kg > 0 ? totalTripCost / kg : 0;
      const sKg = mKg * marginFactor;
      return `<tr><td>${Math.round(f * 100)}% (${Math.round(kg)} kg)</td><td class="num">${formatRp(mKg)}</td><td class="num">${formatRp(sKg)}</td></tr>`;
    }).join('');

    // Fleet Compare (PP)
    const routeDist = distPP > 0 ? distPP : distGo;
    g('lgFleetBody').innerHTML = ['engkel', 'cdd', 'fuso', 'tronton'].map(k => {
      const p = truckProfiles[k];
      const fKm = (p.fuelPrice || fuelPrice) / (p.kmPerLiter || 1);
      const cpkP = fKm + nonFuelPerKm;
      const pLoad = p.payload || fullLoad || payGo || 1;
      const sKg = ((cpkP * routeDist) / pLoad) * (1 + (p.margin || marginPct) / 100);
      return `<tr><td><strong>${esc(p.label)}</strong></td><td class="num">${formatRp(cpkP)}/km</td><td class="num">${formatRp(sKg)}/kg</td></tr>`;
    }).join('');

    g('lgWaText').value = [
      `📦 *Rangkuman Analisa Logistik KALLA*`,
      `Rute : ${g('lgRouteName').value || '-'} (${g('lgTruckProfile').value})`,
      `CPK Total : ${formatRp(cpk)}/km (BBM ${formatRp(fuelPerKm)} + Non-BBM ${formatRp(nonFuelPerKm)})`,
      `Jarak Pergi/PP : ${distGo} km / ${distPP} km`,
      `Muatan Pergi : ${payGo} kg (Full ${fullLoad} kg)`,
      `Modal/kg : ${formatRp(costPerKg)}/kg | Tarif Jual/kg : ${formatRp(sellPerKg)}/kg`,
      `Est. Profit PP : ${formatRp(profitPP)}`,
      `Tonase vs Retase : ${formatRp(tonPrice)} vs ${formatRp(retPrice)} (${cmpNote.textContent})`
    ].join('\n');
  }

  function bindEvents() {
    document.querySelectorAll('#lgBbmPills .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => setBbmType(btn.getAttribute('data-bbm'), true));
    });

    [
      'lgRouteName', 'lgFuelPrice', 'lgKmPerLiter', 'lgMargin', 'lgFuelInc',
      'lgDriver', 'lgUangJalan', 'lgToll', 'lgSvcKm', 'lgOtherKm', 'lgHoursDay',
      'lgAvgSpeed', 'lgLoadHours', 'lgDemurrageHrs', 'lgDemurrageRate',
      'lgDistGo', 'lgDistBack', 'lgFullLoad', 'lgPayGo', 'lgPayBack',
      'lgTonRate', 'lgTonMin', 'lgProfitTarget', 'lgWorkDays', 'lgTripsDay'
    ].forEach(id => g(id).addEventListener('input', compute));

    g('lgTruckProfile').addEventListener('change', () => {
      const v = g('lgTruckProfile').value;
      if (v === 'custom') compute();
      else applyProfile(v);
    });

    g('lgSaveProfBtn').addEventListener('click', () => {
      const k = g('lgTruckProfile').value;
      if (k === 'custom' || !DEFAULT_PROFILES[k]) return toast('Pilih profil Engkel/CDD/Fuso/Tronton untuk disimpan.', true);
      const activeBbmBtn = document.querySelector('#lgBbmPills .seg-btn.active');
      truckProfiles[k] = {
        label: DEFAULT_PROFILES[k].label,
        bbmType: activeBbmBtn ? activeBbmBtn.getAttribute('data-bbm') : 'custom',
        fuelPrice: num(g('lgFuelPrice').value),
        kmPerLiter: num(g('lgKmPerLiter').value),
        margin: num(g('lgMargin').value),
        distance: num(g('lgDistGo').value),
        payload: num(g('lgPayGo').value),
        minPayload: num(g('lgFullLoad').value)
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
      g('lgDistBack').value = r.distanceBack ?? g('lgDistBack').value;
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
      delete routePresets[k];
      writeJSON(KEYS.ROUTE_PRESETS, routePresets);
      refreshRouteOptions();
      toast(`Preset rute "${k}" dihapus.`);
    });

    g('lgCopyWaBtn').addEventListener('click', () => copyText(g('lgWaText').value));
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

