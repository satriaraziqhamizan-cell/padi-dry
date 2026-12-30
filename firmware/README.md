# Firmware ESP32 — PADI-DRY UNIT

> **PERINGATAN KESELAMATAN KRITIS:**
> - **Emergency Stop fisik WAJIB memutus daya pemanas/biomassa secara langsung** (melalui kontak NC / kontaktor *hardwired*), **TIDAK lewat ESP32** maupun perangkat lunak. Pin `GPIO 35` hanya berfungsi untuk pembacaan status (*sense*) agar firmware mencatat mode `SAFETY` dan mengirim notifikasi.
> - Firmware ini **bukan pengganti** pemutus suhu fisik (*thermal limiter*), sekering kelistrikan, maupun prosedur keselamatan operator. Sistem pembakaran biomassa wajib menggunakan pemanas tidak langsung (*heat exchanger*) agar asap tidak bersentuhan dengan gabah, serta harus diuji oleh teknisi yang kompeten.

## Daftar Pustaka (PlatformIO)
- `mobizt/FirebaseClient` (`^1.5.0`, pengganti resmi `Firebase-ESP-Client`)
- `adafruit/Adafruit SHT31 Library` (`^2.2.2`)
- `paulstoffregen/OneWire` (`^2.3.8`) & `milesburton/DallasTemperature` (`^3.11.0`)
- `bblanchon/ArduinoJson` (`^7.2.0`)

## Tabel Pin ESP32 DevKit
| Komponen | Pin ESP32 | Resistor / Catatan Penting |
|---|---|---|
| SHT31 SDA / SCL | GPIO 21 / GPIO 22 | Bus I2C alamat `0x44` |
| DS18B20 Data | GPIO 4 | **Wajib** pull-up eksternal `4,7 kΩ` ke `3,3V` |
| MOSFET Driver Kipas DC | GPIO 25 | Sinyal PWM `20 kHz` (minimal PWM `180` saat biomassa menyala) |
| Relay Pemanas Biomassa | GPIO 26 | Kontrol sekunder (wajib interlock & pemutus daya fisik independen) |
| Damper Udara | GPIO 27 | `HIGH = SOLAR`, `LOW = MIXED/CLOSED` |
| Tombol Reset SAFETY Fisik | GPIO 32 | `INPUT_PULLUP` internal, hubungkan ke `GND`; tahan ≥ 2 detik saat sensor & E-Stop aman |
| Sensor Cahaya (opsional) | GPIO 34 | Input-only ADC |
| Emergency Stop Sense | GPIO 35 | **Input-only tanpa pull-up/pull-down internal. WAJIB pasang resistor pull-up eksternal `10 kΩ` ke `3,3V`!** (`LOW` = ditekan). Daya pemanas tetap wajib diputus langsung oleh tombol E-Stop fisik. |

## Perilaku Keselamatan & Pencatatan Cloud
- **Non-blocking Wi-Fi & NTP:** `connectWiFi()` dan `syncNtpTime()` berbasis `millis()` tanpa `while`/`delay`, sehingga pemeriksaan E-Stop, pembacaan suhu, dan interlock selalu berjalan meskipun Wi-Fi atau cloud terputus.
- **Interlock Kipas & Biomassa:** Perintah `SET_FAN` (OFF) ditolak dan `SET_FAN_PWM` dibatasi minimal `180` selama pemanas biomassa menyala.
- **Batch Aktif Otomatis:** Tidak perlu mengisi `ACTIVE_BATCH_ID` manual di kode. ESP32 membaca `/devices/{deviceId}/activeBatchId` yang diperbarui otomatis oleh aplikasi web saat batch dimulai, dilanjutkan, dijeda, selesai, atau dibatalkan.
- **Riwayat Cloud:** Saat online dan `activeBatchId` terisi, ESP32 menulis sampel ke `/sensor_logs/{deviceId}/{activeBatchId}` tiap interval dan menulis segmen perubahan mode (`mulai`, `selesai`, `alasan`) ke `/energy_logs/{deviceId}/{activeBatchId}`.

## Kompilasi & Pengujian
Karena PlatformIO CLI (`pio`) tidak terpasang di lingkungan build ini, jalankan secara lokal:
```bash
cd firmware
pio run
```
1. Ubah `WIFI_SSID`, `WIFI_PASSWORD`, `API_KEY`, `DATABASE_URL`, `DEVICE_EMAIL`, dan `DEVICE_PASS`.
2. Jalankan skrip Admin SDK `node scripts/set-device-claim.mjs <UID_AKUN_ESP32> PADI-DRY-001` agar akun perangkat mendapatkan custom claim `deviceId`.
3. Untuk produksi, ganti `sslClient.setInsecure()` dengan Root CA Google/Firebase (`sslClient.setCACert(...)`).
4. Uji putuskan Wi-Fi serta cabut kabel **SHT31** maupun **DS18B20** → perangkat harus tetap langsung masuk mode `SAFETY` dan mematikan relay biomassa.
5. Uji tombol **Emergency Stop fisik** → daya pemanas harus langsung terputus secara elektrik meski ESP32 dilepas/hang.
6. Pasang kembali sensor lalu tahan tombol **GPIO 32** selama 2 detik → mode `SAFETY` direset secara fisik.
