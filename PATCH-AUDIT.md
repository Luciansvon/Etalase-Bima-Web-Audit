# Patch audit Rak 3D

Baseline: Etalase Bima v3 (`d5cd2f7`). Perubahan ini ada di repo audit, bukan deployment.

| Temuan | Perubahan | Bukti dan batas |
|---|---|---|
| F-001 | Framing berdasarkan aspek layar, fungsi yang sama di browser dan tes. | Proyeksi semua vertex pada 96 ukuran: fase 0–1 per 0,05 dan 3 utuh; fokus sambungan dicek di fase 2. |
| F-002, F-005 | Permukaan opak di belakang salinan mobile dan bar dimensi. | Gaya terkomputasi dan visual Chromium fallback di 320×568; dimensi punya permukaan opak di 850×1100. |
| F-003 | Klasifikasi modul eksplisit di `package.json`. | Tes lulus dengan Node 24 dan deteksi modul otomatis dimatikan. Runtime Node 18 asli tidak diuji. |
| F-004 | Gate render ketika pose stabil; dispose saat WebGL hilang; fallback memilih poster yang sudah berhasil dimuat. | Tes unit untuk pose tetap, pergantian poster dan kegagalan file; browser tanpa WebGL tetap menampilkan poster saat satu berkas tidak ada. GPU/WebGL langsung belum diuji ulang. |
| F-006 | Target sentuh dan border pencarian diperbesar/diperjelas; kata unduh khusus plugin tersedia. | Browser 320 px: tautan judul dan nav diuji 44 px; cari “unduh” menghasilkan 8 kartu tanpa Sket CNC. |
| F-007 | Manifest dibangun dan dicek bersama HTML, tulis per berkas dengan rename atomik, validasi metadata rilis dan wajib cek live sebelum sinkronisasi. Header untuk hosting statis. | Build/tes fixture lulus. Rilis live dan header aktual hosting tidak diuji karena tidak ada deploy. |
| F-008 | Hapus CSS/aset lama, hilangkan `@import`, buat 404 responsif, label tautan unik, label modal dipertahankan, dan fallback klik backdrop. | Browser memverifikasi heading 404 dan label detail BOM; Safari/Firefox lama belum diuji. |

Cek ulang: `npm test`. Tidak ada workflow deploy, perubahan versi plugin, atau unduhan baru.
