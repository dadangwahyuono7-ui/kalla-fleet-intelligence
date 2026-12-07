/* js/mod-habit-dashboard.js - Dedicated UMD + RPR/SPK Habit Service (10K KM) & Tire Replacement Dashboard */
(() => {
  const {
    formatRp, formatNumber, esc, toast, parseDateSmart,
    formatDateId, readSpreadsheetFile, downloadCSV, printDocument
  } = window.KallaUtils;

  const STORAGE_KEY = 'kallaHabitDashV2';

  let rawUmd = null;      // { label, rows, hasClosingMetrics }
  let rawSpk = null;      // { label, eventsByKey } -> stored compactly during active session & serialized per-unit
  let stateData = null;   // { meta, units, customers }
  let uiFilter = {
    view: 'cards',        // 'cards' | 'table'
    search: '',
    segment: 'ALL',       // 'ALL' | 'RENTAL' | 'LOGISTIK' | 'FREE_DIS'
    risk: 'ALL',          // 'ALL' | 'EKSTREM' | 'TINGGI' | 'SEDANG' | 'RENDAH' | 'TELAT_PM' | 'CEK_ODO' | 'NO_ODO'
    sort: 'fast_10k',     // 'fast_10k' | 'qty_desc' | 'ban_fast' | 'pm_late'
    selectedCust: '',     // filter Detail Unit table by clicked customer
    unitSearch: '',
    unitStatus: 'ALL'
  };

  function normCol(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function normChassis(s) {
    return String(s || '').trim().toUpperCase();
  }

  function normPlate(s) {
    return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function parseCost(val) {
    if (typeof val === 'number') return isFinite(val) ? Math.round(val) : 0;
    let s = String(val || '').replace(/Rp\.?/gi, '').trim();
    if (!s) return 0;
    s = s.replace(/[.,]\d{1,2}$/, '');
    const cleaned = s.replace(/[^\d-]/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
  }

  function parseNumStrict(val) {
    if (typeof val === 'number') return isFinite(val) ? val : 0;
    const s = String(val || '').replace(/[^\d.,-]/g, '').replace(',', '.');
    const n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function findIdx(header, candidates) {
    const norm = header.map(normCol);
    for (const kw of candidates) {
      const i = norm.indexOf(kw);
      if (i !== -1) return i;
    }
    for (const kw of candidates) {
      for (let i = 0; i < norm.length; i++) {
        if (norm[i].includes(kw)) return i;
      }
    }
    return -1;
  }

  function findHeaderRow(rows, mustHaveA, mustHaveB) {
    const limit = Math.min(rows.length, 25);
    for (let r = 0; r < limit; r++) {
      const row = rows[r] || [];
      if (findIdx(row, mustHaveA) !== -1 && findIdx(row, mustHaveB) !== -1) return r;
    }
    return 0;
  }

  function parseUmdFromRows(rows, label) {
    const hdrIdx = findHeaderRow(
      rows,
      ['norangka', 'chassisnumber', 'rangka', 'nopolisi', 'nopol'],
      ['customer', 'classcustomer', 'status', 'merk']
    );
    const hdr = (rows[hdrIdx] || []).map(h => String(h || '').trim());
    const iNo = findIdx(hdr, ['no']);
    const iNopol = findIdx(hdr, ['nopolisi', 'nopol', 'registrationno']);
    const iRangka = findIdx(hdr, ['norangka', 'rangka', 'chassisnumber']);
    const iClassCust = findIdx(hdr, ['classcustomer']);
    const iCust = findIdx(hdr, ['customer', 'pelanggan']);
    const iProv = findIdx(hdr, ['provinsi', 'wilayah', 'area']);
    const iLok = findIdx(hdr, ['lokasi']);
    const iMerk = findIdx(hdr, ['merk', 'brand']);
    const iType = findIdx(hdr, ['type', 'vehicletype', 'model']);
    const iTahun = findIdx(hdr, ['tahun', 'modelyear']);
    const iStatus = findIdx(hdr, ['status']);
    const iStart = findIdx(hdr, ['start', 'tglstartkontrak', 'startkontrak']);
    const iUmur = findIdx(hdr, ['umurunit', 'umur']);
    const iOdoAwal = findIdx(hdr, ['odometerawal', 'odoawal']);
    const iOdoAkhir = findIdx(hdr, ['odometerterakhir', 'odoterakhir']);
    const iKmHari = findIdx(hdr, ['kmhari']);
    const iPmCost = findIdx(hdr, ['pmcheck']);
    const iTireCost = findIdx(hdr, ['tire']);
    const iQtyBan = findIdx(hdr, ['qtyban']);

    if (iRangka === -1 && iNopol === -1) {
      throw new Error('Header UMD (No. Rangka / No. Polisi) tidak ditemukan.');
    }

    const parsed = [];
    for (let r = hdrIdx + 1; r < rows.length; r++) {
      const c = rows[r];
      if (!c || !c.length) continue;
      const rk = iRangka !== -1 ? normChassis(c[iRangka]) : '';
      const np = iNopol !== -1 ? String(c[iNopol] || '').trim() : '';
      if (!rk && !np) continue;
      const st = iStatus !== -1 ? String(c[iStatus] || '').trim().toUpperCase() : 'UIC';
      const custDetail = iCust !== -1 ? String(c[iCust] || '').trim() : '';
      const classCust = (iClassCust !== -1 ? String(c[iClassCust] || '').trim() : '') || custDetail || (st === 'LOG' ? 'PT. BUMI JASA UTAMA LOGISTIK' : 'LAINNYA');
      const startDate = iStart !== -1 ? parseDateSmart(c[iStart]) : null;
      const umurUmd = iUmur !== -1 ? parseNumStrict(c[iUmur]) : 0;
      const odoAwalUmd = iOdoAwal !== -1 ? parseNumStrict(c[iOdoAwal]) : 0;
      const odoAkhirUmd = iOdoAkhir !== -1 ? parseNumStrict(c[iOdoAkhir]) : 0;
      const kmHariUmd = iKmHari !== -1 ? parseNumStrict(c[iKmHari]) : 0;

      parsed.push({
        no: iNo !== -1 ? (Number(c[iNo]) || parsed.length + 1) : (parsed.length + 1),
        nopol: np || '-',
        nopolKey: normPlate(np),
        noRangka: rk || normPlate(np),
        classCust,
        custDetail: custDetail || classCust,
        provinsi: iProv !== -1 && c[iProv] ? String(c[iProv]).trim() : (iLok !== -1 ? String(c[iLok] || '').trim() : '-'),
        merkType: [iMerk !== -1 ? String(c[iMerk] || '').trim() : '', iType !== -1 ? String(c[iType] || '').trim() : ''].filter(Boolean).join(' - ') || '-',
        tahun: iTahun !== -1 ? (Number(c[iTahun]) || null) : null,
        status: st || 'UIC',
        startIso: startDate ? startDate.toISOString().slice(0, 10) : '',
        umurUmd,
        odoAwalUmd,
        odoAkhirUmd,
        kmHariUmd,
        pmCostUmd: iPmCost !== -1 ? parseCost(c[iPmCost]) : 0,
        tireCostUmd: iTireCost !== -1 ? parseCost(c[iTireCost]) : 0,
        qtyBanUmd: iQtyBan !== -1 ? parseNumStrict(c[iQtyBan]) : 0
      });
    }
    return { label, rows: parsed, hasClosingMetrics: iKmHari !== -1 };
  }

  function inferQtyBanFromText(text) {
    const up = String(text || '').toUpperCase();
    const m = up.match(/\b(\d{1,2})\s*(?:PCS|PC|SET|BH|BUAH|BAN)\b/);
    if (m) {
      const q = parseInt(m[1], 10);
      if (q > 0 && q <= 22) return q;
    }
    if (/\b(GANTI BAN LENGKAP|1 SET BAN)\b/.test(up)) return 4;
    return 0;
  }

  function parseSpkFromRows(rows, label) {
    const hdrIdx = findHeaderRow(
      rows,
      ['norangka', 'fleetchassisnumber', 'chassisnumber', 'nopolisi', 'registrationno'],
      ['tglspk', 'createdon', 'sequenceno', 'nospk', 'repairreason', 'permintaan', 'estimasibiaya', 'totalactunitrepairmentcost']
    );
    const hdr = (rows[hdrIdx] || []).map(h => String(h || '').trim());
    const iNoSpk = findIdx(hdr, ['nospk', 'sequenceno', 'nomorspk']);
    const iTgl = findIdx(hdr, ['tglspk', 'createdon', 'tanggalspk']);
    const iRangka = findIdx(hdr, ['norangka', 'fleetchassisnumber', 'chassisnumber', 'rangka']);
    const iNopol = findIdx(hdr, ['nopolisi', 'registrationno', 'nopol']);
    const iOdo = findIdx(hdr, ['odometerservice', 'currentodometer', 'odometer', 'odo']);
    const iClass = findIdx(hdr, ['class', 'repairmenttype']);
    const iPermintaan = findIdx(hdr, ['permintaan', 'repairreason']);
    const iObs = findIdx(hdr, ['keterangan', 'customerobservation']);
    const iActCost = findIdx(hdr, ['totalactunitrepairmentcost', 'actualcost']);
    const iEstCost = findIdx(hdr, ['estimasibiaya', 'totalestrepairmentcost', 'biaya']);
    const iQtyBan = findIdx(hdr, ['qtyban']);
    const iStages = findIdx(hdr, ['stages', 'stage']);
    const iMaint = findIdx(hdr, ['maintenancetype']);

    if (iRangka === -1 && iNopol === -1) {
      throw new Error('Header RPR / SPK (No. Rangka / No. Polisi) tidak ditemukan.');
    }

    const byChassis = new Map();
    const byPlate = new Map();
    let totalDocs = 0;
    let minDateMs = null, maxDateMs = null;
    let lastParent = null, lastCancelled = false;

    const pushToBucket = (ev) => {
      totalDocs++;
      if (ev.dateMs) {
        if (minDateMs === null || ev.dateMs < minDateMs) minDateMs = ev.dateMs;
        if (maxDateMs === null || ev.dateMs > maxDateMs) maxDateMs = ev.dateMs;
      }
      if (ev.rk) {
        if (!byChassis.has(ev.rk)) byChassis.set(ev.rk, []);
        byChassis.get(ev.rk).push(ev);
      }
      if (ev.npKey) {
        if (!byPlate.has(ev.npKey)) byPlate.set(ev.npKey, []);
        byPlate.get(ev.npKey).push(ev);
      }
    };

    for (let r = hdrIdx + 1; r < rows.length; r++) {
      const c = rows[r];
      if (!c || !c.length) continue;
      const noSpk = iNoSpk !== -1 ? String(c[iNoSpk] || '').trim() : '';
      const rkRaw = iRangka !== -1 ? String(c[iRangka] || '').trim() : '';
      const npRaw = iNopol !== -1 ? String(c[iNopol] || '').trim() : '';
      const clsRaw = iClass !== -1 ? String(c[iClass] || '').trim() : '';

      // Child line of multi-row Odoo export
      if (!noSpk && !rkRaw && !npRaw) {
        if (!lastCancelled && lastParent && clsRaw) {
          const clLow = clsRaw.toLowerCase();
          if (clLow === 'pm check' || clLow.includes('pm')) lastParent.isPm = true;
          if (clLow === 'tire' || clLow === 'ban') lastParent.isTire = true;
        }
        continue;
      }

      const stage = iStages !== -1 ? String(c[iStages] || '').trim().toLowerCase() : '';
      if (stage === 'cancel' || stage === 'cancelled' || stage === 'draft') {
        lastParent = null;
        lastCancelled = true;
        continue;
      }
      lastCancelled = false;

      const rk = normChassis(rkRaw);
      const npKey = normPlate(npRaw);
      if (!rk && !npKey) continue;
      if (rk.includes('GRANDTOTAL') || npKey.includes('GRANDTOTAL')) continue;

      const dt = iTgl !== -1 ? parseDateSmart(c[iTgl]) : null;
      const dateMs = dt ? dt.getTime() : 0;
      const odoRaw = iOdo !== -1 ? parseNumStrict(c[iOdo]) : 0;
      const odo = odoRaw > 0 ? Math.round(odoRaw) : 0;
      const actCost = iActCost !== -1 ? parseCost(c[iActCost]) : 0;
      const estCost = iEstCost !== -1 ? parseCost(c[iEstCost]) : 0;
      const cost = actCost > 0 ? actCost : estCost;
      const permintaan = iPermintaan !== -1 ? String(c[iPermintaan] || '').trim() : '';
      const obs = iObs !== -1 ? String(c[iObs] || '').trim() : '';
      const maint = iMaint !== -1 ? String(c[iMaint] || '').trim().toLowerCase() : '';
      const qtyBanRaw = iQtyBan !== -1 ? parseNumStrict(c[iQtyBan]) : 0;

      const clsLow = clsRaw.toLowerCase();
      const txtUpper = `${permintaan} ${obs}`.toUpperCase();
      const isPm = clsLow === 'pm check' || clsLow.includes('pm check') || (!clsLow && (maint.includes('prevent') || txtUpper.includes('SERVICE BERKALA')));
      const isTireClass = clsLow === 'tire' || clsLow === 'ban' || clsLow.includes('tire');
      const inferredQty = iQtyBan === -1 && isTireClass ? (inferQtyBanFromText(`${permintaan} ${obs}`) || (cost >= 500000 ? 1 : 0)) : 0;
      const qtyBan = iQtyBan !== -1 ? qtyBanRaw : inferredQty;
      const isTireReal = isTireClass && qtyBan > 0;

      const ev = {
        noSpk: noSpk || '-',
        dateMs,
        dateIso: dt ? dt.toISOString().slice(0, 10) : '',
        rk,
        npKey,
        odo,
        cls: clsRaw || '-',
        permintaan: permintaan || obs || '-',
        cost,
        isPm,
        isTireClass,
        qtyBan,
        isTireReal
      };
      lastParent = ev;
      pushToBucket(ev);
    }

    return { label, totalDocs, minDateMs, maxDateMs, byChassis, byPlate };
  }

  function classifyRisk(unit) {
    if (unit.kmHari <= 0) return { code: 'NO_ODO', cls: 'risk-noodo', badge: 'badge-noodo', label: 'BELUM ADA ODO' };
    if (unit.kmHari > 400) return { code: 'CEK_ODO', cls: 'risk-anom', badge: 'badge-anom', label: 'CEK ODO (>400 KM/Hr)' };
    if (unit.bln10k < 3) return { code: 'EKSTREM', cls: 'risk-ekstrem', badge: 'badge-ekstrem', label: 'EKSTREM (<3 Bln/10K)' };
    if (unit.bln10k <= 4.5) return { code: 'TINGGI', cls: 'risk-tinggi', badge: 'badge-tinggi', label: 'TINGGI (3-4.5 Bln)' };
    if (unit.bln10k <= 6) return { code: 'SEDANG', cls: 'risk-sedang', badge: 'badge-sedang', label: 'SEDANG (4.5-6 Bln)' };
    return { code: 'RENDAH', cls: 'risk-rendah', badge: 'badge-rendah', label: 'RENDAH (>6 Bln/10K)' };
  }

  function buildAnalytics() {
    if (!rawUmd || !rawUmd.rows.length) {
      stateData = null;
      return;
    }
    const maxDataDate = rawSpk && rawSpk.maxDateMs ? new Date(rawSpk.maxDateMs) : new Date();
    const units = rawUmd.rows.map(u => {
      const evs = (rawSpk && rawSpk.byChassis.get(u.noRangka)) || (rawSpk && u.nopolKey && rawSpk.byPlate.get(u.nopolKey)) || [];
      const pmEvs = evs.filter(e => e.isPm).sort((a, b) => a.dateMs - b.dateMs);
      const tireAllEvs = evs.filter(e => e.isTireClass || e.qtyBan > 0).sort((a, b) => a.dateMs - b.dateMs);
      const tireRealEvs = evs.filter(e => e.isTireReal).sort((a, b) => a.dateMs - b.dateMs);

      const allOdos = evs.filter(e => e.odo > 0).map(e => e.odo);
      const maxSpkOdo = allOdos.length ? Math.max(...allOdos) : 0;
      const odoAwal = u.odoAwalUmd || 0;
      const odoTerakhir = rawUmd.hasClosingMetrics ? u.odoAkhirUmd : maxSpkOdo;

      let umurBln = u.umurUmd;
      if (!umurBln && u.startIso) {
        const stD = parseDateSmart(u.startIso);
        if (stD) {
          umurBln = Math.max(0.5, (maxDataDate.getTime() - stD.getTime()) / (86400000 * 30));
        }
      }
      const kmHari = rawUmd.hasClosingMetrics
        ? u.kmHariUmd
        : (umurBln > 0 && odoTerakhir > odoAwal ? (odoTerakhir - odoAwal) / (umurBln * 30) : 0);
      const kmBulan = kmHari > 0 ? kmHari * 30 : 0;
      const bln10k = kmBulan > 0 ? 10000 / kmBulan : 0;

      // PM Check Metrics
      const pmCount = pmEvs.length;
      const pmDates = pmEvs.filter(e => e.dateMs > 0).map(e => e.dateMs);
      const pmOdos = pmEvs.filter(e => e.odo > 0).map(e => e.odo);
      const pmDateMin = pmDates.length ? Math.min(...pmDates) : 0;
      const pmDateMax = pmDates.length ? Math.max(...pmDates) : 0;
      const pmOdoMin = pmOdos.length ? Math.min(...pmOdos) : 0;
      const pmOdoMax = pmOdos.length ? Math.max(...pmOdos) : 0;
      const avgPmBln = (pmCount >= 2 && pmDateMax > pmDateMin) ? (((pmDateMax - pmDateMin) / 86400000 / 30) / (pmCount - 1)) : 0;
      const avgPmKm = (pmCount >= 2 && pmOdoMax > pmOdoMin) ? ((pmOdoMax - pmOdoMin) / (pmCount - 1)) : 0;
      const pmCost = rawUmd.hasClosingMetrics ? u.pmCostUmd : pmEvs.reduce((s, e) => s + e.cost, 0);

      // Tire Replacement Metrics (only real tire changes with qtyBan > 0)
      const banKejadian = tireRealEvs.length;
      const qtyBan = rawUmd.hasClosingMetrics ? u.qtyBanUmd : tireRealEvs.reduce((s, e) => s + e.qtyBan, 0);
      const tireOdos = tireRealEvs.filter(e => e.odo > 0).map(e => e.odo);
      const tireOdoMin = tireOdos.length ? Math.min(...tireOdos) : 0;
      const tireOdoMax = tireOdos.length ? Math.max(...tireOdos) : 0;
      const banKm1 = (tireOdoMin > 0 && tireOdoMin > odoAwal) ? (tireOdoMin - odoAwal) : 0;
      const banIntervalKm = (banKejadian >= 2 && tireOdoMax > tireOdoMin)
        ? ((tireOdoMax - tireOdoMin) / (banKejadian - 1))
        : (banKejadian === 1 && banKm1 > 0 ? banKm1 : 0);
      const kmPerBanPcs = (qtyBan > 0 && odoTerakhir > odoAwal) ? ((odoTerakhir - odoAwal) / qtyBan) : 0;
      const tireCost = rawUmd.hasClosingMetrics ? u.tireCostUmd : tireAllEvs.reduce((s, e) => s + e.cost, 0);

      const base = {
        no: u.no,
        nopol: u.nopol,
        noRangka: u.noRangka,
        classCust: u.classCust,
        custDetail: u.custDetail,
        provinsi: u.provinsi,
        merkType: u.merkType,
        tahun: u.tahun,
        status: u.status,
        umurBln,
        odoAwal,
        odoTerakhir,
        kmHari,
        kmBulan,
        bln10k,
        pmCount,
        pmDateMinIso: pmDateMin ? formatDateId(new Date(pmDateMin)) : '-',
        pmDateMaxIso: pmDateMax ? formatDateId(new Date(pmDateMax)) : '-',
        pmDateMaxMs: pmDateMax,
        pmOdoMin,
        pmOdoMax,
        avgPmBln,
        avgPmKm,
        pmCost,
        banKejadian,
        qtyBan,
        tireOdoMin,
        tireOdoMax,
        banKm1,
        banIntervalKm,
        kmPerBanPcs,
        tireCost,
        isLatePm: avgPmKm > 11500,
        // Compact per-unit history for drill-down modal
        pmHistory: pmEvs.slice(-25).reverse().map(e => ({ noSpk: e.noSpk, tgl: formatDateId(new Date(e.dateMs)), odo: e.odo, cost: e.cost, note: e.permintaan })),
        tireHistory: tireAllEvs.slice(-25).reverse().map(e => ({ noSpk: e.noSpk, tgl: formatDateId(new Date(e.dateMs)), odo: e.odo, qty: e.qtyBan, cost: e.cost, note: e.permintaan }))
      };
      base.risk = classifyRisk(base);
      return base;
    });

    // Aggregate per Customer / Project
    const custMap = new Map();
    for (const u of units) {
      if (!custMap.has(u.classCust)) {
        custMap.set(u.classCust, { name: u.classCust, units: [] });
      }
      custMap.get(u.classCust).units.push(u);
    }

    const avgPositive = (arr, fn) => {
      const vals = arr.map(fn).filter(v => v > 0);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    };

    const customers = Array.from(custMap.values()).map(g => {
      const list = g.units;
      const hasLog = list.some(x => x.status === 'LOG');
      const hasUic = list.some(x => x.status === 'UIC');
      const hasUgs = list.some(x => x.status === 'UGS');
      const segmen = hasLog ? 'LOGISTIK' : (hasUic ? (hasUgs ? 'RENTAL (+UGS)' : 'RENTAL') : (list[0]?.status || 'LAINNYA'));
      const segGroup = hasLog ? 'LOGISTIK' : (hasUic ? 'RENTAL' : 'FREE_DIS');

      const odoUnits = list.filter(x => x.kmHari > 0);
      const avgKmHari = avgPositive(list, x => x.kmHari);
      const avgKmBulan = avgKmHari * 30;
      const sentuh10kBln = avgKmBulan > 0 ? 10000 / avgKmBulan : 0;

      const pmUnits = list.filter(x => x.pmCount > 0);
      const totalSpkPm = list.reduce((s, x) => s + x.pmCount, 0);
      const avgPmBln = avgPositive(list, x => x.avgPmBln);
      const avgPmKm = avgPositive(list, x => x.avgPmKm);
      const totalPmCost = list.reduce((s, x) => s + x.pmCost, 0);

      const banUnits = list.filter(x => x.banKejadian > 0);
      const totalBanKejadian = list.reduce((s, x) => s + x.banKejadian, 0);
      const totalQtyBan = list.reduce((s, x) => s + x.qtyBan, 0);
      const avgBanKm1 = avgPositive(list, x => x.banKm1);
      const avgBanInterval = avgPositive(list, x => x.banIntervalKm);
      const avgKmPerBan = avgPositive(list, x => x.kmPerBanPcs);
      const totalTireCost = list.reduce((s, x) => s + x.tireCost, 0);
      const telatPmUnits = list.filter(x => x.isLatePm).length;

      let risk = { code: 'RENDAH', cls: 'risk-rendah', badge: 'badge-rendah', label: 'RENDAH (>6 Bln/10K)' };
      if (odoUnits.length === 0) {
        risk = { code: 'NO_ODO', cls: 'risk-noodo', badge: 'badge-noodo', label: 'BELUM ADA ODO' };
      } else if (avgKmHari > 400) {
        risk = { code: 'CEK_ODO', cls: 'risk-anom', badge: 'badge-anom', label: 'CEK DATA ODO (>400 KM/Hr)' };
      } else if (sentuh10kBln < 3) {
        risk = { code: 'EKSTREM', cls: 'risk-ekstrem', badge: 'badge-ekstrem', label: 'EKSTREM (<3 Bln/10K)' };
      } else if (sentuh10kBln <= 4.5) {
        risk = { code: 'TINGGI', cls: 'risk-tinggi', badge: 'badge-tinggi', label: 'TINGGI (3-4.5 Bln/10K)' };
      } else if (sentuh10kBln <= 6) {
        risk = { code: 'SEDANG', cls: 'risk-sedang', badge: 'badge-sedang', label: 'SEDANG (4.5-6 Bln/10K)' };
      }

      let mitigasi = '';
      if (odoUnits.length === 0) {
        mitigasi = 'Belum ada record ODO di SPK/UMD — wajib input ODO setiap unit masuk bengkel / laporan.';
      } else if (avgKmHari > 400) {
        mitigasi = `Terdeteksi selisih Odo Awal=0 (used car) / anomali histori SPK (avg ${formatNumber(avgKmHari, 0)} km/hr). Audit Odo Awal sebelum set siklus PM.`;
      } else if (sentuh10kBln < 3) {
        const lockBln = Math.max(1, Math.round(sentuh10kBln));
        mitigasi = `High mileage (${formatNumber(avgKmHari, 1)} km/hr, 10rb km tiap ${formatNumber(sentuh10kBln, 1)} bln). Kunci jadwal PM tiap ${lockBln} bln` +
          (avgPmKm > 11500 ? ` (waspada aktual PM molor ke ${formatNumber(avgPmKm, 0)} km!)` : '') +
          (avgBanInterval > 0 ? ` & siap stok ban tiap ${formatNumber(avgBanInterval, 0)} km.` : '.');
      } else if (sentuh10kBln <= 6) {
        mitigasi = `Pemakaian sedang (${formatNumber(sentuh10kBln, 1)} bln/10K). Pemicu KM jatuh lebih dulu dari 6 bln — pasang reminder H-14 sebelum 10rb km.` +
          (avgPmKm > 11500 ? ` Aktual PM tercapai di ${formatNumber(avgPmKm, 0)} km (>10K).` : '');
      } else {
        mitigasi = `Low mileage (${formatNumber(avgKmHari, 1)} km/hr, 10K km = ${formatNumber(sentuh10kBln, 1)} bln). Pemicu batas waktu 6 bulan jatuh lebih dulu daripada KM.`;
      }

      return {
        name: g.name,
        segmen,
        segGroup,
        qtyUnit: list.length,
        odoCount: odoUnits.length,
        avgKmHari,
        avgKmBulan,
        sentuh10kBln,
        pmUnitsCount: pmUnits.length,
        totalSpkPm,
        avgPmBln,
        avgPmKm,
        totalPmCost,
        banUnitsCount: banUnits.length,
        totalBanKejadian,
        totalQtyBan,
        avgBanKm1,
        avgBanInterval,
        avgKmPerBan,
        totalTireCost,
        telatPmUnits,
        risk,
        mitigasi
      };
    });

    const meta = {
      umdLabel: rawUmd.label,
      spkLabel: rawSpk ? rawSpk.label : 'Belum ada RPR/SPK',
      totalDocs: rawSpk ? rawSpk.totalDocs : 0,
      dateMin: rawSpk && rawSpk.minDateMs ? formatDateId(new Date(rawSpk.minDateMs)) : '-',
      dateMax: rawSpk && rawSpk.maxDateMs ? formatDateId(new Date(rawSpk.maxDateMs)) : '-',
      updatedAt: new Date().toLocaleString('id-ID')
    };

    stateData = { meta, units, customers };
    saveToStorage();
  }

  function saveToStorage() {
    if (!stateData) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateData));
    } catch (e) {
      // Fallback without detailed modal histories if storage tight
      try {
        const lean = {
          meta: stateData.meta,
          customers: stateData.customers,
          units: stateData.units.map(u => ({ ...u, pmHistory: [], tireHistory: [] }))
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(lean));
      } catch {}
    }
  }

  function loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.units) && Array.isArray(parsed.customers)) {
          stateData = parsed;
        }
      }
    } catch {}
  }

  function getFilteredCustomers() {
    if (!stateData) return [];
    const q = uiFilter.search.trim().toLowerCase();
    let list = stateData.customers.filter(c => {
      if (uiFilter.segment !== 'ALL' && c.segGroup !== uiFilter.segment) return false;
      if (uiFilter.risk === 'TELAT_PM') {
        if (c.telatPmUnits === 0 && c.avgPmKm <= 11500) return false;
      } else if (uiFilter.risk !== 'ALL' && c.risk.code !== uiFilter.risk) {
        return false;
      }
      if (q && !c.name.toLowerCase().includes(q) && !c.mitigasi.toLowerCase().includes(q)) return false;
      return true;
    });

    list.sort((a, b) => {
      if (uiFilter.sort === 'fast_10k') {
        const av = a.sentuh10kBln > 0 && a.avgKmHari <= 400 ? a.sentuh10kBln : 99999;
        const bv = b.sentuh10kBln > 0 && b.avgKmHari <= 400 ? b.sentuh10kBln : 99999;
        return av - bv || b.qtyUnit - a.qtyUnit;
      }
      if (uiFilter.sort === 'ban_fast') {
        const av = a.avgBanInterval > 0 ? a.avgBanInterval : 9999999;
        const bv = b.avgBanInterval > 0 ? b.avgBanInterval : 9999999;
        return av - bv || b.totalQtyBan - a.totalQtyBan;
      }
      if (uiFilter.sort === 'pm_late') {
        return (b.avgPmKm || 0) - (a.avgPmKm || 0);
      }
      return b.qtyUnit - a.qtyUnit || a.name.localeCompare(b.name);
    });
    return list;
  }

  function getFilteredUnits() {
    if (!stateData) return [];
    const q = uiFilter.unitSearch.trim().toLowerCase();
    return stateData.units.filter(u => {
      if (uiFilter.selectedCust && u.classCust !== uiFilter.selectedCust) return false;
      if (uiFilter.unitStatus !== 'ALL') {
        if (uiFilter.unitStatus === 'TELAT_PM' && !u.isLatePm) return false;
        else if (uiFilter.unitStatus === 'HAS_TIRE' && u.banKejadian === 0) return false;
        else if (['EKSTREM', 'TINGGI', 'SEDANG', 'RENDAH', 'CEK_ODO', 'NO_ODO'].includes(uiFilter.unitStatus) && u.risk.code !== uiFilter.unitStatus) return false;
      }
      if (q) {
        const hay = `${u.nopol} ${u.noRangka} ${u.classCust} ${u.merkType} ${u.provinsi}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderUploadTags() {
    const tagUmd = document.getElementById('tagUmd');
    const tagRpr = document.getElementById('tagRpr');
    const boxUmd = document.getElementById('boxUploadUmd');
    const boxRpr = document.getElementById('boxUploadRpr');
    const btnCsv = document.getElementById('hbExportCsvBtn');
    const btnPdf = document.getElementById('hbExportPdfBtn');

    if (stateData) {
      tagUmd.textContent = `${stateData.units.length} Unit (${stateData.meta.umdLabel})`;
      tagUmd.className = 'tag green';
      boxUmd.classList.add('ready');

      tagRpr.textContent = stateData.meta.totalDocs > 0
        ? `${formatNumber(stateData.meta.totalDocs)} SPK/RPR (${stateData.meta.dateMin} – ${stateData.meta.dateMax})`
        : stateData.meta.spkLabel;
      tagRpr.className = stateData.meta.totalDocs > 0 || stateData.units.some(u => u.kmHari > 0) ? 'tag green' : 'tag warn';
      boxRpr.classList.add('ready');
      btnCsv.disabled = false;
      btnPdf.disabled = false;
    } else {
      tagUmd.textContent = 'Belum Diupload';
      tagUmd.className = 'tag warn';
      boxUmd.classList.remove('ready');
      tagRpr.textContent = 'Belum Diupload';
      tagRpr.className = 'tag warn';
      boxRpr.classList.remove('ready');
      btnCsv.disabled = true;
      btnPdf.disabled = true;
    }
  }

  function render() {
    renderUploadTags();
    const root = document.getElementById('hbMainContent');
    if (!stateData) {
      root.innerHTML = `
        <div class="card" style="text-align:center;padding:42px 20px;">
          <div style="font-size:32px;margin-bottom:8px;">📊</div>
          <div class="card-title" style="font-size:17px;">Belum Ada Data Real Dimuat</div>
          <div class="hint" style="max-width:680px;margin:8px auto 0;font-size:13px;">
            Dashboard ini murni menghitung <strong>100% data real</strong> tanpa angka placeholder.<br/>
            Silakan pilih salah satu:<br/>
            &bull; Upload <strong>1 file <code>REPORTCLOSING.xlsx</code></strong> (otomatis membaca <code>UMD Closing</code> + <code>Detail SPK Service</code>), <strong>ATAU</strong><br/>
            &bull; Upload terpisah file <strong>UMD (<code>umd*.xls</code>)</strong> + file <strong>RPR Odoo (<code>Repair Job Card*.xlsx</code>)</strong> di atas.
          </div>
        </div>
      `;
      return;
    }

    const units = stateData.units;
    const customers = stateData.customers;
    const odoUnits = units.filter(u => u.kmHari > 0);
    const avgKmHariAll = odoUnits.length ? odoUnits.reduce((s, u) => s + u.kmHari, 0) / odoUnits.length : 0;
    const bln10kAll = avgKmHariAll > 0 ? 10000 / (avgKmHariAll * 30) : 0;
    const pmBlnVals = units.map(u => u.avgPmBln).filter(v => v > 0);
    const pmKmVals = units.map(u => u.avgPmKm).filter(v => v > 0);
    const avgPmBlnAll = pmBlnVals.length ? pmBlnVals.reduce((a, b) => a + b, 0) / pmBlnVals.length : 0;
    const avgPmKmAll = pmKmVals.length ? pmKmVals.reduce((a, b) => a + b, 0) / pmKmVals.length : 0;
    const totalSpkPm = units.reduce((s, u) => s + u.pmCount, 0);

    const banKm1Vals = units.map(u => u.banKm1).filter(v => v > 0);
    const banIntVals = units.map(u => u.banIntervalKm).filter(v => v > 0);
    const avgBanKm1All = banKm1Vals.length ? banKm1Vals.reduce((a, b) => a + b, 0) / banKm1Vals.length : 0;
    const avgBanIntAll = banIntVals.length ? banIntVals.reduce((a, b) => a + b, 0) / banIntVals.length : 0;
    const totalQtyBanAll = units.reduce((s, u) => s + u.qtyBan, 0);

    const custEkstremTinggi = customers.filter(c => c.risk.code === 'EKSTREM' || c.risk.code === 'TINGGI').length;
    const unitEkstrem = units.filter(u => u.risk.code === 'EKSTREM').length;
    const unitCekOdo = units.filter(u => u.risk.code === 'CEK_ODO').length;
    const unitTelatPm = units.filter(u => u.isLatePm).length;

    const filteredCusts = getFilteredCustomers();
    const filteredUnits = getFilteredUnits();

    // Top 10 fastest 10K & shortest tire interval (valid data, exclude >400 km/hr anom)
    const top10Fast = [...customers]
      .filter(c => c.sentuh10kBln > 0 && c.avgKmHari <= 400)
      .sort((a, b) => a.sentuh10kBln - b.sentuh10kBln)
      .slice(0, 10);
    const top10Ban = [...customers]
      .filter(c => c.avgBanInterval > 0)
      .sort((a, b) => a.avgBanInterval - b.avgBanInterval)
      .slice(0, 10);

    root.innerHTML = `
      <!-- KPI CARDS -->
      <section class="habit-hero-bar">
        <div class="kpi-box">
          <div class="kpi-lbl">Populasi UMD &amp; Data ODO</div>
          <div class="kpi-val">${formatNumber(units.length)} Unit</div>
          <div class="kpi-sub">${formatNumber(odoUnits.length)} unit ada KM/Hr (${formatNumber((odoUnits.length / Math.max(1, units.length)) * 100, 1)}%)</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-lbl">Rata-rata Sentuh 10.000 KM</div>
          <div class="kpi-val" style="color:var(--kalla-gold);">${formatNumber(bln10kAll, 1)} Bln</div>
          <div class="kpi-sub">Avg ${formatNumber(avgKmHariAll, 1)} KM/Hr &bull; ${unitEkstrem} Ekstrem &bull; ${unitCekOdo} Cek ODO</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-lbl">Interval Aktual PM Check (SPK/RPR)</div>
          <div class="kpi-val" style="color:var(--kalla-emerald-bright);">${formatNumber(avgPmBlnAll, 1)} Bln</div>
          <div class="kpi-sub">Avg ${formatNumber(avgPmKmAll, 0)} KM/PM &bull; ${formatNumber(totalSpkPm)} SPK &bull; ${unitTelatPm} Telat PM</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-lbl">Rata-rata Pergantian Ban (KM)</div>
          <div class="kpi-val" style="color:var(--kalla-blue);">${formatNumber(avgBanIntAll, 0)} KM</div>
          <div class="kpi-sub">Ban Ke-1: ${formatNumber(avgBanKm1All, 0)} KM &bull; Total ${formatNumber(totalQtyBanAll)} Pcs Ban</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-lbl">Prioritas Mitigasi Customer</div>
          <div class="kpi-val" style="color:var(--kalla-red);">${custEkstremTinggi} Customer</div>
          <div class="kpi-sub">${customers.filter(c => c.risk.code === 'EKSTREM').length} Ekstrem (&lt;3 Bln) &bull; ${customers.filter(c => c.risk.code === 'TINGGI').length} Tinggi</div>
        </div>
      </section>

      <!-- VISUAL COMPARISON CHARTS -->
      <section class="grid-2 grid-equal" style="margin-bottom:14px;">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Top 10 Customer Paling Cepat Sentuh 10.000 KM</div>
              <div class="card-sub">Makin kecil bulan = makin cepat wajib PM Check (10rb KM tercapai lebih dulu dr 6 bln)</div>
            </div>
          </div>
          <div class="bar-chart-list">
            ${top10Fast.map(c => {
              const pct = Math.min(100, Math.max(10, Math.round((c.avgKmHari / 260) * 100)));
              const color = c.sentuh10kBln < 3 ? '#ef4444' : (c.sentuh10kBln <= 4.5 ? '#f97316' : '#eab308');
              return `<div class="bar-row">
                <div class="nowrap" title="${esc(c.name)}" style="overflow:hidden;text-overflow:ellipsis;"><strong>${esc(c.name)}</strong></div>
                <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color};"></div></div>
                <div class="nowrap num"><strong>${formatNumber(c.sentuh10kBln, 1)} bln</strong> <span style="color:var(--text-muted);">(${formatNumber(c.avgKmHari, 0)} km/hr)</span></div>
              </div>`;
            }).join('') || '<div class="hint">Belum ada customer dengan data KM/Hari.</div>'}
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Top 10 Customer Pergantian Ban Terpendek (KM)</div>
              <div class="card-sub">Berdasarkan SPK/RPR ganti ban riil (Qty &gt; 0) — indikator keausan ban &amp; medan</div>
            </div>
          </div>
          <div class="bar-chart-list">
            ${top10Ban.map(c => {
              const maxKm = Math.max(...top10Ban.map(x => x.avgBanInterval), 40000);
              const pct = Math.min(100, Math.max(12, Math.round((c.avgBanInterval / maxKm) * 100)));
              const color = c.avgBanInterval < 15000 ? '#ef4444' : (c.avgBanInterval < 25000 ? '#f59e0b' : '#38bdf8');
              return `<div class="bar-row">
                <div class="nowrap" title="${esc(c.name)}" style="overflow:hidden;text-overflow:ellipsis;"><strong>${esc(c.name)}</strong></div>
                <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color};"></div></div>
                <div class="nowrap num"><strong>${formatNumber(c.avgBanInterval, 0)} km</strong> <span style="color:var(--text-muted);">(${formatNumber(c.totalQtyBan)} pcs)</span></div>
              </div>`;
            }).join('') || '<div class="hint">Belum ada data pergantian ban dengan Qty &gt; 0.</div>'}
          </div>
        </div>
      </section>

      <!-- CUSTOMER / USER HIGHLIGHT SECTION -->
      <section class="card" style="margin-bottom:14px;">
        <div class="card-head">
          <div>
            <div class="card-title">Highlight Habit &amp; Mitigasi Per Customer / User / Project (${filteredCusts.length} dari ${customers.length})</div>
            <div class="card-sub">Klik salah satu kartu / baris customer untuk langsung menyaring tabel unit di bawahnya.</div>
          </div>
          <div class="seg-group">
            <button type="button" class="seg-btn ${uiFilter.view === 'cards' ? 'active' : ''}" data-view="cards">Highlight Cards</button>
            <button type="button" class="seg-btn ${uiFilter.view === 'table' ? 'active' : ''}" data-view="table">Tabel Rekap Customer</button>
          </div>
        </div>

        <div class="form-grid" style="grid-template-columns:1.4fr 0.9fr 1fr 1fr;gap:10px;">
          <input type="text" id="hbSearchCust" value="${esc(uiFilter.search)}" placeholder="Cari Customer / Project / Mitigasi..." />
          <select id="hbSegFilter">
            <option value="ALL" ${uiFilter.segment === 'ALL' ? 'selected' : ''}>Semua Segmen</option>
            <option value="RENTAL" ${uiFilter.segment === 'RENTAL' ? 'selected' : ''}>Rental (UIC / UGS)</option>
            <option value="LOGISTIK" ${uiFilter.segment === 'LOGISTIK' ? 'selected' : ''}>Logistik</option>
            <option value="FREE_DIS" ${uiFilter.segment === 'FREE_DIS' ? 'selected' : ''}>Unit FREE / DIS</option>
          </select>
          <select id="hbRiskFilter">
            <option value="ALL" ${uiFilter.risk === 'ALL' ? 'selected' : ''}>Semua Level Risiko</option>
            <option value="EKSTREM" ${uiFilter.risk === 'EKSTREM' ? 'selected' : ''}>EKSTREM (&lt;3 Bln/10K)</option>
            <option value="TINGGI" ${uiFilter.risk === 'TINGGI' ? 'selected' : ''}>TINGGI (3–4.5 Bln)</option>
            <option value="SEDANG" ${uiFilter.risk === 'SEDANG' ? 'selected' : ''}>SEDANG (4.5–6 Bln)</option>
            <option value="RENDAH" ${uiFilter.risk === 'RENDAH' ? 'selected' : ''}>RENDAH (&gt;6 Bln)</option>
            <option value="TELAT_PM" ${uiFilter.risk === 'TELAT_PM' ? 'selected' : ''}>Ada Unit Telat PM (&gt;11.5K)</option>
            <option value="CEK_ODO" ${uiFilter.risk === 'CEK_ODO' ? 'selected' : ''}>Anomali ODO (&gt;400 KM/Hr)</option>
            <option value="NO_ODO" ${uiFilter.risk === 'NO_ODO' ? 'selected' : ''}>Belum Ada Data ODO</option>
          </select>
          <select id="hbSortCust">
            <option value="fast_10k" ${uiFilter.sort === 'fast_10k' ? 'selected' : ''}>Urut: Tercepat Sentuh 10K KM</option>
            <option value="qty_desc" ${uiFilter.sort === 'qty_desc' ? 'selected' : ''}>Urut: Qty Unit Terbanyak</option>
            <option value="ban_fast" ${uiFilter.sort === 'ban_fast' ? 'selected' : ''}>Urut: Interval Ban Terpendek</option>
            <option value="pm_late" ${uiFilter.sort === 'pm_late' ? 'selected' : ''}>Urut: Interval PM Terpanjang</option>
          </select>
        </div>

        ${uiFilter.view === 'cards' ? `
          <div class="cust-cards-grid">
            ${filteredCusts.map(c => `
              <div class="cust-hl-card ${c.risk.cls} ${uiFilter.selectedCust === c.name ? 'selected' : ''}" data-cust="${esc(c.name)}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <div style="font-weight:800;font-size:13px;color:var(--text-main);line-height:1.25;">${esc(c.name)}</div>
                    <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${esc(c.segmen)} &bull; <strong>${c.qtyUnit} unit</strong> (${c.odoCount} ada ODO)</div>
                  </div>
                  <span class="pill-risk ${c.risk.badge}">${esc(c.risk.label)}</span>
                </div>
                <div class="cust-hl-metrics">
                  <div class="cust-m-box">
                    <div class="cust-m-lbl">Avg KM / Hari</div>
                    <div class="cust-m-val">${c.avgKmHari > 0 ? formatNumber(c.avgKmHari, 1) : '-'}</div>
                    <div class="cust-m-sub">${c.avgKmBulan > 0 ? `${formatNumber(c.avgKmBulan, 0)} km/bln` : 'No ODO'}</div>
                  </div>
                  <div class="cust-m-box">
                    <div class="cust-m-lbl">10K KM / PM</div>
                    <div class="cust-m-val" style="color:${c.sentuh10kBln > 0 && c.sentuh10kBln < 3 ? '#fca5a5' : 'var(--kalla-gold)'};">${c.sentuh10kBln > 0 ? formatNumber(c.sentuh10kBln, 1) + ' Bln' : '-'}</div>
                    <div class="cust-m-sub">${c.totalSpkPm > 0 ? `Aktual: ${formatNumber(c.avgPmBln, 1)} bln / ${formatNumber(c.avgPmKm, 0)} km` : '0 SPK PM'}</div>
                  </div>
                  <div class="cust-m-box">
                    <div class="cust-m-lbl">Ganti Ban (KM)</div>
                    <div class="cust-m-val" style="color:var(--kalla-blue);">${c.avgBanInterval > 0 ? formatNumber(c.avgBanInterval, 0) : '-'}</div>
                    <div class="cust-m-sub">${c.totalQtyBan > 0 ? `Ban1: ${formatNumber(c.avgBanKm1, 0)} | ${c.totalQtyBan} pcs` : '0 Ganti Ban'}</div>
                  </div>
                </div>
                <div class="cust-mit-box">${esc(c.mitigasi)}</div>
              </div>
            `).join('') || '<div class="hint" style="padding:14px;">Tidak ada customer yang cocok dengan filter.</div>'}
          </div>
        ` : `
          <div class="table-wrap" style="max-height:66vh;margin-top:12px;">
            <table>
              <thead>
                <tr>
                  <th>Customer / Project</th>
                  <th>Segmen</th>
                  <th class="num">Qty</th>
                  <th class="num">ODO</th>
                  <th class="num">KM/Hari</th>
                  <th class="num">10K KM (Bln)</th>
                  <th class="num">SPK PM</th>
                  <th class="num">Aktual PM (Bln)</th>
                  <th class="num">Aktual PM (KM)</th>
                  <th class="num">Ban Ke-1 (KM)</th>
                  <th class="num">Interval Ban (KM)</th>
                  <th class="num">Qty Ban</th>
                  <th class="num">KM / Pcs Ban</th>
                  <th>Level Risiko</th>
                  <th>Mitigasi</th>
                </tr>
              </thead>
              <tbody>
                ${filteredCusts.map(c => `
                  <tr class="cust-row-click" data-cust="${esc(c.name)}" style="cursor:pointer;${uiFilter.selectedCust === c.name ? 'background:rgba(16,185,129,0.16);' : ''}">
                    <td><strong>${esc(c.name)}</strong></td>
                    <td class="nowrap">${esc(c.segmen)}</td>
                    <td class="num nowrap">${c.qtyUnit}</td>
                    <td class="num nowrap">${c.odoCount}</td>
                    <td class="num nowrap">${c.avgKmHari > 0 ? formatNumber(c.avgKmHari, 1) : '-'}</td>
                    <td class="num nowrap"><strong>${c.sentuh10kBln > 0 ? formatNumber(c.sentuh10kBln, 1) : '-'}</strong></td>
                    <td class="num nowrap">${c.totalSpkPm}</td>
                    <td class="num nowrap">${c.avgPmBln > 0 ? formatNumber(c.avgPmBln, 1) : '-'}</td>
                    <td class="num nowrap">${c.avgPmKm > 0 ? formatNumber(c.avgPmKm, 0) : '-'}</td>
                    <td class="num nowrap">${c.avgBanKm1 > 0 ? formatNumber(c.avgBanKm1, 0) : '-'}</td>
                    <td class="num nowrap"><strong>${c.avgBanInterval > 0 ? formatNumber(c.avgBanInterval, 0) : '-'}</strong></td>
                    <td class="num nowrap">${c.totalQtyBan}</td>
                    <td class="num nowrap">${c.avgKmPerBan > 0 ? formatNumber(c.avgKmPerBan, 0) : '-'}</td>
                    <td class="nowrap"><span class="pill-risk ${c.risk.badge}">${esc(c.risk.label)}</span></td>
                    <td style="min-width:260px;">${esc(c.mitigasi)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>

      <!-- DETAIL PER UNIT SECTION -->
      <section class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Detail Habit Service (PM Check) &amp; Pergantian Ban Per Unit (${filteredUnits.length} dari ${units.length} Unit)</div>
            <div class="card-sub">Klik baris unit mana saja untuk membuka histori detail RPR / SPK PM Check &amp; Ban unit tersebut.</div>
          </div>
          ${uiFilter.selectedCust ? `
            <button type="button" class="btn btn-sm btn-gold" id="hbClearCustPick">Filter Customer: ${esc(uiFilter.selectedCust)} &times;</button>
          ` : ''}
        </div>

        <div class="form-grid" style="grid-template-columns:1.5fr 1fr;gap:10px;margin-bottom:10px;">
          <input type="text" id="hbUnitSearch" value="${esc(uiFilter.unitSearch)}" placeholder="Cari Nopol, No. Rangka, Merk/Type, atau Provinsi..." />
          <select id="hbUnitStatus">
            <option value="ALL" ${uiFilter.unitStatus === 'ALL' ? 'selected' : ''}>Semua Status Unit</option>
            <option value="EKSTREM" ${uiFilter.unitStatus === 'EKSTREM' ? 'selected' : ''}>Ekstrem (&lt;3 Bln/10K KM)</option>
            <option value="TINGGI" ${uiFilter.unitStatus === 'TINGGI' ? 'selected' : ''}>Tinggi (3–4.5 Bln)</option>
            <option value="SEDANG" ${uiFilter.unitStatus === 'SEDANG' ? 'selected' : ''}>Sedang (4.5–6 Bln)</option>
            <option value="RENDAH" ${uiFilter.unitStatus === 'RENDAH' ? 'selected' : ''}>Rendah (&gt;6 Bln)</option>
            <option value="TELAT_PM" ${uiFilter.unitStatus === 'TELAT_PM' ? 'selected' : ''}>Telat PM (&gt;11.500 KM)</option>
            <option value="HAS_TIRE" ${uiFilter.unitStatus === 'HAS_TIRE' ? 'selected' : ''}>Pernah Ganti Ban</option>
            <option value="CEK_ODO" ${uiFilter.unitStatus === 'CEK_ODO' ? 'selected' : ''}>Anomali ODO (&gt;400 KM/Hr)</option>
            <option value="NO_ODO" ${uiFilter.unitStatus === 'NO_ODO' ? 'selected' : ''}>Belum Ada ODO</option>
          </select>
        </div>

        <div class="table-wrap" style="max-height:70vh;">
          <table>
            <thead>
              <tr>
                <th class="num">#</th>
                <th>No. Polisi</th>
                <th>Customer / Project</th>
                <th>Merk / Type</th>
                <th>Status</th>
                <th class="num">Odo Akhir</th>
                <th class="num">KM / Hr</th>
                <th class="num">10K KM (Bln)</th>
                <th class="num">Jml PM</th>
                <th class="num">Aktual PM (Bln)</th>
                <th class="num">Aktual PM (KM)</th>
                <th class="num">Ban Ke-1 (KM)</th>
                <th class="num">Interval Ban (KM)</th>
                <th class="num">Qty Ban</th>
                <th class="num">KM / Pcs Ban</th>
                <th>Status Habit &amp; Mitigasi</th>
              </tr>
            </thead>
            <tbody>
              ${filteredUnits.slice(0, 700).map((u, i) => `
                <tr class="unit-row-click" data-rk="${esc(u.noRangka)}" style="cursor:pointer;">
                  <td class="num nowrap">${i + 1}</td>
                  <td class="nowrap"><strong>${esc(u.nopol)}</strong><div style="font-size:10px;color:var(--text-dim);">${esc(u.noRangka)}</div></td>
                  <td>${esc(u.classCust)}</td>
                  <td>${esc(u.merkType)}</td>
                  <td class="nowrap">${esc(u.status)}</td>
                  <td class="num nowrap">${u.odoTerakhir > 0 ? formatNumber(u.odoTerakhir) : '-'}</td>
                  <td class="num nowrap">${u.kmHari > 0 ? formatNumber(u.kmHari, 1) : '-'}</td>
                  <td class="num nowrap"><strong>${u.bln10k > 0 ? formatNumber(u.bln10k, 1) : '-'}</strong></td>
                  <td class="num nowrap">${u.pmCount}</td>
                  <td class="num nowrap">${u.avgPmBln > 0 ? formatNumber(u.avgPmBln, 1) : '-'}</td>
                  <td class="num nowrap" style="${u.isLatePm ? 'color:#fca5a5;font-weight:700;' : ''}">${u.avgPmKm > 0 ? formatNumber(u.avgPmKm, 0) : '-'}</td>
                  <td class="num nowrap">${u.banKm1 > 0 ? formatNumber(u.banKm1, 0) : '-'}</td>
                  <td class="num nowrap"><strong>${u.banIntervalKm > 0 ? formatNumber(u.banIntervalKm, 0) : '-'}</strong></td>
                  <td class="num nowrap">${u.qtyBan}</td>
                  <td class="num nowrap">${u.kmPerBanPcs > 0 ? formatNumber(u.kmPerBanPcs, 0) : '-'}</td>
                  <td class="nowrap">
                    <span class="pill-risk ${u.risk.badge}">${esc(u.risk.label)}</span>
                    ${u.isLatePm ? '<span class="pill-risk badge-ekstrem" style="margin-left:4px;">TELAT PM</span>' : ''}
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="16" style="text-align:center;color:var(--text-muted);padding:18px;">Tidak ada unit yang cocok.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;

    bindDynamicEvents();
  }

  function openUnitModal(rk) {
    if (!stateData) return;
    const u = stateData.units.find(x => x.noRangka === rk);
    if (!u) return;
    document.getElementById('hbModalTitle').textContent = `${u.nopol} (${u.noRangka}) — ${u.merkType}`;
    document.getElementById('hbModalSub').textContent = `${u.classCust} | Status: ${u.status} | Avg ${formatNumber(u.kmHari, 1)} KM/Hr | 10K KM tiap ${formatNumber(u.bln10k, 1)} Bln`;

    const pmRows = (u.pmHistory || []).map(h => `
      <tr>
        <td class="nowrap">${esc(h.tgl)}</td>
        <td class="nowrap">${esc(h.noSpk)}</td>
        <td class="num nowrap">${h.odo > 0 ? formatNumber(h.odo) : '-'}</td>
        <td class="num nowrap">${formatRp(h.cost)}</td>
        <td>${esc(h.note)}</td>
      </tr>
    `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Belum ada histori PM Check (upload file RPR/SPK saat ini jika modal kosong).</td></tr>';

    const trRows = (u.tireHistory || []).map(h => `
      <tr>
        <td class="nowrap">${esc(h.tgl)}</td>
        <td class="nowrap">${esc(h.noSpk)}</td>
        <td class="num nowrap">${h.odo > 0 ? formatNumber(h.odo) : '-'}</td>
        <td class="num nowrap">${h.qty > 0 ? h.qty + ' pcs' : '-'}</td>
        <td class="num nowrap">${formatRp(h.cost)}</td>
        <td>${esc(h.note)}</td>
      </tr>
    `).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">Belum ada histori SPK Ban.</td></tr>';

    document.getElementById('hbModalBody').innerHTML = `
      <div class="callout" style="margin-bottom:10px;">
        <strong>Ringkasan Unit:</strong> Odo Awal ${formatNumber(u.odoAwal)} km &rarr; Odo Akhir ${formatNumber(u.odoTerakhir)} km |
        <strong>PM Check:</strong> ${u.pmCount}x (Avg ${formatNumber(u.avgPmBln, 1)} bln / ${formatNumber(u.avgPmKm, 0)} km) |
        <strong>Ganti Ban:</strong> ${u.banKejadian}x (${u.qtyBan} pcs, Interval ${formatNumber(u.banIntervalKm, 0)} km)
      </div>
      <div class="card-title" style="font-size:13px;margin:8px 0 6px;">Histori PM Check (${u.pmHistory ? u.pmHistory.length : 0} terbaru)</div>
      <div class="table-wrap" style="max-height:220px;margin-bottom:12px;">
        <table><thead><tr><th>Tanggal</th><th>No. SPK/RPR</th><th class="num">Odometer</th><th class="num">Biaya</th><th>Pekerjaan</th></tr></thead><tbody>${pmRows}</tbody></table>
      </div>
      <div class="card-title" style="font-size:13px;margin:8px 0 6px;">Histori SPK / RPR Ban (${u.tireHistory ? u.tireHistory.length : 0} terbaru)</div>
      <div class="table-wrap" style="max-height:220px;">
        <table><thead><tr><th>Tanggal</th><th>No. SPK/RPR</th><th class="num">Odometer</th><th class="num">Qty Ban</th><th class="num">Biaya</th><th>Pekerjaan</th></tr></thead><tbody>${trRows}</tbody></table>
      </div>
    `;
    document.getElementById('hbUnitModal').classList.add('open');
  }

  function bindDynamicEvents() {
    document.querySelectorAll('[data-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        uiFilter.view = btn.getAttribute('data-view');
        render();
      });
    });

    const elSearch = document.getElementById('hbSearchCust');
    if (elSearch) {
      elSearch.addEventListener('input', e => {
        uiFilter.search = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const reEl = document.getElementById('hbSearchCust');
        if (reEl) { reEl.focus(); reEl.setSelectionRange(pos, pos); }
      });
    }
    const elSeg = document.getElementById('hbSegFilter');
    if (elSeg) elSeg.addEventListener('change', e => { uiFilter.segment = e.target.value; render(); });
    const elRisk = document.getElementById('hbRiskFilter');
    if (elRisk) elRisk.addEventListener('change', e => { uiFilter.risk = e.target.value; render(); });
    const elSort = document.getElementById('hbSortCust');
    if (elSort) elSort.addEventListener('change', e => { uiFilter.sort = e.target.value; render(); });

    document.querySelectorAll('.cust-hl-card, .cust-row-click').forEach(el => {
      el.addEventListener('click', () => {
        const cust = el.getAttribute('data-cust');
        uiFilter.selectedCust = (uiFilter.selectedCust === cust) ? '' : cust;
        render();
      });
    });

    const clrCust = document.getElementById('hbClearCustPick');
    if (clrCust) clrCust.addEventListener('click', () => { uiFilter.selectedCust = ''; render(); });

    const elUSearch = document.getElementById('hbUnitSearch');
    if (elUSearch) {
      elUSearch.addEventListener('input', e => {
        uiFilter.unitSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const reEl = document.getElementById('hbUnitSearch');
        if (reEl) { reEl.focus(); reEl.setSelectionRange(pos, pos); }
      });
    }
    const elUStat = document.getElementById('hbUnitStatus');
    if (elUStat) elUStat.addEventListener('change', e => { uiFilter.unitStatus = e.target.value; render(); });

    document.querySelectorAll('.unit-row-click').forEach(tr => {
      tr.addEventListener('click', () => openUnitModal(tr.getAttribute('data-rk')));
    });
  }

  async function handleClosingFile(file) {
    try {
      const res = await readSpreadsheetFile(file, ['umd']);
      if (!res.workbook) {
        toast('File ini bukan workbook multi-sheet (.xlsx). Gunakan slot UMD atau RPR terpisah.', true);
        return;
      }
      const wb = res.workbook;
      const umdSheet = wb.SheetNames.find(n => n.toLowerCase().includes('umd'));
      const spkSheet = wb.SheetNames.find(n => n.toLowerCase().includes('detail spk') || n.toLowerCase().includes('spk'));
      if (!umdSheet) throw new Error('Sheet UMD tidak ditemukan di workbook.');
      const umdRows = window.XLSX.utils.sheet_to_json(wb.Sheets[umdSheet], { header: 1, defval: '' });
      rawUmd = parseUmdFromRows(umdRows, `${file.name} [${umdSheet}]`);

      if (spkSheet) {
        const spkRows = window.XLSX.utils.sheet_to_json(wb.Sheets[spkSheet], { header: 1, defval: '' });
        rawSpk = parseSpkFromRows(spkRows, `${file.name} [${spkSheet}]`);
      }
      buildAnalytics();
      render();
      toast(`Berhasil memuat ${stateData.units.length} unit & ${formatNumber(stateData.meta.totalDocs)} SPK/RPR dari ${file.name}!`);
    } catch (err) {
      toast(err.message || 'Gagal membaca REPORTCLOSING.', true);
    }
  }

  async function handleUmdUpload(file) {
    try {
      const res = await readSpreadsheetFile(file, ['umd']);
      rawUmd = parseUmdFromRows(res.rows, `${file.name} (${res.sheetName})`);
      // Also auto-read Detail SPK if user accidentally dropped REPORTCLOSING here
      if (res.workbook) {
        const spkSheet = res.workbook.SheetNames.find(n => n.toLowerCase().includes('detail spk'));
        if (spkSheet && !rawSpk) {
          const spkRows = window.XLSX.utils.sheet_to_json(res.workbook.Sheets[spkSheet], { header: 1, defval: '' });
          rawSpk = parseSpkFromRows(spkRows, `${file.name} [${spkSheet}]`);
        }
      }
      buildAnalytics();
      render();
      toast(`UMD dimuat: ${rawUmd.rows.length} unit.`);
    } catch (err) {
      toast(err.message || 'Gagal membaca file UMD.', true);
    }
  }

  async function handleRprUpload(file) {
    try {
      const res = await readSpreadsheetFile(file, ['detail spk', 'spk', 'repair', 'sheet1']);
      rawSpk = parseSpkFromRows(res.rows, `${file.name} (${res.sheetName})`);
      if (rawUmd) {
        buildAnalytics();
        render();
        toast(`RPR/SPK dimuat: ${formatNumber(rawSpk.totalDocs)} dokumen & digabungkan ke UMD.`);
      } else {
        toast(`RPR/SPK dimuat (${formatNumber(rawSpk.totalDocs)} dokumen). Sekarang upload file UMD agar analisa per customer tampil lengkap.`);
      }
    } catch (err) {
      toast(err.message || 'Gagal membaca file RPR/SPK.', true);
    }
  }

  function exportCsv() {
    if (!stateData) return;
    const rows = [
      ['Customer / Project', 'Segmen', 'Qty Unit', 'Unit Ada ODO', 'Avg KM/Hari', 'Sentuh 10.000 KM (Bln)', 'Unit Pernah PM', 'Total SPK PM', 'Avg Interval PM (Bln)', 'Avg Interval PM (KM)', 'Unit Ganti Ban', 'Total Qty Ban', 'Ban Ke-1 (KM)', 'Avg Interval Ban (KM)', 'Avg KM / Pcs Ban', 'Level Risiko', 'Mitigasi']
    ];
    for (const c of getFilteredCustomers()) {
      rows.push([
        c.name, c.segmen, c.qtyUnit, c.odoCount,
        c.avgKmHari.toFixed(1), c.sentuh10kBln.toFixed(1),
        c.pmUnitsCount, c.totalSpkPm, c.avgPmBln.toFixed(1), Math.round(c.avgPmKm),
        c.banUnitsCount, c.totalQtyBan, Math.round(c.avgBanKm1), Math.round(c.avgBanInterval), Math.round(c.avgKmPerBan),
        c.risk.label, c.mitigasi
      ]);
    }
    downloadCSV(`KALLA_Habit_Customer_Mitigasi_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    toast('CSV Rekap Habit Customer berhasil didownload.');
  }

  function exportPdf() {
    if (!stateData) return;
    const custs = getFilteredCustomers();
    const tbody = custs.map((c, idx) => {
      const cls = c.risk.code === 'EKSTREM' ? 'row-late' : (c.risk.code === 'TINGGI' ? 'row-urgent' : '');
      return `<tr class="${cls}">
        <td class="num">${idx + 1}</td>
        <td><strong>${esc(c.name)}</strong><br/><span style="font-size:8.5px;color:#475569;">${esc(c.segmen)} &bull; ${c.qtyUnit} unit</span></td>
        <td class="num">${c.avgKmHari > 0 ? formatNumber(c.avgKmHari, 1) : '-'}</td>
        <td class="num"><strong>${c.sentuh10kBln > 0 ? formatNumber(c.sentuh10kBln, 1) + ' bln' : '-'}</strong></td>
        <td class="num">${c.avgPmBln > 0 ? formatNumber(c.avgPmBln, 1) + ' bln / ' + formatNumber(c.avgPmKm, 0) + ' km' : '-'}</td>
        <td class="num">${c.avgBanKm1 > 0 ? formatNumber(c.avgBanKm1, 0) : '-'}</td>
        <td class="num"><strong>${c.avgBanInterval > 0 ? formatNumber(c.avgBanInterval, 0) : '-'}</strong> (${c.totalQtyBan} pcs)</td>
        <td><strong>${esc(c.risk.label)}</strong><br/><span style="font-size:8.5px;">${esc(c.mitigasi)}</span></td>
      </tr>`;
    }).join('');

    printDocument(
      'Analisa Habit Service (PM Check 10.000 KM) & Pergantian Ban Per Customer',
      `<h2>Highlight Habit Pemakaian, PM Check &amp; Ban Per Customer / Project (${custs.length} Customer)</h2>
       <table>
         <thead>
           <tr>
             <th class="num">#</th>
             <th>Customer / Project</th>
             <th class="num">KM / Hr</th>
             <th class="num">Sentuh 10K</th>
             <th class="num">Aktual PM Check</th>
             <th class="num">Ban Ke-1 (KM)</th>
             <th class="num">Interval Ban (KM)</th>
             <th>Level Risiko &amp; Mitigasi Operasional</th>
           </tr>
         </thead>
         <tbody>${tbody}</tbody>
       </table>`
    );
  }

  document.addEventListener('DOMContentLoaded', () => {
    loadFromStorage();
    render();

    document.getElementById('hbFileClosing').addEventListener('change', e => {
      if (e.target.files[0]) handleClosingFile(e.target.files[0]);
      e.target.value = '';
    });
    document.getElementById('hbFileUmd').addEventListener('change', e => {
      if (e.target.files[0]) handleUmdUpload(e.target.files[0]);
      e.target.value = '';
    });
    document.getElementById('hbFileRpr').addEventListener('change', e => {
      if (e.target.files[0]) handleRprUpload(e.target.files[0]);
      e.target.value = '';
    });
    document.getElementById('hbExportCsvBtn').addEventListener('click', exportCsv);
    document.getElementById('hbExportPdfBtn').addEventListener('click', exportPdf);
    document.getElementById('hbClearBtn').addEventListener('click', () => {
      rawUmd = null;
      rawSpk = null;
      stateData = null;
      localStorage.removeItem(STORAGE_KEY);
      render();
      toast('Data dashboard habit telah di-reset.');
    });

    const modal = document.getElementById('hbUnitModal');
    document.getElementById('hbCloseModalBtn').addEventListener('click', () => modal.classList.remove('open'));
    modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('open'); });
  });
})();

