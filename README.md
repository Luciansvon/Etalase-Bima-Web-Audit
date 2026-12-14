# Etalase Bima · Latar Rak 3D

Salinan terpisah untuk audit versi **Rak 3D v3**, bukan repo deploy. Halaman statis berisi katalog plugin SketchUp dan skill AI. Latar menggunakan rak display CAD tujuh komponen: rak utuh → terurai → zoom sambungan. Desain rak ini hanya untuk demo, bukan produk TA atau gambar siap produksi.

## Jalankan lokal

Perlu Node.js 18+ untuk tes (Node LTS yang masih didukung disarankan) dan Python 3 untuk server statis. Tidak perlu npm install, API key, akun ChatGPT, atau akun GitHub untuk menjalankan berkas yang sudah diunduh.

```sh
node scripts/build-catalog.mjs --check --test
node scripts/check-rak.mjs
node --test scripts/sync-releases.test.mjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Buka http://127.0.0.1:8000/; di Windows, gunakan `py -3` jika `python3` tidak tersedia. Jangan membuka `dist/index.html` lewat URL `file://` karena modul dan mesh dimuat lewat HTTP.

## Peta sumber

| Bagian | Berkas |
|---|---|
| Template dan data katalog | `src/index.template.html`, `catalog/plugins.json` |
| Web statis | `dist/index.html`, `dist/app-v5.js`, `dist/style-v5.css` |
| Latar scroll | `dist/rak.css`, `dist/rak.mjs`, `dist/rak-motion.mjs`, `dist/rak-material.mjs`, `dist/rak-camera.mjs` (framing), `dist/rak-state.mjs` (pemilihan poster dan render) |
| Geometri CAD dan poster | `cad/rak.py`, `cad/rak-posters.py`, `dist/assets/bangku/rak-*.webp`, `Rak-Display-Demo.*` |
| Sinkronisasi metadata unduhan | `scripts/sync-releases.mjs`; tes lokal memakai fixture, bukan rilis sungguhan |

Edit template/data lalu jalankan `node scripts/build-catalog.mjs` untuk membangun ulang HTML. Three.js dan font disertakan dengan lisensi upstream. Repo tidak memuat konfigurasi penyedia hosting, workflow deploy, atau kredensial. Baseline snapshot: `5e09a321e7a208f3c569c51abcbf972e18cc9672` pada sumber preview privat.

Lihat [AUDIT.md](AUDIT.md) untuk brief auditor. Jangan mengunggah kode ke layanan lain atau membuka akses publik tanpa izin Bima.

## AI Audit Bridge
See [deployment and access notes](docs/audit-bridge-deploy.md). The public catalog and downloads are independent of this feature.

Untuk audit branch ini, mulai dari [catatan patch Etalase](docs/etalase-patch-review.md).
