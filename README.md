# PitTrack — Your Personal Finance & Goal Dashboard

Aplikasi web berbasis **Progressive Web App (PWA)** untuk memantau arus kas pribadi, mengatur anggaran bulanan dengan skema **50 / 15 / 10 / 25**, melacak **Total Uang Kumulatif** lintas siklus, serta menghitung estimasi pencapaian **Target Tabungan** secara otomatis.

Versi repository ini berjalan langsung dalam **Mode Lokal (Demo)** menggunakan data contoh dinamis di `localStorage` browser sehingga dapat langsung dicoba tanpa login. Dukungan sinkronisasi cloud melalui **Firebase Authentication (Google)** dan **Cloud Firestore** tetap tersedia sebagai konfigurasi opsional.

> **Demo Langsung:** `https://pittrack-personal-finance.vercel.app/` *(ganti setelah deploy ke Vercel)*

---

## Fitur Utama

- **Dashboard Keuangan & Saldo Kumulatif**
  - Menampilkan **Total Uang Sekarang** yang terakumulasi lintas bulan (Saldo Awal + Pemasukan − Pengeluaran − Target Dibeli) lengkap dengan rincian dana siap pakai dan pos tabungan.
  - Ringkasan siklus aktif (Pemasukan, Pengeluaran, Setor Target, Sisa Saldo Bebas) dengan navigasi antar siklus.
  - Peringatan otomatis ketika penggunaan pos Fleksibel mencapai **≥80%** atau melewati **100%**.
  - Grafik interaktif menggunakan Chart.js untuk komposisi pengeluaran dan perbandingan anggaran terhadap realisasi.
- **Pencatatan Transaksi Cepat**
  - Input untuk **Pengeluaran**, **Pemasukan**, dan **Setor Target** dengan pemformatan titik pemisah ribuan otomatis saat mengetik.
  - Filter pencarian berdasarkan kata kunci, tipe transaksi, kategori, maupun cakupan siklus.
  - Edit, hapus transaksi, serta **Export CSV**.
- **Anggaran 50 / 15 / 10 / 25**
  - Pembagian otomatis ke kelompok Wajib (50%), Darurat (15%), Fleksibel (10%), dan Target (25%) dari acuan pemasukan bulanan.
  - Penyesuaian batas nominal per kategori, tambah kategori kustom, dan bilah progres berwarna dinamis.
- **Target Tabungan & Simulasi**
  - Pilihan paket target siap pakai (**Setup Meja Kerja**, **Liburan Akhir Tahun**) maupun daftar **Kustom**.
  - Penanda item yang sudah dibeli, kalkulasi otomatis sisa kebutuhan, serta slider simulasi tabungan bulanan untuk memperkirakan bulan tercapai.
  - Checklist panduan sebelum melakukan pembelian.
- **Pengaturan, Backup & PWA**
  - Tanggal mulai siklus dapat disesuaikan (tanggal 1–28), misalnya mengikuti tanggal gajian.
  - Backup dan restore seluruh data dalam format **JSON**, muat ulang data demo, atau kosongkan data.
  - Responsif dengan *sidebar* di desktop dan *bottom navigation bar* di ponsel, serta dapat dipasang ke layar utama perangkat sebagai PWA.

---

## Teknologi yang Digunakan

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES Modules)
- **Visualisasi Data:** [Chart.js](https://www.chartjs.org/) `4.4.4`
- **Tipografi:** Plus Jakarta Sans & JetBrains Mono
- **Penyimpanan:** `localStorage` (bawaan mode demo) & **Firebase JS SDK** `13.5.1` (opsional: Authentication Google + Firestore)
- **PWA:** Web App Manifest & Service Worker (*network-first caching*)

---

## Struktur Folder

```text
pittrack-personal-finance/
├── .gitignore
├── index.html
├── manifest.json
├── sw.js
├── README.md
├── css/
│   └── style.css
└── js/
    ├── firebase-config.js   # Placeholder konfigurasi Firebase (opsional)
    ├── utils.js             # Pemformatan Rupiah, kalkulasi siklus, balance, CSV
    ├── state.js             # State aplikasi, data demo, adapter localStorage & Firestore
    ├── charts.js            # Konfigurasi grafik Chart.js
    └── app.js               # Pengendali tampilan, navigasi, event & autentikasi
```

---

## Cara Menjalankan Secara Lokal (Mode Demo)

Aplikasi ini menggunakan ES Modules sehingga harus dijalankan melalui server lokal, bukan dibuka langsung lewat `file://`.

1. Clone repository:
   ```bash
   git clone [https://github.com/SandyMProjects/pittrack-personal-finance.git](https://github.com/SandyMProjects/pittrack-personal-finance.git)
   cd pittrack-personal-finance
   ```
2. Jalankan server lokal menggunakan salah satu cara berikut:
   - **VS Code Live Server:** klik kanan `index.html` lalu pilih **Open with Live Server**.
   - **Python:**
     ```bash
     python -m http.server 8000
     ```
     Lalu buka `http://localhost:8000` di browser.

Aplikasi akan otomatis berjalan dalam **Mode Lokal (Demo)** dengan data transaksi contoh yang menyesuaikan bulan berjalan.

---

## Konfigurasi Firebase (Opsional untuk Penggunaan Pribadi)

Jika ingin menyinkronkan data pribadi antar perangkat (laptop dan ponsel):

1. Buat project baru di [Firebase Console](https://console.firebase.google.com/) dan daftarkan aplikasi web (`</>`).
2. Aktifkan **Authentication > Sign-in method > Google**.
3. Buat database **Cloud Firestore** dalam mode **Production**.
4. Atur **Firestore Security Rules** agar hanya akun Google Anda yang terverifikasi yang dapat mengakses data:
   ```js
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/{document=**} {
         allow read, write: if request.auth != null
           && request.auth.uid == userId
           && request.auth.token.email == 'email_google_anda@gmail.com'
           && request.auth.token.email_verified == true;
       }
     }
   }
   ```
5. Tambahkan domain lokal maupun domain deployment (misalnya `127.0.0.1` atau domain Vercel) pada **Authentication > Settings > Authorized domains**.
6. Isi nilai `firebaseConfig` pada `js/firebase-config.js` secara lokal (jangan commit kredensial pribadi ke repository public).

---

## Deployment ke Vercel & Instalasi PWA

1. Push repository ke GitHub, lalu impor project melalui dashboard [Vercel](https://vercel.com/).
2. Gunakan pengaturan bawaan (tanpa *build command*, *output directory* `.`).
3. Setelah link online aktif, buka di ponsel:
   - **Android Chrome:** ketuk menu titik tiga → **Install app** / **Tambahkan ke layar utama**.
   - **iPhone Safari:** ketuk ikon Bagikan → **Add to Home Screen**.

---

## Catatan Privasi & Keamanan

Repository publik ini hanya memuat data contoh (*dummy*) dan placeholder konfigurasi Firebase. Data asli pengguna pada mode demo tersimpan sepenuhnya di `localStorage` masing-masing browser dan tidak dikirim ke server mana pun.

---

## Lisensi & Pengembang

Dirilis di bawah lisensi MIT.

Dikembangkan oleh **Sandy Maulana Wibawa** — [@SandyMProjects](https://github.com/SandyMProjects)