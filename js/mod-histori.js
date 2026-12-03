/* js/mod-histori.js - Histori SPK Fleet Analyzer (CSV & Excel .xlsx support + Habit KM/hari + CPK) */
window.KallaModHistori = (() => {
  const { formatRp, formatNumber, esc, parseDateSmart, readSpreadsheetFile, downloadCSV, printDocument, toast } = window.KallaUtils;

  let habitData = [];
  let selectedIndex = null;
  let mounted = false;

  function classifyCategory(merk, type) {
    const m = (merk || '').toUpperCase();
    const t = (type || '').toUpperCase();
    if (m.includes('CLUB CAR')) return 'GOLF';
    if (m === 'BYD') return t.includes('SEAL') ? 'EV_SEDAN' : 'EV_VAN';
    if (t.includes('HIACE')) return 'VAN_BESAR';
    if (t.includes('AXOR') || t.includes('FIGHTER') || t.includes('FN 62') || t.includes('FM 260') || t.includes('RANGER')) return 'TRUCK_BESAR';
    if (t.includes('INNOVA ZENIX')) return 'MPV_BESAR_BARU';
    if (t.includes('INNOVA') || t.includes('FORTUNER')) return 'MPV_BESAR';
    if (t.includes('AVANZA') || t.includes('VELOZ') || t.includes('STARGAZER') || t.includes('XENIA')) return 'LOW_MPV';
    if (t.includes('BRV') || t.includes('BR-V') || t.includes('RUSH') || t.includes('CRETA') || t.includes('HR-V') || t.includes('HRV') || t.includes('TERIOS')) return 'SUV';
    if (t.includes('TRAGA') || t.includes('GRAN MAX PU') || t.includes('CARRY') || t.includes('L300') || t.includes('PICK UP')) return 'PICKUP';
    if (t.includes('GRAN MAX MB') || t.includes('BLIND VAN')) return 'VAN_KECIL';
    if (t.includes('HILUX') || t.includes('TRITON') || t.includes('RANGER')) return 'HILUX';
    if (t.includes('ELF') || t.includes('NLR') || t.includes('NMR') || t.includes('DUTRO') || t.includes('CANTER')) return 'TRUCK_RINGAN';
    if (t.includes('PAJERO')) return 'SUV_PREMIUM';
    if (t.includes('EXPANDER') || t.includes('XPANDER') || t.includes('ERTIGA')) return 'MPV_SEDANG';
    return 'DEFAULT';
  }

  function baselineOtrBaru(cat) {
    const map = {
      GOLF: 150000000,
      EV_SEDAN: 650000000,
      EV_VAN: 700000000,
      VAN_BESAR: 550000000,
      TRUCK_BESAR: 1150000000,
      MPV_BESAR_BARU: 440000000,
      MPV_BESAR: 400000000,
      LOW_MPV: 250000000,
      SUV: 380000000,
      SUV_PREMIUM: 650000000,
      PICKUP: 230000000,
      VAN_KECIL: 240000000,
      HILUX: 480000000,
      TRUCK_RINGAN: 450000000,
      MPV_SEDANG: 300000000
    };
    return map[cat] || 300000000;
  }

  function estimateOtr(merk, type, tahunUnit) {
    const baseNew = baselineOtrBaru(classifyCategory(merk, type));
    const refYear = new Date().getFullYear();
    const y = Number(tahunUnit);
    const age = y > 1990 && y <= refYear ? Math.max(0, refYear - y) : 0;
    const factor = Math.max(0.7, 1 - 0.04 * age);
    return Math.round(baseNew * factor);
  }

  function findIndexLike(header, keywords) {
    const norm = header.map(h => String(h || '').toLowerCase().replace(/\s+/g, '').replace(/[._]/g, ''));
    for (let i = 0; i < norm.length; i++) {
      for (const kw of keywords) {
        if (norm[i].includes(kw)) return i;
      }
    }
    return -1;
  }

  function findHeaderRow(rows) {
    const limit = Math.min(rows.length, 15);
    for (let r = 0; r < limit; r++) {
      const row = rows[r] || [];
      const hasRangkaOrNopol = findIndexLike(row, ['norangka', 'rangka', 'nopol', 'nopolis', 'nomorpolisi']) !== -1;
      const hasBiaya = findIndexLike(row, ['estimasibiaya', 'biaya', 'totalbiaya', 'nominal', 'cost', 'amount']) !== -1;
      if (hasRangkaOrNopol && hasBiaya) return r;
    }
    return 0;
  }

  function parseCost(val) {
    if (typeof val === 'number') return isFinite(val) ? Math.round(val) : 0;
    const s = String(val || '').replace(/Rp/gi, '').trim();
    // Handle id/en numbers gracefully
    const cleaned = s.replace(/[^\d]/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
  }

  function getStatusInfo(item) {
    const pct = item.pctOtr;
    if (pct == null || !isFinite(pct)) return { label: '-', cls: '', key: '' };
    if (pct < 1) return { label: 'Hemat', cls: 'badge-green', key: 'hemat' };
    if (pct <= 2) return { label: 'Normal', cls: 'badge-yellow', key: 'normal' };
    // High %OTR: check whether high utilization explains it!
    if ((item.kmPerDay != null && item.kmPerDay >= 120) || (item.cpk != null && item.cpk <= 550)) {
      return { label: 'Kerja Keras (Habit Berat)', cls: 'badge-blue', key: 'habit_berat' };
    }
    return { label: 'Boros', cls: 'badge-red', key: 'boros' };
  }

  function analyzeUnit(item) {
    const reasons = [];
    const mitigations = [];
    const st = getStatusInfo(item);

    if (item.pctOtr != null && isFinite(item.pctOtr)) {
      if (st.key === 'habit_berat') {
        reasons.push(`Biaya tahunan ${item.pctOtr.toFixed(2)}% OTR tampak tinggi, namun mobil menempuh ${item.kmPerDay != null ? Math.round(item.kmPerDay) + ' km/hari' : 'KM tinggi'} dengan CPK ${item.cpk != null ? formatRp(item.cpk) + '/km' : 'terkendali'}.`);
        mitigations.push('Jangan langsung vonis over-budget: gunakan perbandingan CPK & KM/hari untuk review budget/harga sewa dengan customer/marketing.');
      } else if (item.pctOtr > 2) {
        reasons.push(`Biaya tahunan ${item.pctOtr.toFixed(2)}% OTR (> 2% batas atas) dengan CPK tinggi → indikasi komponen berulang, overload, atau kondisi medan.`);
        mitigations.push('Audit item SPK berulang (kaki-kaki, kopling, ban, AC) dan cek driver habit / beban angkut di customer tersebut.');
      } else if (item.pctOtr >= 1) {
        reasons.push(`Biaya tahunan ${item.pctOtr.toFixed(2)}% dari OTR (1%–2% rentang wajar operasional).`);
        mitigations.push('Pertahankan PM 10.000 km / 6 bulan tepat waktu dan pantau lonjakan biaya tahun berjalan.');
      } else {
        reasons.push(`Biaya tahunan < 1% dari OTR (${item.pctOtr.toFixed(2)}%) → relatif hemat secara aset.`);
        mitigations.push('Pastikan efisiensi bukan karena unit jarang masuk service berkala yang menunda kerusakan besar.');
      }
    }

    if (item.cpk != null && isFinite(item.cpk)) {
      if (item.cpk > 1000) {
        reasons.push(`CPK ${formatRp(item.cpk)}/km (> Rp 1.000/km) → biaya per kilometer di atas rata-rata normal.`);
        mitigations.push('Cek apakah ada perbaikan besar (overhaul / body / kecelakaan) atau klaim asuransi yang belum dipisah dari maintenance rutin.');
      } else if (item.cpk > 450) {
        reasons.push(`CPK ${formatRp(item.cpk)}/km → rentang moderat sesuai kelas unit.`);
        mitigations.push('Fokus preventif agar kerusakan tetap minor dan tidak merembet ke komponen utama.');
      } else {
        reasons.push(`CPK ${formatRp(item.cpk)}/km → sangat efisien secara biaya per km.`);
        mitigations.push('Jadikan acuan benchmark CPK saat negosiasi perpanjangan atau tender unit sejenis.');
      }
    } else {
      reasons.push('Rentang Odometer pada SPK belum lengkap sehingga CPK/km belum bisa dihitung penuh.');
      mitigations.push('Pastikan input ODO saat opening SPK dicatat konsisten oleh bengkel/SA.');
    }

    if (item.jumlahSpk >= 8) {
      reasons.push(`Frekuensi masuk bengkel cukup tinggi (${item.jumlahSpk} SPK tercatat).`);
      mitigations.push('Evaluasi apakah pekerjaan kecil bisa dibundling saat PM agar downtime unit berkurang.');
    }

    return { reasons, mitigations };
  }

  function processRows(rows, sourceLabel) {
    if (!rows || rows.length <= 1) {
      toast('File kosong atau hanya berisi header.', true);
      return;
    }
    const hdrIdx = findHeaderRow(rows);
    const header = rows[hdrIdx].map(h => String(h || '').trim());

    const idxNoRangka = findIndexLike(header, ['norangka', 'rangka']);
    const idxNopol    = findIndexLike(header, ['nopol', 'nopolis', 'nomorpolisi']);
    const idxTglSpk   = findIndexLike(header, ['tglspk', 'tanggalspk', 'tgspk', 'tanggal']);
    const idxBiaya    = findIndexLike(header, ['estimasibiaya', 'totalbiaya', 'biaya', 'amount', 'nominal']);
    const idxMerk     = findIndexLike(header, ['merk', 'brand']);
    const idxType     = findIndexLike(header, ['type', 'tipe', 'model', 'unit']);
    const idxCustomer = findIndexLike(header, ['customer', 'pelanggan', 'klien', 'site']);
    const idxTahun    = findIndexLike(header, ['tahun', 'thn']);
    const idxOdo      = findIndexLike(header, ['odo', 'odometer', 'km']);

    if ((idxNoRangka === -1 && idxNopol === -1) || idxBiaya === -1) {
      toast("Kolom wajib tidak ditemukan. Minimal butuh: 'No. Rangka' atau 'Nopol', serta 'Biaya / Estimasi Biaya'.", true);
      return;
    }

    const map = new Map();
    let minYearSpk = Infinity;
    let maxYearSpk = -Infinity;
    let totalBiayaAll = 0;

    for (let r = hdrIdx + 1; r < rows.length; r++) {
      const cols = rows[r];
      if (!cols || !cols.length) continue;

      const noRangka = idxNoRangka !== -1 ? String(cols[idxNoRangka] || '').trim() : '';
      const nopol = idxNopol !== -1 ? String(cols[idxNopol] || '').trim() : '';
      const key = noRangka || nopol;
      if (!key || key.toLowerCase().includes('grand total')) continue;

      const d = idxTglSpk !== -1 ? parseDateSmart(cols[idxTglSpk]) : null;
      const yearSpk = d ? d.getFullYear() : new Date().getFullYear();
      const biaya = parseCost(cols[idxBiaya]);
      const merk = idxMerk !== -1 ? String(cols[idxMerk] || '').trim() : '';
      const type = idxType !== -1 ? String(cols[idxType] || '').trim() : '';
      const customer = idxCustomer !== -1 ? String(cols[idxCustomer] || '').trim() : '';
      const tahunUnit = idxTahun !== -1 ? Number(cols[idxTahun]) || null : null;
      const odoRaw = idxOdo !== -1 ? Number(String(cols[idxOdo] || '').replace(/[^\d]/g, '')) : 0;
      const odo = odoRaw > 0 ? odoRaw : null;

      let rec = map.get(key);
      if (!rec) {
        rec = {
          noRangka: noRangka || '-',
          nopolTerakhir: nopol || '-',
          merk,
          type,
          customer,
          tahunUnit,
          totalBiaya: 0,
          yearMin: yearSpk,
          yearMax: yearSpk,
          dateMin: d,
          dateMax: d,
          jumlahSpk: 0,
          odoMin: odo,
          odoMax: odo
        };
        map.set(key, rec);
      } else {
        if (nopol) rec.nopolTerakhir = nopol;
        if (!rec.merk && merk) rec.merk = merk;
        if (!rec.type && type) rec.type = type;
        if (!rec.customer && customer) rec.customer = customer;
        if (!rec.tahunUnit && tahunUnit) rec.tahunUnit = tahunUnit;
        rec.yearMin = Math.min(rec.yearMin, yearSpk);
        rec.yearMax = Math.max(rec.yearMax, yearSpk);
        if (d) {
          if (!rec.dateMin || d < rec.dateMin) rec.dateMin = d;
          if (!rec.dateMax || d > rec.dateMax) rec.dateMax = d;
        }
        if (odo != null) {
          if (rec.odoMin == null || odo < rec.odoMin) rec.odoMin = odo;
          if (rec.odoMax == null || odo > rec.odoMax) rec.odoMax = odo;
        }
      }

      rec.jumlahSpk += 1;
      rec.totalBiaya += biaya;
      totalBiayaAll += biaya;
      if (d) {
        minYearSpk = Math.min(minYearSpk, yearSpk);
        maxYearSpk = Math.max(maxYearSpk, yearSpk);
      }
    }

    const arr = [];
    let sumAvgPerUnitYear = 0;

    for (const rec of map.values()) {
      const span = Math.max(1, rec.yearMax - rec.yearMin + 1);
      const avgPerYear = rec.totalBiaya / span;
      const tahunUnit = rec.tahunUnit || rec.yearMin;
      const otrEst = estimateOtr(rec.merk, rec.type, tahunUnit);
      const pctOtr = otrEst > 0 ? (avgPerYear / otrEst) * 100 : null;

      let totalKm = null;
      let kmPerDay = null;
      let cpk = null;
      if (rec.odoMin != null && rec.odoMax != null && rec.odoMax > rec.odoMin) {
        totalKm = rec.odoMax - rec.odoMin;
        cpk = rec.totalBiaya / totalKm;
        if (rec.dateMin && rec.dateMax) {
          const spanDays = Math.max(30, Math.round((rec.dateMax - rec.dateMin) / 86400000));
          kmPerDay = totalKm / spanDays;
        } else {
          kmPerDay = totalKm / (span * 365);
        }
      }

      sumAvgPerUnitYear += avgPerYear;
      arr.push({
        noRangka: rec.noRangka,
        nopol: rec.nopolTerakhir,
        merk: rec.merk,
        type: rec.type,
        customer: rec.customer,
        tahunUnit,
        yearMin: rec.yearMin,
        yearMax: rec.yearMax,
        spanYears: span,
        totalBiaya: rec.totalBiaya,
        avgPerYear,
        otrEst,
        pctOtr,
        jumlahSpk: rec.jumlahSpk,
        totalKm,
        kmPerDay,
        cpk
      });
    }

    arr.sort((a, b) => b.totalBiaya - a.totalBiaya);
    habitData = arr;
    selectedIndex = null;

    document.getElementById('hsSummaryRow').style.display = arr.length ? 'grid' : 'none';
    document.getElementById('hsSumUnit').textContent = formatNumber(arr.length);
    document.getElementById('hsSumYears').textContent = minYearSpk <= maxYearSpk ? `${maxYearSpk - minYearSpk + 1} thn (${minYearSpk}–${maxYearSpk})` : '1 thn';
    document.getElementById('hsSumCost').textContent = formatRp(totalBiayaAll);
    document.getElementById('hsSumAvg').textContent = formatRp(arr.length ? sumAvgPerUnitYear / arr.length : 0);
    document.getElementById('hsSourceTag').textContent = `${sourceLabel} • ${arr.length} unit`;

    document.getElementById('hsDetailCard').style.display = 'none';
    renderTable();
    toast(`Berhasil memproses ${arr.length} unit dari ${sourceLabel}`);
  }

  function getFiltered() {
    const fNopol = (document.getElementById('hsFilterNopol').value || '').trim().toLowerCase();
    const fCust = (document.getElementById('hsFilterCust').value || '').trim().toLowerCase();
    const fMerk = (document.getElementById('hsFilterMerk').value || '').trim().toLowerCase();
    const fStat = document.getElementById('hsFilterStatus').value || '';

    return habitData
      .map((item, idx) => ({ item, idx, st: getStatusInfo(item) }))
      .filter(({ item, st }) => {
        if (fNopol && !item.nopol.toLowerCase().includes(fNopol) && !item.noRangka.toLowerCase().includes(fNopol)) return false;
        if (fCust && !(item.customer || '').toLowerCase().includes(fCust)) return false;
        if (fMerk && !(item.merk + ' ' + item.type).toLowerCase().includes(fMerk)) return false;
        if (fStat && st.key !== fStat) return false;
        return true;
      });
  }

  function renderTable() {
    const tbody = document.getElementById('hsTbody');
    const filtered = getFiltered();

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="15" style="text-align:center;color:var(--text-dim);padding:18px;">Belum ada data atau tidak cocok dengan filter. Upload CSV / Excel SPK untuk memulai.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(({ item, idx, st }, rowNo) => {
      const period = item.yearMin === item.yearMax ? item.yearMin : `${item.yearMin}–${item.yearMax}`;
      return `
        <tr data-idx="${idx}" class="${idx === selectedIndex ? 'selected' : ''}" style="cursor:pointer;">
          <td>${rowNo + 1}</td>
          <td><strong>${esc(item.nopol)}</strong></td>
          <td>${esc(item.customer || '-')}</td>
          <td>${esc((item.merk + ' ' + item.type).trim() || '-')}</td>
          <td>${esc(item.tahunUnit || '-')}</td>
          <td>${period}</td>
          <td class="num">${item.jumlahSpk}</td>
          <td class="num">${formatRp(item.totalBiaya)}</td>
          <td class="num">${formatRp(item.avgPerYear)}</td>
          <td class="num">${item.pctOtr != null ? item.pctOtr.toFixed(2) + '%' : '-'}</td>
          <td class="num">${item.totalKm != null ? formatNumber(item.totalKm) + ' km' : '-'}</td>
          <td class="num">${item.kmPerDay != null ? Math.round(item.kmPerDay) + ' km/hr' : '-'}</td>
          <td class="num">${item.cpk != null ? formatRp(item.cpk) + '/km' : '-'}</td>
          <td>${st.label === '-' ? '-' : `<span class="badge ${st.cls}">${st.label}</span>`}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('tr[data-idx]').forEach(tr => {
      tr.addEventListener('click', () => {
        selectedIndex = Number(tr.getAttribute('data-idx'));
        renderTable();
        showDetail(habitData[selectedIndex]);
      });
    });
  }

  function showDetail(item) {
    if (!item) return;
    const card = document.getElementById('hsDetailCard');
    card.style.display = 'block';
    const st = getStatusInfo(item);
    document.getElementById('hsDetTitle').textContent = `${item.nopol} • ${item.merk || ''} ${item.type || ''}`.trim();
    document.getElementById('hsDetSub').textContent = `No. Rangka: ${item.noRangka} • Customer: ${item.customer || '-'}`;
    document.getElementById('hsDetBadge').innerHTML = st.label === '-' ? '' : `<span class="badge ${st.cls}">${st.label}</span>`;
    document.getElementById('hsDetAvg').textContent = formatRp(item.avgPerYear);
    document.getElementById('hsDetOtr').textContent = formatRp(item.otrEst);
    document.getElementById('hsDetPct').textContent = item.pctOtr != null ? `${item.pctOtr.toFixed(2)}%` : '-';
    document.getElementById('hsDetKm').textContent = item.totalKm != null ? `${formatNumber(item.totalKm)} km (${Math.round(item.kmPerDay || 0)} km/hr)` : '-';
    document.getElementById('hsDetCpk').textContent = item.cpk != null ? `${formatRp(item.cpk)}/km` : '-';

    const { reasons, mitigations } = analyzeUnit(item);
    document.getElementById('hsDetReasons').innerHTML = reasons.map(r => `<li>${esc(r)}</li>`).join('');
    document.getElementById('hsDetMitig').innerHTML = mitigations.map(m => `<li>${esc(m)}</li>`).join('');
  }

  function renderMarkup(root) {
    root.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Histori SPK &amp; Fleet Analyzer <span class="tag green">CSV &amp; Excel (.xlsx)</span></div>
            <div class="card-sub">Upload histori SPK dari Odoo / Excel Closing (otomatis mendeteksi Nopol, No. Rangka, Tgl SPK, Biaya, ODO, Customer) untuk membedakan unit boros vs kerja keras (KM/hari tinggi).</div>
          </div>
          <span class="tag" id="hsSourceTag">Menunggu File</span>
        </div>

        <div class="btn-row">
          <input type="file" id="hsFileInput" accept=".csv,.xlsx,.xls" style="max-width:340px;" />
          <button type="button" class="btn btn-primary" id="hsProcessBtn">Proses Data</button>
          <button type="button" class="btn" id="hsSampleBtn">Muat Contoh Simulasi</button>
          <button type="button" class="btn btn-gold" id="hsExportCsvBtn">Export CSV</button>
          <button type="button" class="btn" id="hsExportPdfBtn">Cetak / PDF</button>
          <button type="button" class="btn btn-danger" id="hsResetBtn">Reset</button>
        </div>
      </div>

      <div class="kpi-strip" id="hsSummaryRow" style="display:none;">
        <div class="kpi-card accent-green"><div class="kpi-label">Total Unit Unik</div><div class="kpi-value num" id="hsSumUnit">0</div></div>
        <div class="kpi-card accent-blue"><div class="kpi-label">Rentang Histori</div><div class="kpi-value" id="hsSumYears">-</div></div>
        <div class="kpi-card accent-gold"><div class="kpi-label">Akumulasi Biaya SPK</div><div class="kpi-value num" id="hsSumCost">Rp 0</div></div>
        <div class="kpi-card accent-red"><div class="kpi-label">Rata-rata / Unit / Thn</div><div class="kpi-value num" id="hsSumAvg">Rp 0</div></div>
      </div>

      <div class="card">
        <div class="form-grid cols-3" style="grid-template-columns:repeat(4,minmax(0,1fr)); margin-bottom:10px;">
          <input type="text" id="hsFilterNopol" placeholder="Filter Nopol / Rangka..." />
          <input type="text" id="hsFilterCust" placeholder="Filter Customer / Site..." />
          <input type="text" id="hsFilterMerk" placeholder="Filter Merek / Tipe..." />
          <select id="hsFilterStatus">
            <option value="">Semua Status</option>
            <option value="hemat">Hemat (&lt;1% OTR)</option>
            <option value="normal">Normal (1–2% OTR)</option>
            <option value="habit_berat">Kerja Keras (Habit Berat)</option>
            <option value="boros">Boros (Perlu Audit)</option>
          </select>
        </div>

        <div class="table-wrap" style="max-height:460px;">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>No. Polisi</th>
                <th>Customer</th>
                <th>Merek / Tipe</th>
                <th>Thn</th>
                <th>Periode</th>
                <th class="num">SPK</th>
                <th class="num">Total Biaya</th>
                <th class="num">Avg/Thn</th>
                <th class="num">% OTR</th>
                <th class="num">Delta KM</th>
                <th class="num">KM/Hari</th>
                <th class="num">CPK</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody id="hsTbody">
              <tr><td colspan="14" style="text-align:center;color:var(--text-dim);padding:18px;">Upload file CSV / Excel (.xlsx) SPK untuk analisa otomatis, atau klik "Muat Contoh Simulasi".</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" id="hsDetailCard" style="display:none;">
        <div class="card-head">
          <div>
            <div class="card-title" id="hsDetTitle">-</div>
            <div class="card-sub" id="hsDetSub">-</div>
          </div>
          <div id="hsDetBadge"></div>
        </div>
        <div class="metric-grid cols-4" style="grid-template-columns:repeat(5,minmax(0,1fr));">
          <div class="metric-box"><div class="metric-lbl">Avg Biaya/Thn</div><div class="metric-val num" id="hsDetAvg">-</div></div>
          <div class="metric-box"><div class="metric-lbl">OTR Estimasi</div><div class="metric-val num" id="hsDetOtr">-</div></div>
          <div class="metric-box"><div class="metric-lbl">% OTR / Thn</div><div class="metric-val num" id="hsDetPct">-</div></div>
          <div class="metric-box"><div class="metric-lbl">Jarak &amp; Habit</div><div class="metric-val num" id="hsDetKm">-</div></div>
          <div class="metric-box"><div class="metric-lbl">CPK Efektif</div><div class="metric-val num" id="hsDetCpk">-</div></div>
        </div>
        <div class="grid-equal" style="margin-top:12px;">
          <div class="callout"><strong>Analisa Temuan:</strong><ul id="hsDetReasons" style="margin:6px 0 0 18px;"></ul></div>
          <div class="callout ok"><strong>Rekomendasi Mitigasi:</strong><ul id="hsDetMitig" style="margin:6px 0 0 18px;"></ul></div>
        </div>
      </div>
    `;
  }

  function bindEvents() {
    document.getElementById('hsProcessBtn').addEventListener('click', async () => {
      const f = document.getElementById('hsFileInput').files[0];
      if (!f) {
        toast('Pilih file CSV atau Excel (.xlsx) terlebih dahulu.', true);
        return;
      }
      try {
        const res = await readSpreadsheetFile(f, ['detail spk', 'histori', 'spk']);
        processRows(res.rows, `${f.name} (${res.sheetName})`);
      } catch (err) {
        toast(err.message || 'Gagal membaca file.', true);
      }
    });

    document.getElementById('hsSampleBtn').addEventListener('click', () => {
      const demo = [
        ['No. Rangka', 'No. Polisi', 'Customer', 'Merk', 'Type', 'Tahun', 'Tgl. SPK', 'Estimasi Biaya', 'Odo Meter'],
        ['MROHILUX001', 'B 9123 KLA', 'PT JMTO', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-01-10', '9500000', '15000'],
        ['MROHILUX001', 'B 9123 KLA', 'PT JMTO', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-11-15', '24500000', '71000'],
        ['MROHILUX002', 'B 9444 KLA', 'Site Kota / Reguler', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-01-15', '6000000', '12000'],
        ['MROHILUX002', 'B 9444 KLA', 'Site Kota / Reguler', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-11-10', '7500000', '29000'],
        ['MROAVZ003', 'DD 1882 XQ', 'Customer B', 'Toyota', 'Avanza 1.3 G', '2023', '2026-02-01', '8200000', '42000'],
        ['MROAVZ003', 'DD 1882 XQ', 'Customer B', 'Toyota', 'Avanza 1.3 G', '2023', '2026-10-20', '9100000', '53000']
      ];
      processRows(demo, 'Simulasi Perbandingan Habit');
    });

    ['hsFilterNopol', 'hsFilterCust', 'hsFilterMerk', 'hsFilterStatus'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderTable);
      document.getElementById(id).addEventListener('change', renderTable);
    });

    document.getElementById('hsResetBtn').addEventListener('click', () => {
      habitData = [];
      selectedIndex = null;
      document.getElementById('hsFileInput').value = '';
      document.getElementById('hsSummaryRow').style.display = 'none';
      document.getElementById('hsDetailCard').style.display = 'none';
      document.getElementById('hsSourceTag').textContent = 'Menunggu File';
      renderTable();
    });

    document.getElementById('hsExportCsvBtn').addEventListener('click', () => {
      const filtered = getFiltered();
      if (!filtered.length) return toast('Tidak ada data untuk diexport.', true);
      const rows = [['No', 'No Polisi', 'No Rangka', 'Customer', 'Merk', 'Type', 'Tahun', 'Periode', 'SPK', 'Total Biaya', 'Avg/Thn', 'OTR Est', '%OTR', 'Delta KM', 'KM/Hari', 'CPK', 'Status']];
      filtered.forEach(({ item, st }, i) => {
        rows.push([
          i + 1, item.nopol, item.noRangka, item.customer, item.merk, item.type, item.tahunUnit || '',
          `${item.yearMin}-${item.yearMax}`, item.jumlahSpk, item.totalBiaya, Math.round(item.avgPerYear),
          item.otrEst, item.pctOtr != null ? item.pctOtr.toFixed(2) : '', item.totalKm || '',
          item.kmPerDay != null ? Math.round(item.kmPerDay) : '', item.cpk != null ? Math.round(item.cpk) : '', st.label
        ]);
      });
      downloadCSV('KALLA_Histori_Analyzer.csv', rows);
    });

    document.getElementById('hsExportPdfBtn').addEventListener('click', () => {
      const filtered = getFiltered();
      if (!filtered.length) return toast('Tidak ada data untuk dicetak.', true);
      const rows = filtered.map(({ item, st }, i) => `
        <tr>
          <td>${i + 1}</td><td>${esc(item.nopol)}</td><td>${esc(item.customer || '-')}</td>
          <td>${esc((item.merk + ' ' + item.type).trim())}</td>
          <td class="num">${formatRp(item.totalBiaya)}</td>
          <td class="num">${item.pctOtr != null ? item.pctOtr.toFixed(2) + '%' : '-'}</td>
          <td class="num">${item.kmPerDay != null ? Math.round(item.kmPerDay) + ' km/hr' : '-'}</td>
          <td class="num">${item.cpk != null ? formatRp(item.cpk) + '/km' : '-'}</td>
          <td>${esc(st.label)}</td>
        </tr>`).join('');
      printDocument('Laporan Analisa Histori SPK & Habit Armada', `
        <table><thead><tr><th>#</th><th>Nopol</th><th>Customer</th><th>Unit</th><th class="num">Total Biaya</th><th class="num">%OTR</th><th class="num">KM/Hari</th><th class="num">CPK</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
      `);
    });
  }

  function init(containerId) {
    if (mounted) return;
    const root = document.getElementById(containerId);
    if (!root) return;
    renderMarkup(root);
    bindEvents();
    mounted = true;
  }

  return { init };
})();

