/* js/store.js - Persistent store (backwards-compatible localStorage keys + JSON backup + optional Supabase REST sync) */
window.KallaStore = (() => {
  const KEYS = {
    SURAT: 'reminderKendaraanV1',
    SERVICE: 'kallaServiceManualCsvV1',
    TRUCK_PROFILES: 'truckProfiles',
    ROUTE_PRESETS: 'routePresets',
    SUPA_CFG: 'kallaSupabaseConfigV2',
    BENCHMARKS: 'kallaHabitBenchmarksV2'
  };

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch {
      return false;
    }
  }

  function getSurat() {
    const d = readJSON(KEYS.SURAT, []);
    return Array.isArray(d) ? d : [];
  }

  function saveSurat(arr) {
    writeJSON(KEYS.SURAT, arr);
    notifyChange();
  }

  function getServices() {
    const d = readJSON(KEYS.SERVICE, []);
    return Array.isArray(d) ? d : [];
  }

  function saveServices(arr) {
    writeJSON(KEYS.SERVICE, arr);
    notifyChange();
  }

  function getBenchmarks() {
    const d = readJSON(KEYS.BENCHMARKS, []);
    return Array.isArray(d) ? d : [];
  }

  function saveBenchmarks(arr) {
    writeJSON(KEYS.BENCHMARKS, arr);
    notifyChange();
  }

  function getSupaConfig() {
    const local = readJSON(KEYS.SUPA_CFG, null);
    if (local && local.url && local.key) return local;
    if (typeof window.SUPA_URL === 'string' && typeof window.SUPA_KEY === 'string') {
      return { url: window.SUPA_URL, key: window.SUPA_KEY, table: 'kalla_ops_state' };
    }
    return { url: '', key: '', table: 'kalla_ops_state' };
  }

  function saveSupaConfig(cfg) {
    writeJSON(KEYS.SUPA_CFG, cfg);
    notifyChange();
  }

  function exportAllSnapshot() {
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      surat: getSurat(),
      service: getServices(),
      truckProfiles: readJSON(KEYS.TRUCK_PROFILES, {}),
      routePresets: readJSON(KEYS.ROUTE_PRESETS, {}),
      benchmarks: getBenchmarks()
    };
  }

  function importAllSnapshot(data) {
    if (!data || typeof data !== 'object') throw new Error('Format backup tidak valid');
    if (Array.isArray(data.surat)) writeJSON(KEYS.SURAT, data.surat);
    if (Array.isArray(data.service)) writeJSON(KEYS.SERVICE, data.service);
    if (data.truckProfiles && typeof data.truckProfiles === 'object') writeJSON(KEYS.TRUCK_PROFILES, data.truckProfiles);
    if (data.routePresets && typeof data.routePresets === 'object') writeJSON(KEYS.ROUTE_PRESETS, data.routePresets);
    if (Array.isArray(data.benchmarks)) writeJSON(KEYS.BENCHMARKS, data.benchmarks);
    notifyChange();
  }

  async function syncToSupabase(direction = 'push') {
    const cfg = getSupaConfig();
    if (!cfg.url || !cfg.key) {
      throw new Error('URL & Anon Key Supabase belum diisi di pengaturan Cloud Sync.');
    }
    const baseUrl = cfg.url.replace(/\/+$/, '');
    const table = (cfg.table || 'kalla_ops_state').trim();
    const endpoint = `${baseUrl}/rest/v1/${encodeURIComponent(table)}`;
    const headers = {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json'
    };

    if (direction === 'push') {
      const payload = {
        id: 'kalla_master_v2',
        payload: exportAllSnapshot(),
        updated_at: new Date().toISOString()
      };
      const res = await fetch(`${endpoint}?on_conflict=id`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Supabase Push gagal (${res.status}): ${txt.slice(0, 140)}`);
      }
      return true;
    } else {
      const res = await fetch(`${endpoint}?id=eq.kalla_master_v2&select=payload,updated_at`, {
        method: 'GET',
        headers
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Supabase Pull gagal (${res.status}): ${txt.slice(0, 140)}`);
      }
      const rows = await res.json();
      if (!Array.isArray(rows) || !rows.length || !rows[0].payload) {
        throw new Error('Belum ada snapshot cloud tersimpan di tabel tersebut.');
      }
      importAllSnapshot(rows[0].payload);
      return rows[0].updated_at;
    }
  }

  const listeners = [];
  function onChange(fn) {
    listeners.push(fn);
  }
  function notifyChange() {
    listeners.forEach(fn => {
      try { fn(); } catch {}
    });
  }

  return {
    KEYS,
    readJSON,
    writeJSON,
    getSurat,
    saveSurat,
    getServices,
    saveServices,
    getBenchmarks,
    saveBenchmarks,
    getSupaConfig,
    saveSupaConfig,
    exportAllSnapshot,
    importAllSnapshot,
    syncToSupabase,
    onChange
  };
})();

