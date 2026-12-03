/* js/mod-reminders.js - Reminder Surat/KIR & Reminder Service (10.000 KM / 6 Bulan + Odoo RPR Sync + 1-Click Renewal) */
window.KallaModReminders = (() => {
  const {
    formatRp, formatNumber, esc, parseDateSmart, toISODate,
    formatDateId, daysDiffFromToday, addMonths, readSpreadsheetFile,
    downloadCSV, printDocument, copyText, toast
  } = window.KallaUtils;
  const Store = window.KallaStore;

  let mountedSurat = false;
  let mountedService = false;
  let editSuratId = null;
  let editServiceId = null;

  function statusFromDays(days) {
    if (days === null) return { label: 'TIDAK DIKETAHUI', cls: 'badge-yellow', rowCls: '', key: 'unknown' };
    if (days < 0) return { label: 'TELAT', cls: 'badge-red', rowCls: 'row-late', key: 'late' };
    if (days <= 30) return { label: 'MENDESAK', cls: 'badge-yellow', rowCls: 'row-urgent', key: 'urgent' };
    if (days <= 60) return { label: 'WASPADA', cls: 'badge-yellow', rowCls: 'row-warning', key: 'warn' };
    return { label: 'AMAN', cls: 'badge-green', rowCls: '', key: 'ok' };
  }

  function fmtDaysText(days) {
    if (days === null) return '-';
    if (days < 0) return `${days} hari (TELAT)`;
    if (days === 0) return '0 hari (HARI INI)';
    return `${days} hari`;
  }

  function addYearsIso(dateStr, years) {
    const dt = parseDateSmart(dateStr) || new Date();
    const out = addMonths(dt, years * 12);
    return toISODate(out);
  }

  /* ==================== SURAT & KIR MODULE ==================== */
  function renderSuratMarkup(root) {
    root.innerHTML = `
      <div class="kpi-strip">
        <div class="kpi-card accent-red"><div class="kpi-label">Surat TELAT</div><div class="kpi-value num" id="srCountLate">0</div></div>
        <div class="kpi-card accent-gold"><div class="kpi-label">Mendesak (&le;30 hr)</div><div class="kpi-value num" id="srCountUrgent">0</div></div>
        <div class="kpi-card accent-blue"><div class="kpi-label">Estimasi Tagihan &le;60 Hr</div><div class="kpi-value num" id="srNominalSoon">Rp 0</div></div>
        <div class="kpi-card accent-green"><div class="kpi-label">Grand Total Semua</div><div class="kpi-value num" id="srNominalAll">Rp 0</div></div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Input &amp; Import Reminder Surat / KIR</div>
            <div class="card-sub" id="srFormMode">Mode: Tambah Baru</div>
          </div>
          <span class="tag green">Pajak &amp; KIR</span>
        </div>
        <div class="grid-equal" style="align-items:start;">
          <form id="srForm">
            <div class="form-grid cols-3">
              <div class="field"><label for="srUnit">Nama Unit / Customer</label><input id="srUnit" type="text" required placeholder="Contoh: Avanza / PT JMTO" /></div>
              <div class="field"><label for="srPlate">No. Polisi</label><input id="srPlate" type="text" required placeholder="L 1234 XX" /></div>
              <div class="field">
                <label for="srDocType">Jenis Surat</label>
                <select id="srDocType" required>
                  <option value="Pajak Tahunan">Pajak Tahunan (+1 Thn)</option>
                  <option value="Plat 5 Tahunan">Plat 5 Tahunan (+5 Thn)</option>
                  <option value="KIR / Uji Berkala">KIR / Uji Berkala (+6 Bln)</option>
                  <option value="SIO / SIM / Surat Izin">SIO / SIM / Surat Izin (+1 Thn)</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
            </div>
            <div class="form-grid cols-3" style="align-items:end;">
              <div class="field"><label for="srDueDate">Tanggal Jatuh Tempo</label><input id="srDueDate" type="date" required /></div>
              <div class="field"><label for="srAmount">Estimasi Biaya (Rp)</label><input id="srAmount" type="number" min="0" placeholder="0" /></div>
              <div class="btn-row">
                <button type="submit" class="btn btn-primary">Simpan Data</button>
                <button type="button" class="btn" id="srCancelBtn">Batal Edit</button>
              </div>
            </div>
          </form>

          <div style="border-left:1px solid var(--border-subtle);padding-left:16px;">
            <div class="card-title" style="font-size:12.5px;margin-bottom:4px;">Import Massal (CSV / Excel)</div>
            <div class="hint" style="margin-bottom:8px;">Auto-deteksi kolom header atau urutan: Unit, Plat, Jenis, Jatuh Tempo, Nominal.</div>
            <div class="btn-row" style="flex-wrap:wrap;gap:6px;">
              <input type="file" id="srCsvInput" accept=".csv,.xlsx,.xls" style="max-width:300px;" />
              <button type="button" class="btn btn-sm" id="srTemplateBtn">Download Template CSV</button>
              <button type="button" class="btn btn-sm btn-danger" id="srClearBtn">Kosongkan Semua</button>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Daftar Monitoring Surat &amp; KIR</div>
            <div class="card-sub" id="srSummarySub">Total: 0</div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-sm btn-primary" id="srCopyWaBtn">Copy Urgent WA</button>
            <button type="button" class="btn btn-sm btn-gold" id="srExportCsvBtn">Export &le;60 Hr CSV</button>
            <button type="button" class="btn btn-sm btn-gold" id="srExportPdfBtn">Download PDF</button>
          </div>
        </div>

        <div class="form-grid" style="margin-bottom:10px;">
          <input type="text" id="srSearch" placeholder="Cari Unit, Plat, atau Jenis..." />
          <select id="srStatusFilter">
            <option value="">Semua Status</option>
            <option value="late">TELAT</option>
            <option value="urgent">MENDESAK (&le;30 hr)</option>
            <option value="warn">WASPADA (31–60 hr)</option>
            <option value="ok">AMAN (&gt;60 hr)</option>
          </select>
        </div>

        <div class="table-wrap" style="max-height:70vh;">
          <table>
            <thead>
              <tr>
                <th>#</th><th>Unit</th><th>Plat</th><th>Jenis</th><th>Jatuh Tempo</th><th>Sisa Hari</th><th>Status</th><th class="num">Nominal</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody id="srTbody"></tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderSuratTable() {
    if (!mountedSurat) return;
    const list = Store.getSurat();
    const q = (document.getElementById('srSearch').value || '').toLowerCase().trim();
    const sf = document.getElementById('srStatusFilter').value;

    let late = 0, urgent = 0, soonNominal = 0, grandNominal = 0;
    list.forEach(r => {
      const d = daysDiffFromToday(r.dueDate);
      const amt = Number(r.amount || 0);
      if (amt > 0) grandNominal += amt;
      if (d !== null) {
        if (d < 0) late++;
        else if (d <= 30) urgent++;
        if (d <= 60 && amt > 0) soonNominal += amt;
      }
    });

    document.getElementById('srCountLate').textContent = late;
    document.getElementById('srCountUrgent').textContent = urgent;
    document.getElementById('srNominalSoon').textContent = formatRp(soonNominal);
    document.getElementById('srNominalAll').textContent = formatRp(grandNominal);

    const rows = list
      .map(r => {
        const d = daysDiffFromToday(r.dueDate);
        return { ...r, days: d, st: statusFromDays(d) };
      })
      .filter(r => {
        if (q && !(r.unitName + ' ' + r.plateNumber + ' ' + r.docType).toLowerCase().includes(q)) return false;
        if (sf && r.st.key !== sf) return false;
        return true;
      })
      .sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999));

    document.getElementById('srSummarySub').textContent = `Total: ${list.length} | Ditampilkan: ${rows.length}`;
    const tbody = document.getElementById('srTbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-dim);padding:16px;">Belum ada data surat/KIR atau tidak cocok filter.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((r, i) => `
      <tr class="${r.st.rowCls}">
        <td>${i + 1}</td>
        <td>${esc(r.unitName)}</td>
        <td class="nowrap"><strong>${esc(r.plateNumber)}</strong></td>
        <td class="nowrap">${esc(r.docType)}</td>
        <td class="nowrap">${formatDateId(r.dueDate)}</td>
        <td class="nowrap">${fmtDaysText(r.days)}</td>
        <td class="nowrap"><span class="badge ${r.st.cls}">${r.st.label}</span></td>
        <td class="num nowrap">${r.amount ? formatRp(r.amount) : '-'}</td>
        <td class="nowrap">
          <div class="btn-row" style="gap:4px;flex-wrap:nowrap;">
            <button type="button" class="btn btn-sm btn-primary" data-sr-renew="${esc(r.id)}" title="Perpanjang masa berlaku otomatis">Perpanjang</button>
            <button type="button" class="btn btn-sm" data-sr-edit="${esc(r.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-danger" data-sr-del="${esc(r.id)}">Hapus</button>
          </div>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-sr-renew]').forEach(b => b.addEventListener('click', () => {
      const id = b.getAttribute('data-sr-renew');
      const listAll = Store.getSurat();
      const idx = listAll.findIndex(x => x.id === id);
      if (idx === -1) return;
      const it = listAll[idx];
      const dt = (it.docType || '').toLowerCase();
      let nextDue = '';
      let cycleLabel = '+1 thn';
      if (dt.includes('kir') || dt.includes('uji')) {
        nextDue = toISODate(addMonths(parseDateSmart(it.dueDate) || new Date(), 6));
        cycleLabel = '+6 bln';
      } else if (dt.includes('5 tahun') || dt.includes('plat')) {
        nextDue = addYearsIso(it.dueDate, 5);
        cycleLabel = '+5 thn';
      } else {
        nextDue = addYearsIso(it.dueDate, 1);
      }
      listAll[idx] = { ...it, dueDate: nextDue };
      Store.saveSurat(listAll);
      renderSuratTable();
      toast(`${it.plateNumber} (${it.docType}) diperpanjang ${cycleLabel} → JT ${formatDateId(nextDue)}`);
    }));

    tbody.querySelectorAll('[data-sr-edit]').forEach(b => b.addEventListener('click', () => startEditSurat(b.getAttribute('data-sr-edit'))));
    tbody.querySelectorAll('[data-sr-del]').forEach(b => b.addEventListener('click', () => {
      if (!confirm('Hapus item ini?')) return;
      Store.saveSurat(Store.getSurat().filter(x => x.id !== b.getAttribute('data-sr-del')));
      renderSuratTable();
    }));
  }

  function startEditSurat(id) {
    const it = Store.getSurat().find(x => x.id === id);
    if (!it) return;
    editSuratId = id;
    document.getElementById('srUnit').value = it.unitName || '';
    document.getElementById('srPlate').value = it.plateNumber || '';
    document.getElementById('srDocType').value = it.docType || 'Lainnya';
    document.getElementById('srDueDate').value = toISODate(it.dueDate);
    document.getElementById('srAmount').value = it.amount || '';
    document.getElementById('srFormMode').textContent = 'Mode: Edit Data';
  }

  function resetSuratForm() {
    editSuratId = null;
    document.getElementById('srForm').reset();
    document.getElementById('srFormMode').textContent = 'Mode: Tambah Baru';
  }

  function bindSuratEvents() {
    document.getElementById('srForm').addEventListener('submit', e => {
      e.preventDefault();
      const obj = {
        unitName: document.getElementById('srUnit').value.trim(),
        plateNumber: document.getElementById('srPlate').value.trim(),
        docType: document.getElementById('srDocType').value,
        dueDate: document.getElementById('srDueDate').value,
        amount: Math.max(0, Number(document.getElementById('srAmount').value || 0))
      };
      const list = Store.getSurat();
      if (editSuratId) {
        const idx = list.findIndex(x => x.id === editSuratId);
        if (idx !== -1) list[idx] = { ...list[idx], ...obj };
      } else {
        obj.id = 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
        list.push(obj);
      }
      Store.saveSurat(list);
      resetSuratForm();
      renderSuratTable();
      toast('Data surat/KIR disimpan.');
    });

    document.getElementById('srCancelBtn').addEventListener('click', resetSuratForm);
    document.getElementById('srSearch').addEventListener('input', renderSuratTable);
    document.getElementById('srStatusFilter').addEventListener('change', renderSuratTable);

    document.getElementById('srTemplateBtn').addEventListener('click', () => {
      downloadCSV('Template_Reminder_Surat_KIR_KALLA.csv', [
        ['Unit / Customer', 'No. Polisi', 'Jenis Surat', 'Jatuh Tempo (YYYY-MM-DD)', 'Estimasi Biaya'],
        ['Avanza / PT JMTO', 'B 9123 KLA', 'Pajak Tahunan', toISODate(addMonths(new Date(), 1)), 2850000],
        ['Wingbox Axor / Logistik', 'DD 8001 UF', 'KIR / Uji Berkala', toISODate(addMonths(new Date(), 2)), 750000]
      ]);
    });

    document.getElementById('srClearBtn').addEventListener('click', () => {
      if (!confirm('Hapus SEMUA data Reminder Surat & KIR?')) return;
      Store.saveSurat([]);
      renderSuratTable();
    });

    document.getElementById('srCsvInput').addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const res = await readSpreadsheetFile(f);
        const rows = res.rows;
        if (rows.length <= 1) return toast('File kosong atau hanya header.', true);
        const hdr = rows[0].map(h => String(h || '').trim().toLowerCase());
        let iUnit = hdr.findIndex(h => h.includes('unit') || h.includes('cust') || h.includes('nama'));
        let iPlate = hdr.findIndex(h => h.includes('plat') || h.includes('polisi') || h.includes('nopol') || h.includes('reg'));
        let iDoc = hdr.findIndex(h => h.includes('jenis') || h.includes('doc') || h.includes('surat') || h.includes('tipe'));
        let iDue = hdr.findIndex(h => h.includes('tempo') || h.includes('due') || h.includes('exp') || h.includes('jt') || h.includes('tgl') || h.includes('tanggal'));
        let iAmt = hdr.findIndex(h => h.includes('nom') || h.includes('biaya') || h.includes('est') || h.includes('cost'));
        if (iUnit < 0) iUnit = 0;
        if (iPlate < 0) iPlate = 1;
        if (iDoc < 0) iDoc = 2;
        if (iDue < 0) iDue = 3;
        if (iAmt < 0) iAmt = 4;

        const items = [];
        for (let i = 1; i < rows.length; i++) {
          const cols = rows[i];
          if (!cols || cols.length < 4) continue;
          const unitName = String(cols[iUnit] || '').trim();
          const plateNumber = String(cols[iPlate] || '').trim();
          const rawDoc = String(cols[iDoc] || '').trim();
          const dueIso = toISODate(parseDateSmart(cols[iDue]));
          const amt = Number(String(cols[iAmt] || '0').replace(/[^\d]/g, '')) || 0;
          if ((!unitName && !plateNumber) || !dueIso) continue;
          let docType = rawDoc || 'Lainnya';
          const low = docType.toLowerCase();
          if (low.includes('pajak') && low.includes('tahun')) docType = 'Pajak Tahunan';
          else if (low.includes('plat') || low.includes('stnk') || low.includes('5 th')) docType = 'Plat 5 Tahunan';
          else if (low.includes('kir') || low.includes('uji')) docType = 'KIR / Uji Berkala';
          else if (low.includes('sio') || low.includes('sim') || low.includes('izin')) docType = 'SIO / SIM / Surat Izin';
          items.push({ id: 'id-' + Date.now() + '-' + i, unitName, plateNumber, docType, dueDate: dueIso, amount: amt });
        }
        if (!items.length) return toast('Tidak ada baris valid.', true);
        const replace = confirm(`Terbaca ${items.length} baris valid.\nOK = GANTI data lama\nCancel = TAMBAH ke bawah`);
        Store.saveSurat(replace ? items : Store.getSurat().concat(items));
        renderSuratTable();
        toast(`Import selesai (${items.length} baris).`);
      } catch (err) {
        toast(err.message || 'Gagal import file.', true);
      }
      e.target.value = '';
    });

    document.getElementById('srCopyWaBtn').addEventListener('click', () => {
      const urgent = Store.getSurat()
        .map(r => ({ ...r, days: daysDiffFromToday(r.dueDate) }))
        .filter(r => r.days !== null && r.days <= 60)
        .sort((a, b) => a.days - b.days);
      if (!urgent.length) return toast('Tidak ada surat TELAT / <=60 hari.', true);
      const lines = ['📋 *REMINDER PAJAK / PLAT / KIR (<=60 HARI)*', ''];
      urgent.forEach((r, idx) => {
        lines.push(`${idx + 1}. *${r.plateNumber}* (${r.unitName}) • ${r.docType} → JT ${formatDateId(r.dueDate)} (${fmtDaysText(r.days)}) ${r.amount ? '| ' + formatRp(r.amount) : ''}`);
      });
      copyText(lines.join('\n'));
    });

    document.getElementById('srExportCsvBtn').addEventListener('click', () => {
      const due = Store.getSurat()
        .map(r => ({ ...r, days: daysDiffFromToday(r.dueDate) }))
        .filter(r => r.days !== null && r.days <= 60)
        .sort((a, b) => a.days - b.days);
      if (!due.length) return toast('Tidak ada data TELAT / <=60 hari.', true);
      const rows = [['Unit', 'Plat', 'Jenis', 'Jatuh Tempo', 'Sisa Hari', 'Status', 'Nominal']];
      due.forEach(r => rows.push([r.unitName, r.plateNumber, r.docType, formatDateId(r.dueDate), r.days, statusFromDays(r.days).label, r.amount || 0]));
      downloadCSV('KALLA_Reminder_Surat_60Hari.csv', rows);
    });

    document.getElementById('srExportPdfBtn').addEventListener('click', () => {
      const due = Store.getSurat()
        .map(r => ({ ...r, days: daysDiffFromToday(r.dueDate) }))
        .filter(r => r.days !== null && r.days <= 60)
        .sort((a, b) => a.days - b.days);
      if (!due.length) return toast('Tidak ada data TELAT / <=60 hari.', true);
      const sumAmt = due.reduce((acc, r) => acc + Number(r.amount || 0), 0);
      const trs = due.map((r, i) => {
        const st = statusFromDays(r.days);
        return `<tr class="${st.rowCls}"><td>${i + 1}</td><td>${esc(r.unitName)}</td><td><strong>${esc(r.plateNumber)}</strong></td><td>${esc(r.docType)}</td><td>${formatDateId(r.dueDate)}</td><td>${fmtDaysText(r.days)}</td><td><strong>${st.label}</strong></td><td class="num">${formatRp(r.amount || 0)}</td></tr>`;
      }).join('');
      printDocument('Monitoring Reminder Pajak, STNK & KIR (Telat & <= 60 Hari)', `
        <p style="margin:0 0 8px;">Total Urgent/Waspada: <strong>${due.length} dokumen</strong> &bull; Total Estimasi Biaya: <strong>${formatRp(sumAmt)}</strong></p>
        <table><thead><tr><th>#</th><th>Unit / Customer</th><th>No. Polisi</th><th>Jenis Surat</th><th>Jatuh Tempo</th><th>Sisa Hari</th><th>Status</th><th class="num">Nominal</th></tr></thead><tbody>${trs}</tbody></table>
      `);
    });
  }

  /* ==================== REMINDER SERVICE MODULE ==================== */
  function computeServiceStatus(item) {
    const intKm = Number(item.intervalKm || 10000);
    const intMo = Number(item.intervalMonths || 6);
    const lastKm = Number(item.lastServiceKm || 0);
    const dueKm = lastKm + intKm;
    const lastDt = parseDateSmart(item.lastServiceDate);
    const dueDt = lastDt ? addMonths(lastDt, intMo) : null;
    const days = dueDt ? daysDiffFromToday(dueDt) : null;

    // Estimate today's odometer based on elapsed days * daily km habit (default 55 km/day)
    const dailyKm = Number(item.kmPerDay || 55);
    let elapsedDays = 0;
    if (lastDt) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const l = new Date(lastDt.getTime());
      l.setHours(0, 0, 0, 0);
      elapsedDays = Math.max(0, Math.round((today.getTime() - l.getTime()) / 86400000));
    }
    const estCurrentKm = lastKm > 0 ? Math.round(lastKm + elapsedDays * dailyKm) : 0;
    const estKmRemaining = dueKm - estCurrentKm;
    const estKmOver = lastKm > 0 && estCurrentKm >= dueKm;

    const st = statusFromDays(days);
    // Escalate status if projected KM already crossed +10,000 km even if 6-month calendar date hasn't expired
    if (estKmOver && st.key === 'ok') {
      return { dueKm, dueDt, days, estCurrentKm, estKmOver, estKmRemaining, dailyKm, label: 'DUE KM (10K)', cls: 'badge-yellow', rowCls: 'row-urgent', key: 'urgent' };
    }
    return { dueKm, dueDt, days, estCurrentKm, estKmOver, estKmRemaining, dailyKm, ...st };
  }

  function renderServiceMarkup(root) {
    root.innerHTML = `
      <div class="kpi-strip">
        <div class="kpi-card accent-red"><div class="kpi-label">Service TELAT</div><div class="kpi-value num" id="svCountLate">0</div></div>
        <div class="kpi-card accent-gold"><div class="kpi-label">Mendesak (&le;30 hr / Tembus 10K)</div><div class="kpi-value num" id="svCountUrgent">0</div></div>
        <div class="kpi-card accent-blue"><div class="kpi-label">Waspada (31–60 hr)</div><div class="kpi-value num" id="svCountWarn">0</div></div>
        <div class="kpi-card accent-green"><div class="kpi-label">Total Armada Dimonitor</div><div class="kpi-value num" id="svCountAll">0</div></div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Input &amp; Sinkron Reminder Service</div>
            <div class="card-sub" id="svFormMode">Mode: Tambah Baru</div>
          </div>
          <span class="tag green">10K KM / 6 Bln</span>
        </div>
        <div class="grid-equal" style="align-items:start;">
          <form id="svForm">
            <div class="form-grid cols-3">
              <div class="field"><label for="svUnit">Customer / Nama Unit</label><input id="svUnit" type="text" required placeholder="PT JMTO / Avanza" /></div>
              <div class="field"><label for="svPlate">No. Polisi</label><input id="svPlate" type="text" required placeholder="B 9123 KLA" /></div>
              <div class="field"><label for="svLastKm">KM Service Terakhir</label><input id="svLastKm" type="number" required placeholder="45000" /></div>
            </div>
            <div class="form-grid cols-3" style="align-items:end;">
              <div class="field"><label for="svLastDate">Tgl Service Terakhir</label><input id="svLastDate" type="date" required /></div>
              <div class="form-grid cols-3" style="grid-template-columns:1.35fr 0.8fr 0.85fr;gap:8px;">
                <div class="field"><label for="svIntKm">Int. KM</label><input id="svIntKm" type="number" value="10000" /></div>
                <div class="field"><label for="svIntMonths">Int. Bln</label><input id="svIntMonths" type="number" value="6" /></div>
                <div class="field"><label for="svDailyKm">KM/Hr</label><input id="svDailyKm" type="number" value="55" /></div>
              </div>
              <div class="btn-row">
                <button type="submit" class="btn btn-primary">Simpan Data</button>
                <button type="button" class="btn" id="svCancelBtn">Batal Edit</button>
              </div>
            </div>
          </form>

          <div style="border-left:1px solid var(--border-subtle);padding-left:16px;">
            <div class="card-title" style="font-size:12.5px;margin-bottom:4px;">Sinkron Otomatis dari Odoo RPR / Excel SPK</div>
            <div class="hint" style="margin-bottom:8px;">Bisa langsung upload <strong>Repair Job Card (.xlsx)</strong> Odoo atau tarik otomatis data PM terakhir dari Tab 2!</div>
            <div class="btn-row" style="flex-wrap:wrap;gap:6px;">
              <button type="button" class="btn btn-sm btn-primary" id="svSyncTab2Btn">&#9889; Tarik Data dari Tab 2 (RPR)</button>
              <input type="file" id="svCsvInput" accept=".csv,.xlsx,.xls" style="max-width:290px;" />
              <button type="button" class="btn btn-sm btn-danger" id="svClearBtn">Reset Semua</button>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Jadwal Service Berkala (Mana Lebih Dulu: 10.000 KM / 6 Bln)</div>
            <div class="card-sub" id="svSummarySub">Total: 0</div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-sm btn-primary" id="svCopyWaBtn">Copy Urgent WA</button>
            <button type="button" class="btn btn-sm btn-gold" id="svExportCsvBtn">Export Non-Aman CSV</button>
            <button type="button" class="btn btn-sm btn-gold" id="svExportPdfBtn">Download PDF</button>
          </div>
        </div>

        <div class="form-grid" style="margin-bottom:10px;">
          <input type="text" id="svSearch" placeholder="Cari Nopol atau Customer..." />
          <select id="svStatusFilter">
            <option value="">Semua Status</option>
            <option value="late">TELAT</option>
            <option value="urgent">MENDESAK / DUE 10K KM</option>
            <option value="warn">WASPADA (31–60 hr)</option>
            <option value="ok">AMAN</option>
          </select>
        </div>

        <div class="table-wrap" style="max-height:70vh;">
          <table>
            <thead>
              <tr>
                <th>#</th><th>No. Polisi</th><th>Customer / Unit</th><th class="num">KM Terakhir</th><th class="num">Est. ODO Skrg</th><th>Last Service</th><th class="num">Next KM</th><th>Due Date</th><th>Sisa Hari</th><th>Status</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody id="svTbody"></tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderServiceTable() {
    if (!mountedService) return;
    const list = Store.getServices();
    const q = (document.getElementById('svSearch').value || '').toLowerCase().trim();
    const sf = document.getElementById('svStatusFilter').value;

    let late = 0, urgent = 0, warn = 0;
    const enriched = list.map(r => {
      const st = computeServiceStatus(r);
      if (st.key === 'late') late++;
      else if (st.key === 'urgent') urgent++;
      else if (st.key === 'warn') warn++;
      return { ...r, st };
    });

    document.getElementById('svCountLate').textContent = late;
    document.getElementById('svCountUrgent').textContent = urgent;
    document.getElementById('svCountWarn').textContent = warn;
    document.getElementById('svCountAll').textContent = list.length;

    const rows = enriched
      .filter(r => {
        if (q && !(r.plateNumber + ' ' + r.unitName + ' ' + (r.brandType || '')).toLowerCase().includes(q)) return false;
        if (sf && r.st.key !== sf) return false;
        return true;
      })
      .sort((a, b) => (a.st.days ?? 99999) - (b.st.days ?? 99999));

    document.getElementById('svSummarySub').textContent = `Total: ${list.length} | Ditampilkan: ${rows.length}`;
    const tbody = document.getElementById('svTbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;color:var(--text-dim);padding:16px;">Belum ada jadwal service. Upload Repair Job Card / CSV atau tarik langsung dari Tab 2.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.slice(0, 300).map((r, i) => `
      <tr class="${r.st.rowCls}">
        <td>${i + 1}</td>
        <td class="nowrap"><strong>${esc(r.plateNumber)}</strong></td>
        <td>${esc(r.unitName || r.brandType || '-')}</td>
        <td class="num nowrap">${formatNumber(r.lastServiceKm)}</td>
        <td class="num nowrap" style="color:${r.st.estKmOver ? 'var(--kalla-red)' : 'var(--text-muted)'};">${r.st.estCurrentKm ? formatNumber(r.st.estCurrentKm) : '-'}${r.st.estKmOver ? '<br><small>Tembus 10K!</small>' : ''}</td>
        <td class="nowrap">${formatDateId(r.lastServiceDate)}</td>
        <td class="num nowrap">${formatNumber(r.st.dueKm)}</td>
        <td class="nowrap">${r.st.dueDt ? formatDateId(r.st.dueDt) : '-'}</td>
        <td class="nowrap">${fmtDaysText(r.st.days)}</td>
        <td class="nowrap"><span class="badge ${r.st.cls}">${r.st.label}</span></td>
        <td class="nowrap">
          <div class="btn-row" style="gap:4px;flex-wrap:nowrap;">
            <button type="button" class="btn btn-sm btn-primary" data-sv-renew="${esc(r.id)}" title="Tandai service selesai hari ini &amp; reset +10rb km / +6 bln">Selesai</button>
            <button type="button" class="btn btn-sm" data-sv-edit="${esc(r.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-danger" data-sv-del="${esc(r.id)}">Hapus</button>
          </div>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-sv-renew]').forEach(b => b.addEventListener('click', () => {
      const id = b.getAttribute('data-sv-renew');
      const listAll = Store.getServices();
      const idx = listAll.findIndex(x => x.id === id);
      if (idx === -1) return;
      const it = listAll[idx];
      const st = computeServiceStatus(it);
      const todayIso = toISODate(new Date());
      const defaultKm = st.estCurrentKm > Number(it.lastServiceKm || 0) ? st.estCurrentKm : st.dueKm;
      listAll[idx] = {
        ...it,
        lastServiceKm: defaultKm,
        currentKm: defaultKm,
        lastServiceDate: todayIso
      };
      Store.saveServices(listAll);
      renderServiceTable();
      toast(`${it.plateNumber} ditandai sudah service (${formatNumber(defaultKm)} km • ${formatDateId(todayIso)}). Next +10rb km / +6 bln!`);
    }));

    tbody.querySelectorAll('[data-sv-edit]').forEach(b => b.addEventListener('click', () => startEditService(b.getAttribute('data-sv-edit'))));
    tbody.querySelectorAll('[data-sv-del]').forEach(b => b.addEventListener('click', () => {
      if (!confirm('Hapus data service ini?')) return;
      Store.saveServices(Store.getServices().filter(x => x.id !== b.getAttribute('data-sv-del')));
      renderServiceTable();
    }));
  }

  function startEditService(id) {
    const it = Store.getServices().find(x => x.id === id);
    if (!it) return;
    editServiceId = id;
    document.getElementById('svUnit').value = it.unitName || it.brandType || '';
    document.getElementById('svPlate').value = it.plateNumber || '';
    document.getElementById('svLastKm').value = it.lastServiceKm || 0;
    document.getElementById('svLastDate').value = toISODate(it.lastServiceDate);
    document.getElementById('svIntKm').value = it.intervalKm || 10000;
    document.getElementById('svIntMonths').value = it.intervalMonths || 6;
    if (document.getElementById('svDailyKm')) document.getElementById('svDailyKm').value = it.kmPerDay || 55;
    document.getElementById('svFormMode').textContent = 'Mode: Edit Data';
  }

  function resetServiceForm() {
    editServiceId = null;
    document.getElementById('svForm').reset();
    document.getElementById('svIntKm').value = 10000;
    document.getElementById('svIntMonths').value = 6;
    if (document.getElementById('svDailyKm')) document.getElementById('svDailyKm').value = 55;
    document.getElementById('svFormMode').textContent = 'Mode: Tambah Baru';
  }

  function importRprOrCsvService(rows) {
    const hdr = rows[0].map(h => String(h || '').trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
    const findCol = kws => {
      for (const k of kws) { const idx = hdr.indexOf(k); if (idx !== -1) return idx; }
      for (const k of kws) { for (let i = 0; i < hdr.length; i++) if (hdr[i].includes(k)) return i; }
      return -1;
    };

    const iPlate = findCol(['registrationno', 'nopolisi', 'nopol', 'polisi']);
    const iSeq   = findCol(['sequenceno', 'nospk', 'norpr']);
    const iRangka= findCol(['fleetchassisnumber', 'norangka', 'rangka']);
    const iCust  = findCol(['fleetfleetareadepartment', 'customer', 'company', 'unit']);
    const iDate  = findCol(['createdon', 'tglspk', 'tanggalterakhirservice', 'tanggal', 'tgl']);
    const iKm    = findCol(['currentodometer', 'odometerservice', 'maxodometerservice', 'odo', 'km']);
    const iMaint = findCol(['maintenancetype', 'repairmenttype']);
    const iStage = findCol(['stages', 'stage']);

    // Check if Odoo multi-row format or Closing Detail SPK (multiple events per vehicle)
    if (iSeq !== -1 || iStage !== -1 || iMaint !== -1) {
      const byPlate = new Map();
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i];
        if (!cols || !cols.length) continue;
        const plate = iPlate !== -1 ? String(cols[iPlate] || '').trim() : '';
        const seq = iSeq !== -1 ? String(cols[iSeq] || '').trim() : '';
        const rng = iRangka !== -1 ? String(cols[iRangka] || '').trim() : '';
        if (!plate && !seq && !rng) continue; // skip Odoo child sub-rows
        if (iStage !== -1 && String(cols[iStage] || '').toLowerCase().includes('cancel')) continue;

        const dt = iDate !== -1 ? parseDateSmart(cols[iDate]) : null;
        const iso = toISODate(dt);
        const km = iKm !== -1 ? (Number(String(cols[iKm] || '0').replace(/[^\d]/g, '')) || 0) : 0;
        const cust = iCust !== -1 ? String(cols[iCust] || '').trim() : '';
        const maintStr = iMaint !== -1 ? String(cols[iMaint] || '').toLowerCase() : '';
        const isPm = maintStr.includes('prevent') || maintStr.includes('pm');
        const key = plate || rng;
        if (!key || !iso) continue;

        const ts = dt ? dt.getTime() : 0;
        const prev = byPlate.get(key);
        // Prefer Preventive record; otherwise newest date + highest ODO
        if (!prev || (isPm && !prev.isPm) || (isPm === prev.isPm && (ts > prev.ts || (ts === prev.ts && km > prev.lastServiceKm)))) {
          byPlate.set(key, {
            id: 'svc-' + Date.now() + '-' + byPlate.size,
            unitName: cust || key,
            plateNumber: plate || key,
            brandType: cust,
            lastServiceKm: km,
            lastServiceDate: iso,
            currentKm: km,
            kmPerDay: 55,
            intervalKm: 10000,
            intervalMonths: 6,
            isPm,
            ts
          });
        }
      }
      return Array.from(byPlate.values()).map(({ isPm, ts, ...rest }) => rest);
    }

    // Simple 4-col fallback
    const idxP = iPlate >= 0 ? iPlate : 0;
    const idxC = iCust >= 0 ? iCust : 1;
    const idxD = iDate >= 0 ? iDate : 2;
    const idxK = iKm >= 0 ? iKm : 3;
    const items = [];
    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      if (!cols) continue;
      const plate = String(cols[idxP] || '').trim();
      const cust = String(cols[idxC] || '').trim();
      const iso = toISODate(parseDateSmart(cols[idxD]));
      const km = Number(String(cols[idxK] || '0').replace(/[^\d]/g, '')) || 0;
      if (!plate && !cust && !iso) continue;
      items.push({
        id: 'svc-' + Date.now() + '-' + i,
        unitName: cust || plate,
        plateNumber: plate,
        brandType: cust,
        lastServiceKm: km,
        lastServiceDate: iso,
        currentKm: km,
        kmPerDay: 55,
        intervalKm: 10000,
        intervalMonths: 6
      });
    }
    return items;
  }

  function bindServiceEvents() {
    document.getElementById('svForm').addEventListener('submit', e => {
      e.preventDefault();
      const obj = {
        unitName: document.getElementById('svUnit').value.trim(),
        plateNumber: document.getElementById('svPlate').value.trim(),
        brandType: document.getElementById('svUnit').value.trim(),
        lastServiceKm: Number(document.getElementById('svLastKm').value || 0),
        lastServiceDate: document.getElementById('svLastDate').value,
        currentKm: Number(document.getElementById('svLastKm').value || 0),
        kmPerDay: Math.max(5, Number(document.getElementById('svDailyKm').value || 55)),
        intervalKm: Number(document.getElementById('svIntKm').value || 10000),
        intervalMonths: Number(document.getElementById('svIntMonths').value || 6)
      };
      const list = Store.getServices();
      if (editServiceId) {
        const idx = list.findIndex(x => x.id === editServiceId);
        if (idx !== -1) list[idx] = { ...list[idx], ...obj };
      } else {
        obj.id = 'svc-' + Date.now() + '-' + Math.random().toString(16).slice(2);
        list.push(obj);
      }
      Store.saveServices(list);
      resetServiceForm();
      renderServiceTable();
      toast('Data service disimpan.');
    });

    document.getElementById('svCancelBtn').addEventListener('click', resetServiceForm);
    document.getElementById('svSearch').addEventListener('input', renderServiceTable);
    document.getElementById('svStatusFilter').addEventListener('change', renderServiceTable);

    document.getElementById('svSyncTab2Btn').addEventListener('click', () => {
      const roster = window.KallaModHistori && window.KallaModHistori.getLatestServiceRoster
        ? window.KallaModHistori.getLatestServiceRoster()
        : [];
      if (!roster.length) {
        return toast('Belum ada data RPR/SPK di Tab 2. Upload dulu di Tab 2 atau langsung upload RPR di kotak sebelah.', true);
      }
      const items = roster.map((r, i) => ({ id: 'svc-' + Date.now() + '-' + i, ...r }));
      const replace = !Store.getServices().length || confirm(`Ditemukan ${items.length} unit dari Tab 2.\nOK = GANTI jadwal lama\nCancel = TAMBAH ke bawah`);
      Store.saveServices(replace ? items : Store.getServices().concat(items));
      renderServiceTable();
      toast(`Sinkron berhasil: ${items.length} unit dimuat ke Reminder Service!`);
    });

    document.getElementById('svClearBtn').addEventListener('click', () => {
      if (!confirm('Reset SEMUA data Reminder Service?')) return;
      Store.saveServices([]);
      renderServiceTable();
    });

    document.getElementById('svCsvInput').addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const res = await readSpreadsheetFile(f, ['detail spk', 'histori', 'spk', 'sheet1']);
        const rows = res.rows;
        if (rows.length <= 1) return toast('File kosong atau hanya header.', true);
        const items = importRprOrCsvService(rows);
        if (!items.length) return toast('Tidak ada baris data service yang terbaca.', true);
        const replace = !Store.getServices().length || confirm(`Terbaca ${items.length} unit.\nOK = GANTI data lama\nCancel = TAMBAH ke bawah`);
        Store.saveServices(replace ? items : Store.getServices().concat(items));
        renderServiceTable();
        toast(`Import selesai (${items.length} unit).`);
      } catch (err) {
        toast(err.message || 'Gagal import file.', true);
      }
      e.target.value = '';
    });

    document.getElementById('svCopyWaBtn').addEventListener('click', () => {
      const due = Store.getServices()
        .map(r => ({ ...r, st: computeServiceStatus(r) }))
        .filter(r => r.st.key !== 'ok' && r.st.key !== 'unknown')
        .sort((a, b) => (a.st.days ?? 999) - (b.st.days ?? 999));
      if (!due.length) return toast('Semua unit berstatus AMAN!', true);
      const lines = ['🔧 *REMINDER SERVICE BERKALA (10.000 KM / 6 BLN — NON-AMAN)*', ''];
      due.slice(0, 60).forEach((r, idx) => {
        lines.push(`${idx + 1}. *${r.plateNumber}* (${r.unitName}) • Next ${formatNumber(r.st.dueKm)} km / ${r.st.dueDt ? formatDateId(r.st.dueDt) : '-'} (Est skrg ${formatNumber(r.st.estCurrentKm)} km) [${r.st.label}]`);
      });
      copyText(lines.join('\n'));
    });

    document.getElementById('svExportCsvBtn').addEventListener('click', () => {
      const due = Store.getServices().map(r => ({ ...r, st: computeServiceStatus(r) })).filter(r => r.st.key !== 'ok');
      if (!due.length) return toast('Semua unit aman!', true);
      const rows = [['No. Polisi', 'Customer/Unit', 'Status', 'KM Terakhir', 'Est ODO Sekarang', 'Next KM', 'Last Service', 'Due Date', 'Sisa Hari']];
      due.forEach(r => rows.push([r.plateNumber, r.unitName, r.st.label, r.lastServiceKm, r.st.estCurrentKm, r.st.dueKm, formatDateId(r.lastServiceDate), r.st.dueDt ? formatDateId(r.st.dueDt) : '', r.st.days ?? '']));
      downloadCSV('KALLA_Reminder_Service_NonAman.csv', rows);
    });

    document.getElementById('svExportPdfBtn').addEventListener('click', () => {
      const due = Store.getServices().map(r => ({ ...r, st: computeServiceStatus(r) })).filter(r => r.st.key !== 'ok');
      if (!due.length) return toast('Semua unit aman!', true);
      const trs = due.slice(0, 250).map((r, i) => `<tr class="${r.st.rowCls}"><td>${i + 1}</td><td><strong>${esc(r.plateNumber)}</strong></td><td>${esc(r.unitName)}</td><td class="num">${formatNumber(r.lastServiceKm)}</td><td class="num">${formatNumber(r.st.estCurrentKm)}</td><td>${formatDateId(r.lastServiceDate)}</td><td class="num">${formatNumber(r.st.dueKm)}</td><td>${r.st.dueDt ? formatDateId(r.st.dueDt) : '-'}</td><td><strong>${r.st.label}</strong></td></tr>`).join('');
      printDocument('Laporan Jadwal Service Berkala (10.000 KM / 6 Bulan – Non-Aman)', `
        <p style="margin:0 0 8px;">Total Unit Telat/Mendesak/Waspada: <strong>${due.length} unit</strong> (Kriteria: kelipatan +10.000 KM atau 6 bulan sejak service terakhir).</p>
        <table><thead><tr><th>#</th><th>Nopol</th><th>Customer / Unit</th><th class="num">KM Last</th><th class="num">Est ODO Skrg</th><th>Tgl Last</th><th class="num">Next KM</th><th>Due Date</th><th>Status</th></tr></thead><tbody>${trs}</tbody></table>
      `);
    });
  }

  function getUrgentCounts() {
    const suratUrgent = Store.getSurat().filter(r => {
      const d = daysDiffFromToday(r.dueDate);
      return d !== null && d <= 30;
    }).length;
    const serviceUrgent = Store.getServices().filter(r => {
      const st = computeServiceStatus(r);
      return st.key === 'late' || st.key === 'urgent';
    }).length;
    return { suratUrgent, serviceUrgent };
  }

  function initSurat(containerId) {
    if (mountedSurat) return;
    const root = document.getElementById(containerId);
    if (!root) return;
    renderSuratMarkup(root);
    mountedSurat = true;
    bindSuratEvents();
    renderSuratTable();
  }

  function initService(containerId) {
    if (mountedService) return;
    const root = document.getElementById(containerId);
    if (!root) return;
    renderServiceMarkup(root);
    mountedService = true;
    bindServiceEvents();
    renderServiceTable();
  }

  return { initSurat, initService, getUrgentCounts, renderSuratTable, renderServiceTable };
})();
