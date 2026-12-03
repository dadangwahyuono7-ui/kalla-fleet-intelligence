/* js/utils.js - Shared formatters, parsers, CSV/Excel helpers, and notifications */
window.KallaUtils = (() => {
  const fmtIDR = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  });

  const fmtNum = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0
  });

  function formatRp(val) {
    const n = Number(val);
    if (!isFinite(n)) return 'Rp 0';
    return fmtIDR.format(Math.round(n));
  }

  function formatNumber(val, decimals = 0) {
    const n = Number(val);
    if (!isFinite(n)) return '0';
    return n.toLocaleString('id-ID', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function num(val) {
    if (typeof val === 'number') return isFinite(val) ? val : 0;
    const x = parseFloat(String(val || '').replace(',', '.'));
    return isFinite(x) ? x : 0;
  }

  function esc(text) {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function toast(msg, isError = false) {
    const el = document.getElementById('toastBox');
    if (!el) return;
    el.textContent = msg;
    el.style.background = isError ? '#7f1d1d' : '#064e3b';
    el.style.borderColor = isError ? '#f87171' : '#10b981';
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text || '');
      toast('Teks berhasil disalin ke clipboard');
      return true;
    } catch {
      toast('Gagal menyalin ke clipboard', true);
      return false;
    }
  }

  function parseDateSmart(val) {
    if (val === null || val === undefined || val === '') return null;
    if (val instanceof Date) return isNaN(val) ? null : val;
    if (typeof val === 'number' && val > 20000 && val < 80000) {
      // Excel serial date
      const utc = new Date(Math.round((val - 25569) * 86400 * 1000));
      return isNaN(utc) ? null : utc;
    }
    const s = String(val).trim();
    if (!s) return null;

    // ISO YYYY-MM-DD
    const isoMatch = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (isoMatch) {
      const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
      if (!isNaN(d)) return d;
    }

    const tmp = s.replace(/[\/.\-]/g, ' ');
    const parts = tmp.split(/\s+/).filter(Boolean);
    if (parts.length >= 3) {
      const day = parseInt(parts[0], 10);
      const monthToken = parts[1].toLowerCase();
      let year = parseInt(parts[2], 10);
      if (!isNaN(day) && !isNaN(year)) {
        const mMap = {
          jan: 0, januari: 0,
          feb: 1, februari: 1,
          mar: 2, maret: 2,
          apr: 3, april: 3,
          may: 4, mei: 4,
          jun: 5, juni: 5,
          jul: 6, juli: 6,
          aug: 7, agu: 7, agt: 7, agustus: 7,
          sep: 8, sept: 8, september: 8,
          oct: 9, okt: 9, oktober: 9,
          nov: 10, november: 10,
          dec: 11, des: 11, desember: 11
        };
        let month;
        if (monthToken in mMap) month = mMap[monthToken];
        else {
          const mNum = parseInt(monthToken, 10);
          if (!isNaN(mNum) && mNum >= 1 && mNum <= 12) month = mNum - 1;
        }
        if (month !== undefined) {
          if (year < 100) year += 2000;
          const d = new Date(year, month, day);
          if (!isNaN(d)) return d;
        }
      }
    }

    const fallback = new Date(s);
    return isNaN(fallback) ? null : fallback;
  }

  function toISODate(d) {
    if (!d) return '';
    const dt = d instanceof Date ? d : parseDateSmart(d);
    if (!dt || isNaN(dt)) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDateId(val) {
    if (!val) return '-';
    const d = val instanceof Date ? val : parseDateSmart(val);
    if (!d || isNaN(d)) return String(val);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}-${month}-${d.getFullYear()}`;
  }

  function daysDiffFromToday(val) {
    const due = val instanceof Date ? new Date(val.getTime()) : parseDateSmart(val);
    if (!due || isNaN(due)) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return Math.round((due.getTime() - today.getTime()) / 86400000);
  }

  function addMonths(dateObj, months) {
    if (!dateObj) return null;
    const d = new Date(dateObj.getTime());
    const day = d.getDate();
    d.setMonth(d.getMonth() + months);
    if (d.getDate() < day) d.setDate(0);
    return d;
  }

  function detectDelimiter(line) {
    const candidates = [',', ';', '\t'];
    let best = ',';
    let maxCount = -1;
    for (const c of candidates) {
      const cnt = line.split(c).length - 1;
      if (cnt > maxCount) {
        maxCount = cnt;
        best = c;
      }
    }
    return best;
  }

  function parseCSV(text) {
    if (!text) return [];
    const lines = text.split(/\r\n|\n|\r/).filter(r => r.trim().length > 0);
    if (!lines.length) return [];
    const delim = detectDelimiter(lines[0]);
    const rows = [];
    for (const line of lines) {
      const cols = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
          continue;
        }
        if (!inQuotes && ch === delim) {
          cols.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur);
      rows.push(cols);
    }
    return rows;
  }

  async function readSpreadsheetFile(file, preferredSheetKeywords = []) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.txt') || name.endsWith('.tsv')) {
      const text = await file.text();
      return { sheetName: 'CSV', rows: parseCSV(text), sheets: ['CSV'] };
    }
    const buf = await file.arrayBuffer();
    // Handle HTML-table .xls exports (e.g., KALLA UMD system umd*.xls) directly via DOMParser
    const headTxt = new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, 400)).trimStart().toLowerCase();
    if (headTxt.startsWith('<table') || headTxt.startsWith('<html') || headTxt.startsWith('<!doctype') || headTxt.includes('<table')) {
      const html = new TextDecoder('utf-8', { fatal: false }).decode(buf);
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const table = doc.querySelector('table');
      if (table) {
        const rows = Array.from(table.querySelectorAll('tr')).map(tr =>
          Array.from(tr.querySelectorAll('th,td')).map(td => td.textContent.replace(/\s+/g, ' ').trim())
        ).filter(r => r.some(c => c !== ''));
        if (rows.length > 0) {
          return { sheetName: 'HTML Table', rows, sheets: ['HTML Table'] };
        }
      }
    }
    if (!window.XLSX) {
      throw new Error('Library Excel (SheetJS) belum termuat. Gunakan file .csv atau cek koneksi internet.');
    }
    const wb = window.XLSX.read(buf, { type: 'array', cellDates: false });
    let chosen = wb.SheetNames[0];
    if (preferredSheetKeywords.length) {
      for (const kw of preferredSheetKeywords) {
        const hit = wb.SheetNames.find(s => s.toLowerCase().includes(kw.toLowerCase()));
        if (hit) {
          chosen = hit;
          break;
        }
      }
    }
    const ws = wb.Sheets[chosen];
    const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    return { sheetName: chosen, rows, sheets: wb.SheetNames, workbook: wb };
  }

  function downloadCSV(filename, rows) {
    const csv = rows.map(r =>
      r.map(v => {
        const s = String(v ?? '');
        if (s.includes(',') || s.includes(';') || s.includes('"') || s.includes('\n')) {
          return '"' + s.replace(/"/g, '""') + '"';
        }
        return s;
      }).join(',')
    ).join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function printDocument(title, bodyHtml) {
    const win = window.open('', '_blank');
    if (!win) {
      toast('Popup diblokir browser. Izinkan popup untuk download PDF.', true);
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8" />
<base href="${esc(window.location.href)}" />
<title>${esc(title)} – Team Maintenance Support Cabang Surabaya</title>
<style>
  @page { size: A4 landscape; margin: 11mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 14px 18px; color: #0f172a; font-size: 11px; line-height: 1.38; }
  .no-print-bar { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #f8fafc; padding: 9px 14px; border-radius: 6px; margin-bottom: 12px; gap: 12px; }
  .btn-dl { background: #10b981; color: #042f2e; border: none; padding: 8px 15px; border-radius: 5px; font-weight: bold; font-size: 12px; cursor: pointer; }
  .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #006837; padding-bottom: 9px; margin-bottom: 12px; }
  .hdr-left { display: flex; align-items: center; gap: 12px; }
  .hdr img { height: 44px; width: auto; object-fit: contain; }
  .hdr h1 { margin: 0; font-size: 16.5px; color: #006837; letter-spacing: 0.4px; }
  .hdr .sub { font-size: 10.5px; color: #475569; margin-top: 2px; }
  .hdr-right { text-align: right; font-size: 10px; color: #334155; }
  .badge-cabang { display: inline-block; background: #006837; color: #fff; font-weight: bold; padding: 3px 9px; border-radius: 4px; font-size: 9.5px; margin-bottom: 3px; }
  h2 { font-size: 12px; margin: 12px 0 6px; border-left: 4px solid #eab308; padding-left: 8px; text-transform: uppercase; color: #006837; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; vertical-align: top; }
  th { background: #0f172a; color: #fff; font-weight: 700; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .row-late { background: #fee2e2; }
  .row-urgent { background: #fef3c7; }
  .row-warning { background: #fffbeb; }
  .sign-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 16px; padding-top: 8px; border-top: 1px solid #cbd5e1; page-break-inside: avoid; }
  .sign-box { text-align: center; min-width: 260px; }
  .sign-space { height: 36px; }
  .sign-name { font-weight: bold; font-size: 11px; color: #006837; border-top: 1px solid #334155; padding-top: 4px; }
  @media print { body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .no-print-bar { display: none !important; } }
</style></head><body>
  <div class="no-print-bar">
    <div><strong>Pratinjau Dokumen PDF</strong> &mdash; Klik tombol kanan lalu pilih <strong>Destination: Save as PDF</strong>.</div>
    <button type="button" class="btn-dl" id="pdfDownloadNowBtn" onclick="window.print()">⬇️ Download / Simpan PDF</button>
  </div>
  <div class="hdr">
    <div class="hdr-left">
      <img src="assets/logo-kalla.png" alt="KALLA" onerror="this.style.display='none'" />
      <div>
        <h1>KALLA TRANSPORT &amp; LOGISTICS</h1>
        <div class="sub">${esc(title)}</div>
      </div>
    </div>
    <div class="hdr-right">
      <div class="badge-cabang">CABANG SURABAYA</div><br/>
      <strong>Dicetak:</strong> ${formatDateId(new Date())}
    </div>
  </div>
  ${bodyHtml}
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
    setTimeout(() => win.print(), 280);
  }

  return {
    formatRp,
    formatNumber,
    num,
    esc,
    toast,
    copyText,
    parseDateSmart,
    toISODate,
    formatDateId,
    daysDiffFromToday,
    addMonths,
    parseCSV,
    readSpreadsheetFile,
    downloadCSV,
    printDocument
  };
})();

