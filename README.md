# KALLA Fleet & Maintenance Intelligence Suite V2

Integrated web dashboard untuk operasional **Team Maintenance Support – Cabang Surabaya (KALLA Transport & Logistics)**.  
Live Web: https://dadangwahyuono7-ui.github.io/kalla-fleet-intelligence/

---

## Arsitektur & File Utama
- [index.html](index.html) — Shell SPA 5 modul, navigasi tab, badge urgent, & modal Backup/Cloud Sync.
- [css/app.css](css/app.css) — Tema dark emerald/navy, grid responsif, tabel, badge status, & form styling.
- [js/utils.js](js/utils.js) — Formatter IDR/angka/tanggal Indonesia, parser CSV/Excel (SheetJS + DOMParser untuk ekspor HTML `.xls` UMD), generator CSV, & template `printDocument()` A4 Landscape dengan toolbar **Download / Simpan PDF** + logo KALLA + blok tanda tangan `Team Maintenance Support – Cabang Surabaya`.
- [js/store.js](js/store.js) — Persistensi `localStorage` (`reminderKendaraanV1`, `kallaServiceManualCsvV1`, `truckProfiles`, `routePresets`, `kallaSupabaseConfigV2`, `kallaHabitBenchmarksV2`), export/import JSON, & sync opsional ke Supabase.
- [js/app.js](js/app.js) — Inisialisasi modul per tab, badge alert header, modal sync, & `window.KallaSwitchTab` bridge lintas modul.

---

## Ringkasan 5 Modul
1. **Tab 1 – Maintenance & Habit Calculator ([js/mod-maintenance.js](js/mod-maintenance.js))**
   - **Unit Baru & Used Car:** Perhitungan per 1 unit/tipe dengan standar Dealer (`10.000 km / 6 bulan` ≈ `55 km/hari` = `20.000 km/thn`), auto-fill CPK Normal (8 kategori industri nasional) & auto-fill `% Budget LPHS` dari patokan `55 km/hari` (tetap bisa edit manual + tombol `Reset Auto`).
   - **Dual-Benchmark Kontrak:** Menampilkan berdampingan **🔒 Kunci Standar Dealer (`≤ 55 km/hr`)** dan **📌 Pembanding Tetap Lock `1% OTR`** agar risiko over biaya service & kekurangan ban (`± 40.000 km/set`) terlihat di depan sebelum kontrak berjalan.
   - **Multi-Unit Tender PDF:** Simpan banyak tipe unit, export **1 PDF Paket Tender** berisi Rekapitulasi, Matriks Simulasi Habit (Lock `1%`, `55`, `100`, `150`, `220 km/hr`), Tabel CPK Nasional, & Ketentuan Pengamanan Risiko.

2. **Tab 2 – Histori RPR / SPK & Auto-Closing Engine ([js/mod-histori.js](js/mod-histori.js))**
   - Mendukung upload langsung mentahan sistem tanpa edit:
     - **Odoo Export (`Repair Job Card.xlsx`):** Otomatis mengenali kolom Inggris Odoo, melewati baris `Cancel`/`Draft`, menggabung multi-baris `Repairment Type`, memisahkan **Service Cost (`SC`)** vs **Tire Cost (`TC`/Ban)**, mendeteksi `GS/UGS Luar`, & deduplikasi ODO tanggal sama.
     - **File UMD Sistem (`umd*.xls` HTML table / `.xlsx`):** Mengisi `Type` unit asli, `Harga Sewa/bln`, `Status UIC/LOG`, `Tgl. Start Kontrak`, & pemetaan Wilayah/Provinsi.
     - **Closing Workbook (`REPORTCLOSING.xlsx`):** Otomatis membaca sheet SPK + UMD sekaligus dari 1 file.
   - Menghasilkan **3 Sub-Tab**: (1) Analisa Per Unit (Habit/CPK + bridge `→ Simulasikan Habit di Tab 1`), (2) **Maintenance Performance (`% SC` vs `% TC` per Customer/Wilayah & Kategori Logistik)**, dan (3) **Analisa Reason > 1%** (Top 3 SPK berbiaya + Auto-Reason + editor opsional + Download PDF sesuai sub-tab aktif).

3. **Tab 3 – Logistik CPK Suite ([js/mod-logistik.js](js/mod-logistik.js))**
   - 5 profil armada (`Pick Up/Traga`, `Engkel/CDE`, `CDD/CDDL Box`, `Fuso/Box FVM`, `Wingbox Tronton`) lengkap dengan cadangan Service/km, Ban/km, & Biaya Tetap/bln.
   - Mendukung paket Supir/UJ **PP vs Per Arah**, opsi **Tarif Pergi Menanggung Pulang PP** saat muatan balik kosong (`0 kg`), **BEP Ritase/Bln**, uji tarif tonase pasar, sensitivitas BBM naik, Load Factor `40%–100%`, 6 preset rute Surabaya–Jawa/Bali/NTB, panduan rumus live, & Download PDF.

4. **Tab 4 – Reminder Surat & KIR ([js/mod-reminders.js](js/mod-reminders.js))**
   - Monitoring Pajak Tahunan, Plat 5 Tahunan, KIR, & SIO; smart header CSV/Excel import, **Download Template CSV**, tombol **Perpanjang 1-klik** (`+6 bln` / `+1 thn` / `+5 thn`), & Download PDF urgent `≤ 60 hari`.

5. **Tab 5 – Reminder Service `10.000 KM / 6 Bulan` ([js/mod-reminders.js](js/mod-reminders.js))**
   - Bisa import langsung `Repair Job Card (.xlsx)` Odoo, tarik otomatis data PM terakhir dari Tab 2 (`⚡ Tarik Data dari Tab 2`), menghitung proyeksi **Est. ODO Sekarang** (`55 km/hr` atau habit unit), status `DUE KM (10K)` jika tembus `+10.000 km` sebelum 6 bulan, tombol **Selesai Service 1-klik**, & Download PDF non-aman.
