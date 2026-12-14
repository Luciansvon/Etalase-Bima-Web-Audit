# Review patch Etalase (14 Desember 2026)

Branch review memuat perubahan ET-01–ET-08 terhadap versi produksi saat pemeriksaan, beserta sumber Audit Inbox yang sudah dipasang. Tidak ada perubahan desain UI menyeluruh, paket RBZ, tujuan unduhan, atau data Inbox. Sket CNC tetap ditahan.

| ID | Perubahan yang bisa diperiksa |
|---|---|
| ET-01 | Tombol repositori Logic Auditor V2 memakai gaya kartu skill lain. |
| ET-02 | `aria-current` hanya dipasang pada tautan navigasi, bukan pada CTA hero. CTA tetap menjalankan filter. |
| ET-03 | 404 memakai favicon, versi stylesheet yang sama, header navigasi dan tombol pulang. |
| ET-04 | Label ukuran mengikuti aturan pembulatan sinkronisasi pada metadata GitHub v0.7.0: Joinery Studio 92 KiB (93597 B), Sket Namer 261 KiB (266248 B), StressTest 721 KiB (737525 B). |
| ET-05 | Deklarasi warna rak digabung dengan nilai akhir tetap sama. Aturan narasi lama yang tidak punya markup di halaman ini dihapus. |
| ET-06 | Filter tetap bekerja tanpa dialog. Metadata kartu yang tidak lengkap tidak menghentikan inisialisasi. |
| ET-07 | Poster alternatif baru dimuat saat WebGL gagal atau konteks hilang. Poster hero tetap tersedia ketika JS nonaktif atau pengunjung memilih reduced motion. |
| ET-08 | README mencantumkan modul kamera dan state rak. |

## Verifikasi

- `npm test` dan `npm run test:audit`. Uji integrasi GitHub memakai respons tiruan, bukan publikasi Issue atau PR.
- Chromium lokal: desktop 1280×900 dengan WebGL software dan 7 komponen; 8 tautan RBZ dipertahankan; tanpa unduhan poster urai/detail pada jalur WebGL. Cek filter, pencarian saat dialog dihilangkan, buka/tutup dialog, dan semantik CTA/nav.
- Mobile 390×844: simulasi WebGL tidak tersedia menampilkan poster, dan rute 404 lokal mengembalikan HTTP 404 serta tombol kembali bekerja.
- Ini branch review. Perilaku 404 dan koneksi GitHub tidak dinyatakan terverifikasi di deployment produksi untuk patch ini.
