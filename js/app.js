/* js/app.js - SPA controller, tab navigation, live urgent badges, JSON backup & Supabase sync modal */
document.addEventListener('DOMContentLoaded', () => {
  const Store = window.KallaStore;
  const { toast, esc } = window.KallaUtils;

  const TAB_MODULES = {
    maintenance: () => window.KallaModMaintenance.init('pane-maintenance'),
    histori:     () => window.KallaModHistori.init('pane-histori'),
    logistik:    () => window.KallaModLogistik.init('pane-logistik'),
    surat:       () => window.KallaModReminders.initSurat('pane-surat'),
    service:     () => window.KallaModReminders.initService('pane-service')
  };

  function updateTopBadges() {
    const { suratUrgent, serviceUrgent } = window.KallaModReminders.getUrgentCounts();
    const bSurat = document.getElementById('badgeSurat');
    const bService = document.getElementById('badgeService');
    if (bSurat) {
      bSurat.textContent = suratUrgent;
      bSurat.className = 'badge-count ' + (suratUrgent > 0 ? '' : 'ok');
    }
    if (bService) {
      bService.textContent = serviceUrgent;
      bService.className = 'badge-count ' + (serviceUrgent > 0 ? '' : 'ok');
    }

    const supa = Store.getSupaConfig();
    const dot = document.getElementById('syncDot');
    const lbl = document.getElementById('syncLabel');
    if (supa.url && supa.key) {
      dot.className = 'dot';
      lbl.textContent = 'Supabase Ready • Backup/Sync';
    } else {
      dot.className = 'dot warn';
      lbl.textContent = 'Local Storage • Backup/Sync';
    }
  }

  function switchTab(tabKey) {
    if (!TAB_MODULES[tabKey]) tabKey = 'maintenance';
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabKey);
    });
    document.querySelectorAll('.module-pane').forEach(pane => {
      pane.classList.toggle('active', pane.id === `pane-${tabKey}`);
    });
    TAB_MODULES[tabKey]();
    try { localStorage.setItem('kallaActiveTabV2', tabKey); } catch {}
  }
  window.KallaSwitchTab = switchTab;

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
  });

  // ===== Sync & Backup Modal =====
  const modal = document.getElementById('syncModal');
  document.getElementById('openSyncBtn').addEventListener('click', () => {
    const cfg = Store.getSupaConfig();
    document.getElementById('cfgSupaUrl').value = cfg.url || '';
    document.getElementById('cfgSupaKey').value = cfg.key || '';
    document.getElementById('cfgSupaTable').value = cfg.table || 'kalla_ops_state';
    modal.classList.add('open');
  });

  document.getElementById('closeSyncBtn').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('open'); });

  document.getElementById('saveSupaBtn').addEventListener('click', () => {
    Store.saveSupaConfig({
      url: document.getElementById('cfgSupaUrl').value.trim(),
      key: document.getElementById('cfgSupaKey').value.trim(),
      table: document.getElementById('cfgSupaTable').value.trim() || 'kalla_ops_state'
    });
    updateTopBadges();
    toast('Konfigurasi Supabase disimpan di browser.');
  });

  document.getElementById('pushSupaBtn').addEventListener('click', async () => {
    try {
      await Store.syncToSupabase('push');
      toast('Snapshot data berhasil di-upload ke Supabase!');
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById('pullSupaBtn').addEventListener('click', async () => {
    try {
      const ts = await Store.syncToSupabase('pull');
      window.KallaModReminders.renderSuratTable();
      window.KallaModReminders.renderServiceTable();
      updateTopBadges();
      toast(`Data cloud berhasil dimuat (${esc(ts || 'ok')}).`);
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const data = Store.exportAllSnapshot();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KALLA_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('File backup JSON berhasil didownload.');
  });

  document.getElementById('importJsonInput').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const txt = await f.text();
      Store.importAllSnapshot(JSON.parse(txt));
      window.KallaModReminders.renderSuratTable();
      window.KallaModReminders.renderServiceTable();
      updateTopBadges();
      toast('Backup JSON berhasil dipulihkan!');
    } catch (err) {
      toast(err.message || 'File JSON tidak valid.', true);
    }
    e.target.value = '';
  });

  Store.onChange(updateTopBadges);
  updateTopBadges();

  // Default open Maintenance Calculator (or last active tab)
  let initialTab = 'maintenance';
  try {
    const saved = localStorage.getItem('kallaActiveTabV2');
    if (saved && TAB_MODULES[saved]) initialTab = saved;
  } catch {}
  switchTab(initialTab);
});

