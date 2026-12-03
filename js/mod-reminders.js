/* js/mod-reminders.js - Reminder Surat/KIR & Reminder Service 10.000 KM / 6 Bulan */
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

  /* ==================== SURAT & KIR MODULE ==================== */
  function renderSuratMarkup(root) {
    root.innerHTML = `
      <div class="kpi-strip">
        <div class="kpi-card accent-red"><div class="kpi-label">Surat TELAT</div><div class="kpi-value num" id="srCountLate">0</div></div>
        <div class="kpi-card accent-gold"><div class="kpi-label">Mendesak (&le;30 hr)</div><div class="kpi-value num" id="srCountUrgent">0</div></div>
        <div class="kpi-card accent-blue"><div class="kpi-label">Estimasi Tagihan &le;60 Hr</div><div class="kpi-value num" id="srNominalSoon">Rp 0</div></div>
        <div class="kpi-card accent-green"><div class="kpi-label">Grand Total Semua</div><div class="kpi-value num" id="srNominalAll">Rp 0</div></div>
      </div>

      <div class="grid-2" style="grid-template-columns:0.9fr 1.5fr;">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Input Reminder Surat / KIR</div>
              <div class="card-sub" id="srFormMode">Mode: Tambah Baru</div>
            </div>
            <span class="tag green">Pajak &amp; KIR</span>
          </div>
          <form id="srForm">
            <div class="field"><label for="srUnit">Nama Unit / Customer</label><input id="srUnit" type="text" required placeholder="Contoh: Avanza / PT JMTO" /></div>
            <div class="form-grid">
              <div class="field"><label for="srPlate">No. Polisi</label><input id="srPlate" type="text" required placeholder="DD 1234 XX" /></div>
              <div class="field">
                <label for="srDocType">Jenis Surat</label>
                <select id="srDocType" required>
                  <option value="Pajak Tahunan">Pajak Tahunan</option>
                  <option value="Plat 5 Tahunan">Plat 5 Tahunan</option>
                  <option value="KIR / Uji Berkala">KIR / Uji Berkala</option>
                  <option value="SIO / SIM / Surat Izin">SIO / SIM / Surat Izin</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
            </div>
            <div class="form-grid">
              <div class="field"><label for="srDueDate">Tanggal Jatuh Tempo</label><input id="srDueDate" type="date" required /></div>
              <div class="field"><label for="srAmount">Estimasi Biaya (Rp)</label><input id="srAmount" type="number" min="0" placeholder="0" /></div>
            </div>
            <div class="btn-row" style="margin-top:8px;">
              <button type="submit" class="btn btn-primary">Simpan Data</button>
              <button type="button" class="btn" id="srCancelBtn">Batal Edit</button>
            </div>
          </form>

          <hr style="border:none;border-top:1px solid var(--border-subtle);margin:14px 0;" />
          <div class="card-title" style="font-size:12.5px;margin-bottom:6px;">Import Massal (CSV / Excel)</div>
          <div class="hint" style="margin-bottom:6px;">Urutan kolom: Unit, Plat, Jenis, Jatuh Tempo, Nominal.</div>
          <div class="btn-row">
            <input type="file" id="srCsvInput" accept=".csv,.xlsx,.xls" />
            <button type="button" class="btn btn-sm btn-danger" id="srClearBtn">Kosongkan Semua</button>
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
              <button type="button" class="btn btn-sm" id="srExportPdfBtn">Cetak / PDF</button>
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

          <div class="table-wrap" style="max-height:460px;">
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
        <td><strong>${esc(r.plateNumber)}</strong></td>
        <td>${esc(r.docType)}</td>
        <td>${formatDateId(r.dueDate)}</td>
        <td>${fmtDaysText(r.days)}</td>
        <td><span class="badge ${r.st.cls}">${r.st.label}</span></td>
        <td class="num">${r.amount ? formatRp(r.amount) : '-'}</td>
        <td class="btn-row" style="gap:4px;">
          <button type="button" class="btn btn-sm" data-sr-edit="${esc(r.id)}">Edit</button>
          <button type="button" class="btn btn-sm btn-danger" data-sr-del="${esc(r.id)}">Hapus</button>
        </td>
      </tr>
    `).join('');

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
        const items = [];
        for (let i = 1; i < rows.length; i++) {
          const cols = rows[i];
          if (!cols || cols.length < 4) continue;
          const unitName = String(cols[0] || '').trim();
          const plateNumber = String(cols[1] || '').trim();
          const rawDoc = String(cols[2] || '').trim();
          const dueIso = toISODate(parseDateSmart(cols[3]));
          const amt = Number(String(cols[4] || '0').replace(/[^\d]/g, '')) || 0;
          if ((!unitName && !plateNumber) || !dueIso) continue;
          let docType = rawDoc || 'Lainnya';
          const low = docType.toLowerCase();
          if (low.includes('pajak') && low.includes('tahun')) docType = 'Pajak Tahunan';
          else if (low.includes('plat') || low.includes('stnk')) docType = 'Plat 5 Tahunan';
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
      const trs = due.map((r, i) => {
        const st = statusFromDays(r.days);
        return `<tr class="${st.rowCls}"><td>${i + 1}</td><td>${esc(r.unitName)}</td><td>${esc(r.plateNumber)}</td><td>${esc(r.docType)}</td><td>${formatDateId(r.dueDate)}</td><td>${fmtDaysText(r.days)}</td><td>${st.label}</td><td class="num">${formatRp(r.amount || 0)}</td></tr>`;
      }).join('');
      printDocument('Reminder Pajak / Plat / KIR (Telat & <= 60 Hari)', `<table><thead><tr><th>#</th><th>Unit</th><th>Plat</th><th>Jenis</th><th>JT</th><th>Sisa Hari</th><th>Status</th><th class="num">Nominal</th></tr></thead><tbody>${trs}</tbody></table>`);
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
    const st = statusFromDays(days);
    return { dueKm, dueDt, days, ...st };
  }

  function renderServiceMarkup(root) {
    root.innerHTML = `
      <div class="kpi-strip">
        <div class="kpi-card accent-red"><div class="kpi-label">Service TELAT</div><div class="kpi-value num" id="svCountLate">0</div></div>
        <div class="kpi-card accent-gold"><div class="kpi-label">Mendesak (&le;30 hr)</div><div class="kpi-value num" id="svCountUrgent">0</div></div>
        <div class="kpi-card accent-blue"><div class="kpi-label">Waspada (31–60 hr)</div><div class="kpi-value num" id="svCountWarn">0</div></div>
        <div class="kpi-card accent-green"><div class="kpi-label">Total Armada Dimonitor</div><div class="kpi-value num" id="svCountAll">0</div></div>
      </div>

      <div class="grid-2" style="grid-template-columns:0.9fr 1.5fr;">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Input Reminder Service</div>
              <div class="card-sub" id="svFormMode">Mode: Tambah Baru</div>
            </div>
            <span class="tag green">10K KM / 6 Bln</span>
          </div>
          <form id="svForm">
            <div class="form-grid">
              <div class="field"><label for="svUnit">Customer / Nama Unit</label><input id="svUnit" type="text" required placeholder="PT JMTO / Avanza" /></div>
              <div class="field"><label for="svPlate">No. Polisi</label><input id="svPlate" type="text" required placeholder="B 9123 KLA" /></div>
            </div>
            <div class="form-grid">
              <div class="field"><label for="svLastKm">KM Service Terakhir</label><input id="svLastKm" type="number" required placeholder="45000" /></div>
              <div class="field"><label for="svLastDate">Tanggal Service Terakhir</label><input id="svLastDate" type="date" required /></div>
            </div>
            <div class="form-grid">
              <div class="field"><label for="svIntKm">Interval KM</label><input id="svIntKm" type="number" value="10000" /></div>
              <div class="field"><label for="svIntMonths">Interval Bulan</label><input id="svIntMonths" type="number" value="6" /></div>
            </div>
            <div class="btn-row" style="margin-top:8px;">
              <button type="submit" class="btn btn-primary">Simpan Data</button>
              <button type="button" class="btn" id="svCancelBtn">Batal Edit</button>
            </div>
          </form>

          <hr style="border:none;border-top:1px solid var(--border-subtle);margin:14px 0;" />
          <div class="card-title" style="font-size:12.5px;margin-bottom:6px;">Import Massal (CSV / Excel)</div>
          <div class="hint" style="margin-bottom:6px;">Kolom: No. Polisi, Customer, Tanggal Terakhir Service, Max Odo Meter Service.</div>
          <div class="btn-row">
            <input type="file" id="svCsvInput" accept=".csv,.xlsx,.xls" />
            <button type="button" class="btn btn-sm btn-danger" id="svClearBtn">Reset Semua</button>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Jadwal Service Berkala</div>
              <div class="card-sub" id="svSummarySub">Total: 0</div>
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm btn-primary" id="svCopyWaBtn">Copy Urgent WA</button>
              <button type="button" class="btn btn-sm btn-gold" id="svExportCsvBtn">Export Non-Aman CSV</button>
              <button type="button" class="btn btn-sm" id="svExportPdfBtn">Cetak / PDF</button>
            </div>
          </div>

          <div class="form-grid" style="margin-bottom:10px;">
            <input type="text" id="svSearch" placeholder="Cari Nopol atau Customer..." />
            <select id="svStatusFilter">
              <option value="">Semua Status</option>
              <option value="late">TELAT</option>
              <option value="urgent">MENDESAK</option>
              <option value="warn">WASPADA</option>
              <option value="ok">AMAN</option>
            </select>
          </div>

          <div class="table-wrap" style="max-height:460px;">
            <table>
              <thead>
                <tr>
                  <th>#</th><th>No. Polisi</th><th>Customer / Unit</th><th class="num">KM Terakhir</th><th>Last Service</th><th class="num">Next KM</th><th>Due Date</th><th>Sisa Hari</th><th>Status</th><th>Aksi</th>
                </tr>
              </thead>
              <tbody id="svTbody"></tbody>
            </table>
          </div>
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
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--text-dim);padding:16px;">Belum ada jadwal service atau tidak cocok filter.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((r, i) => `
      <tr class="${r.st.rowCls}">
        <td>${i + 1}</td>
        <td><strong>${esc(r.plateNumber)}</strong></td>
        <td>${esc(r.unitName || r.brandType || '-')}</td>
        <td class="num">${formatNumber(r.lastServiceKm)}</td>
        <td>${formatDateId(r.lastServiceDate)}</td>
        <td class="num">${formatNumber(r.st.dueKm)}</td>
        <td>${r.st.dueDt ? formatDateId(r.st.dueDt) : '-'}</td>
        <td>${fmtDaysText(r.st.days)}</td>
        <td><span class="badge ${r.st.cls}">${r.st.label}</span></td>
        <td class="btn-row" style="gap:4px;">
          <button type="button" class="btn btn-sm" data-sv-edit="${esc(r.id)}">Edit</button>
          <button type="button" class="btn btn-sm btn-danger" data-sv-del="${esc(r.id)}">Hapus</button>
        </td>
      </tr>
    `).join('');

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
    document.getElementById('svFormMode').textContent = 'Mode: Edit Data';
  }

  function resetServiceForm() {
    editServiceId = null;
    document.getElementById('svForm').reset();
    document.getElementById('svIntKm').value = 10000;
    document.getElementById('svIntMonths').value = 6;
    document.getElementById('svFormMode').textContent = 'Mode: Tambah Baru';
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

    document.getElementById('svClearBtn').addEventListener('click', () => {
      if (!confirm('Reset SEMUA data Reminder Service?')) return;
      Store.saveServices([]);
      renderServiceTable();
    });

    document.getElementById('svCsvInput').addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const res = await readSpreadsheetFile(f);
        const rows = res.rows;
        if (rows.length <= 1) return toast('File kosong atau hanya header.', true);
        const hdr = rows[0].map(h => String(h || '').trim().toLowerCase());
        let iPlate = hdr.findIndex(h => h.includes('polisi') || h.includes('nopol'));
        let iCust  = hdr.findIndex(h => h.includes('custom'));
        let iDate  = hdr.findIndex(h => h.includes('tanggal') || h.includes('tgl'));
        let iKm    = hdr.findIndex(h => h.includes('odo') || h.includes('km'));
        if (iPlate < 0) iPlate = 0;
        if (iCust < 0) iCust = 1;
        if (iDate < 0) iDate = 2;
        if (iKm < 0) iKm = 3;

        const items = [];
        for (let i = 1; i < rows.length; i++) {
          const cols = rows[i];
          if (!cols) continue;
          const plate = String(cols[iPlate] || '').trim();
          const cust = String(cols[iCust] || '').trim();
          const iso = toISODate(parseDateSmart(cols[iDate]));
          const km = Number(String(cols[iKm] || '0').replace(/[^\d]/g, '')) || 0;
          if (!plate && !cust && !iso) continue;
          items.push({
            id: 'svc-' + Date.now() + '-' + i,
            unitName: cust || plate,
            plateNumber: plate,
            brandType: cust,
            lastServiceKm: km,
            lastServiceDate: iso,
            currentKm: km,
            intervalKm: 10000,
            intervalMonths: 6
          });
        }
        if (!items.length) return toast('Tidak ada baris data service yang terbaca.', true);
        const replace = confirm(`Terbaca ${items.length} unit.\nOK = GANTI data lama\nCancel = TAMBAH ke bawah`);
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
      const lines = ['🔧 *REMINDER SERVICE BERKALA (NON-AMAN)*', ''];
      due.forEach((r, idx) => {
        lines.push(`${idx + 1}. *${r.plateNumber}* (${r.unitName}) • Next ${formatNumber(r.st.dueKm)} km / ${r.st.dueDt ? formatDateId(r.st.dueDt) : '-'} [${r.st.label}]`);
      });
      copyText(lines.join('\n'));
    });

    document.getElementById('svExportCsvBtn').addEventListener('click', () => {
      const due = Store.getServices().map(r => ({ ...r, st: computeServiceStatus(r) })).filter(r => r.st.key !== 'ok');
      if (!due.length) return toast('Semua unit aman!', true);
      const rows = [['No. Polisi', 'Customer/Unit', 'Status', 'KM Terakhir', 'Next KM', 'Last Service', 'Due Date', 'Sisa Hari']];
      due.forEach(r => rows.push([r.plateNumber, r.unitName, r.st.label, r.lastServiceKm, r.st.dueKm, formatDateId(r.lastServiceDate), r.st.dueDt ? formatDateId(r.st.dueDt) : '', r.st.days ?? '']));
      downloadCSV('KALLA_Reminder_Service_NonAman.csv', rows);
    });

    document.getElementById('svExportPdfBtn').addEventListener('click', () => {
      const due = Store.getServices().map(r => ({ ...r, st: computeServiceStatus(r) })).filter(r => r.st.key !== 'ok');
      if (!due.length) return toast('Semua unit aman!', true);
      const trs = due.map((r, i) => `<tr class="${r.st.rowCls}"><td>${i + 1}</td><td>${esc(r.plateNumber)}</td><td>${esc(r.unitName)}</td><td class="num">${formatNumber(r.lastServiceKm)}</td><td>${formatDateId(r.lastServiceDate)}</td><td class="num">${formatNumber(r.st.dueKm)}</td><td>${r.st.dueDt ? formatDateId(r.st.dueDt) : '-'}</td><td>${r.st.label}</td></tr>`).join('');
      printDocument('Laporan Reminder Service (Non-Aman)', `<table><thead><tr><th>#</th><th>Nopol</th><th>Customer</th><th class="num">KM Last</th><th>Tgl Last</th><th class="num">Next KM</th><th>Due Date</th><th>Status</th></tr></thead><tbody>${trs}</tbody></table>`);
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

