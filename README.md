# PADI-DRY CONTROL

**Smart Adaptive Hybrid Solar-Biomass Drying System**  
*Harnessing Sunlight and Agricultural Waste for Smarter Grain Drying.*

Aplikasi web pemantauan, pengelolaan batch, dokumentasi kadar air manual, dan evaluasi proses pengeringan gabah hibrida surya-biomassa berbasis IoT.

---

## Fitur Utama (14 Halaman)
1. **Login** (`/login`) — Autentikasi email/password, lupa password, dan tombol **Coba Mode Demo** (pilih role: `admin`, `operator`, `viewer`).
2. **Ringkasan** (`/`) — Status perangkat, batch aktif, suhu udara, RH, suhu gabah, durasi, grafik ringkas, peringatan terbaru, dan log energi.
3. **Pemantauan Live** (`/monitoring`) — Nilai sensor (menampilkan *Tidak tersedia* jika `null`), grafik bergulir (`15 menit` / `1 jam` / `Seluruh batch`), indikator umur data, deteksi offline (`> 3× interval`), serta permintaan kendali kipas/damper.
4. **Energi & Biomassa** (`/energy`) — Status surya & pemanas biomassa tidak langsung, linimasa perpindahan mode, input timbangan biomassa, serta **dialog checklist keselamatan wajib** sebelum mengirim permintaan aktivasi biomassa.
5. **Neraca Sekam** (`/husk-balance`) — Menghitung jatah sekam batch, panas yang masih dibutuhkan, ambang efisiensi, dan sisa jatah, lalu memberi **saran** panas tambahan beserta alasannya. Aplikasi tidak pernah menyalakan tungku sendiri; persetujuan operator tetap lewat halaman Energi & Biomassa. Rumus dan pengujiannya ada di `src/lib/huskBalance.ts`.
6. **Batch Pengeringan** (`/batches`) — Buat, mulai, jeda, lanjutkan, selesaikan, dan batalkan batch (aturan 1 batch aktif per perangkat).
7. **Kadar Air Manual** (`/moisture`) — Input manual *grain moisture meter* terkalibrasi (bukan dihitung dari RH atau load cell), grafik titik diskrit, rata-rata/min–maks/simpangan baku antar titik sampel, dan kurva massa sampel opsional.
8. **Riwayat & Ekspor** (`/history`) — Pencarian, filter multi-kriteria, detail batch, ekspor **CSV** dan **PDF** langsung di browser (otomatis diberi label `SIMULASI` bila memuat data demo).
9. **Model 3D Alat** (`/device-3d`) — Model Three.js interaktif dengan *exploded view*, preset kamera, 11 komponen dapat diklik, jalur udara bersih (biru) terpisah dari gas pembakaran (merah tua), dan dukungan memuat file `.glb` dari Blender. Bila perangkat tidak mendukung WebGL, daftar komponennya tetap ditampilkan.
10. **Asisten Data AI** (`/assistant`) — Analisis baca-saja (*read-only*) yang hanya mengacu pada data batch terpilih, default **Analisis Berbasis Aturan (Lokal, tanpa API)** + opsi **Model AI Server (`/api/assistant`)**.
11. **Analisis Performa** (`/analytics`) — Perbandingan perlakuan `P1`/`P2`/`P3` (rata-rata, simpangan baku, jumlah ulangan `n`), rumus eksplisit, dan penjagaan data hilang untuk efisiensi termal.
12. **Keberlanjutan** (`/sustainability`) — Agregat gabah dikeringkan, biomassa terpakai, listrik, estimasi biaya berdasarkan harga satuan pengguna, serta asumsi & keterbatasan ilmiah.
13. **Kelola Perangkat** (`/devices`, khusus admin) — Tambah/edit perangkat, centang sensor terpasang, status koneksi, versi firmware, dan riwayat error.
14. **Pengaturan** (`/settings`) — Profil, mode data, batas operasi beserta sumber referensinya, harga satuan, nilai kalor, asumsi neraca sekam, notifikasi, dan manajemen role pengguna.

---

## Menjalankan Secara Lokal (Mode Demo)

```bash
npm install
npm run dev
```
Buka `http://localhost:3000`. Mode default adalah `VITE_DATA_MODE=demo` (data tersimpan di `localStorage` browser dan simulator menghasilkan data tiap 5 detik).

### Menjalankan Unit Test Rumus
```bash
npx vitest run
```
*(Catatan: pasang `vitest` sebagai devDependency jika belum terpasang secara global).*

---

## Setup Firebase (Paket Gratis Spark)

Seluruh backend memakai **Firebase Realtime Database** dan **Firebase Authentication** (tanpa Cloud Storage/Cloud Functions berbayar).

