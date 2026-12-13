# Wikajaya Print & Wikajaya Scanner

Dua tools berbasis web untuk kebutuhan cetak dan scan dokumen. Semua pemrosesan berjalan di browser, foto dan dokumen tidak diupload ke server.

Klik logo **wikajaya** di header untuk berpindah antara kedua tools lewat sidebar.

## 1. Wikajaya Print — Cetak Pas Foto

![Wikajaya Print](docs/print.svg)

Tools untuk menyusun dan mencetak pas foto: upload foto, ganti background, atur ukuran dan jumlah, susun di kertas, lalu cetak atau unduh.

### Fitur

- Grup foto dengan ukuran campuran dalam satu lembar (2×3, 3×4, 4×6 cm, paspor, visa, custom)
- Edit Image per grup: crop, background warna/AI di browser, kuas perbaikan, frame, penyesuaian warna
- Frame putih ditambahkan di luar ukuran foto, bisa diatur per grup atau semua foto sekaligus
- Kertas A4, Officio/Folio 8,5 × 13 inci, dan ukuran lain; layout dari kiri atas, margin dan jarak antar foto bisa diatur
- Garis potong tipis 30%
- Preview kertas dengan zoom 50–400%
- Ekspor PDF/JPG/PNG 300 DPI dan cetak langsung lewat tab baru

## 2. Wikajaya Scanner — Scan Dokumen

![Wikajaya Scanner](docs/scanner.svg)

Tools untuk mengubah foto dokumen menjadi hasil scan yang lurus dan bersih, banyak halaman sekaligus.

### Fitur

- Tambah halaman dari upload, seret-letakkan, tempel Ctrl+V, atau kamera
- Halaman bisa diurutkan, diduplikat, diputar, dan dihapus
- Deteksi sudut dokumen otomatis, crop perspektif 4 titik atau persegi, kaca pembesar saat menyeret titik sudut
- Filter Asli, Auto Scan (hapus bayangan + white balance), Dokumen, Abu-abu, Hitam Putih, plus slider penyesuaian
- Terapkan filter ke semua halaman, tahan untuk membandingkan dengan asli, undo/redo
- Preview hasil dengan zoom 50–400% (area pemotongan tidak ikut zoom)
- Output kertas A4/F4/Letter atau sesuai crop di 300 DPI, margin bisa diatur
- Unduh JPG/PNG per halaman, PDF banyak halaman, dan cetak lewat tab baru

## Struktur Repo

```
.
├── index.html          # Wikajaya Print (satu file, mandiri)
├── scanner/
│   └── index.html      # Wikajaya Scanner (satu file, mandiri)
├── favicon.svg
└── docs/               # screenshot untuk README
```

Kedua tools saling terhubung dengan link relatif (`scanner/` dan `../`), jadi navigasi antar tools tetap di dalam hosting yang sama.

## Menjalankan

Buka `index.html` di browser, atau host folder ini sebagai situs statis (GitHub Pages, Vercel, Netlify). Tidak ada proses build dan tidak ada dependensi yang perlu diinstall.
