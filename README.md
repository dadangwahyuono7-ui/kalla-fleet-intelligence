# KALLA Fleet & Maintenance Intelligence Suite V2

Integrated web suite untuk operasional **Maintenance & Logistic Support – KALLA Transport & Logistics**:

1. **Maintenance & Habit Calculator (Per 1 Unit / Per Merek)**
   - **Unit Baru**: 4 level pemakaian (`Normal ×1.0`, `Medium ×1.2`, `High ×1.5`, `Very High ×2.0`), evaluasi plafon LPHS `1% OTR` (total selama masa sewa), kunci kuota maksimal `KM/hari` & total KM sewa, proyeksi kebutuhan ban aktual tiap `40.000 km`, serta referensi skenario habit (`Normal–Very High`) agar pricing LPHS tidak keliru.
   - **Used Car Intelligence**: hitung `KM/tahun` dan `KM/hari` dari ODO & umur unit.
   - **Bandingkan Habit Antar Site (Site A vs Site B)**: audit kewajaran biaya ketika unit merek sama memiliki habit jarak tempuh harian berbeda (mis. JMTO vs site kota).
2. **Histori SPK & Fleet Analyzer**
   - Mendukung upload `.csv` maupun Excel (`.xlsx` / `.xls`), deteksi habit `KM/hari` dan `CPK`, serta pemisahan status **Boros** vs **Kerja Keras (Habit Berat)**.
3. **Logistik CPK Suite**
   - Analisa CPK BBM & Non-BBM, perbandingan tarif **Retase vs Tonase**, simulasi *Load Factor* 30%–100%, sensitivitas kenaikan BBM, Round Trip (PP), dan target profit bulanan.
4. **Reminder Surat & KIR** + **Reminder Service (10.000 KM / 6 Bulan)**
   - Import CSV/Excel, filter status (`TELAT`, `MENDESAK`, `WASPADA`, `AMAN`), generator pesan WhatsApp, serta cetak laporan PDF & Export CSV.
5. **Backup JSON & Supabase Cloud Sync**
   - Kompatibel dengan data `localStorage` versi sebelumnya + fitur export/import JSON dan sync opsional ke Supabase.

