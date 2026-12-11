# Brief untuk auditor

Audit snapshot ini secara read-only. Laporkan temuan dan saran defensif; jangan ubah situs atau rilis. Pisahkan fakta hasil uji dari dugaan dan cantumkan berkas/baris, dampak, perbaikan terkecil, dan kriteria lulus.

## Prioritas

1. **Latar 3D.** Dengan WebGL 2, jalankan urutan utuh → explode → detail → utuh, lalu balik arah. Cek posisi kamera, clipping, jitter, ukuran viewport, dan penggunaan GPU/CPU. Latar adalah satu lapisan di belakang konten; elemen dekoratif tidak boleh menangkap klik.
2. **Ketahanan dan aksesibilitas.** Periksa layar 320–390 px dan desktop, reduced motion, JavaScript off, WebGL 2 tidak tersedia atau context loss, keyboard/fokus, keterbacaan teks di atas rak. Pastikan halaman tidak kosong bila mesh tidak bisa dimuat.
3. **Katalog.** Uji cari, kosong, reset, filter, anchor, modal detail, dan tautan. Baseline 13 kartu, 8 tautan RBZ, Sket CNC tanpa tautan unduhan. Jangan menjalankan plugin atau G-code.
4. **Build dan maintainability.** Jalankan tes di README, periksa HTML hasil build konsisten, identifikasi aset lama dan duplikasi yang masih direferensikan. Jangan jalankan sinkronisasi rilis produksi.

## Bukti awal

- Model: 7 solid valid, 61 pose diperiksa untuk irisan volume.
- Tes otomatis memeriksa lima rasio viewport secara matematis, bukan render GPU.
- Browser sebelumnya menguji urutan scroll dan pencarian pada fallback poster desktop. **WebGL 2 langsung dan perangkat mobile fisik belum terverifikasi.**
