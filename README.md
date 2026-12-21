# Ruteo

Trip planner berbasis web: susun itinerary, atur budget, simpan tempat tujuan, hitung split bill, dan bagikan jadwal ke teman satu trip.

Nama Ruteo diambil dari kata *rute*. Logonya berupa jalan berkelok: titik penuh di kiri bawah adalah titik berangkat, cincin di kanan atas adalah tujuan. Bentuk cincinnya sama dengan titik-titik pemberhentian di halaman itinerary.

## Cara menjalankan

Tidak perlu instalasi. Buka `index.html` dengan dobel klik, atau seret ke browser (Chrome, Edge, Firefox).

Data tersimpan di `localStorage` browser yang kamu pakai. Untuk memindahkan data ke perangkat lain, pakai **Bagikan > Unduh file trip**, lalu **Impor file trip** di perangkat tujuan.

## Fitur

| Menu | Isi |
| --- | --- |
| **Trip** | Nama, tanggal, satu atau beberapa kota tujuan (dengan saran kota saat mengetik), dan daftar anggota. |
| **Itinerary** | Kegiatan per hari dengan jam mulai dan selesai, lokasi (langsung ke Google Maps), kategori, perkiraan biaya, dan siapa saja yang ikut. Tampil seperti peta jalur kereta, satu warna per hari. Pilihan "Jadwal untuk" menampilkan jadwal satu orang saja. |
| **Tempat** | Daftar incaran: wisata, kuliner, penginapan, belanja. Ada prioritas (wajib atau kalau sempat), tanda sudah dikunjungi, dan tombol "Masukkan ke itinerary". |
| **Budget** | Total budget dan batas per kategori. Membandingkan rencana (dari itinerary) dengan yang benar-benar terpakai (dari split bill), plus hitungan per orang. |
| **Split bill** | Catat siapa yang menalangi. Bisa bagi rata atau nominal per orang. Ruteo menghitung transfer paling sedikit supaya semua impas, lalu bisa ditandai lunas dan dikirim ke WhatsApp. |
| **Bagikan** | Kirim itinerary ke WhatsApp, salin link trip, unduh kalender `.ics` (Google Calendar, Outlook, Apple Calendar), unduh file trip, dan cetak atau simpan PDF jadwal per orang. |

## Saran kota saat mengetik

Di formulir trip, ketik 2 huruf atau lebih pada kolom kota tujuan, lalu pilih dari daftar (klik, atau panah atas/bawah lalu Enter). Kalau kota tidak ada di daftar, nama yang diketik tetap bisa dipakai.

Sumber saran diatur di `js/config.js`:

- **Bawaan: Open-Meteo.** Langsung jalan tanpa API key. Gratis untuk penggunaan non-komersial (website pribadi tanpa iklan atau langganan).
- **Google Maps.** Isi `googleMapsApiKey` di `js/config.js`. Langkahnya:
  1. Buka console.cloud.google.com, buat project baru.
  2. Aktifkan penagihan (billing) untuk project itu. Google meminta kartu, tapi autocomplete punya kuota gratis bulanan yang besar untuk proyek pribadi.
  3. Di *APIs & Services > Library*, aktifkan **Maps JavaScript API** dan **Places API (New)**.
  4. Di *APIs & Services > Credentials*, pilih *Create credentials > API key*.
  5. Batasi key tersebut. Di *Application restrictions* pilih *Websites*, lalu tambahkan `http://localhost:5500/*` dan alamat hosting kamu nanti. Di *API restrictions*, pilih dua API di langkah 3.
  6. Tempel key ke `js/config.js`, simpan, lalu muat ulang halaman.

  Karena key ini tampil di kode website, pembatasan di langkah 5 wajib supaya tidak dipakai orang lain. Jalankan Ruteo lewat `localhost` (bukan dobel klik `index.html`), karena key yang dibatasi per website tidak berlaku untuk file lokal.

## Struktur folder

```
Ruteo/
├── index.html
├── css/style.css
├── js/app.js
├── js/config.js        pengaturan (API key Google Maps, opsional)
└── assets/
    ├── logo.svg        logo lengkap (tanda + tulisan)
    ├── logo-mark.svg   tanda saja, untuk ikon aplikasi atau foto profil
    └── favicon.svg     ikon tab browser
```

## Supaya link trip bisa dibuka teman

Saat dibuka dari file di komputer, link trip hanya berlaku di komputer itu. Agar teman bisa membukanya, unggah folder ini ke hosting statis gratis, misalnya:

- **GitHub Pages**: buat repo, unggah isi folder, aktifkan Pages di Settings.
- **Netlify Drop**: seret folder ke app.netlify.com/drop.

Seluruh isi trip ikut tersimpan di dalam link itu, jadi tidak butuh server atau database.

## Identitas visual

- Logo: garis pandan `#146B4E`, titik dan cincin tinta `#17211D`. Tanpa kotak latar, supaya tidak terlihat seperti ikon aplikasi keuangan.
- Warna aplikasi: pandan `#146B4E`, laut `#1D5FA8`, kunyit `#E8A317` (hanya untuk penanda kecil), cabai `#B83227`, latar `#F1F4EE`.
- Huruf: Plus Jakarta Sans, karya foundry Indonesia Tokotype (dimuat dari Google Fonts).
