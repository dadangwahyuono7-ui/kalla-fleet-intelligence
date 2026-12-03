/* js/mod-histori.js - Histori RPR / SPK Fleet Analyzer (Odoo Repair Job Card + Excel Closing + Habit KM + CPK + PDF) */
window.KallaModHistori = (() => {
  const { formatRp, formatNumber, esc, parseDateSmart, formatDateId, readSpreadsheetFile, downloadCSV, toast } = window.KallaUtils;

  let habitData = [];
  let datasetMeta = { source: '', rowsValid: 0, skippedCancel: 0, dateMin: null, dateMax: null, totalCost: 0, prevCount: 0, corrCount: 0, internalCount: 0, externalCount: 0 };
  let selectedIndex = null;
  let mounted = false;

  function classifyCategory(merk, type, extraText = '') {
    const m = (merk || '').toUpperCase();
    const t = `${type || ''} ${extraText || ''}`.toUpperCase();
    if (m.includes('CLUB CAR')) return 'GOLF';
    if (m.includes('BYD')) return t.includes('SEAL') || t.includes('ATTO') || t.includes('DOLPHIN') ? 'EV_SEDAN' : 'EV_VAN';
    if (t.includes('HIACE')) return 'VAN_BESAR';
    if (m.includes('MERCEDES') || t.includes('AXOR') || t.includes('FIGHTER') || t.includes('FN 62') || t.includes('FM 260') || t.includes('FUSO') || t.includes('TRACTOR') || t.includes('WINGBOX') || t.includes('TRONTON')) return 'TRUCK_BESAR';
    if (t.includes('INNOVA ZENIX') || t.includes('ZENIX')) return 'MPV_BESAR_BARU';
    if (t.includes('INNOVA') || t.includes('FORTUNER') || t.includes('PAJERO')) return 'MPV_BESAR';
    if (t.includes('AVANZA') || t.includes('VELOZ') || t.includes('STARGAZER') || t.includes('XENIA') || t.includes('XPANDER') || t.includes('EXPANDER') || t.includes('ERTIGA') || t.includes('CALYA') || t.includes('SIGRA') || t.includes('BRIO') || t.includes('AGYA') || t.includes('AYLA')) return 'LOW_MPV';
    if (t.includes('BRV') || t.includes('BR-V') || t.includes('RUSH') || t.includes('CRETA') || t.includes('HR-V') || t.includes('HRV') || t.includes('TERIOS')) return 'SUV';
    if (t.includes('HILUX') || t.includes('TRITON') || t.includes('RANGER')) return 'HILUX';
    if (t.includes('TRAGA') || t.includes('GRAN MAX') || t.includes('GRANMAX') || t.includes('CARRY') || t.includes('L300') || t.includes('PICK UP') || t.includes('BLIND VAN')) return 'PICKUP';
    if (m.includes('ISUZU') || m.includes('HINO') || m.includes('MITSUBISHI') && (t.includes('ELF') || t.includes('CANTER') || t.includes('DUTRO') || t.includes('FE') || t.includes('CDD') || t.includes('CDE') || t.includes('NMR') || t.includes('NLR'))) return 'TRUCK_RINGAN';
    if (t.includes('ELF') || t.includes('NLR') || t.includes('NMR') || t.includes('DUTRO') || t.includes('CANTER') || t.includes('CDD') || t.includes('CDE')) return 'TRUCK_RINGAN';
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
      case 'LOW_MPV':
      case 'VAN_KECIL':
      case 'MPV_SEDANG': return 'mpv_kecil';
      default: return 'mpv_kecil';
    }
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

  function normCol(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function findIndexLike(header, keywords) {
    const norm = header.map(normCol);
    // Pass 1: exact normalized match first (e.g., exact 'model' or 'vendor')
    for (const kw of keywords) {
      const idx = norm.indexOf(kw);
      if (idx !== -1) return idx;
    }
    // Pass 2: substring match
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
      const hasCost = findIndexLike(row, ['totalactunitrepairmentcost', 'totalestrepairmentcost', 'estimasibiaya', 'totalbiaya', 'repairmentcost', 'biaya', 'nominal', 'amount']) !== -1;
      if (hasIdentity && hasCost) return r;
    }
    return 0;
  }

  function parseCost(val) {
    if (typeof val === 'number') return isFinite(val) ? Math.round(val) : 0;
    let s = String(val || '').replace(/Rp/gi, '').trim();
    if (!s) return 0;
    // Strip trailing 1-2 decimal fraction (e.g. "414651661.02" or "1.187.000,50")
    s = s.replace(/[.,]\d{1,2}$/, '');
    const cleaned = s.replace(/[^\d]/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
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

    if (pct != null && isFinite(pct)) {
      if (st.key === 'habit_berat') {
        reasons.push(`Realisasi biaya tahunan/disetahunkan ${pct.toFixed(2)}% OTR (${formatRp(item.totalBiaya)} dalam ${item.spanDaysLabel}), namun unit beroperasi ${item.kmPerDay != null ? Math.round(item.kmPerDay) + ' km/hari' : 'KM tinggi'} dengan CPK ${item.cpk != null ? formatRp(item.cpk) + '/km' : 'terkendali'}.`);
        mitigations.push('Tunjukkan bukti habit KM/hari & CPK dari RPR/SPK ini ke Marketing/Management: kenaikan biaya berasal dari beban pemakaian customer (bukan pemborosan bengkel).');
      } else if (pct > 2) {
        reasons.push(`Rasio biaya ${pct.toFixed(2)}% OTR (> 2% batas atas)${item.cpk != null ? ` dengan CPK ${formatRp(item.cpk)}/km` : ''} → indikasi kerusakan korektif berulang, medan berat, atau overload.`);
        mitigations.push('Audit rincian RPR/SPK unit di bawah (cek porsi Corrective vs Preventive, ban, kelistrikan, body, atau klaim eksternal).');
      } else if (pct >= 1) {
        reasons.push(`Rasio biaya ${pct.toFixed(2)}% OTR (rentang wajar operasional 1%–2% OTR).`);
        mitigations.push('Pertahankan interval PM 10.000 km / 6 bulan dan monitor jenis pekerjaan berulang.');
      } else {
        reasons.push(`Rasio biaya ${pct.toFixed(2)}% OTR (< 1% OTR) → relatif hemat secara aset pada periode data ini.`);
        mitigations.push('Pastikan jadwal PM 6 bulanan / 10.000 km tetap berjalan agar tidak terjadi penumpukan perbaikan besar.');
      }
    }

    if (item.cpk != null && isFinite(item.cpk)) {
      if (item.cpk > 1000) {
        reasons.push(`CPK ${formatRp(item.cpk)}/km (> Rp 1.000/km) → biaya per kilometer tinggi.`);
        mitigations.push('Periksa apakah ada perbaikan body/overhaul/sublet eksternal besar yang sifatnya insidental atau kesalahan input odometer.');
      } else if (item.cpk > 450) {
        reasons.push(`CPK ${formatRp(item.cpk)}/km → rentang moderat.`);
        mitigations.push('Fokus pada preventive check tepat waktu agar perbaikan korektif tidak membesar.');
      } else {
        reasons.push(`CPK ${formatRp(item.cpk)}/km → sangat efisien secara biaya per km.`);
        mitigations.push('Gunakan data CPK & KM/hari unit ini lewat tombol "Kirim ke Kalkulator Tab 1" sebagai benchmark tender sejenis.');
      }
    } else if (item.odoAnomaly) {
      reasons.push('Terdapat selisih odometer tidak urut tanggal (ODO turun/typo pada RPR) sehingga CPK tidak dihitung otomatis.');
      mitigations.push('Verifikasi input Current Odometer pada RPR/SPK unit ini agar perhitungan Delta KM & CPK akurat.');
    } else {
      reasons.push('Unit baru memiliki < 2 catatan odometer berbeda rentang waktu pada periode data ini sehingga Delta KM & CPK belum terbentuk.');
      mitigations.push('Gabungkan rentang export RPR/SPK lebih panjang (min. 6–12 bulan) untuk membaca habit KM/hari penuh.');
    }

    if (item.corrCount > item.prevCount && item.corrCount >= 2) {
      reasons.push(`Dominan perbaikan Corrective (${item.corrCount} Corrective vs ${item.prevCount} Preventive).`);
      mitigations.push('Evaluasi temuan customer/driver saat inspeksi berkala agar kerusakan bisa dicegah lebih dini.');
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

    // Identity & Vehicle columns (supports Odoo RPR & Closing SPK)
    const idxNoRpr       = findIndexLike(header, ['sequenceno', 'nospk', 'nomorspk', 'norpr']);
    const idxNoRangka    = findIndexLike(header, ['fleetchassisnumber', 'norangka', 'chassisnumber', 'rangka', 'chassis']);
    const idxNopol       = findIndexLike(header, ['registrationno', 'nopol', 'nopolis', 'nomorpolisi']);
    const idxTglSpk      = findIndexLike(header, ['createdon', 'tglspk', 'tanggalspk', 'tgspk', 'tanggal']);
    const idxActCost     = findIndexLike(header, ['totalactunitrepairmentcost', 'actualcost', 'biayaaktual']);
    const idxEstCost     = findIndexLike(header, ['totalestrepairmentcost', 'estimasibiaya', 'totalbiaya', 'biaya', 'amount', 'nominal']);
    const idxMerk        = findIndexLike(header, ['fleetbrand', 'merk', 'brand']);
    const idxType        = findIndexLike(header, ['model', 'type', 'tipe', 'unit']);
    const idxCustDept    = findIndexLike(header, ['fleetfleetareadepartment', 'fleetareadepartment', 'customer', 'pelanggan', 'klien', 'site']);
    const idxCompany     = findIndexLike(header, ['company', 'cabang']);
    const idxTahun       = findIndexLike(header, ['fleetmodelyear', 'modelyear', 'tahununit', 'tahun', 'thn']);
    const idxOdo         = findIndexLike(header, ['currentodometer', 'odometerservice', 'odometer', 'odo', 'km']);
    const idxStages      = findIndexLike(header, ['stages', 'stage', 'statusunit']);
    const idxWorkedBy    = findIndexLike(header, ['workedby', 'jenisspk']);
    const idxVendor      = findIndexLike(header, ['vendor']);
    const idxMaintType   = findIndexLike(header, ['maintenancetype']);
    const idxRepType     = findIndexLike(header, ['repairmenttype', 'class']);
    const idxReason      = findIndexLike(header, ['repairreason', 'permintaan']);
    const idxObs         = findIndexLike(header, ['customerobservation', 'keterangan']);
    const idxQtyBan      = findIndexLike(header, ['qtyban']);

    if ((idxNoRangka === -1 && idxNopol === -1) || (idxActCost === -1 && idxEstCost === -1)) {
      toast("Kolom wajib tidak ditemukan. Upload file RPR Odoo (Repair Job Card) atau Detail SPK Service.", true);
      return;
    }

    const map = new Map();
    let dsDateMin = null;
    let dsDateMax = null;
    let dsTotalCost = 0;
    let validDocCount = 0;
    let skippedCancel = 0;
    let dsPrevCount = 0;
    let dsCorrCount = 0;
    let dsInternal = 0;
    let dsExternal = 0;
    let lastParentSpk = null;
    let lastParentCancelled = false;

    for (let r = hdrIdx + 1; r < rows.length; r++) {
      const cols = rows[r];
      if (!cols || !cols.length) continue;

      const noRpr = idxNoRpr !== -1 ? String(cols[idxNoRpr] || '').trim() : '';
      const noRangka = idxNoRangka !== -1 ? String(cols[idxNoRangka] || '').trim() : '';
      const nopol = idxNopol !== -1 ? String(cols[idxNopol] || '').trim() : '';
      const repTypeRaw = idxRepType !== -1 ? String(cols[idxRepType] || '').trim() : '';

      // Odoo child multi-line row: no Sequence No, no Nopol, and no Chassis Number -> attach extra repairment types to previous parent RPR!
      if (!noRpr && !nopol && !noRangka) {
        if (!lastParentCancelled && lastParentSpk && repTypeRaw) {
          if (!lastParentSpk.repTypes.includes(repTypeRaw)) {
            lastParentSpk.repTypes.push(repTypeRaw);
          }
          const parentUnit = map.get(lastParentSpk.unitKey);
          if (parentUnit && parentUnit.repTypeCounts) {
            parentUnit.repTypeCounts[repTypeRaw] = (parentUnit.repTypeCounts[repTypeRaw] || 0) + 1;
          }
        }
        continue;
      }

      const key = noRangka || nopol;
      if (!key || key.toLowerCase().includes('grand total')) {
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
      const customer = custDept || company;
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

      // Classify preventive vs corrective cleanly
      const reasonUpper = `${reason} ${repTypeRaw} ${obs}`.toUpperCase();
      const isPrev = maintType.includes('prevent') || (!maintType && (repTypeRaw.toUpperCase().includes('PM') || reasonUpper.includes('SERVICE BERKALA')));
      const isCorr = maintType.includes('correct') || (!maintType && !isPrev);

      const wbLower = workedBy.toLowerCase();
      const isExt = wbLower.includes('ext') || wbLower.includes('luar') || (!!vendor && !wbLower.includes('int'));

      let rec = map.get(key);
      if (!rec) {
        rec = {
          unitKey: key,
          noRangka: noRangka || '-',
          nopolTerakhir: nopol || '-',
          merk,
          type,
          customer,
          company,
          tahunUnit,
          totalBiaya: 0,
          estTotal: 0,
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
        if (nopol) rec.nopolTerakhir = nopol;
        if (!rec.merk && merk) rec.merk = merk;
        if (!rec.type && type) rec.type = type;
        if (!rec.customer && customer) rec.customer = customer;
        if (!rec.company && company) rec.company = company;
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
        if (repTypeRaw.toLowerCase().includes('tire') || repTypeRaw.toLowerCase().includes('ban')) rec.tireSpkCount++;
      }
      if (reason || obs) rec.extraTexts.push(`${reason} ${obs}`);

      rec.jumlahSpk += 1;
      rec.totalBiaya += biaya;
      rec.estTotal += estBiaya || biaya;
      rec.qtyBanTotal += qtyBan;
      if (isPrev) { rec.prevCount++; dsPrevCount++; } else if (isCorr) { rec.corrCount++; dsCorrCount++; }
      if (isExt) { rec.externalCount++; dsExternal++; } else { rec.internalCount++; dsInternal++; }

      const spkObj = {
        unitKey: key,
        noRpr: noRpr || `SPK-${rec.jumlahSpk}`,
        date: d,
        biaya,
        estBiaya,
        odo,
        workedBy: workedBy || (isExt ? 'external' : 'internal'),
        vendor,
        maintType: isPrev ? 'Preventive' : 'Corrective',
        repTypes: repTypeRaw ? [repTypeRaw] : [],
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

    const arr = [];
    let odoCompleteUnits = 0;

    for (const rec of map.values()) {
      const spanYears = Math.max(1, rec.yearMax - rec.yearMin + 1);
      const unitSpanDays = rec.dateMin && rec.dateMax ? Math.max(1, Math.round((rec.dateMax - rec.dateMin) / 86400000)) : dsDays;
      const avgPerYear = rec.totalBiaya / spanYears;
      const annualizedCost = isPartialYear ? (rec.totalBiaya * annualScale) : avgPerYear;

      const joinedExtra = rec.extraTexts.slice(0, 6).join(' ');
      const unitCat = classifyCategory(rec.merk, rec.type, joinedExtra);
      const tahunUnit = rec.tahunUnit || rec.yearMin;
      const otrEst = estimateOtr(rec.merk, rec.type, tahunUnit, joinedExtra);
      const pctOtr = otrEst > 0 ? (rec.totalBiaya / otrEst) * 100 : null;
      const pctOtrAnnual = otrEst > 0 ? (annualizedCost / otrEst) * 100 : null;

      // Chronological ODO delta check
      let totalKm = null;
      let kmPerDay = null;
      let cpk = null;
      let odoAnomaly = false;
      if (rec.odoEntries.length >= 2) {
        const sortedOdo = [...rec.odoEntries].sort((a, b) => {
          const ta = a.date ? a.date.getTime() : 0;
          const tb = b.date ? b.date.getTime() : 0;
          return ta !== tb ? ta - tb : a.odo - b.odo;
        });
        const firstOdo = sortedOdo[0];
        const lastOdo = sortedOdo[sortedOdo.length - 1];
        if (lastOdo.odo > firstOdo.odo) {
          totalKm = lastOdo.odo - firstOdo.odo;
          cpk = rec.totalBiaya / totalKm;
          const odoSpanDays = firstOdo.date && lastOdo.date ? Math.round((lastOdo.date - firstOdo.date) / 86400000) : 0;
          if (odoSpanDays >= 7) {
            kmPerDay = totalKm / odoSpanDays;
          }
          odoCompleteUnits++;
        } else if (lastOdo.odo < firstOdo.odo) {
          odoAnomaly = true;
        }
      }

      rec.spkList.sort((a, b) => (b.date ? b.date.getTime() : 0) - (a.date ? a.date.getTime() : 0));

      arr.push({
        noRangka: rec.noRangka,
        nopol: rec.nopolTerakhir,
        merk: rec.merk,
        type: rec.type,
        unitCat,
        calcCatKey: mapToCalcCategory(unitCat),
        customer: rec.customer,
        company: rec.company,
        tahunUnit,
        yearMin: rec.yearMin,
        yearMax: rec.yearMax,
        spanYears,
        spanDaysLabel: rec.dateMin && rec.dateMax
          ? `${formatDateId(rec.dateMin)} s/d ${formatDateId(rec.dateMax)}`
          : String(rec.yearMin),
        totalBiaya: rec.totalBiaya,
        avgPerYear,
        annualizedCost,
        otrEst,
        pctOtr,
        pctOtrAnnual,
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
        odoAnomaly,
        unitSpanDays
      });
    }

    arr.sort((a, b) => b.totalBiaya - a.totalBiaya);
    habitData = arr;
    selectedIndex = null;
    datasetMeta = {
      source: sourceLabel,
      rowsValid: validDocCount,
      skippedCancel,
      dateMin: dsDateMin,
      dateMax: dsDateMax,
      dsDays,
      isPartialYear,
      totalCost: dsTotalCost,
      odoCompleteUnits,
      prevCount: dsPrevCount,
      corrCount: dsCorrCount,
      internalCount: dsInternal,
      externalCount: dsExternal
    };

    document.getElementById('hsSummaryRow').style.display = arr.length ? 'grid' : 'none';
    document.getElementById('hsSumUnit').innerHTML = `${formatNumber(arr.length)} <small style="font-size:11px;color:var(--text-dim);font-weight:500;">(${validDocCount} RPR/SPK${skippedCancel ? `, ${skippedCancel} cancel skip` : ''})</small>`;
    document.getElementById('hsSumYears').innerHTML = dsDateMin && dsDateMax
      ? `${dsDays} hari<br><small style="font-size:10.5px;color:var(--text-dim);font-weight:500;">${formatDateId(dsDateMin)} – ${formatDateId(dsDateMax)}</small>`
      : '-';
    document.getElementById('hsSumCost').innerHTML = `${formatRp(dsTotalCost)}<br><small style="font-size:10.5px;color:var(--text-dim);font-weight:500;">Prev ${dsPrevCount} &bull; Corr ${dsCorrCount}</small>`;
    document.getElementById('hsSumAvg').innerHTML = `${odoCompleteUnits} unit ber-ODO<br><small style="font-size:10.5px;color:var(--text-dim);font-weight:500;">Int ${dsInternal} &bull; Ext ${dsExternal}</small>`;
    document.getElementById('hsSourceTag').textContent = `${sourceLabel} • ${arr.length} unit`;

    const pctColHdr = document.getElementById('hsPctHdr');
    if (pctColHdr) {
      pctColHdr.textContent = isPartialYear ? '% OTR (Annualized)' : '% OTR / Thn';
    }

    document.getElementById('hsDetailCard').style.display = 'none';
    renderTable();
    toast(`Berhasil memproses ${arr.length} unit (${validDocCount} RPR/SPK valid) dari ${sourceLabel}`);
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
      tbody.innerHTML = '<tr><td colspan="15" style="text-align:center;color:var(--text-dim);padding:18px;">Belum ada data atau tidak cocok dengan filter. Upload Excel RPR Odoo (Repair Job Card) atau Closing SPK.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(({ item, idx, st }, rowNo) => {
      const pctDisp = item.pctOtrAnnual != null ? item.pctOtrAnnual : item.pctOtr;
      const periodShort = item.yearMin === item.yearMax ? item.yearMin : `${item.yearMin}–${item.yearMax}`;
      return `
        <tr data-idx="${idx}" class="${idx === selectedIndex ? 'selected' : ''}" style="cursor:pointer;">
          <td>${rowNo + 1}</td>
          <td><strong>${esc(item.nopol)}</strong><br><small style="color:var(--text-dim);">${esc(item.noRangka)}</small></td>
          <td>${esc(item.customer || '-')}</td>
          <td>${esc((item.merk + ' ' + item.type).trim() || '-')}</td>
          <td>${esc(item.tahunUnit || '-')}</td>
          <td>${periodShort}</td>
          <td class="num">${item.jumlahSpk}</td>
          <td class="num"><small>${item.prevCount}P / ${item.corrCount}C</small></td>
          <td class="num"><strong>${formatRp(item.totalBiaya)}</strong></td>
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
    document.getElementById('hsDetAvg').innerHTML = `${formatRp(item.totalBiaya)} <small>(${datasetMeta.isPartialYear ? `Est/thn ${formatRp(item.annualizedCost)}` : `${formatRp(item.avgPerYear)}/thn`})</small>`;
    document.getElementById('hsDetOtr').textContent = formatRp(item.otrEst);
    document.getElementById('hsDetPct').textContent = pctDisp != null ? `${pctDisp.toFixed(2)}%` : '-';
    document.getElementById('hsDetKm').textContent = item.totalKm != null
      ? `${formatNumber(item.totalKm)} km (${item.kmPerDay != null ? Math.round(item.kmPerDay) + ' km/hr' : 'rentang <7 hr'})`
      : (item.odoAnomaly ? 'Anomali ODO' : '-');
    document.getElementById('hsDetCpk').textContent = item.cpk != null ? `${formatRp(item.cpk)}/km` : '-';

    const { reasons, mitigations } = analyzeUnit(item);
    document.getElementById('hsDetReasons').innerHTML = reasons.map(r => `<li>${esc(r)}</li>`).join('');
    document.getElementById('hsDetMitig').innerHTML = mitigations.map(m => `<li>${esc(m)}</li>`).join('');

    // Repairment Type breakdown
    const typeEntries = Object.entries(item.repTypeCounts).sort((a, b) => b[1] - a[1]);
    document.getElementById('hsDetBreakdown').innerHTML = typeEntries.length
      ? typeEntries.map(([k, cnt]) => {
          const rp = item.repTypeCosts[k] || 0;
          return `<span class="tag" style="margin:2px 4px 2px 0;">${esc(k)}: ${cnt}× (${formatRp(rp)})</span>`;
        }).join('')
      : '<span style="color:var(--text-dim);font-size:11.5px;">Tidak ada tag tipe perbaikan.</span>';

    // Individual RPR / SPK list
    document.getElementById('hsDetSpkBody').innerHTML = item.spkList.map(s => `
      <tr>
        <td>${s.date ? formatDateId(s.date) : '-'}</td>
        <td><strong>${esc(s.noRpr)}</strong></td>
        <td>${esc(s.maintType)}<br><small style="color:var(--text-dim);">${esc(s.repTypes.join(', ') || '-')}</small></td>
        <td>${esc(s.workedBy)}${s.vendor ? `<br><small style="color:var(--text-dim);">${esc(s.vendor)}</small>` : ''}</td>
        <td class="num">${s.odo ? formatNumber(s.odo) + ' km' : '-'}</td>
        <td style="font-size:11px;"><strong>${esc(s.reason || '-')}</strong>${s.obs ? `<br><small style="color:var(--text-dim);">${esc(s.obs)}</small>` : ''}</td>
        <td class="num"><strong>${formatRp(s.biaya)}</strong></td>
      </tr>
    `).join('');

    const sendBtn = document.getElementById('hsSendToCalcBtn');
    sendBtn.onclick = () => {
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

  function exportHistoriPdf(filtered) {
    if (!filtered.length) {
      toast('Tidak ada data untuk di-download.', true);
      return;
    }
    const win = window.open('', '_blank');
    if (!win) {
      toast('Popup diblokir browser. Izinkan popup untuk download PDF.', true);
      return;
    }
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

    const sumCostFiltered = filtered.reduce((acc, x) => acc + (x.item.totalBiaya || 0), 0);
    const todayStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const periodStr = datasetMeta.dateMin && datasetMeta.dateMax
      ? `${formatDateId(datasetMeta.dateMin)} s/d ${formatDateId(datasetMeta.dateMax)} (${datasetMeta.dsDays} hari)`
      : '-';

    win.document.write(`<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8" />
<base href="${esc(window.location.href)}" />
<title>Laporan Analisa Histori RPR &amp; Habit Armada – Team Maintenance Support Cabang Surabaya</title>
<style>
  @page { size: A4 landscape; margin: 11mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 14px 18px; font-size: 10px; line-height: 1.38; }
  .no-print-bar { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #f8fafc; padding: 9px 14px; border-radius: 6px; margin-bottom: 12px; gap: 12px; }
  .btn-dl { background: #10b981; color: #042f2e; border: none; padding: 8px 15px; border-radius: 5px; font-weight: bold; font-size: 12px; cursor: pointer; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #006837; padding-bottom: 10px; margin-bottom: 10px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { height: 42px; width: auto; object-fit: contain; }
  .brand h1 { margin: 0; font-size: 16px; color: #006837; }
  .brand .sub { font-size: 10.5px; color: #475569; margin-top: 2px; }
  .doc-meta { text-align: right; font-size: 10px; color: #334155; }
  .badge-cabang { display: inline-block; background: #006837; color: #fff; font-weight: bold; padding: 3px 9px; border-radius: 4px; font-size: 10px; margin-bottom: 4px; }
  .banner { background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #006837; padding: 8px 12px; border-radius: 4px; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9.5px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; vertical-align: top; }
  th { background: #0f172a; color: #fff; font-weight: 700; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .sign-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 14px; padding-top: 8px; border-top: 1px solid #cbd5e1; page-break-inside: avoid; }
  .sign-box { text-align: center; min-width: 260px; }
  .sign-space { height: 36px; }
  .sign-name { font-weight: bold; font-size: 11px; color: #006837; border-top: 1px solid #334155; padding-top: 4px; }
  @media print { body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .no-print-bar { display: none !important; } }
</style></head><body>
  <div class="no-print-bar">
    <div><strong>Pratinjau Dokumen PDF</strong> &mdash; Klik tombol kanan lalu pilih <strong>Destination: Save as PDF</strong>.</div>
    <button type="button" class="btn-dl" onclick="window.print()">⬇️ Download / Simpan PDF</button>
  </div>
  <div class="header">
    <div class="brand">
      <img src="assets/logo-kalla.png" alt="KALLA" onerror="this.style.display='none'" />
      <div>
        <h1>KALLA TRANSPORT &amp; LOGISTICS</h1>
        <div class="sub">Analisa Realisasi Histori RPR / SPK, Habit KM/Hari &amp; CPK Aktual Armada</div>
      </div>
    </div>
    <div class="doc-meta">
      <div class="badge-cabang">CABANG SURABAYA</div><br/>
      <strong>Sumber Data:</strong> ${esc(datasetMeta.source)}<br/>
      <strong>Periode:</strong> ${esc(periodStr)} &bull; <strong>Cetak:</strong> ${esc(todayStr)}
    </div>
  </div>
  <div class="banner">
    <strong>Ringkasan Hasil Filter (${filtered.length} dari ${habitData.length} unit):</strong> Total Biaya ${formatRp(sumCostFiltered)} &bull; Data Valid: ${datasetMeta.rowsValid} RPR/SPK (Preventive ${datasetMeta.prevCount} / Corrective ${datasetMeta.corrCount}${datasetMeta.skippedCancel ? `, ${datasetMeta.skippedCancel} Cancel di-skip` : ''}). Unit berstatus <em>Kerja Keras (Habit Berat)</em> menunjukkan biaya naik akibat beban KM harian customer, bukan inefisiensi bengkel.
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Nopol / No. Rangka</th><th>Customer / Dept</th><th>Merek / Tipe</th>
        <th class="num">RPR (P/C)</th><th class="num">Total Biaya</th><th class="num">% OTR</th>
        <th class="num">Delta KM</th><th class="num">KM/Hari</th><th class="num">CPK</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sign-row">
    <div style="font-size:9.5px;color:#64748b;">
      ${filtered.length > 250 ? `Catatan: Menampilkan 250 unit teratas dari ${filtered.length} unit terfilter. Gunakan Export CSV untuk data lengkap.<br/>` : ''}
      Dihasilkan melalui KALLA Fleet &amp; Maintenance Intelligence Suite V2.
    </div>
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

  function renderMarkup(root) {
    root.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Histori RPR / SPK &amp; Fleet Analyzer <span class="tag green">Odoo RPR + Excel SPK</span></div>
            <div class="card-sub">Upload langsung file mentah export Odoo <strong>Repair Job Card (.xlsx)</strong> atau sheet <strong>Detail SPK Service</strong> tanpa perlu edit — otomatis mengabaikan Cancel, menggabung sub-baris Repairment Type, &amp; membaca Customer, Biaya Aktual, Delta KM, dan CPK.</div>
          </div>
          <span class="tag" id="hsSourceTag">Menunggu File</span>
        </div>

        <div class="btn-row">
          <input type="file" id="hsFileInput" accept=".csv,.xlsx,.xls" style="max-width:340px;" />
          <button type="button" class="btn btn-primary" id="hsProcessBtn">Proses File RPR / SPK</button>
          <button type="button" class="btn" id="hsSampleBtn">Muat Contoh Simulasi</button>
          <button type="button" class="btn btn-gold" id="hsExportCsvBtn">Export CSV</button>
          <button type="button" class="btn" id="hsExportPdfBtn">Download PDF</button>
          <button type="button" class="btn btn-danger" id="hsResetBtn">Reset</button>
        </div>
      </div>

      <div class="kpi-strip" id="hsSummaryRow" style="display:none;">
        <div class="kpi-card accent-green"><div class="kpi-label">Total Unit Unik</div><div class="kpi-value num" id="hsSumUnit">0</div></div>
        <div class="kpi-card accent-blue"><div class="kpi-label">Rentang Tanggal RPR/SPK</div><div class="kpi-value" id="hsSumYears">-</div></div>
        <div class="kpi-card accent-gold"><div class="kpi-label">Total Biaya RPR / SPK</div><div class="kpi-value num" id="hsSumCost">Rp 0</div></div>
        <div class="kpi-card accent-red"><div class="kpi-label">Unit Ber-ODO &amp; Pengerjaan</div><div class="kpi-value num" id="hsSumAvg">-</div></div>
      </div>

      <div class="card">
        <div class="form-grid cols-3" style="grid-template-columns:repeat(5,minmax(0,1fr)); margin-bottom:10px;">
          <input type="text" id="hsFilterNopol" placeholder="Filter Nopol / Rangka / RPR..." />
          <input type="text" id="hsFilterCust" placeholder="Filter Customer / Dept..." />
          <input type="text" id="hsFilterMerk" placeholder="Filter Merek / Tipe / Part..." />
          <select id="hsFilterType">
            <option value="">Semua Jenis RPR</option>
            <option value="preventive">Ada Preventive / PM</option>
            <option value="corrective">Ada Corrective / Repair</option>
            <option value="tire">Ada Penggantian Ban (Tire)</option>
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
                <th>Merek / Tipe</th>
                <th>Thn</th>
                <th>Periode</th>
                <th class="num">RPR</th>
                <th class="num">Prev / Corr</th>
                <th class="num">Total Biaya</th>
                <th class="num" id="hsPctHdr">% OTR</th>
                <th class="num">Delta KM</th>
                <th class="num">KM/Hari</th>
                <th class="num">CPK</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody id="hsTbody">
              <tr><td colspan="14" style="text-align:center;color:var(--text-dim);padding:18px;">Upload file <strong>Repair Job Card (.xlsx)</strong> Odoo atau Excel <strong>Detail SPK Service</strong> untuk analisa otomatis.</td></tr>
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
          <div class="metric-box"><div class="metric-lbl">Total Realisasi RPR/SPK</div><div class="metric-val num" id="hsDetAvg">-</div></div>
          <div class="metric-box"><div class="metric-lbl">OTR Estimasi</div><div class="metric-val num" id="hsDetOtr">-</div></div>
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
                  <th>Jenis / Kategori</th>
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
    `;
  }

  function bindEvents() {
    document.getElementById('hsFileInput').addEventListener('change', async () => {
      const f = document.getElementById('hsFileInput').files[0];
      if (!f) return;
      try {
        const res = await readSpreadsheetFile(f, ['detail spk', 'histori', 'spk', 'sheet1']);
        processRows(res.rows, `${f.name} (${res.sheetName})`);
      } catch (err) {
        toast(err.message || 'Gagal membaca file.', true);
      }
    });

    document.getElementById('hsProcessBtn').addEventListener('click', async () => {
      const f = document.getElementById('hsFileInput').files[0];
      if (!f) {
        toast('Pilih file Excel (.xlsx) atau CSV terlebih dahulu.', true);
        return;
      }
      try {
        const res = await readSpreadsheetFile(f, ['detail spk', 'histori', 'spk', 'sheet1']);
        processRows(res.rows, `${f.name} (${res.sheetName})`);
      } catch (err) {
        toast(err.message || 'Gagal membaca file.', true);
      }
    });

    document.getElementById('hsSampleBtn').addEventListener('click', () => {
      const demo = [
        ['No. Rangka', 'No. Polisi', 'Customer', 'Merk', 'Type', 'Tahun', 'Tgl. SPK', 'Estimasi Biaya', 'Odo Meter', 'Maintenance Type', 'Repairment Type'],
        ['MROHILUX001', 'B 9123 KLA', 'PT JMTO', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-01-10', '9500000', '15000', 'preventive', 'PM Check'],
        ['MROHILUX001', 'B 9123 KLA', 'PT JMTO', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-11-15', '24500000', '71000', 'corrective', 'Tire'],
        ['MROHILUX002', 'B 9444 KLA', 'Site Kota / Reguler', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-01-15', '6000000', '12000', 'preventive', 'PM Check'],
        ['MROHILUX002', 'B 9444 KLA', 'Site Kota / Reguler', 'Toyota', 'Hilux 4x4 DC', '2024', '2026-11-10', '7500000', '29000', 'preventive', 'PM Check'],
        ['MROAVZ003', 'DD 1882 XQ', 'Customer B', 'Toyota', 'Avanza 1.3 G', '2023', '2026-02-01', '8200000', '42000', 'corrective', 'Electrical'],
        ['MROAVZ003', 'DD 1882 XQ', 'Customer B', 'Toyota', 'Avanza 1.3 G', '2023', '2026-10-20', '9100000', '53000', 'corrective', 'Engine']
      ];
      processRows(demo, 'Simulasi Perbandingan Habit');
    });

    ['hsFilterNopol', 'hsFilterCust', 'hsFilterMerk', 'hsFilterType', 'hsFilterStatus'].forEach(id => {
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
      const rows = [['No', 'No Polisi', 'No Rangka', 'Customer/Dept', 'Merk', 'Type', 'Tahun', 'Periode', 'Jml RPR/SPK', 'Preventive', 'Corrective', 'Internal', 'External', 'Total Biaya', 'Annualized/Avg', 'OTR Est', '%OTR', 'Delta KM', 'KM/Hari', 'CPK', 'Status']];
      filtered.forEach(({ item, st }, i) => {
        const pctDisp = item.pctOtrAnnual != null ? item.pctOtrAnnual : item.pctOtr;
        rows.push([
          i + 1, item.nopol, item.noRangka, item.customer, item.merk, item.type, item.tahunUnit || '',
          item.spanDaysLabel, item.jumlahSpk, item.prevCount, item.corrCount, item.internalCount, item.externalCount,
          item.totalBiaya, Math.round(item.annualizedCost || item.avgPerYear),
          item.otrEst, pctDisp != null ? pctDisp.toFixed(2) : '', item.totalKm || '',
          item.kmPerDay != null ? Math.round(item.kmPerDay) : '', item.cpk != null ? Math.round(item.cpk) : '', st.label
        ]);
      });
      downloadCSV('KALLA_Histori_RPR_SPK.csv', rows);
    });

    document.getElementById('hsExportPdfBtn').addEventListener('click', () => {
      exportHistoriPdf(getFiltered());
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
