/* js/mod-histori.js - Histori RPR/SPK + UMD Closing Analyzer (Habit/CPK, Maintenance Performance & Reason >1%) */
window.KallaModHistori = (() => {
  const { formatRp, formatNumber, esc, parseDateSmart, formatDateId, readSpreadsheetFile, downloadCSV, toast } = window.KallaUtils;

  let habitData = [];
  let umdUnits = [];
  let umdByChassis = new Map();
  let umdByNopol = new Map();
  let lastSpkSource = null; // { rows, label }
  let activeSubView = 'units'; // 'units' | 'perf' | 'reason'
  let perfData = { rental: [], logistikGroups: [], avgScAll: 0, avgTcAll: 0, overCount: 0, monthDivLabel: '' };
  let reasonEdits = {};
  let datasetMeta = {
    source: '', umdSource: '', rowsValid: 0, skippedCancel: 0,
    dateMin: null, dateMax: null, dsDays: 1, isPartialYear: false,
    totalCost: 0, totalSc: 0, totalTc: 0, prevCount: 0, corrCount: 0,
    internalCount: 0, externalCount: 0, odoCompleteUnits: 0
  };
  let selectedIndex = null;
  let mounted = false;

  const LOGISTIK_STD_REV = {
    'WINGBOX AXOR': 60000000,
    'WINGBOX FUSO': 60000000,
    'BOX FVM': 30000000,
    'CDDL': 30000000,
    'CDD STANDART': 25000000,
    'CDE BOX': 20000000,
    'SINGLE TOWING': 25000000,
    'TRAGA / PICK UP': 10000000,
    'LOGISTIK LAINNYA': 15000000
  };

  function normCol(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function normPlate(s) {
    return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function normChassis(s) {
    return String(s || '').trim().toUpperCase();
  }

  function findIndexLike(header, keywords) {
    const norm = header.map(normCol);
    for (const kw of keywords) {
      const idx = norm.indexOf(kw);
      if (idx !== -1) return idx;
    }
    for (const kw of keywords) {
      for (let i = 0; i < norm.length; i++) {
        if (norm[i].includes(kw)) return i;
      }
    }
    return -1;
  }

  function findHeaderRow(rows) {
    const limit = Math.min(rows.length, 20);
    for (let r = 0; r < limit; r++) {
      const row = rows[r] || [];
      const hasIdentity = findIndexLike(row, ['norangka', 'rangka', 'chassisnumber', 'chassis', 'nopol', 'nopolis', 'nomorpolisi', 'registrationno', 'sequenceno']) !== -1;
      const hasCostOrSewa = findIndexLike(row, ['totalactunitrepairmentcost', 'totalestrepairmentcost', 'estimasibiaya', 'totalbiaya', 'repairmentcost', 'biaya', 'amount', 'nominal', 'hargasewa', 'totalrevenue']) !== -1;
      if (hasIdentity && hasCostOrSewa) return r;
    }
    return 0;
  }

  function parseCost(val) {
    if (typeof val === 'number') return isFinite(val) ? Math.round(val) : 0;
    let s = String(val || '').replace(/Rp\.?/gi, '').trim();
    if (!s) return 0;
    s = s.replace(/[.,]\d{1,2}$/, '');
    const cleaned = s.replace(/[^\d]/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
  }

  function inferProvince(provRaw, lokasiRaw) {
    const p = String(provRaw || '').trim();
    if (p && !p.toLowerCase().includes('undefined')) return p;
    const loc = String(lokasiRaw || '').toLowerCase();
    if (!loc) return 'Lainnya';
    if (/(yogyakarta|sleman|bantul|kulon progo|gunung\s*kidul)/.test(loc)) return 'DIY Yogyakarta';
    if (/(denpasar|badung|gianyar|tabanan|karangasem|buleleng|klungkung|bangli|jembrana|bali)/.test(loc)) return 'Bali';
    if (/(mataram|bima|sumbawa|lombok|dompu)/.test(loc)) return 'NTB';
    if (/(kupang|ende|sikka|maumere|flores|manggarai|ngada|timor|belu|alor|sumba|lembata|rote|nagekeo|ntt)/.test(loc)) return 'NTT';
    if (/(surabaya|sidoarjo|gresik|pasuruan|pasuruhan|malang|kediri|blitar|jember|ponorogo|ngawi|trenggalek|bondowoso|situbondo|bangkalan|pamekasan|sumenep|sampang|banyuwangi|mojokerto|madiun|lamongan|probolinggo|tulungagung|lumajang|jombang|tuban|bojonegoro|magetan|pacitan|nganjuk|batu)/.test(loc)) return 'Jawa Timur';
    return 'Lainnya';
  }

  function classifyCategory(merk, type, extraText = '') {
    const m = (merk || '').toUpperCase();
    const t = `${type || ''} ${extraText || ''}`.toUpperCase();
    if (m.includes('CLUB CAR')) return 'GOLF';
    if (m.includes('BYD')) return t.includes('SEAL') || t.includes('ATTO') || t.includes('DOLPHIN') ? 'EV_SEDAN' : 'EV_VAN';
    if (t.includes('HIACE')) return 'VAN_BESAR';
    if (m.includes('MERCEDES') || t.includes('AXOR') || t.includes('FIGHTER') || t.includes('FN 62') || t.includes('FM 260') || t.includes('FUSO') || t.includes('TRACTOR') || t.includes('WING') || t.includes('FVM') || t.includes('TRONTON')) return 'TRUCK_BESAR';
    if (t.includes('INNOVA ZENIX') || t.includes('ZENIX')) return 'MPV_BESAR_BARU';
    if (t.includes('INNOVA') || t.includes('FORTUNER') || t.includes('PAJERO')) return 'MPV_BESAR';
    if (t.includes('AVANZA') || t.includes('VELOZ') || t.includes('STARGAZER') || t.includes('XENIA') || t.includes('XPANDER') || t.includes('EXPANDER') || t.includes('ERTIGA') || t.includes('CALYA') || t.includes('SIGRA') || t.includes('BRIO') || t.includes('AGYA') || t.includes('AYLA')) return 'LOW_MPV';
    if (t.includes('BRV') || t.includes('BR-V') || t.includes('RUSH') || t.includes('CRETA') || t.includes('HR-V') || t.includes('HRV') || t.includes('TERIOS')) return 'SUV';
    if (t.includes('HILUX') || t.includes('TRITON') || t.includes('RANGER')) return 'HILUX';
    if (t.includes('TRAGA') || t.includes('GRAN MAX') || t.includes('GRANMAX') || t.includes('CARRY') || t.includes('L300') || t.includes('PICK UP') || t.includes('BLIND VAN')) return 'PICKUP';
    if (t.includes('ELF') || t.includes('NLR') || t.includes('NMR') || t.includes('DUTRO') || t.includes('CANTER') || t.includes('CDD') || t.includes('CDE') || t.includes('TOWING')) return 'TRUCK_RINGAN';
    if (m.includes('HINO') || m.includes('ISUZU')) return 'TRUCK_RINGAN';
    if (m.includes('MITSUBISHI')) return 'SUV';
    if (m.includes('TOYOTA') || m.includes('DAIHATSU') || m.includes('SUZUKI') || m.includes('HYUNDAI') || m.includes('HONDA')) return 'LOW_MPV';
    return 'DEFAULT';
  }

  function mapToCalcCategory(cat) {
    switch (cat) {
      case 'TRUCK_BESAR': return 'heavy_truck';
      case 'TRUCK_RINGAN': return 'light_truck';
      case 'HILUX':
      case 'PICKUP': return 'pickup';
      case 'SUV':
      case 'SUV_PREMIUM': return 'suv_crossover';
      case 'MPV_BESAR':
      case 'MPV_BESAR_BARU':
      case 'VAN_BESAR':
      case 'EV_VAN': return 'mpv_suv';
      default: return 'mpv_kecil';
    }
  }

  function classifyLogistikGroup(type, merk) {
    const t = `${merk || ''} ${type || ''}`.toUpperCase();
    if (t.includes('AXOR') || t.includes('MERCEDES')) return 'WINGBOX AXOR';
    if (t.includes('FUSO') || t.includes('FN ') || t.includes('FIGHTER') || t.includes('WING')) return 'WINGBOX FUSO';
    if (t.includes('FVM')) return 'BOX FVM';
    if (t.includes('TOWING') || t.includes('DEREK')) return 'SINGLE TOWING';
    if (t.includes('LONG') || t.includes('CDDL') || t.includes('SDL')) return 'CDDL';
    if (t.includes('NLR') || t.includes('CDE') || t.includes('ENGKEL')) return 'CDE BOX';
    if (t.includes('CDD') || t.includes('NMR') || t.includes('ELF') || t.includes('CANTER')) return 'CDD STANDART';
    if (t.includes('TRAGA') || t.includes('PU') || t.includes('PICK') || t.includes('L300') || t.includes('BLIND')) return 'TRAGA / PICK UP';
    return 'LOGISTIK LAINNYA';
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

  function estimateOtr(merk, type, tahunUnit, extraText = '') {
    const baseNew = baselineOtrBaru(classifyCategory(merk, type, extraText));
    const refYear = new Date().getFullYear();
    const y = Number(tahunUnit);
    const age = y > 1990 && y <= refYear ? Math.max(0, refYear - y) : 0;
    const factor = Math.max(0.7, 1 - 0.04 * age);
    return Math.round(baseNew * factor);
  }

  function isTireSpk(repTypes, reason, obs, qtyBan) {
    if (repTypes && repTypes.some(t => {
      const low = t.toLowerCase();
      return low === 'tire' || low === 'ban' || low.includes('tire');
    })) return true;
    if (qtyBan > 0) return true;
    const text = `${reason || ''} ${obs || ''}`.toLowerCase();
    return /(\bganti\s*\d*\s*ban\b|\btambal\s*ban\b|\bban\s*(kawat|luar|dalam|mt|ht|at|dunlop|bridgestone|gt|radial)\b|sublet\s*ban|\btire\b)/.test(text);
  }

  function parseUmdRows(rows, label) {
    if (!rows || rows.length <= 1) {
      toast('File UMD kosong.', true);
      return false;
    }
    const hdrIdx = findHeaderRow(rows);
    const header = rows[hdrIdx].map(h => String(h || '').trim());

    const idxNopol    = findIndexLike(header, ['nopolisi', 'nopol', 'registrationno']);
    const idxRangka   = findIndexLike(header, ['norangka', 'rangka', 'chassisnumber']);
    const idxMerk     = findIndexLike(header, ['merk', 'brand']);
    const idxType     = findIndexLike(header, ['type', 'vehicletype', 'model']);
    const idxTahun    = findIndexLike(header, ['tahun', 'modelyear']);
    const idxStatus   = findIndexLike(header, ['status']);
    const idxStart    = findIndexLike(header, ['tglstartkontrak', 'startkontrak', 'start']);
    const idxCust     = findIndexLike(header, ['classcustomer', 'customer', 'pelanggan']);
    const idxLokasi   = findIndexLike(header, ['lokasi']);
    const idxProv     = findIndexLike(header, ['provinsi', 'wilayah', 'area']);
    const idxHarga    = findIndexLike(header, ['hargasewa', 'totalrevenue', 'kendaraan', 'revenue']);
    const idxGrpCust  = findIndexLike(header, ['groupcustomer']);

    if (idxRangka === -1 && idxNopol === -1) {
      toast('Header UMD (No. Rangka / No. Polisi / Harga Sewa) tidak ditemukan.', true);
      return false;
    }

    const units = [];
    const byChassis = new Map();
    const byNopol = new Map();

    for (let r = hdrIdx + 1; r < rows.length; r++) {
      const cols = rows[r];
      if (!cols || !cols.length) continue;
      const noRangka = idxRangka !== -1 ? normChassis(cols[idxRangka]) : '';
      const nopol = idxNopol !== -1 ? String(cols[idxNopol] || '').trim() : '';
      if (!noRangka && !nopol) continue;

      const status = idxStatus !== -1 ? String(cols[idxStatus] || '').trim().toUpperCase() : 'UIC';
      const merk = idxMerk !== -1 ? String(cols[idxMerk] || '').trim() : '';
      const type = idxType !== -1 ? String(cols[idxType] || '').trim() : '';
      const tahun = idxTahun !== -1 ? (Number(cols[idxTahun]) || null) : null;
      const startDate = idxStart !== -1 ? parseDateSmart(cols[idxStart]) : null;
      const customer = idxCust !== -1 ? String(cols[idxCust] || '').trim() : '';
      const lokasi = idxLokasi !== -1 ? String(cols[idxLokasi] || '').trim() : '';
      const provRaw = idxProv !== -1 ? String(cols[idxProv] || '').trim() : '';
      const provinsi = inferProvince(provRaw, lokasi);
      const hargaSewa = idxHarga !== -1 ? parseCost(cols[idxHarga]) : 0;
      const grpCust = idxGrpCust !== -1 ? String(cols[idxGrpCust] || '').trim() : '';
      const isLogistik = status === 'LOG' || customer.toUpperCase().includes('BUMI JASA UTAMA LOGISTIK');

      const u = {
        noRangka,
        nopol,
        nopolKey: normPlate(nopol),
        status,
        isLogistik,
        merk,
        type,
        tahun,
        startDate,
        customer: customer || (isLogistik ? 'PT. BUMI JASA UTAMA LOGISTIK' : '-'),
        lokasi,
        provinsi,
        hargaSewa,
        grpCust
      };
      units.push(u);
      if (noRangka) byChassis.set(noRangka, u);
      if (u.nopolKey) byNopol.set(u.nopolKey, u);
    }

    umdUnits = units;
    umdByChassis = byChassis;
    umdByNopol = byNopol;
    datasetMeta.umdSource = label;

    const uicCount = units.filter(u => u.status === 'UIC').length;
    const logCount = units.filter(u => u.isLogistik).length;
    document.getElementById('hsUmdTag').textContent = `UMD: ${units.length} unit (${uicCount} UIC, ${logCount} LOG)`;
    document.getElementById('hsUmdTag').className = 'tag green';

    if (lastSpkSource) {
      processRows(lastSpkSource.rows, lastSpkSource.label);
    } else {
      computeClosingPerformance();
    }
    return true;
  }

  function getStatusInfo(item) {
    const pct = item.pctOtrAnnual != null ? item.pctOtrAnnual : item.pctOtr;
    if (pct == null || !isFinite(pct)) return { label: '-', cls: '', key: '' };
    if (pct < 1) return { label: 'Hemat', cls: 'badge-green', key: 'hemat' };
    if (pct <= 2) return { label: 'Normal', cls: 'badge-yellow', key: 'normal' };
    if ((item.kmPerDay != null && item.kmPerDay >= 100) || (item.cpk != null && item.cpk <= 550)) {
      return { label: 'Kerja Keras (Habit Berat)', cls: 'badge-blue', key: 'habit_berat' };
    }
    return { label: 'Boros (Audit)', cls: 'badge-red', key: 'boros' };
  }

  function analyzeUnit(item) {
    const reasons = [];
    const mitigations = [];
    const st = getStatusInfo(item);
    const pct = item.pctOtrAnnual != null ? item.pctOtrAnnual : item.pctOtr;

    if (item.hargaSewa > 0) {
      reasons.push(`Harga sewa UMD ${formatRp(item.hargaSewa)}/bln → rasio SC ${item.pctScRev.toFixed(2)}% & TC ${item.pctTcRev.toFixed(2)}% per bln (target <= 1,00%).`);
    }
    if (pct != null && isFinite(pct)) {
      if (st.key === 'habit_berat') {
        reasons.push(`Rasio biaya tahunan ${pct.toFixed(2)}% OTR tampak tinggi, namun unit menempuh ${item.kmPerDay != null ? Math.round(item.kmPerDay) + ' km/hari' : 'KM tinggi'} dengan CPK ${item.cpk != null ? formatRp(item.cpk) + '/km' : 'terkendali'}.`);
        mitigations.push('Gunakan data KM/hari & CPK unit ini saat review harga/addendum dengan Marketing agar kenaikan biaya jelas disebabkan habit pemakaian customer.');
      } else if (pct > 2) {
        reasons.push(`Biaya tahunan ${pct.toFixed(2)}% OTR (> 2%)${item.cpk != null ? `, CPK ${formatRp(item.cpk)}/km` : ''} → perlu evaluasi item perbaikan korektif berulang.`);
        mitigations.push('Audit rincian SPK/RPR di bawah (pisahkan GS Luar, klaim insiden, ban proyek, atau komponen aus).');
      } else if (pct >= 1) {
        reasons.push(`Biaya tahunan ${pct.toFixed(2)}% OTR (rentang wajar operasional 1%–2% OTR).`);
        mitigations.push('Pertahankan PM 10.000 km / 6 bulan tepat waktu.');
      } else {
        reasons.push(`Biaya tahunan ${pct.toFixed(2)}% OTR (< 1%) → efisien pada periode data ini.`);
        mitigations.push('Pastikan jadwal servis berkala 6 bulan tetap dipenuhi walau KM rendah.');
      }
    }

    if (item.cpk != null && isFinite(item.cpk)) {
      if (item.cpk > 1000) {
        reasons.push(`CPK ${formatRp(item.cpk)}/km (> Rp 1.000/km) → periksa perbaikan besar/sublet/GS Luar.`);
        mitigations.push('Pisahkan biaya non-mekanis (UGS Luar / body asuransi) dari biaya servis reguler.');
      } else {
        reasons.push(`CPK efektif ${formatRp(item.cpk)}/km.`);
        mitigations.push('Klik "Simulasikan Habit di Tab 1" untuk menjadikan unit ini patokan CPK & KM pada tender sejenis.');
      }
    } else if (item.odoAnomaly) {
      reasons.push('Terdapat input ODO tidak urut tanggal (ODO turun) pada data SPK/RPR.');
      mitigations.push('Lakukan verifikasi input Odometer oleh SA/admin bengkel.');
    }

    return { reasons, mitigations };
  }

  function processRows(rows, sourceLabel) {
    if (!rows || rows.length <= 1) {
      toast('File kosong atau hanya berisi header.', true);
      return;
    }
    lastSpkSource = { rows, label: sourceLabel };

    const hdrIdx = findHeaderRow(rows);
    const header = rows[hdrIdx].map(h => String(h || '').trim());

    const idxNoRpr     = findIndexLike(header, ['sequenceno', 'nospk', 'nomorspk', 'norpr']);
    const idxNoRangka  = findIndexLike(header, ['fleetchassisnumber', 'norangka', 'chassisnumber', 'rangka', 'chassis']);
    const idxNopol     = findIndexLike(header, ['registrationno', 'nopol', 'nopolis', 'nomorpolisi']);
    const idxTglSpk    = findIndexLike(header, ['createdon', 'tglspk', 'tanggalspk', 'tgspk', 'tanggal']);
    const idxActCost   = findIndexLike(header, ['totalactunitrepairmentcost', 'actualcost', 'biayaaktual']);
    const idxEstCost   = findIndexLike(header, ['totalestrepairmentcost', 'estimasibiaya', 'totalbiaya', 'biaya', 'amount', 'nominal']);
    const idxMerk      = findIndexLike(header, ['fleetbrand', 'merk', 'brand']);
    const idxType      = findIndexLike(header, ['model', 'type', 'tipe', 'unit']);
    const idxCustDept  = findIndexLike(header, ['fleetfleetareadepartment', 'fleetareadepartment', 'customer', 'pelanggan', 'klien', 'site']);
    const idxCompany   = findIndexLike(header, ['company', 'cabang']);
    const idxLokasi    = findIndexLike(header, ['fleetlocation', 'lokasi']);
    const idxTahun     = findIndexLike(header, ['fleetmodelyear', 'modelyear', 'tahununit', 'tahun', 'thn']);
    const idxOdo       = findIndexLike(header, ['currentodometer', 'odometerservice', 'odometer', 'odo', 'km']);
    const idxStages    = findIndexLike(header, ['stages', 'stage', 'statusunit']);
    const idxWorkedBy  = findIndexLike(header, ['workedby', 'jenisspk']);
    const idxVendor    = findIndexLike(header, ['vendor']);
    const idxMaintType = findIndexLike(header, ['maintenancetype']);
    const idxRepType   = findIndexLike(header, ['repairmenttype', 'class']);
    const idxReason    = findIndexLike(header, ['repairreason', 'permintaan']);
    const idxObs       = findIndexLike(header, ['customerobservation', 'keterangan']);
    const idxQtyBan    = findIndexLike(header, ['qtyban']);

    if ((idxNoRangka === -1 && idxNopol === -1) || (idxActCost === -1 && idxEstCost === -1)) {
      toast("Kolom wajib SPK/RPR tidak ditemukan. Upload file Repair Job Card (.xlsx) Odoo atau Detail SPK Service.", true);
      return;
    }

    const map = new Map();
    let dsDateMin = null, dsDateMax = null;
    let dsTotalCost = 0, dsTotalSc = 0, dsTotalTc = 0;
    let validDocCount = 0, skippedCancel = 0;
    let dsPrevCount = 0, dsCorrCount = 0, dsInternal = 0, dsExternal = 0;
    let lastParentSpk = null, lastParentCancelled = false;

    for (let r = hdrIdx + 1; r < rows.length; r++) {
      const cols = rows[r];
      if (!cols || !cols.length) continue;

      const noRpr = idxNoRpr !== -1 ? String(cols[idxNoRpr] || '').trim() : '';
      const noRangkaRaw = idxNoRangka !== -1 ? String(cols[idxNoRangka] || '').trim() : '';
      const nopol = idxNopol !== -1 ? String(cols[idxNopol] || '').trim() : '';
      const repTypeRaw = idxRepType !== -1 ? String(cols[idxRepType] || '').trim() : '';

      if (!noRpr && !nopol && !noRangkaRaw) {
        if (!lastParentCancelled && lastParentSpk && repTypeRaw) {
          if (!lastParentSpk.repTypes.includes(repTypeRaw)) lastParentSpk.repTypes.push(repTypeRaw);
          const parentUnit = map.get(lastParentSpk.unitKey);
          if (parentUnit) {
            parentUnit.repTypeCounts[repTypeRaw] = (parentUnit.repTypeCounts[repTypeRaw] || 0) + 1;
            // If child adds Tire tag to a unit whose parent wasn't marked Tire yet, reclassify if sole child or explicit tire
            if (!lastParentSpk.isTire && repTypeRaw.toLowerCase() === 'tire' && lastParentSpk.repTypes.length <= 2 && lastParentSpk.biaya > 500000 && !lastParentSpk.maintType.includes('Prev')) {
              lastParentSpk.isTire = true;
              parentUnit.scCost -= lastParentSpk.biaya;
              parentUnit.tcCost += lastParentSpk.biaya;
              dsTotalSc -= lastParentSpk.biaya;
              dsTotalTc += lastParentSpk.biaya;
              parentUnit.tireSpkCount++;
            }
          }
        }
        continue;
      }

      const key = normChassis(noRangkaRaw) || normPlate(nopol);
      if (!key || key.toLowerCase().includes('grandtotal')) {
        lastParentSpk = null;
        lastParentCancelled = false;
        continue;
      }

      const stage = idxStages !== -1 ? String(cols[idxStages] || '').trim() : '';
      const stageLower = stage.toLowerCase();
      if (stageLower === 'cancel' || stageLower === 'cancelled' || stageLower === 'draft') {
        skippedCancel++;
        lastParentSpk = null;
        lastParentCancelled = true;
        continue;
      }
      lastParentCancelled = false;

      const d = idxTglSpk !== -1 ? parseDateSmart(cols[idxTglSpk]) : null;
      const yearSpk = d ? d.getFullYear() : new Date().getFullYear();
      const actBiaya = idxActCost !== -1 ? parseCost(cols[idxActCost]) : 0;
      const estBiaya = idxEstCost !== -1 ? parseCost(cols[idxEstCost]) : 0;
      const biaya = actBiaya > 0 ? actBiaya : estBiaya;

      const merk = idxMerk !== -1 ? String(cols[idxMerk] || '').trim() : '';
      const type = idxType !== -1 ? String(cols[idxType] || '').trim() : '';
      const custDept = idxCustDept !== -1 ? String(cols[idxCustDept] || '').trim() : '';
      const company = idxCompany !== -1 ? String(cols[idxCompany] || '').trim() : '';
      const lokasi = idxLokasi !== -1 ? String(cols[idxLokasi] || '').trim() : '';
      const tahunRaw = idxTahun !== -1 ? Number(cols[idxTahun]) : 0;
      const tahunUnit = tahunRaw > 1990 && tahunRaw <= 2100 ? tahunRaw : null;
      const odoRaw = idxOdo !== -1 ? Number(String(cols[idxOdo] || '').replace(/[^\d]/g, '')) : 0;
      const odo = odoRaw > 0 ? odoRaw : null;
      const workedBy = idxWorkedBy !== -1 ? String(cols[idxWorkedBy] || '').trim() : '';
      const vendor = idxVendor !== -1 ? String(cols[idxVendor] || '').trim() : '';
      const maintType = idxMaintType !== -1 ? String(cols[idxMaintType] || '').trim().toLowerCase() : '';
      const reason = idxReason !== -1 ? String(cols[idxReason] || '').trim() : '';
      const obs = idxObs !== -1 ? String(cols[idxObs] || '').trim() : '';
      const qtyBan = idxQtyBan !== -1 ? (Number(cols[idxQtyBan]) || 0) : 0;

      const reasonUpper = `${reason} ${repTypeRaw} ${obs}`.toUpperCase();
      const isPrev = maintType.includes('prevent') || (!maintType && (repTypeRaw.toUpperCase().includes('PM') || reasonUpper.includes('SERVICE BERKALA')));
      const isCorr = maintType.includes('correct') || (!maintType && !isPrev);
      const wbLower = workedBy.toLowerCase();
      const isExt = wbLower.includes('ext') || wbLower.includes('luar') || (!!vendor && !wbLower.includes('int'));
      const repList = repTypeRaw ? [repTypeRaw] : [];
      const tireFlag = isTireSpk(repList, reason, obs, qtyBan);
      const isGsLuar = /(gs\s*luar|ugs\s*luar|sewa\s*ugs|sewa\s*gs|unit\s*pengganti)/i.test(reasonUpper);

      let rec = map.get(key);
      if (!rec) {
        rec = {
          unitKey: key,
          noRangka: normChassis(noRangkaRaw) || '-',
          nopolTerakhir: nopol || '-',
          nopolKey: normPlate(nopol),
          merk,
          type,
          customer: custDept || company,
          company,
          lokasi,
          provinsi: inferProvince('', lokasi),
          tahunUnit,
          totalBiaya: 0,
          scCost: 0,
          tcCost: 0,
          gsLuarCost: 0,
          yearMin: yearSpk,
          yearMax: yearSpk,
          dateMin: d,
          dateMax: d,
          jumlahSpk: 0,
          prevCount: 0,
          corrCount: 0,
          internalCount: 0,
          externalCount: 0,
          qtyBanTotal: 0,
          tireSpkCount: 0,
          odoEntries: [],
          repTypeCounts: {},
          repTypeCosts: {},
          extraTexts: [],
          spkList: []
        };
        map.set(key, rec);
      } else {
        if (nopol) { rec.nopolTerakhir = nopol; rec.nopolKey = normPlate(nopol); }
        if (!rec.merk && merk) rec.merk = merk;
        if (!rec.type && type) rec.type = type;
        if (!rec.customer && (custDept || company)) rec.customer = custDept || company;
        if (!rec.company && company) rec.company = company;
        if (!rec.lokasi && lokasi) { rec.lokasi = lokasi; rec.provinsi = inferProvince('', lokasi); }
        if (!rec.tahunUnit && tahunUnit) rec.tahunUnit = tahunUnit;
        rec.yearMin = Math.min(rec.yearMin, yearSpk);
        rec.yearMax = Math.max(rec.yearMax, yearSpk);
        if (d) {
          if (!rec.dateMin || d < rec.dateMin) rec.dateMin = d;
          if (!rec.dateMax || d > rec.dateMax) rec.dateMax = d;
        }
      }

      if (odo != null) rec.odoEntries.push({ date: d, odo });
      if (repTypeRaw) {
        rec.repTypeCounts[repTypeRaw] = (rec.repTypeCounts[repTypeRaw] || 0) + 1;
        rec.repTypeCosts[repTypeRaw] = (rec.repTypeCosts[repTypeRaw] || 0) + biaya;
      }
      if (reason || obs) rec.extraTexts.push(`${reason} ${obs}`);

      rec.jumlahSpk += 1;
      rec.totalBiaya += biaya;
      if (tireFlag) {
        rec.tcCost += biaya;
        rec.tireSpkCount++;
        dsTotalTc += biaya;
      } else {
        rec.scCost += biaya;
        dsTotalSc += biaya;
      }
      if (isGsLuar) rec.gsLuarCost += biaya;
      rec.qtyBanTotal += qtyBan;
      if (isPrev) { rec.prevCount++; dsPrevCount++; } else if (isCorr) { rec.corrCount++; dsCorrCount++; }
      if (isExt) { rec.externalCount++; dsExternal++; } else { rec.internalCount++; dsInternal++; }

      const spkObj = {
        unitKey: key,
        noRpr: noRpr || `SPK-${rec.jumlahSpk}`,
        date: d,
        biaya,
        isTire: tireFlag,
        isGsLuar,
        odo,
        workedBy: workedBy || (isExt ? 'external' : 'internal'),
        vendor,
        maintType: isPrev ? 'Preventive' : 'Corrective',
        repTypes: repList,
        reason,
        obs,
        stage: stage || '-'
      };
      rec.spkList.push(spkObj);
      lastParentSpk = spkObj;

      validDocCount++;
      dsTotalCost += biaya;
      if (d) {
        if (!dsDateMin || d < dsDateMin) dsDateMin = d;
        if (!dsDateMax || d > dsDateMax) dsDateMax = d;
      }
    }

    const dsDays = dsDateMin && dsDateMax ? Math.max(1, Math.round((dsDateMax - dsDateMin) / 86400000) + 1) : 365;
    const isPartialYear = dsDays < 300;
    const annualScale = isPartialYear ? (365 / Math.max(30, dsDays)) : 1;

    datasetMeta = {
      ...datasetMeta,
      source: sourceLabel,
      rowsValid: validDocCount,
      skippedCancel,
      dateMin: dsDateMin,
      dateMax: dsDateMax,
      dsDays,
      isPartialYear,
      totalCost: dsTotalCost,
      totalSc: dsTotalSc,
      totalTc: dsTotalTc,
      prevCount: dsPrevCount,
      corrCount: dsCorrCount,
      internalCount: dsInternal,
      externalCount: dsExternal
    };

    const arr = [];
    let odoCompleteUnits = 0;

    for (const rec of map.values()) {
      // Enrich from UMD if loaded!
      const umdMatch = (rec.noRangka && umdByChassis.get(rec.noRangka)) || (rec.nopolKey && umdByNopol.get(rec.nopolKey)) || null;
      const merk = (umdMatch && umdMatch.merk) || rec.merk;
      const type = (umdMatch && umdMatch.type) || rec.type;
      const tahunUnit = (umdMatch && umdMatch.tahun) || rec.tahunUnit || rec.yearMin;
      const customer = (umdMatch && umdMatch.customer) || rec.customer;
      const lokasi = (umdMatch && umdMatch.lokasi) || rec.lokasi;
      const provinsi = (umdMatch && umdMatch.provinsi) || rec.provinsi || inferProvince('', lokasi);
      const hargaSewa = umdMatch ? umdMatch.hargaSewa : 0;
      const isLogistik = umdMatch ? umdMatch.isLogistik : (rec.company || customer || '').toUpperCase().includes('LOGISTIK');
      const umdStatus = umdMatch ? umdMatch.status : (isLogistik ? 'LOG' : 'UIC');
      const startDate = umdMatch ? umdMatch.startDate : null;

      const spanYears = Math.max(1, rec.yearMax - rec.yearMin + 1);
      const avgPerYear = rec.totalBiaya / spanYears;
      const annualizedCost = isPartialYear ? (rec.totalBiaya * annualScale) : avgPerYear;

      const joinedExtra = rec.extraTexts.slice(0, 6).join(' ');
      const unitCat = classifyCategory(merk, type, joinedExtra);
      const otrEst = estimateOtr(merk, type, tahunUnit, joinedExtra);
      const pctOtr = otrEst > 0 ? (rec.totalBiaya / otrEst) * 100 : null;
      const pctOtrAnnual = otrEst > 0 ? (annualizedCost / otrEst) * 100 : null;

      let totalKm = null, kmPerDay = null, cpk = null, odoLast = null, odoAnomaly = false;
      if (rec.odoEntries.length >= 1) {
        // Deduplicate per calendar day (keep latest timestamp / max ODO on that date) so same-day RPR updates don't inflate km/day
        const byDay = new Map();
        rec.odoEntries.forEach(e => {
          const ts = e.date ? e.date.getTime() : 0;
          const dayKey = e.date ? `${e.date.getFullYear()}-${String(e.date.getMonth() + 1).padStart(2, '0')}-${String(e.date.getDate()).padStart(2, '0')}` : `nodate-${e.odo}`;
          const prev = byDay.get(dayKey);
          if (!prev || ts > prev.ts || (ts === prev.ts && e.odo > prev.odo)) {
            byDay.set(dayKey, { date: e.date, ts, odo: e.odo });
          }
        });
        const sortedOdo = Array.from(byDay.values()).sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.odo - b.odo));
        odoLast = sortedOdo[sortedOdo.length - 1].odo;
        if (sortedOdo.length >= 2) {
          const firstOdo = sortedOdo[0];
          const lastOdo = sortedOdo[sortedOdo.length - 1];
          const odoSpanDays = firstOdo.date && lastOdo.date ? Math.round((lastOdo.date - firstOdo.date) / 86400000) : 0;
          if (lastOdo.odo > firstOdo.odo) {
            const deltaKm = lastOdo.odo - firstOdo.odo;
            const calcDay = odoSpanDays >= 7 ? (deltaKm / odoSpanDays) : null;
            if (calcDay != null && calcDay > 700 && odoSpanDays < 30) {
              odoAnomaly = true;
            } else {
              totalKm = deltaKm;
              cpk = rec.totalBiaya / totalKm;
              kmPerDay = calcDay;
              odoCompleteUnits++;
            }
          } else if (lastOdo.odo < firstOdo.odo) {
            odoAnomaly = true;
          }
        }
      }

      rec.spkList.sort((a, b) => (b.date ? b.date.getTime() : 0) - (a.date ? a.date.getTime() : 0));

      arr.push({
        unitKey: rec.unitKey,
        noRangka: rec.noRangka,
        nopol: rec.nopolTerakhir,
        nopolKey: rec.nopolKey,
        merk,
        type,
        unitCat,
        calcCatKey: mapToCalcCategory(unitCat),
        customer,
        company: rec.company,
        lokasi,
        provinsi,
        umdStatus,
        isLogistik,
        hargaSewa,
        startDate,
        tahunUnit,
        yearMin: rec.yearMin,
        yearMax: rec.yearMax,
        spanDaysLabel: rec.dateMin && rec.dateMax ? `${formatDateId(rec.dateMin)} s/d ${formatDateId(rec.dateMax)}` : String(rec.yearMin),
        totalBiaya: rec.totalBiaya,
        scCost: rec.scCost,
        tcCost: rec.tcCost,
        gsLuarCost: rec.gsLuarCost,
        avgPerYear,
        annualizedCost,
        otrEst,
        pctOtr,
        pctOtrAnnual,
        pctScRev: 0,
        pctTcRev: 0,
        jumlahSpk: rec.jumlahSpk,
        prevCount: rec.prevCount,
        corrCount: rec.corrCount,
        internalCount: rec.internalCount,
        externalCount: rec.externalCount,
        qtyBanTotal: rec.qtyBanTotal,
        tireSpkCount: rec.tireSpkCount,
        repTypeCounts: rec.repTypeCounts,
        repTypeCosts: rec.repTypeCosts,
        spkList: rec.spkList,
        totalKm,
        kmPerDay,
        cpk,
        odoLast,
        odoAnomaly
      });
    }

    arr.sort((a, b) => b.totalBiaya - a.totalBiaya);
    habitData = arr;
    selectedIndex = null;
    datasetMeta.odoCompleteUnits = odoCompleteUnits;

    document.getElementById('hsSummaryRow').style.display = arr.length ? 'grid' : 'none';
    document.getElementById('hsSumUnit').innerHTML = `${formatNumber(arr.length)} <small style="font-size:11px;color:var(--text-dim);font-weight:500;">(${validDocCount} RPR/SPK${skippedCancel ? `, ${skippedCancel} cancel skip` : ''})</small>`;
    document.getElementById('hsSumYears').innerHTML = dsDateMin && dsDateMax
      ? `${dsDays} hari<br><small style="font-size:10.5px;color:var(--text-dim);font-weight:500;">${formatDateId(dsDateMin)} – ${formatDateId(dsDateMax)}</small>`
      : '-';
    document.getElementById('hsSumCost').innerHTML = `${formatRp(dsTotalCost)}<br><small style="font-size:10.5px;color:var(--text-dim);font-weight:500;">SC ${formatRp(dsTotalSc)} &bull; TC ${formatRp(dsTotalTc)}</small>`;
    document.getElementById('hsSumAvg').innerHTML = `${odoCompleteUnits} unit ber-ODO<br><small style="font-size:10.5px;color:var(--text-dim);font-weight:500;">Prev ${dsPrevCount} / Corr ${dsCorrCount} &bull; Int ${dsInternal} / Ext ${dsExternal}</small>`;
    document.getElementById('hsSourceTag').textContent = `${sourceLabel} • ${arr.length} unit`;
    document.getElementById('hsSourceTag').className = 'tag green';

    const pctColHdr = document.getElementById('hsPctHdr');
    if (pctColHdr) pctColHdr.textContent = isPartialYear ? '% OTR (Annualized)' : '% OTR / Thn';

    document.getElementById('hsDetailCard').style.display = 'none';
    computeClosingPerformance();
    renderTable();
    toast(`Berhasil memproses ${arr.length} unit (${validDocCount} RPR/SPK valid) dari ${sourceLabel}`);
  }

  function calcUnitMonths(unitStart, dsMin, dsMax, monthMode) {
    const cutOff = dsMax || new Date();
    const useContract = monthMode === 'contract' || (monthMode === 'auto' && !datasetMeta.isPartialYear);
    if (useContract && unitStart) {
      return Math.max(1, (cutOff - unitStart) / (86400000 * 30));
    }
    if (dsMin && dsMax) {
      const start = unitStart && unitStart > dsMin ? unitStart : dsMin;
      return Math.max(1, (cutOff - start) / (86400000 * 30));
    }
    return 1;
  }

  function buildAutoReason(groupOrUnit, isLogistik) {
    const scPct = groupOrUnit.pctScToRev;
    const tcPct = groupOrUnit.pctTcToRev;
    const spks = groupOrUnit.allSpks || [];
    const totalGs = spks.filter(s => s.isGsLuar).reduce((a, s) => a + s.biaya, 0);
    const allReasonsTxt = spks.map(s => `${s.reason} ${s.obs} ${s.vendor}`).join(' ').toUpperCase();
    const parts = [];

    if (totalGs > 500000) {
      parts.push(`Kepatuhan SLA Kontrak (Sewa Unit Pengganti / GS Luar senilai ${formatRp(totalGs)}): lonjakan % SC to Rev berasal dari biaya sewa unit pengganti saat unit utama perbaikan/inden bengkel resmi, bukan karena pemakaian KM tinggi atau kerusakan mekanikal berulang.`);
    }
    if (/NTT|KUPANG|BIMA|MAUMERE|ENDE|FLORES|TIKET|AKOMODASI/.test(allReasonsTxt) || /NTT|NTB/.test(groupOrUnit.wilayah || '')) {
      if (scPct > 1 && /TEKNISI|AKOMODASI|BYD|EV|VENDOR/.test(allReasonsTxt)) {
        parts.push(`Kendala area luar pulau (${groupOrUnit.wilayah || groupOrUnit.provinsi}): membutuhkan mobilisasi teknisi/vendor khusus agar SLA kontrak terpenuhi.`);
      }
      if (tcPct > 1) {
        parts.push(`Medan berbatu / operasional proyek area ${groupOrUnit.wilayah || groupOrUnit.provinsi} mempercepat keausan tapak & dinding ban.`);
      }
    }
    if (/ECU|OVERHAUL|OH |GIRBOKS|TRANSMISI|KOPLING|ANJLOK/.test(allReasonsTxt)) {
      parts.push('Terdapat perbaikan korektif/insiden khusus bernilai besar (overhaul/komponen mayor/kopling/darurat) pada periode ini.');
    }
    if (isLogistik) {
      const maxOdo = groupOrUnit.maxOdo || 0;
      const kmHr = groupOrUnit.maxKmDay || 0;
      if (maxOdo >= 200000) {
        parts.push(`Armada ekspedisi dengan odometer tinggi (${formatNumber(maxOdo)} km) menuntut pemeliharaan intensif rem, kaki-kaki, & kelistrikan demi keselamatan muatan.`);
      }
      if (tcPct > 1) {
        parts.push('Karakteristik ban kargo/ban kawat rute tol/lintas kota yang rutin aus sesuai jarak tempuh muatan.');
      }
      if (kmHr >= 100) {
        parts.push(`Intensitas operasi tinggi (${Math.round(kmHr)} km/hari) memicu frekuensi servis & ban jauh di atas asumsi standar.`);
      }
    } else if (tcPct > 1 && !parts.length) {
      parts.push('Siklus pergantian ban reguler / medan berat mendorong rasio % TC to Rev > 1% pada periode berjalan.');
    }
    if (groupOrUnit.extCost > groupOrUnit.totalSc * 0.5 && groupOrUnit.extCost > 1000000 && !parts.length) {
      parts.push(`Dominasi pekerjaan vendor eksternal senilai ${formatRp(groupOrUnit.extCost)} (pekerjaan bodi, spesialis, atau klaim non-reguler).`);
    }
    if (!parts.length) {
      if (groupOrUnit.maxKmDay >= 100) {
        parts.push(`Habit pemakaian customer tinggi (hingga ${Math.round(groupOrUnit.maxKmDay)} km/hari) mendorong biaya servis/ban di atas batas asumsi 1% OTR.`);
      } else {
        parts.push(`Rasio > 1% dipicu akumulasi SPK perbaikan periodik/korektif pada harga sewa ${formatRp(groupOrUnit.avgHargaSewa)}/bln.`);
      }
    }
    return parts.join(' ');
  }

  function computeClosingPerformance() {
    const monthModeEl = document.getElementById('hsMonthMode');
    const logRevModeEl = document.getElementById('hsLogRevMode');
    const monthMode = monthModeEl ? monthModeEl.value : 'auto';
    const logRevMode = logRevModeEl ? logRevModeEl.value : 'umd';

    const spkByChassis = new Map();
    const spkByNopol = new Map();
    habitData.forEach(h => {
      if (h.noRangka && h.noRangka !== '-') spkByChassis.set(h.noRangka, h);
      if (h.nopolKey) spkByNopol.set(h.nopolKey, h);
    });

    const rentalBuckets = new Map();
    const logUnits = [];
    let scPctSum = 0, tcPctSum = 0, rentalActiveCount = 0;

    if (umdUnits.length > 0) {
      // Combine full UMD fleet (all UIC & LOG units, including 0-SPK units!) with SPK realizations
      umdUnits.forEach(u => {
        if (u.status !== 'UIC' && !u.isLogistik) return;
        const h = (u.noRangka && spkByChassis.get(u.noRangka)) || (u.nopolKey && spkByNopol.get(u.nopolKey)) || null;
        const months = calcUnitMonths(u.startDate, datasetMeta.dateMin, datasetMeta.dateMax, monthMode);
        const scCost = h ? h.scCost : 0;
        const tcCost = h ? h.tcCost : 0;
        const avgScMonth = scCost / months;
        const avgTcMonth = tcCost / months;
        const revUmd = u.hargaSewa || 0;

        if (u.isLogistik) {
          const catGrp = classifyLogistikGroup(u.type, u.merk);
          const rev = logRevMode === 'std' ? (LOGISTIK_STD_REV[catGrp] || revUmd || 15000000) : (revUmd || LOGISTIK_STD_REV[catGrp] || 15000000);
          logUnits.push({
            key: `LOG|${u.noRangka || u.nopolKey}`,
            nopol: u.nopol,
            type: u.type || catGrp,
            catGrp,
            tahun: u.tahun,
            qty: 1,
            avgHargaSewa: rev,
            totalSc: scCost,
            totalTc: tcCost,
            avgScUnitMonth: avgScMonth,
            avgTcUnitMonth: avgTcMonth,
            pctScToRev: rev > 0 ? (avgScMonth / rev) * 100 : 0,
            pctTcToRev: rev > 0 ? (avgTcMonth / rev) * 100 : 0,
            maxOdo: h && h.odoLast ? h.odoLast : 0,
            maxKmDay: h && h.kmPerDay ? h.kmPerDay : 0,
            extCost: h ? h.spkList.filter(s => s.workedBy.toLowerCase().includes('ext')).reduce((a, s) => a + s.biaya, 0) : 0,
            allSpks: h ? h.spkList : [],
            months,
            wilayah: u.provinsi
          });
        } else {
          const cust = u.customer || '-';
          const prov = u.provinsi || 'Lainnya';
          const bKey = `${cust}|||${prov}`;
          let b = rentalBuckets.get(bKey);
          if (!b) {
            b = {
              key: `RENT|${bKey}`,
              customer: cust,
              wilayah: prov,
              qty: 0,
              sumSewa: 0,
              sumAvgSc: 0,
              sumAvgTc: 0,
              totalSc: 0,
              totalTc: 0,
              extCost: 0,
              maxOdo: 0,
              maxKmDay: 0,
              unitLabels: [],
              allSpks: []
            };
            rentalBuckets.set(bKey, b);
          }
          b.qty += 1;
          b.sumSewa += revUmd;
          b.sumAvgSc += avgScMonth;
          b.sumAvgTc += avgTcMonth;
          b.totalSc += scCost;
          b.totalTc += tcCost;
          if (h) {
            if (h.odoLast > b.maxOdo) b.maxOdo = h.odoLast;
            if (h.kmPerDay > b.maxKmDay) b.maxKmDay = h.kmPerDay;
            b.extCost += h.spkList.filter(s => s.workedBy.toLowerCase().includes('ext')).reduce((a, s) => a + s.biaya, 0);
            h.spkList.forEach(s => b.allSpks.push({ ...s, unitLabel: `${u.nopol}${u.type ? ` (${u.type})` : ''}` }));
            if (h.totalBiaya > 0) {
              b.unitLabels.push(`${u.nopol} (${u.type || u.merk}${h.odoLast ? `, ${formatNumber(h.odoLast)} km` : ''})`);
            }
          }
          if (revUmd > 0) {
            scPctSum += avgScMonth / revUmd;
            tcPctSum += avgTcMonth / revUmd;
            rentalActiveCount++;
          }
        }
        if (h) {
          h.pctScRev = revUmd > 0 ? (avgScMonth / revUmd) * 100 : 0;
          h.pctTcRev = revUmd > 0 ? (avgTcMonth / revUmd) * 100 : 0;
        }
      });
    } else {
      // Fallback when only RPR/SPK file is uploaded without UMD
      habitData.forEach(h => {
        const months = calcUnitMonths(null, datasetMeta.dateMin, datasetMeta.dateMax, monthMode);
        const avgScMonth = h.scCost / months;
        const avgTcMonth = h.tcCost / months;
        const estSewa = Math.round((h.otrEst || 300000000) / 48); // fallback est monthly rental if UMD missing
        if (h.isLogistik) {
          const catGrp = classifyLogistikGroup(h.type, h.merk);
          const rev = LOGISTIK_STD_REV[catGrp] || estSewa;
          logUnits.push({
            key: `LOG|${h.unitKey}`,
            nopol: h.nopol,
            type: h.type || catGrp,
            catGrp,
            tahun: h.tahunUnit,
            qty: 1,
            avgHargaSewa: rev,
            totalSc: h.scCost,
            totalTc: h.tcCost,
            avgScUnitMonth: avgScMonth,
            avgTcUnitMonth: avgTcMonth,
            pctScToRev: rev > 0 ? (avgScMonth / rev) * 100 : 0,
            pctTcToRev: rev > 0 ? (avgTcMonth / rev) * 100 : 0,
            maxOdo: h.odoLast || 0,
            maxKmDay: h.kmPerDay || 0,
            extCost: h.spkList.filter(s => s.workedBy.toLowerCase().includes('ext')).reduce((a, s) => a + s.biaya, 0),
            allSpks: h.spkList,
            months,
            wilayah: h.provinsi
          });
        } else {
          const cust = h.customer || '-';
          const prov = h.provinsi || 'Lainnya';
          const bKey = `${cust}|||${prov}`;
          let b = rentalBuckets.get(bKey);
          if (!b) {
            b = { key: `RENT|${bKey}`, customer: cust, wilayah: prov, qty: 0, sumSewa: 0, sumAvgSc: 0, sumAvgTc: 0, totalSc: 0, totalTc: 0, extCost: 0, maxOdo: 0, maxKmDay: 0, unitLabels: [], allSpks: [] };
            rentalBuckets.set(bKey, b);
          }
          b.qty += 1;
          b.sumSewa += estSewa;
          b.sumAvgSc += avgScMonth;
          b.sumAvgTc += avgTcMonth;
          b.totalSc += h.scCost;
          b.totalTc += h.tcCost;
          if (h.odoLast > b.maxOdo) b.maxOdo = h.odoLast;
          if (h.kmPerDay > b.maxKmDay) b.maxKmDay = h.kmPerDay;
          b.extCost += h.spkList.filter(s => s.workedBy.toLowerCase().includes('ext')).reduce((a, s) => a + s.biaya, 0);
          h.spkList.forEach(s => b.allSpks.push({ ...s, unitLabel: h.nopol }));
          b.unitLabels.push(`${h.nopol} (${h.merk} ${h.type})`);
          scPctSum += avgScMonth / estSewa;
          tcPctSum += avgTcMonth / estSewa;
          rentalActiveCount++;
        }
      });
    }

    const rentalList = Array.from(rentalBuckets.values()).map(b => {
      const avgSewa = b.qty > 0 ? b.sumSewa / b.qty : 0;
      const avgSc = b.qty > 0 ? b.sumAvgSc / b.qty : 0;
      const avgTc = b.qty > 0 ? b.sumAvgTc / b.qty : 0;
      const pctSc = avgSewa > 0 ? (avgSc / avgSewa) * 100 : 0;
      const pctTc = avgSewa > 0 ? (avgTc / avgSewa) * 100 : 0;
      b.allSpks.sort((x, y) => y.biaya - x.biaya);
      const out = {
        ...b,
        avgHargaSewa: avgSewa,
        avgScUnitMonth: avgSc,
        avgTcUnitMonth: avgTc,
        pctScToRev: pctSc,
        pctTcToRev: pctTc,
        totalPct: pctSc + pctTc
      };
      out.autoReason = buildAutoReason(out, false);
      return out;
    }).sort((a, b) => (b.pctScToRev + b.pctTcToRev) - (a.pctScToRev + a.pctTcToRev));

    // Group Logistik categories matching Maintenance Performance sheet
    const logGrpMap = new Map();
    logUnits.forEach(lu => {
      lu.allSpks.sort((x, y) => y.biaya - x.biaya);
      lu.autoReason = buildAutoReason(lu, true);
      let g = logGrpMap.get(lu.catGrp);
      if (!g) {
        g = { catGrp: lu.catGrp, items: [], qty: 0, sumSewa: 0, sumAvgSc: 0, sumAvgTc: 0, totalSc: 0, totalTc: 0 };
        logGrpMap.set(lu.catGrp, g);
      }
      g.items.push(lu);
      g.qty += 1;
      g.sumSewa += lu.avgHargaSewa;
      g.sumAvgSc += lu.avgScUnitMonth;
      g.sumAvgTc += lu.avgTcUnitMonth;
      g.totalSc += lu.totalSc;
      g.totalTc += lu.totalTc;
    });

    const logistikGroups = Array.from(logGrpMap.values()).map(g => {
      const avgSewa = g.qty > 0 ? g.sumSewa / g.qty : 0;
      const avgSc = g.qty > 0 ? g.sumAvgSc / g.qty : 0;
      const avgTc = g.qty > 0 ? g.sumAvgTc / g.qty : 0;
      g.items.sort((a, b) => (b.pctScToRev + b.pctTcToRev) - (a.pctScToRev + a.pctTcToRev));
      return {
        ...g,
        avgHargaSewa: avgSewa,
        avgScUnitMonth: avgSc,
        avgTcUnitMonth: avgTc,
        pctScToRev: avgSewa > 0 ? (avgSc / avgSewa) * 100 : 0,
        pctTcToRev: avgSewa > 0 ? (avgTc / avgSewa) * 100 : 0
      };
    }).sort((a, b) => (b.pctScToRev + b.pctTcToRev) - (a.pctScToRev + a.pctTcToRev));

    const overRentalCount = rentalList.filter(r => r.pctScToRev > 1 || r.pctTcToRev > 1).length;
    const overLogCount = logUnits.filter(l => l.pctScToRev > 1 || l.pctTcToRev > 1).length;
    const useContractDiv = monthMode === 'contract' || (monthMode === 'auto' && !datasetMeta.isPartialYear);

    perfData = {
      rental: rentalList,
      logistikGroups,
      logUnits,
      avgScAll: rentalActiveCount > 0 ? (scPctSum / rentalActiveCount) * 100 : 0,
      avgTcAll: rentalActiveCount > 0 ? (tcPctSum / rentalActiveCount) * 100 : 0,
      overRentalCount,
      overLogCount,
      monthDivLabel: useContractDiv && umdUnits.length ? 'Umur Kontrak UMD (Bln)' : `Periode Data (${Math.max(1, datasetMeta.dsDays / 30).toFixed(1)} bln)`
    };

    renderPerformanceView();
    renderReasonView();
  }

  function renderPerformanceView() {
    const fText = (document.getElementById('hsPerfSearch')?.value || '').trim().toLowerCase();
    const fProv = document.getElementById('hsPerfProv')?.value || '';
    const fScope = document.getElementById('hsPerfScope')?.value || 'all';

    document.getElementById('hsPerfAvgSc').textContent = `${perfData.avgScAll.toFixed(2)}%`;
    document.getElementById('hsPerfAvgTc').textContent = `${perfData.avgTcAll.toFixed(2)}%`;
    document.getElementById('hsPerfOverCnt').textContent = `${perfData.overRentalCount} Rental • ${perfData.overLogCount} Logistik`;
    document.getElementById('hsPerfDivInfo').textContent = `${perfData.monthDivLabel}${umdUnits.length ? '' : ' (Upload UMD .xls agar persis Closing!)'}`;

    const rentalFiltered = perfData.rental.filter(r => {
      if (fScope === 'log_only') return false;
      if (fScope === 'over' && r.pctScToRev <= 1 && r.pctTcToRev <= 1) return false;
      if (fProv && r.wilayah !== fProv) return false;
      if (fText && !r.customer.toLowerCase().includes(fText) && !r.wilayah.toLowerCase().includes(fText)) return false;
      return true;
    });

    const rentalBody = document.getElementById('hsPerfRentalBody');
    rentalBody.innerHTML = rentalFiltered.length
      ? rentalFiltered.map((r, i) => {
          const scOver = r.pctScToRev > 1;
          const tcOver = r.pctTcToRev > 1;
          return `
            <tr>
              <td>${i + 1}</td>
              <td><strong>${esc(r.customer)}</strong></td>
              <td>${esc(r.wilayah)}</td>
              <td class="num">${r.qty}</td>
              <td class="num">${formatRp(r.avgHargaSewa)}</td>
              <td class="num">${formatRp(r.totalSc)}</td>
              <td class="num">${formatRp(r.avgScUnitMonth)}</td>
              <td class="num" style="font-weight:700;color:${scOver ? 'var(--kalla-red)' : 'var(--kalla-emerald-bright)'};background:${scOver ? 'rgba(248,113,113,0.12)' : 'transparent'};">${r.pctScToRev.toFixed(2)}%</td>
              <td class="num">${formatRp(r.totalTc)}</td>
              <td class="num">${formatRp(r.avgTcUnitMonth)}</td>
              <td class="num" style="font-weight:700;color:${tcOver ? 'var(--kalla-red)' : 'var(--kalla-emerald-bright)'};background:${tcOver ? 'rgba(248,113,113,0.12)' : 'transparent'};">${r.pctTcToRev.toFixed(2)}%</td>
              <td>${scOver || tcOver ? `<span class="badge badge-red">${scOver && tcOver ? 'SC & TC > 1%' : (scOver ? 'SC > 1%' : 'TC > 1%')}</span>` : '<span class="badge badge-green">Aman &le; 1%</span>'}</td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="12" style="text-align:center;color:var(--text-dim);">Tidak ada data Unit Rental yang cocok (upload file RPR/SPK + UMD).</td></tr>';

    const logBody = document.getElementById('hsPerfLogBody');
    const logRowsHtml = [];
    perfData.logistikGroups.forEach(g => {
      if (fScope === 'rental_only') return;
      const items = g.items.filter(it => {
        if (fScope === 'over' && it.pctScToRev <= 1 && it.pctTcToRev <= 1) return false;
        if (fText && !it.nopol.toLowerCase().includes(fText) && !g.catGrp.toLowerCase().includes(fText) && !it.type.toLowerCase().includes(fText)) return false;
        return true;
      });
      if (!items.length) return;
      const gScOver = g.pctScToRev > 1;
      const gTcOver = g.pctTcToRev > 1;
      logRowsHtml.push(`
        <tr style="background:rgba(16,185,129,0.12);font-weight:700;">
          <td>${esc(g.catGrp)}</td>
          <td class="num">${g.qty}</td>
          <td class="num">${formatRp(g.avgHargaSewa)}</td>
          <td class="num">${formatRp(g.avgScUnitMonth)}</td>
          <td class="num" style="color:${gScOver ? 'var(--kalla-red)' : 'var(--kalla-emerald-bright)'};">${g.pctScToRev.toFixed(2)}%</td>
          <td class="num">${formatRp(g.avgTcUnitMonth)}</td>
          <td class="num" style="color:${gTcOver ? 'var(--kalla-red)' : 'var(--kalla-emerald-bright)'};">${g.pctTcToRev.toFixed(2)}%</td>
          <td>${gScOver || gTcOver ? '<span class="badge badge-yellow">Group > 1%</span>' : '<span class="badge badge-green">Aman</span>'}</td>
        </tr>
      `);
      items.forEach(it => {
        const scO = it.pctScToRev > 1;
        const tcO = it.pctTcToRev > 1;
        logRowsHtml.push(`
          <tr>
            <td style="padding-left:20px;">&bull; <strong>${esc(it.nopol)}</strong> <small style="color:var(--text-dim);">(${esc(it.type)}${it.tahun ? `, ${it.tahun}` : ''}${it.maxOdo ? ` • ${formatNumber(it.maxOdo)} km` : ''})</small></td>
            <td class="num">1</td>
            <td class="num">${formatRp(it.avgHargaSewa)}</td>
            <td class="num">${formatRp(it.avgScUnitMonth)}</td>
            <td class="num" style="color:${scO ? 'var(--kalla-red)' : 'var(--text-main)'};font-weight:${scO ? '700' : '400'};">${it.pctScToRev.toFixed(2)}%</td>
            <td class="num">${formatRp(it.avgTcUnitMonth)}</td>
            <td class="num" style="color:${tcO ? 'var(--kalla-red)' : 'var(--text-main)'};font-weight:${tcO ? '700' : '400'};">${it.pctTcToRev.toFixed(2)}%</td>
            <td>${scO || tcO ? `<span class="badge badge-red">${scO && tcO ? 'SC & TC > 1%' : (scO ? 'SC > 1%' : 'TC > 1%')}</span>` : '<span class="badge badge-green">Aman</span>'}</td>
          </tr>
        `);
      });
    });

    logBody.innerHTML = logRowsHtml.length
      ? logRowsHtml.join('')
      : '<tr><td colspan="8" style="text-align:center;color:var(--text-dim);">Tidak ada Unit Logistik yang cocok.</td></tr>';
  }

  function renderReasonView() {
    const fScope = document.getElementById('hsReasonScope')?.value || 'all';
    const rentalOver = perfData.rental.filter(r => {
      if (fScope === 'log') return false;
      if (fScope === 'sc') return r.pctScToRev > 1;
      if (fScope === 'tc') return r.pctTcToRev > 1;
      return r.pctScToRev > 1 || r.pctTcToRev > 1;
    });
    const logOver = (perfData.logUnits || []).filter(l => {
      if (fScope === 'rental') return false;
      if (fScope === 'sc') return l.pctScToRev > 1;
      if (fScope === 'tc') return l.pctTcToRev > 1;
      return l.pctScToRev > 1 || l.pctTcToRev > 1;
    });

    const pickTopSpks = spks => {
      const arr = spks || [];
      const paid = arr.filter(s => s.biaya > 0);
      return (paid.length ? paid : arr).slice(0, 3);
    };

    const formatSpkSummary = (s, htmlMode) => {
      const rsn = (s.reason || s.repTypes.join('/') || s.maintType || '').trim();
      const obsRaw = (s.obs || '').trim();
      const showObs = obsRaw && obsRaw.toLowerCase() !== rsn.toLowerCase();
      const obsShort = showObs ? (obsRaw.length > 95 ? obsRaw.slice(0, 95) + '...' : obsRaw) : '';
      const unitPrefix = s.unitLabel ? `${s.unitLabel} — ` : '';
      const desc = `${unitPrefix}${rsn}${obsShort ? ` (${obsShort})` : ''}`;
      if (htmlMode) {
        return `<div style="margin-bottom:3px;font-size:11px;">&bull; <strong>${s.date ? formatDateId(s.date) : s.noRpr}</strong>: ${formatRp(s.biaya)} <small style="color:var(--text-muted);">${esc(desc)}</small></div>`;
      }
      return `&bull; <strong>${s.date ? formatDateId(s.date) : s.noRpr}</strong>: ${formatRp(s.biaya)} — <small>${esc(desc)}</small>`;
    };

    const renderTopSpks = spks => {
      const top = pickTopSpks(spks);
      if (!top.length) return '<span style="color:var(--text-dim);">-</span>';
      return top.map(s => formatSpkSummary(s, true)).join('');
    };

    let taIdx = 0;
    document.getElementById('hsReasonRentalBody').innerHTML = rentalOver.length
      ? rentalOver.map((r, i) => {
          const reasonVal = reasonEdits[r.key] != null ? reasonEdits[r.key] : r.autoReason;
          const scO = r.pctScToRev > 1, tcO = r.pctTcToRev > 1;
          const ind = scO && tcO ? 'SC & TC > 1%' : (scO ? 'SC > 1%' : 'TC > 1%');
          taIdx += 1;
          return `
            <tr>
              <td>${i + 1}</td>
              <td><strong>${esc(r.customer)}</strong><br><small style="color:var(--text-dim);">${esc(r.wilayah)} • ${r.qty} unit</small></td>
              <td class="num">${formatRp(r.avgHargaSewa)}</td>
              <td class="num" style="color:${scO ? 'var(--kalla-red)' : 'var(--text-main)'};font-weight:bold;">${r.pctScToRev.toFixed(2)}%</td>
              <td class="num" style="color:${tcO ? 'var(--kalla-red)' : 'var(--text-main)'};font-weight:bold;">${r.pctTcToRev.toFixed(2)}%</td>
              <td><span class="badge badge-red">${ind}</span></td>
              <td style="font-size:11px;">${r.unitLabels.slice(0, 3).map(u => esc(u)).join('<br>') || '-'}${r.maxKmDay >= 70 ? `<br><small style="color:var(--kalla-amber);">Habit max: ${Math.round(r.maxKmDay)} km/hr</small>` : ''}</td>
              <td>${renderTopSpks(r.allSpks)}</td>
              <td><textarea id="hsReasonTa_${taIdx}" name="reason_${taIdx}" data-reason-key="${esc(r.key)}" rows="3" style="font-size:11px;min-width:210px;">${esc(reasonVal)}</textarea></td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="9" style="text-align:center;color:var(--text-dim);">Tidak ada Customer Rental dengan rasio > 1,0%.</td></tr>';

    document.getElementById('hsReasonLogBody').innerHTML = logOver.length
      ? logOver.map((l, i) => {
          const reasonVal = reasonEdits[l.key] != null ? reasonEdits[l.key] : l.autoReason;
          const scO = l.pctScToRev > 1, tcO = l.pctTcToRev > 1;
          const ind = scO && tcO ? 'SC & TC > 1%' : (scO ? 'SC > 1%' : 'TC > 1%');
          taIdx += 1;
          return `
            <tr>
              <td>${i + 1}</td>
              <td><strong>${esc(l.nopol)}</strong><br><small style="color:var(--text-dim);">${esc(l.catGrp)} • ${esc(l.type)}</small></td>
              <td class="num">${formatRp(l.avgHargaSewa)}</td>
              <td class="num" style="color:${scO ? 'var(--kalla-red)' : 'var(--text-main)'};font-weight:bold;">${l.pctScToRev.toFixed(2)}%</td>
              <td class="num" style="color:${tcO ? 'var(--kalla-red)' : 'var(--text-main)'};font-weight:bold;">${l.pctTcToRev.toFixed(2)}%</td>
              <td><span class="badge badge-red">${ind}</span></td>
              <td style="font-size:11px;">${l.maxOdo ? `Odo: ${formatNumber(l.maxOdo)} km` : '-'}${l.maxKmDay ? `<br>Habit: ${Math.round(l.maxKmDay)} km/hr` : ''}</td>
              <td>${renderTopSpks(l.allSpks)}</td>
              <td><textarea id="hsReasonTa_${taIdx}" name="reason_${taIdx}" data-reason-key="${esc(l.key)}" rows="3" style="font-size:11px;min-width:210px;">${esc(reasonVal)}</textarea></td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="9" style="text-align:center;color:var(--text-dim);">Tidak ada Unit Logistik dengan rasio > 1,0%.</td></tr>';

    document.querySelectorAll('textarea[data-reason-key]').forEach(ta => {
      ta.addEventListener('input', () => {
        reasonEdits[ta.getAttribute('data-reason-key')] = ta.value;
      });
    });
  }

  function getFiltered() {
    const fNopol = (document.getElementById('hsFilterNopol').value || '').trim().toLowerCase();
    const fCust = (document.getElementById('hsFilterCust').value || '').trim().toLowerCase();
    const fMerk = (document.getElementById('hsFilterMerk').value || '').trim().toLowerCase();
    const fType = document.getElementById('hsFilterType').value || '';
    const fStat = document.getElementById('hsFilterStatus').value || '';

    return habitData
      .map((item, idx) => ({ item, idx, st: getStatusInfo(item) }))
      .filter(({ item, st }) => {
        if (fNopol && !item.nopol.toLowerCase().includes(fNopol) && !item.noRangka.toLowerCase().includes(fNopol) && !item.spkList.some(s => s.noRpr.toLowerCase().includes(fNopol))) return false;
        if (fCust && !(item.customer || '').toLowerCase().includes(fCust) && !(item.company || '').toLowerCase().includes(fCust)) return false;
        if (fMerk && !(item.merk + ' ' + item.type + ' ' + Object.keys(item.repTypeCounts).join(' ')).toLowerCase().includes(fMerk)) return false;
        if (fType === 'preventive' && item.prevCount === 0) return false;
        if (fType === 'corrective' && item.corrCount === 0) return false;
        if (fType === 'external' && item.externalCount === 0) return false;
        if (fType === 'internal' && item.internalCount === 0) return false;
        if (fType === 'tire' && item.tireSpkCount === 0 && item.qtyBanTotal === 0) return false;
        if (fStat && st.key !== fStat) return false;
        return true;
      });
  }

  function renderTable() {
    const tbody = document.getElementById('hsTbody');
    const filtered = getFiltered();

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="15" style="text-align:center;color:var(--text-dim);padding:18px;">Belum ada data atau tidak cocok dengan filter. Upload file RPR Odoo / Detail SPK di atas.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.slice(0, 400).map(({ item, idx, st }, rowNo) => {
      const pctDisp = item.pctOtrAnnual != null ? item.pctOtrAnnual : item.pctOtr;
      const periodShort = item.yearMin === item.yearMax ? item.yearMin : `${item.yearMin}–${item.yearMax}`;
      return `
        <tr data-idx="${idx}" class="${idx === selectedIndex ? 'selected' : ''}" style="cursor:pointer;">
          <td>${rowNo + 1}</td>
          <td><strong>${esc(item.nopol)}</strong><br><small style="color:var(--text-dim);">${esc(item.noRangka)}</small></td>
          <td>${esc(item.customer || '-')}</td>
          <td>${esc((item.merk + ' ' + item.type).trim() || '-')}${item.hargaSewa ? `<br><small style="color:var(--kalla-emerald-bright);">Sewa ${formatRp(item.hargaSewa)}</small>` : ''}</td>
          <td>${esc(item.tahunUnit || '-')}</td>
          <td>${periodShort}</td>
          <td class="num">${item.jumlahSpk}</td>
          <td class="num"><small>${item.prevCount}P / ${item.corrCount}C</small></td>
          <td class="num"><strong>${formatRp(item.totalBiaya)}</strong><br><small style="color:var(--text-dim);">SC ${formatRp(item.scCost)}</small></td>
          <td class="num">${pctDisp != null ? pctDisp.toFixed(2) + '%' : '-'}</td>
          <td class="num">${item.totalKm != null ? formatNumber(item.totalKm) + ' km' : (item.odoAnomaly ? '<span style="color:var(--kalla-amber);">Anomali</span>' : '-')}</td>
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
    const pctDisp = item.pctOtrAnnual != null ? item.pctOtrAnnual : item.pctOtr;
    document.getElementById('hsDetTitle').textContent = `${item.nopol} • ${(item.merk + ' ' + item.type).trim() || 'Unit'}`;
    document.getElementById('hsDetSub').textContent = `No. Rangka: ${item.noRangka} • Customer/Dept: ${item.customer || '-'} • Periode: ${item.spanDaysLabel}`;
    document.getElementById('hsDetBadge').innerHTML = st.label === '-' ? '' : `<span class="badge ${st.cls}">${st.label}</span>`;
    document.getElementById('hsDetAvg').innerHTML = `${formatRp(item.totalBiaya)} <small>(SC ${formatRp(item.scCost)} &bull; TC ${formatRp(item.tcCost)})</small>`;
    document.getElementById('hsDetOtr').innerHTML = `${formatRp(item.otrEst)}${item.hargaSewa ? `<br><small>Sewa ${formatRp(item.hargaSewa)}/bln</small>` : ''}`;
    document.getElementById('hsDetPct').textContent = pctDisp != null ? `${pctDisp.toFixed(2)}%` : '-';
    document.getElementById('hsDetKm').textContent = item.totalKm != null
      ? `${formatNumber(item.totalKm)} km (${item.kmPerDay != null ? Math.round(item.kmPerDay) + ' km/hr' : 'rentang <7 hr'})`
      : (item.odoAnomaly ? 'Anomali ODO' : '-');
    document.getElementById('hsDetCpk').textContent = item.cpk != null ? `${formatRp(item.cpk)}/km` : '-';

    const { reasons, mitigations } = analyzeUnit(item);
    document.getElementById('hsDetReasons').innerHTML = reasons.map(r => `<li>${esc(r)}</li>`).join('');
    document.getElementById('hsDetMitig').innerHTML = mitigations.map(m => `<li>${esc(m)}</li>`).join('');

    const typeEntries = Object.entries(item.repTypeCounts).sort((a, b) => b[1] - a[1]);
    document.getElementById('hsDetBreakdown').innerHTML = typeEntries.length
      ? typeEntries.map(([k, cnt]) => `<span class="tag" style="margin:2px 4px 2px 0;">${esc(k)}: ${cnt}× (${formatRp(item.repTypeCosts[k] || 0)})</span>`).join('')
      : '<span style="color:var(--text-dim);font-size:11.5px;">Tidak ada tag tipe perbaikan.</span>';

    document.getElementById('hsDetSpkBody').innerHTML = item.spkList.map(s => `
      <tr>
        <td>${s.date ? formatDateId(s.date) : '-'}</td>
        <td><strong>${esc(s.noRpr)}</strong></td>
        <td>${esc(s.maintType)} (${s.isTire ? 'TC/Ban' : 'SC'})<br><small style="color:var(--text-dim);">${esc(s.repTypes.join(', ') || '-')}</small></td>
        <td>${esc(s.workedBy)}${s.vendor ? `<br><small style="color:var(--text-dim);">${esc(s.vendor)}</small>` : ''}</td>
        <td class="num">${s.odo ? formatNumber(s.odo) + ' km' : '-'}</td>
        <td style="font-size:11px;"><strong>${esc(s.reason || '-')}</strong>${s.obs ? `<br><small style="color:var(--text-dim);">${esc(s.obs)}</small>` : ''}</td>
        <td class="num"><strong>${formatRp(s.biaya)}</strong></td>
      </tr>
    `).join('');

    document.getElementById('hsSendToCalcBtn').onclick = () => {
      const estKmYear = item.kmPerDay != null ? Math.round(item.kmPerDay * 365) : 20000;
      if (window.KallaModMaintenance && window.KallaModMaintenance.loadFromHistori) {
        window.KallaModMaintenance.loadFromHistori({
          unitName: `${item.nopol} (${(item.merk + ' ' + item.type).trim() || item.customer || 'Histori'})`,
          categoryKey: item.calcCatKey,
          otr: item.otrEst,
          kmYear: estKmYear
        });
      }
      if (window.KallaSwitchTab) window.KallaSwitchTab('maintenance');
      toast(`Data habit ${item.nopol} (${formatNumber(estKmYear)} km/thn) dikirim ke Kalkulator Tab 1.`);
    };
  }

  function exportContextPdf() {
    if (!habitData.length) {
      toast('Upload dan proses data RPR / SPK terlebih dahulu.', true);
      return;
    }
    const win = window.open('', '_blank');
    if (!win) {
      toast('Popup diblokir browser. Izinkan popup untuk download PDF.', true);
      return;
    }

    const todayStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const periodStr = datasetMeta.dateMin && datasetMeta.dateMax
      ? `${formatDateId(datasetMeta.dateMin)} s/d ${formatDateId(datasetMeta.dateMax)} (${datasetMeta.dsDays} hari)`
      : '-';

    let docTitle = '';
    let docSub = '';
    let bodyContent = '';

    if (activeSubView === 'perf') {
      docTitle = 'MAINTENANCE PERFORMANCE – RENTAL & LOGISTIK';
      docSub = `Rasio Biaya Service (SC) & Ban (TC) terhadap Harga Sewa / Target Revenue • Pembagi: ${perfData.monthDivLabel}`;
      const rentalRows = perfData.rental.map((r, i) => `
        <tr>
          <td>${i + 1}</td>
          <td><strong>${esc(r.customer)}</strong></td>
          <td>${esc(r.wilayah)}</td>
          <td class="num">${r.qty}</td>
          <td class="num">${formatRp(r.avgHargaSewa)}</td>
          <td class="num">${formatRp(r.avgScUnitMonth)}</td>
          <td class="num" style="${r.pctScToRev > 1 ? 'background:#fee2e2;color:#b91c1c;font-weight:bold;' : ''}">${r.pctScToRev.toFixed(2)}%</td>
          <td class="num">${formatRp(r.avgTcUnitMonth)}</td>
          <td class="num" style="${r.pctTcToRev > 1 ? 'background:#fee2e2;color:#b91c1c;font-weight:bold;' : ''}">${r.pctTcToRev.toFixed(2)}%</td>
        </tr>
      `).join('');

      const logRows = [];
      perfData.logistikGroups.forEach(g => {
        logRows.push(`<tr style="background:#f0fdf4;font-weight:bold;"><td>${esc(g.catGrp)}</td><td class="num">${g.qty}</td><td class="num">${formatRp(g.avgHargaSewa)}</td><td class="num">${formatRp(g.avgScUnitMonth)}</td><td class="num">${g.pctScToRev.toFixed(2)}%</td><td class="num">${formatRp(g.avgTcUnitMonth)}</td><td class="num">${g.pctTcToRev.toFixed(2)}%</td></tr>`);
        g.items.forEach(it => {
          logRows.push(`<tr><td style="padding-left:16px;">${esc(it.nopol)} (${esc(it.type)})</td><td class="num">1</td><td class="num">${formatRp(it.avgHargaSewa)}</td><td class="num">${formatRp(it.avgScUnitMonth)}</td><td class="num" style="${it.pctScToRev > 1 ? 'color:#b91c1c;font-weight:bold;' : ''}">${it.pctScToRev.toFixed(2)}%</td><td class="num">${formatRp(it.avgTcUnitMonth)}</td><td class="num" style="${it.pctTcToRev > 1 ? 'color:#b91c1c;font-weight:bold;' : ''}">${it.pctTcToRev.toFixed(2)}%</td></tr>`);
        });
      });

      bodyContent = `
        <div class="banner"><strong>Ringkasan All Area:</strong> Avg % SC to Rev = <strong>${perfData.avgScAll.toFixed(2)}%</strong> &bull; Avg % TC to Rev = <strong>${perfData.avgTcAll.toFixed(2)}%</strong> &bull; Rasio &gt; 1,0% disorot merah (${perfData.overRentalCount} Customer Rental, ${perfData.overLogCount} Unit Logistik).</div>
        <h2>1. Unit Rental (Per Customer &amp; Wilayah)</h2>
        <table><thead><tr><th>#</th><th>Customer</th><th>Wilayah</th><th class="num">Qty</th><th class="num">Avg Sewa</th><th class="num">Avg SC/Bln</th><th class="num">% SC</th><th class="num">Avg TC/Bln</th><th class="num">% TC</th></tr></thead><tbody>${rentalRows}</tbody></table>
        <h2>2. Unit Logistik (Per Kategori &amp; Nopol)</h2>
        <table><thead><tr><th>Kategori / Nopol</th><th class="num">Qty</th><th class="num">Rev / Target</th><th class="num">Avg SC/Bln</th><th class="num">% SC</th><th class="num">Avg TC/Bln</th><th class="num">% TC</th></tr></thead><tbody>${logRows.join('')}</tbody></table>
      `;
    } else if (activeSubView === 'reason') {
      docTitle = 'ANALISA & JUSTIFIKASI OPERASIONAL BIAYA MAINTENANCE (> 1.0%)';
      docSub = 'Korelasi Performa Service (SC) & Ban (TC) vs Habit User & Temuan RPR/SPK Aktual';
      const rentOver = perfData.rental.filter(r => r.pctScToRev > 1 || r.pctTcToRev > 1);
      const logOver = (perfData.logUnits || []).filter(l => l.pctScToRev > 1 || l.pctTcToRev > 1);
      const formatPdfSpks = spks => {
        const arr = spks || [];
        const paid = arr.filter(s => s.biaya > 0);
        return (paid.length ? paid : arr).slice(0, 3).map(s => {
          const rsn = (s.reason || s.repTypes.join('/') || s.maintType || '').trim();
          const obsRaw = (s.obs || '').trim();
          const showObs = obsRaw && obsRaw.toLowerCase() !== rsn.toLowerCase();
          const obsShort = showObs ? (obsRaw.length > 95 ? obsRaw.slice(0, 95) + '...' : obsRaw) : '';
          return `&bull; <strong>${s.date ? formatDateId(s.date) : s.noRpr}</strong>: ${formatRp(s.biaya)} <small>(${esc(rsn)}${obsShort ? ` &mdash; ${esc(obsShort)}` : ''})</small>`;
        }).join('<br>');
      };
      const rentRows = rentOver.map((r, i) => `
        <tr>
          <td>${i + 1}</td>
          <td><strong>${esc(r.customer)}</strong><br><small>${esc(r.wilayah)} (${r.qty} unit)</small></td>
          <td class="num">${formatRp(r.avgHargaSewa)}</td>
          <td class="num" style="color:#b91c1c;font-weight:bold;">${r.pctScToRev.toFixed(2)}%</td>
          <td class="num" style="color:#b91c1c;font-weight:bold;">${r.pctTcToRev.toFixed(2)}%</td>
          <td>${formatPdfSpks(r.allSpks)}</td>
          <td>${esc(reasonEdits[r.key] != null ? reasonEdits[r.key] : r.autoReason)}</td>
        </tr>
      `).join('');
      const lRows = logOver.map((l, i) => `
        <tr>
          <td>${i + 1}</td>
          <td><strong>${esc(l.nopol)}</strong><br><small>${esc(l.catGrp)} (${l.maxOdo ? `Odo ${formatNumber(l.maxOdo)} km` : '-'})</small></td>
          <td class="num">${formatRp(l.avgHargaSewa)}</td>
          <td class="num" style="color:#b91c1c;font-weight:bold;">${l.pctScToRev.toFixed(2)}%</td>
          <td class="num" style="color:#b91c1c;font-weight:bold;">${l.pctTcToRev.toFixed(2)}%</td>
          <td>${formatPdfSpks(l.allSpks)}</td>
          <td>${esc(reasonEdits[l.key] != null ? reasonEdits[l.key] : l.autoReason)}</td>
        </tr>
      `).join('');
      bodyContent = `
        <div class="banner"><strong>Catatan Manajemen:</strong> Nilai disorot merah jika Avg SC atau TC per bulan &gt; 1,0% dari Harga Sewa/Revenue. Penjelasan di bawah disusun dari fakta SPK/RPR &amp; odometer aktual di lapangan.</div>
        <h2>1. Analisa Customer Rental dengan Rasio Biaya &gt; 1.0% (${rentOver.length} Customer)</h2>
        <table><thead><tr><th>#</th><th>Customer</th><th class="num">Harga Sewa</th><th class="num">% SC</th><th class="num">% TC</th><th>Temuan RPR/SPK Signifikan</th><th>Justifikasi Operasional (Reason)</th></tr></thead><tbody>${rentRows || '<tr><td colspan="7">Tidak ada > 1%.</td></tr>'}</tbody></table>
        <h2>2. Analisa Unit Logistik dengan Rasio Biaya &gt; 1.0% (${logOver.length} Unit)</h2>
        <table><thead><tr><th>#</th><th>Nopol / Kategori</th><th class="num">Revenue</th><th class="num">% SC</th><th class="num">% TC</th><th>Temuan RPR/SPK Signifikan</th><th>Justifikasi Operasional (Reason)</th></tr></thead><tbody>${lRows || '<tr><td colspan="7">Tidak ada > 1%.</td></tr>'}</tbody></table>
      `;
    } else {
      const filtered = getFiltered();
      docTitle = 'ANALISA REALISASI HISTORI RPR / SPK & HABIT ARMADA';
      docSub = 'Deteksi Beban KM/Hari & CPK Aktual untuk Membedakan Unit Boros vs Kerja Keras';
      const rowsHtml = filtered.slice(0, 250).map(({ item, st }, i) => {
        const pctDisp = item.pctOtrAnnual != null ? item.pctOtrAnnual : item.pctOtr;
        return `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${esc(item.nopol)}</strong><br><small style="color:#475569;">${esc(item.noRangka)}</small></td>
            <td>${esc(item.customer || '-')}</td>
            <td>${esc((item.merk + ' ' + item.type).trim() || '-')}</td>
            <td class="num">${item.jumlahSpk} (${item.prevCount}P/${item.corrCount}C)</td>
            <td class="num"><strong>${formatRp(item.totalBiaya)}</strong></td>
            <td class="num">${pctDisp != null ? pctDisp.toFixed(2) + '%' : '-'}</td>
            <td class="num">${item.totalKm != null ? formatNumber(item.totalKm) + ' km' : '-'}</td>
            <td class="num">${item.kmPerDay != null ? Math.round(item.kmPerDay) + ' km/hr' : '-'}</td>
            <td class="num">${item.cpk != null ? formatRp(item.cpk) + '/km' : '-'}</td>
            <td>${esc(st.label)}</td>
          </tr>
        `;
      }).join('');
      bodyContent = `
        <div class="banner"><strong>Ringkasan (${filtered.length} dari ${habitData.length} unit):</strong> Total Biaya ${formatRp(datasetMeta.totalCost)} (SC ${formatRp(datasetMeta.totalSc)} • TC ${formatRp(datasetMeta.totalTc)}) • Valid: ${datasetMeta.rowsValid} RPR/SPK.</div>
        <table><thead><tr><th>#</th><th>Nopol / Rangka</th><th>Customer / Dept</th><th>Merek / Tipe</th><th class="num">RPR (P/C)</th><th class="num">Total Biaya</th><th class="num">% OTR</th><th class="num">Delta KM</th><th class="num">KM/Hari</th><th class="num">CPK</th><th>Status</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      `;
    }

    win.document.write(`<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8" />
<base href="${esc(window.location.href)}" />
<title>${esc(docTitle)} – Team Maintenance Support Cabang Surabaya</title>
<style>
  @page { size: A4 landscape; margin: 11mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 14px 18px; font-size: 9.8px; line-height: 1.36; }
  .no-print-bar { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #f8fafc; padding: 9px 14px; border-radius: 6px; margin-bottom: 12px; gap: 12px; }
  .btn-dl { background: #10b981; color: #042f2e; border: none; padding: 8px 15px; border-radius: 5px; font-weight: bold; font-size: 12px; cursor: pointer; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #006837; padding-bottom: 9px; margin-bottom: 10px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { height: 42px; width: auto; object-fit: contain; }
  .brand h1 { margin: 0; font-size: 15.5px; color: #006837; }
  .brand .sub { font-size: 10px; color: #475569; margin-top: 2px; }
  .doc-meta { text-align: right; font-size: 9.8px; color: #334155; }
  .badge-cabang { display: inline-block; background: #006837; color: #fff; font-weight: bold; padding: 3px 9px; border-radius: 4px; font-size: 9.5px; margin-bottom: 3px; }
  .banner { background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #006837; padding: 7px 11px; border-radius: 4px; margin-bottom: 10px; }
  h2 { font-size: 11.5px; margin: 12px 0 5px; color: #006837; text-transform: uppercase; border-left: 4px solid #eab308; padding-left: 7px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9.3px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; vertical-align: top; }
  th { background: #0f172a; color: #fff; font-weight: 700; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .badge { display: inline-block; padding: 2px 6px; border-radius: 999px; font-size: 8.5px; font-weight: bold; }
  .badge-red { background: #fee2e2; color: #b91c1c; }
  .badge-green { background: #dcfce7; color: #166534; }
  .badge-yellow { background: #fef3c7; color: #b45309; }
  .badge-blue { background: #e0f2fe; color: #0369a1; }
  .sign-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 14px; padding-top: 8px; border-top: 1px solid #cbd5e1; page-break-inside: avoid; }
  .sign-box { text-align: center; min-width: 260px; }
  .sign-space { height: 36px; }
  .sign-name { font-weight: bold; font-size: 11px; color: #006837; border-top: 1px solid #334155; padding-top: 4px; }
  @media print { body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .no-print-bar { display: none !important; } }
</style></head><body>
  <div class="no-print-bar">
    <div><strong>Pratinjau Dokumen PDF</strong> &mdash; Klik tombol kanan lalu pilih <strong>Destination: Save as PDF</strong>.</div>
    <button type="button" class="btn-dl" id="pdfDownloadNowBtn" onclick="window.print()">⬇️ Download / Simpan PDF</button>
  </div>
  <div class="header">
    <div class="brand">
      <img src="assets/logo-kalla.png" alt="KALLA" onerror="this.style.display='none'" />
      <div>
        <h1>${esc(docTitle)}</h1>
        <div class="sub">${esc(docSub)}</div>
      </div>
    </div>
    <div class="doc-meta">
      <div class="badge-cabang">CABANG SURABAYA</div><br/>
      <strong>RPR/SPK:</strong> ${esc(datasetMeta.source)}${datasetMeta.umdSource ? ` &bull; <strong>UMD:</strong> ${esc(datasetMeta.umdSource)}` : ''}<br/>
      <strong>Periode:</strong> ${esc(periodStr)} &bull; <strong>Cetak:</strong> ${esc(todayStr)}
    </div>
  </div>
  ${bodyContent}
  <div class="sign-row">
    <div style="font-size:9px;color:#64748b;">Dihasilkan melalui KALLA Fleet &amp; Maintenance Intelligence Suite V2.</div>
    <div class="sign-box">
      <div style="font-size:9.5px;color:#475569;">Disiapkan oleh,</div>
      <div class="sign-space"></div>
      <div class="sign-name">Team Maintenance Support – Cabang Surabaya</div>
      <div style="font-size:9px;color:#475569;">KALLA Transport &amp; Logistics</div>
    </div>
  </div>
</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  }

  function setSubView(view) {
    activeSubView = view;
    document.querySelectorAll('#hsViewGroup .seg-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-view') === view);
    });
    document.getElementById('hsPaneUnits').style.display = view === 'units' ? '' : 'none';
    document.getElementById('hsPanePerf').style.display = view === 'perf' ? '' : 'none';
    document.getElementById('hsPaneReason').style.display = view === 'reason' ? '' : 'none';
  }

  function renderMarkup(root) {
    root.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Histori RPR/SPK, Maintenance Performance &amp; Analisa Reason &gt; 1% <span class="tag green">Auto-Closing Engine</span></div>
            <div class="card-sub">Upload mentah <strong>Repair Job Card (.xlsx)</strong> / SPK dan file <strong>UMD Sistem (umd*.xls)</strong> (atau cukup 1 file <strong>REPORTCLOSING.xlsx</strong>) — otomatis memisahkan <strong>Service Cost (SC)</strong> vs <strong>Tire Cost (TC)</strong> serta menghasilkan laporan Performance &amp; Reason &gt; 1%.</div>
          </div>
          <div class="btn-row" style="gap:6px;">
            <span class="tag" id="hsSourceTag">RPR/SPK: Belum Ada</span>
            <span class="tag" id="hsUmdTag">UMD: Opsional (Sangat Disarankan)</span>
          </div>
        </div>

        <div class="form-grid cols-3" style="margin-bottom:10px;">
          <div class="field">
            <label for="hsFileInput">1. Upload File RPR / Detail SPK (.xlsx / .csv)</label>
            <input type="file" id="hsFileInput" accept=".csv,.xlsx,.xls" />
            <div class="hint">Contoh: <code>Repair Job Card (repair.job.card).xlsx</code> atau <code>REPORTCLOSING.xlsx</code></div>
          </div>
          <div class="field">
            <label for="hsUmdInput">2. Upload File UMD Murni Sistem (umd*.xls / .xlsx)</label>
            <input type="file" id="hsUmdInput" accept=".csv,.xlsx,.xls" />
            <div class="hint">Memberi Harga Sewa, Type Unit, Wilayah &amp; Qty UIC per Customer.</div>
          </div>
          <div class="field">
            <label for="hsMonthMode">Basis Pembagi Bulan (% SC &amp; TC to Rev)</label>
            <select id="hsMonthMode">
              <option value="auto" selected>Auto (Rentang File jika &lt;1 thn, Umur Kontrak UMD jika &ge;1 thn)</option>
              <option value="period">Paksa Rentang Tanggal Data RPR/SPK</option>
              <option value="contract">Paksa Umur Kontrak UMD (seperti REPORTCLOSING)</option>
            </select>
            <div class="hint">Pastikan perbandingan biaya per bulan akurat terhadap masa data.</div>
          </div>
        </div>

        <div class="btn-row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="hsProcessBtn">Proses Ulang</button>
            <button type="button" class="btn" id="hsSampleBtn">Muat Contoh Simulasi</button>
            <button type="button" class="btn btn-gold" id="hsExportCsvBtn">Export CSV</button>
            <button type="button" class="btn btn-gold" id="hsExportPdfBtn">Download PDF (Tab Aktif)</button>
            <button type="button" class="btn btn-danger" id="hsResetBtn">Reset Semua</button>
          </div>
          <div class="seg-group" id="hsViewGroup">
            <button type="button" class="seg-btn active" data-view="units">1. Analisa Per Unit (Habit/CPK)</button>
            <button type="button" class="seg-btn" data-view="perf">2. Maintenance Performance</button>
            <button type="button" class="seg-btn" data-view="reason">3. Analisa Reason &gt; 1%</button>
          </div>
        </div>
      </div>

      <div class="kpi-strip" id="hsSummaryRow" style="display:none;">
        <div class="kpi-card accent-green"><div class="kpi-label">Total Unit RPR/SPK</div><div class="kpi-value num" id="hsSumUnit">0</div></div>
        <div class="kpi-card accent-blue"><div class="kpi-label">Rentang Tanggal Data</div><div class="kpi-value" id="hsSumYears">-</div></div>
        <div class="kpi-card accent-gold"><div class="kpi-label">Total Biaya (SC vs TC)</div><div class="kpi-value num" id="hsSumCost">Rp 0</div></div>
        <div class="kpi-card accent-red"><div class="kpi-label">Unit Ber-ODO &amp; Pengerjaan</div><div class="kpi-value num" id="hsSumAvg">-</div></div>
      </div>

      <!-- SUB-VIEW 1: PER UNIT -->
      <div id="hsPaneUnits">
        <div class="card">
          <div class="form-grid cols-3" style="grid-template-columns:repeat(5,minmax(0,1fr)); margin-bottom:10px;">
            <input type="text" id="hsFilterNopol" placeholder="Filter Nopol / Rangka / RPR..." />
            <input type="text" id="hsFilterCust" placeholder="Filter Customer / Dept..." />
            <input type="text" id="hsFilterMerk" placeholder="Filter Merek / Tipe / Part..." />
            <select id="hsFilterType">
              <option value="">Semua Jenis RPR</option>
              <option value="preventive">Ada Preventive / PM</option>
              <option value="corrective">Ada Corrective / Repair</option>
              <option value="tire">Ada Ban (Tire Cost)</option>
              <option value="external">Ada Vendor Eksternal</option>
              <option value="internal">Ada Bengkel Internal</option>
            </select>
            <select id="hsFilterStatus">
              <option value="">Semua Status</option>
              <option value="hemat">Hemat (&lt;1% OTR)</option>
              <option value="normal">Normal (1–2% OTR)</option>
              <option value="habit_berat">Kerja Keras (Habit Berat)</option>
              <option value="boros">Boros (Audit)</option>
            </select>
          </div>

          <div class="table-wrap" style="max-height:460px;">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>No. Polisi / Rangka</th>
                  <th>Customer / Dept</th>
                  <th>Merek / Tipe (UMD)</th>
                  <th>Thn</th>
                  <th>Periode</th>
                  <th class="num">RPR</th>
                  <th class="num">Prev / Corr</th>
                  <th class="num">Total Biaya (SC)</th>
                  <th class="num" id="hsPctHdr">% OTR</th>
                  <th class="num">Delta KM</th>
                  <th class="num">KM/Hari</th>
                  <th class="num">CPK</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody id="hsTbody">
                <tr><td colspan="14" style="text-align:center;color:var(--text-dim);padding:18px;">Upload file <strong>Repair Job Card (.xlsx)</strong> Odoo + <strong>UMD (.xls)</strong> untuk analisa lengkap otomatis.</td></tr>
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
            <div class="btn-row" style="align-items:center;">
              <div id="hsDetBadge"></div>
              <button type="button" class="btn btn-sm btn-primary" id="hsSendToCalcBtn">&rarr; Simulasikan Habit di Tab 1</button>
            </div>
          </div>
          <div class="metric-grid cols-4" style="grid-template-columns:repeat(5,minmax(0,1fr));">
            <div class="metric-box"><div class="metric-lbl">Total Biaya (SC &bull; TC)</div><div class="metric-val num" id="hsDetAvg">-</div></div>
            <div class="metric-box"><div class="metric-lbl">OTR Est. &amp; Harga Sewa</div><div class="metric-val num" id="hsDetOtr">-</div></div>
            <div class="metric-box"><div class="metric-lbl">% OTR (Annualized)</div><div class="metric-val num" id="hsDetPct">-</div></div>
            <div class="metric-box"><div class="metric-lbl">Delta KM &amp; Habit</div><div class="metric-val num" id="hsDetKm">-</div></div>
            <div class="metric-box"><div class="metric-lbl">CPK Efektif</div><div class="metric-val num" id="hsDetCpk">-</div></div>
          </div>
          <div style="margin-top:10px;">
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;"><strong>Rincian Kategori Perbaikan (Repairment Type / Class):</strong></div>
            <div id="hsDetBreakdown"></div>
          </div>
          <div class="grid-equal" style="margin-top:10px;">
            <div class="callout" style="margin-top:0;"><strong>Analisa Temuan:</strong><ul id="hsDetReasons" style="margin:6px 0 0 18px;"></ul></div>
            <div class="callout ok" style="margin-top:0;"><strong>Rekomendasi Mitigasi:</strong><ul id="hsDetMitig" style="margin:6px 0 0 18px;"></ul></div>
          </div>
          <div style="margin-top:12px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Riwayat RPR / SPK Unit Ini</div>
            <div class="table-wrap" style="max-height:280px;">
              <table>
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>No. RPR / SPK</th>
                    <th>Jenis (SC / TC)</th>
                    <th>Dikerjakan / Vendor</th>
                    <th class="num">Odometer</th>
                    <th>Alasan / Observasi Customer</th>
                    <th class="num">Biaya Aktual/Est</th>
                  </tr>
                </thead>
                <tbody id="hsDetSpkBody"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <!-- SUB-VIEW 2: MAINTENANCE PERFORMANCE -->
      <div id="hsPanePerf" style="display:none;">
        <div class="kpi-strip" style="margin-bottom:12px;">
          <div class="kpi-card accent-green"><div class="kpi-label">Average % SC to Rev</div><div class="kpi-value num" id="hsPerfAvgSc">0.00%</div><div class="kpi-sub">Target &le; 1,00%</div></div>
          <div class="kpi-card accent-blue"><div class="kpi-label">Average % TC to Rev</div><div class="kpi-value num" id="hsPerfAvgTc">0.00%</div><div class="kpi-sub">Target &le; 1,00%</div></div>
          <div class="kpi-card accent-red"><div class="kpi-label">Indikator &gt; 1,0%</div><div class="kpi-value" id="hsPerfOverCnt">0</div><div class="kpi-sub">Otomatis masuk Sub-Tab Reason</div></div>
          <div class="kpi-card accent-gold"><div class="kpi-label">Basis Pembagi Bulan</div><div class="kpi-value" style="font-size:13px;" id="hsPerfDivInfo">-</div></div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Maintenance Performance &mdash; Unit Rental (Per Customer &amp; Wilayah)</div>
              <div class="card-sub">Rumus identik sheet <em>Maintenance Performance</em>: Avg SC &amp; TC / Unit / Bln &divide; Avg Harga Sewa UMD. Nilai merah jika &gt; 1,0%.</div>
            </div>
          </div>
          <div class="form-grid cols-3" style="grid-template-columns:repeat(4,minmax(0,1fr)); margin-bottom:10px;">
            <input type="text" id="hsPerfSearch" placeholder="Cari Customer / Nopol / Tipe..." />
            <select id="hsPerfProv">
              <option value="">Semua Wilayah / Provinsi</option>
              <option value="Jawa Timur">Jawa Timur</option>
              <option value="DIY Yogyakarta">DIY Yogyakarta</option>
              <option value="Bali">Bali</option>
              <option value="NTB">NTB</option>
              <option value="NTT">NTT</option>
              <option value="Lainnya">Lainnya</option>
            </select>
            <select id="hsPerfScope">
              <option value="all">Semua (Rental + Logistik)</option>
              <option value="over">Hanya Rasio &gt; 1,0% (Merah)</option>
              <option value="rental_only">Unit Rental Saja</option>
              <option value="log_only">Unit Logistik Saja</option>
            </select>
            <select id="hsLogRevMode">
              <option value="umd">Revenue Logistik: Pakai Harga Sewa UMD</option>
              <option value="std">Revenue Logistik: Target Closing (60jt/30jt/25jt/10jt)</option>
            </select>
          </div>
          <div class="table-wrap" style="max-height:420px;margin-bottom:14px;">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Customer</th>
                  <th>Wilayah</th>
                  <th class="num">Qty UIC</th>
                  <th class="num">Avg Harga Sewa</th>
                  <th class="num">Total SC</th>
                  <th class="num">Avg SC/Bln</th>
                  <th class="num">% SC to Rev</th>
                  <th class="num">Total TC</th>
                  <th class="num">Avg TC/Bln</th>
                  <th class="num">% TC to Rev</th>
                  <th>Indikator</th>
                </tr>
              </thead>
              <tbody id="hsPerfRentalBody"></tbody>
            </table>
          </div>

          <div class="card-title" style="font-size:13px;margin:10px 0 6px;">Maintenance Performance &mdash; Unit Logistik (Per Kategori &amp; Nopol)</div>
          <div class="table-wrap" style="max-height:380px;">
            <table>
              <thead>
                <tr>
                  <th>Tipe Kategori / No. Polisi</th>
                  <th class="num">Qty</th>
                  <th class="num">Revenue / Target</th>
                  <th class="num">Avg SC / Bln</th>
                  <th class="num">% SC to Rev</th>
                  <th class="num">Avg TC / Bln</th>
                  <th class="num">% TC to Rev</th>
                  <th>Indikator</th>
                </tr>
              </thead>
              <tbody id="hsPerfLogBody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- SUB-VIEW 3: ANALISA REASON > 1% -->
      <div id="hsPaneReason" style="display:none;">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Analisa &amp; Justifikasi Operasional Maintenance (&gt; 1,0%) <span class="tag gold">Auto-Draft Reason</span></div>
              <div class="card-sub">Menyaring otomatis seluruh Customer Rental &amp; Unit Logistik berasio &gt; 1,0% beserta 3 RPR/SPK termahal dan draf alasan operasional (bisa diedit langsung sebelum Download PDF).</div>
            </div>
            <select id="hsReasonScope" style="max-width:220px;">
              <option value="all">Semua (&gt; 1,0% SC atau TC)</option>
              <option value="rental">Customer Rental Saja</option>
              <option value="log">Unit Logistik Saja</option>
              <option value="sc">Fokus SC &gt; 1,0%</option>
              <option value="tc">Fokus TC &gt; 1,0%</option>
            </select>
          </div>

          <div class="card-title" style="font-size:12.5px;margin-bottom:6px;">1. Analisa Customer Rental dengan Rasio Biaya &gt; 1,0%</div>
          <div class="table-wrap" style="max-height:420px;margin-bottom:14px;">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Customer / Wilayah</th>
                  <th class="num">Harga Sewa</th>
                  <th class="num">% SC</th>
                  <th class="num">% TC</th>
                  <th>Status</th>
                  <th>Unit &amp; ODO</th>
                  <th>Temuan RPR / SPK Signifikan</th>
                  <th>Justifikasi Operasional (Bisa Edit)</th>
                </tr>
              </thead>
              <tbody id="hsReasonRentalBody"></tbody>
            </table>
          </div>

          <div class="card-title" style="font-size:12.5px;margin-bottom:6px;">2. Analisa Unit Logistik dengan Rasio Biaya &gt; 1,0%</div>
          <div class="table-wrap" style="max-height:380px;">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>No. Polisi / Kategori</th>
                  <th class="num">Revenue</th>
                  <th class="num">% SC</th>
                  <th class="num">% TC</th>
                  <th>Status</th>
                  <th>Odo &amp; Habit</th>
                  <th>Temuan RPR / SPK Signifikan</th>
                  <th>Justifikasi Operasional (Bisa Edit)</th>
                </tr>
              </thead>
              <tbody id="hsReasonLogBody"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  async function handleSpkFile(file) {
    if (!file) return;
    try {
      const res = await readSpreadsheetFile(file, ['detail spk', 'histori', 'spk', 'sheet1']);
      // Auto-load UMD sheet if user uploaded REPORTCLOSING.xlsx directly!
      if (res.workbook && window.XLSX) {
        const umdSheetName = res.sheets.find(s => s.toLowerCase().includes('umd'));
        if (umdSheetName) {
          const umdRows = window.XLSX.utils.sheet_to_json(res.workbook.Sheets[umdSheetName], { header: 1, defval: '' });
          parseUmdRows(umdRows, `${file.name} (${umdSheetName})`);
        }
      }
      processRows(res.rows, `${file.name} (${res.sheetName})`);
    } catch (err) {
      toast(err.message || 'Gagal membaca file SPK/RPR.', true);
    }
  }

  async function handleUmdFile(file) {
    if (!file) return;
    try {
      const res = await readSpreadsheetFile(file, ['umd', 'unit', 'sheet1']);
      parseUmdRows(res.rows, file.name);
      toast(`File UMD ${file.name} berhasil dimuat.`);
    } catch (err) {
      toast(err.message || 'Gagal membaca file UMD.', true);
    }
  }

  function bindEvents() {
    document.querySelectorAll('#hsViewGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => setSubView(btn.getAttribute('data-view')));
    });

    document.getElementById('hsFileInput').addEventListener('change', () => {
      const f = document.getElementById('hsFileInput').files[0];
      handleSpkFile(f);
    });

    document.getElementById('hsUmdInput').addEventListener('change', () => {
      const f = document.getElementById('hsUmdInput').files[0];
      handleUmdFile(f);
    });

    document.getElementById('hsProcessBtn').addEventListener('click', async () => {
      const fUmd = document.getElementById('hsUmdInput').files[0];
      const fSpk = document.getElementById('hsFileInput').files[0];
      if (!fSpk && !lastSpkSource) {
        toast('Upload file RPR/SPK terlebih dahulu.', true);
        return;
      }
      if (fUmd) await handleUmdFile(fUmd);
      if (fSpk) await handleSpkFile(fSpk);
      else if (lastSpkSource) processRows(lastSpkSource.rows, lastSpkSource.label);
    });

    document.getElementById('hsMonthMode').addEventListener('change', computeClosingPerformance);
    document.getElementById('hsLogRevMode').addEventListener('change', computeClosingPerformance);

    document.getElementById('hsSampleBtn').addEventListener('click', () => {
      const demo = [
        ['No. Rangka', 'No. Polisi', 'Customer', 'Merk', 'Type', 'Tahun', 'Tgl. SPK', 'Estimasi Biaya', 'Odo Meter', 'Maintenance Type', 'Repairment Type', 'Repair Reason'],
        ['MROHILUX001', 'B 9123 KLA', 'PT JMTO', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-08-15', '3500000', '15000', 'preventive', 'PM Check', 'Service Berkala'],
        ['MROHILUX001', 'B 9123 KLA', 'PT JMTO', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-10-20', '7800000', '35000', 'corrective', 'Tire', 'Ganti 4 Ban Proyek'],
        ['MROAXOR002', 'DD 8001 UF', 'PT. BUMI JASA UTAMA LOGISTIK', 'Mercedes-Benz', 'WING BOX AXOR 2528 R', '2022', '2026-08-20', '13547550', '590000', 'corrective', 'Chassis', 'Perbaikan Roda Anjlok'],
        ['MROAXOR002', 'DD 8001 UF', 'PT. BUMI JASA UTAMA LOGISTIK', 'Mercedes-Benz', 'WING BOX AXOR 2528 R', '2022', '2026-10-25', '8700000', '599318', 'corrective', 'Tire', 'Ganti 2 Ban Kawat 11.00 R20'],
        ['MROPDAM003', 'L 1198 AER', 'PDAM Surya Sembada', 'BYD', 'M6 EV', '2025', '2026-09-04', '22100000', '22000', 'corrective', 'GS Luar', 'Sewa UGS Luar 17 hari klaim AC']
      ];
      umdUnits = [];
      umdByChassis = new Map();
      umdByNopol = new Map();
      processRows(demo, 'Simulasi Closing Sample');
    });

    ['hsFilterNopol', 'hsFilterCust', 'hsFilterMerk', 'hsFilterType', 'hsFilterStatus'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderTable);
      document.getElementById(id).addEventListener('change', renderTable);
    });

    ['hsPerfSearch', 'hsPerfProv', 'hsPerfScope'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderPerformanceView);
      document.getElementById(id).addEventListener('change', renderPerformanceView);
    });

    document.getElementById('hsReasonScope').addEventListener('change', renderReasonView);

    document.getElementById('hsResetBtn').addEventListener('click', () => {
      habitData = [];
      umdUnits = [];
      umdByChassis = new Map();
      umdByNopol = new Map();
      lastSpkSource = null;
      reasonEdits = {};
      selectedIndex = null;
      perfData = { rental: [], logistikGroups: [], logUnits: [], avgScAll: 0, avgTcAll: 0, overRentalCount: 0, overLogCount: 0, monthDivLabel: '' };
      document.getElementById('hsFileInput').value = '';
      document.getElementById('hsUmdInput').value = '';
      document.getElementById('hsSummaryRow').style.display = 'none';
      document.getElementById('hsDetailCard').style.display = 'none';
      document.getElementById('hsSourceTag').textContent = 'RPR/SPK: Belum Ada';
      document.getElementById('hsSourceTag').className = 'tag';
      document.getElementById('hsUmdTag').textContent = 'UMD: Opsional (Sangat Disarankan)';
      document.getElementById('hsUmdTag').className = 'tag';
      renderTable();
      renderPerformanceView();
      renderReasonView();
    });

    document.getElementById('hsExportCsvBtn').addEventListener('click', () => {
      if (activeSubView === 'perf') {
        if (!perfData.rental.length && !perfData.logUnits.length) return toast('Tidak ada data Performance untuk diexport.', true);
        const rows = [['Kelompok', 'Customer / Nopol', 'Wilayah / Tipe', 'Qty UIC', 'Avg Harga Sewa', 'Total SC', 'Avg SC/Bln', '% SC to Rev', 'Total TC', 'Avg TC/Bln', '% TC to Rev']];
        perfData.rental.forEach(r => rows.push(['RENTAL', r.customer, r.wilayah, r.qty, Math.round(r.avgHargaSewa), r.totalSc, Math.round(r.avgScUnitMonth), r.pctScToRev.toFixed(2) + '%', r.totalTc, Math.round(r.avgTcUnitMonth), r.pctTcToRev.toFixed(2) + '%']));
        (perfData.logUnits || []).forEach(l => rows.push(['LOGISTIK', l.nopol, `${l.catGrp} - ${l.type}`, 1, Math.round(l.avgHargaSewa), l.totalSc, Math.round(l.avgScUnitMonth), l.pctScToRev.toFixed(2) + '%', l.totalTc, Math.round(l.avgTcUnitMonth), l.pctTcToRev.toFixed(2) + '%']));
        downloadCSV('KALLA_Maintenance_Performance.csv', rows);
        return;
      }
      if (activeSubView === 'reason') {
        const rentOver = perfData.rental.filter(r => r.pctScToRev > 1 || r.pctTcToRev > 1);
        const logOver = (perfData.logUnits || []).filter(l => l.pctScToRev > 1 || l.pctTcToRev > 1);
        if (!rentOver.length && !logOver.length) return toast('Tidak ada baris > 1% untuk diexport.', true);
        const rows = [['Kelompok', 'Customer / Nopol', 'Wilayah / Kategori', 'Harga Sewa', '% SC to Rev', '% TC to Rev', 'Temuan Top SPK', 'Justifikasi Operasional']];
        rentOver.forEach(r => rows.push(['RENTAL', r.customer, r.wilayah, Math.round(r.avgHargaSewa), r.pctScToRev.toFixed(2) + '%', r.pctTcToRev.toFixed(2) + '%', r.allSpks.slice(0, 3).map(s => `${s.noRpr}: ${s.biaya}`).join(' | '), reasonEdits[r.key] != null ? reasonEdits[r.key] : r.autoReason]));
        logOver.forEach(l => rows.push(['LOGISTIK', l.nopol, l.catGrp, Math.round(l.avgHargaSewa), l.pctScToRev.toFixed(2) + '%', l.pctTcToRev.toFixed(2) + '%', l.allSpks.slice(0, 3).map(s => `${s.noRpr}: ${s.biaya}`).join(' | '), reasonEdits[l.key] != null ? reasonEdits[l.key] : l.autoReason]));
        downloadCSV('KALLA_Analisa_Reason_Over_1pct.csv', rows);
        return;
      }
      const filtered = getFiltered();
      if (!filtered.length) return toast('Tidak ada data untuk diexport.', true);
      const rows = [['No', 'No Polisi', 'No Rangka', 'Customer/Dept', 'Merk', 'Type', 'Tahun', 'Periode', 'Jml RPR/SPK', 'SC Cost', 'TC Cost', 'Total Biaya', 'Harga Sewa UMD', '%OTR', 'Delta KM', 'KM/Hari', 'CPK', 'Status']];
      filtered.forEach(({ item, st }, i) => {
        const pctDisp = item.pctOtrAnnual != null ? item.pctOtrAnnual : item.pctOtr;
        rows.push([
          i + 1, item.nopol, item.noRangka, item.customer, item.merk, item.type, item.tahunUnit || '',
          item.spanDaysLabel, item.jumlahSpk, item.scCost, item.tcCost, item.totalBiaya, item.hargaSewa || '',
          pctDisp != null ? pctDisp.toFixed(2) : '', item.totalKm || '',
          item.kmPerDay != null ? Math.round(item.kmPerDay) : '', item.cpk != null ? Math.round(item.cpk) : '', st.label
        ]);
      });
      downloadCSV('KALLA_Histori_RPR_SPK.csv', rows);
    });

    document.getElementById('hsExportPdfBtn').addEventListener('click', exportContextPdf);
  }

  function init(containerId) {
    if (mounted) return;
    const root = document.getElementById(containerId);
    if (!root) return;
    renderMarkup(root);
    bindEvents();
    mounted = true;
  }

  function getLatestServiceRoster() {
    if (!habitData.length) return [];
    const res = [];
    habitData.forEach(item => {
      const spks = item.spkList || [];
      const pmWithOdo = spks.find(s => s.maintType === 'Preventive' && s.date && s.odo > 0);
      const pmOnly = spks.find(s => s.maintType === 'Preventive' && s.date);
      const anyOdo = spks.find(s => s.date && s.odo > 0);
      const ref = pmWithOdo || pmOnly || anyOdo || spks[0];
      if (!ref || (!ref.date && !item.odoLast)) return;
      res.push({
        plateNumber: item.nopol || item.noRangka,
        unitName: item.customer || '-',
        brandType: (item.merk + ' ' + item.type).trim() || item.customer || '-',
        lastServiceKm: ref.odo || item.odoLast || 0,
        lastServiceDate: ref.date ? ref.date.toISOString().slice(0, 10) : '',
        currentKm: item.odoLast || ref.odo || 0,
        kmPerDay: item.kmPerDay != null ? Math.round(item.kmPerDay) : 55,
        intervalKm: 10000,
        intervalMonths: 6
      });
    });
    return res;
  }

  return { init, getLatestServiceRoster };
})();