1. Buat proyek baru di [Firebase Console](https://console.firebase.google.com/).
2. Aktifkan **Authentication → Email/Password**.
3. Aktifkan **Realtime Database** (pilih region terdekat, mis. `asia-southeast1`).
4. Deploy aturan keamanan dari file `database.rules.json` (default tolak semua).
5. **Membuat Admin Pertama:** daftarkan satu akun lewat Authentication, lalu tambahkan node berikut secara manual di Realtime Database Console:
   ```json
   "users": {
     "<UID_ADMIN_PERTAMA>": {
       "nama": "Admin Utama",
       "email": "email@domain.com",
       "role": "admin",
       "createdAt": 1735540000000
     }
   }
   ```
6. Salin `.env.example` menjadi `.env`, isi `VITE_FIREBASE_*`, lalu ubah `VITE_DATA_MODE=firebase`.

### Menghubungkan ESP32 & Memasang Custom Claim
1. Buat akun khusus perangkat di Firebase Authentication (mis. `padidry001@device.local`).
2. Pasang `firebase-admin` sementara dan jalankan skrip Admin SDK untuk menambahkan custom claim `deviceId`:
   ```bash
   npm install -D firebase-admin
   export GOOGLE_APPLICATION_CREDENTIALS="/path/ke/serviceAccountKey.json"
   node scripts/set-device-claim.mjs <UID_AKUN_ESP32> PADI-DRY-001
   ```
3. Lihat petunjuk lengkap pin (termasuk resistor pull-up eksternal `10 kΩ` wajib untuk GPIO 35), tombol reset `SAFETY` fisik (GPIO 32), library `mobizt/FirebaseClient`, dan prosedur uji bangku di `firmware/README.md`.

### Menguji Aturan Keamanan (`database.rules.json`)
File aturan sudah memisahkan izin: **admin** boleh menambah/mengubah `devices/{id}/dataType`, `metadata`, dan `config`, tetapi **hanya akun ESP32** dengan custom claim `deviceId` yang boleh menulis `sensors`, `status`, dan `actuators`.
Untuk menguji di Firebase Emulator (membutuhkan Java Runtime):
```bash
firebase emulators:exec --only database "node scripts/test-rules.mjs"
```

### Deploy ke Firebase Hosting
```bash
npm run build
firebase deploy --only hosting,database
```
*(Catatan: route opsional `/api/assistant` berjalan pada server Node/Express `server.ts`; untuk hosting statis murni tanpa server Node, gunakan mode default **Analisis Berbasis Aturan Lokal**).*

---

## Skenario Demo 3 Menit untuk Juri
1. **0:00–0:35** — Buka halaman **Login**, tunjukkan identitas PADI-DRY dan masuk dengan tombol **Coba Mode Demo (admin)**.
2. **0:35–1:10** — Pada **Ringkasan** & **Pemantauan Live**, tunjukkan banner **MODE SIMULASI** yang jujur, nilai sensor tabular, dan klik tombol **Simulator** untuk menguji skenario *Mendung* → *Sensor suhu rusak* (alat otomatis beralih ke `SAFETY`).
3. **1:10–1:45** — Kembalikan ke *Cerah*, buka **Energi & Biomassa**, klik **Minta Aktifkan Biomassa** untuk memperlihatkan dialog checklist keselamatan wajib dan konfirmasi perangkat.
4. **1:45–2:20** — Buka **Kadar Air Manual** (tunjukkan titik diskrit *grain moisture meter*, bukan garis real-time) dan **Model 3D Alat** (geser *Exploded View*, klik *Heat Exchanger* & *Cerobong*).
5. **2:20–3:00** — Buka **Riwayat & Ekspor** (tunjukkan ekspor CSV/PDF berlabel `SIMULASI`), **Analisis Performa** (`P1`/`P2`/`P3`), serta **Asisten Data AI** (tanyakan *"Bagaimana tren suhu?"*).

---

## Keterbatasan & Kejujuran Data
- **Sudah nyata:** seluruh antarmuka web 14 halaman, arsitektur `DataSource`, validasi Zod, rumus pengeringan, neraca sekam & biaya, ekspor CSV/PDF berlabel, model 3D interaktif, dan sketsa firmware ESP32 + `database.rules.json`.
- **Masih simulasi:** seluruh data perangkat, batch (`PDR-SIM-001` s.d. `PDR-SIM-004`), log sensor, dan pengukuran kadar air demo berasal dari simulator browser.
- **Asumsi:** efisiensi panas sekam 16% pada data demo adalah asumsi rancangan. Ganti di Pengaturan dengan hasil uji alat.
- **Belum diuji:** koneksi hardware ESP32 fisik, pengujian *heat exchanger* pembakaran biomassa, kalibrasi *grain moisture meter*, serta emulator aturan keamanan Firebase pada lingkungan lokal pengguna.
