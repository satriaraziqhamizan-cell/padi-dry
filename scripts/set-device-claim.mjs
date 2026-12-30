/**
 * Skrip Admin SDK untuk memasang custom claim `deviceId` pada akun perangkat ESP32.
 *
 * Prasyarat:
 *   npm install -D firebase-admin
 *   export GOOGLE_APPLICATION_CREDENTIALS="/path/ke/serviceAccountKey.json"
 *
 * Cara pakai:
 *   node scripts/set-device-claim.mjs <UID_AKUN_ESP32> <DEVICE_ID>
 *
 * Contoh:
 *   node scripts/set-device-claim.mjs AbCdEf123456 PADI-DRY-001
 */

import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const [uid, deviceId] = process.argv.slice(2);

if (!uid || !deviceId) {
  console.error('Penggunaan: node scripts/set-device-claim.mjs <UID_AKUN_ESP32> <DEVICE_ID>');
  process.exit(1);
}

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Error: Set environment variable GOOGLE_APPLICATION_CREDENTIALS ke file service account JSON.');
  process.exit(1);
}

initializeApp({ credential: applicationDefault() });

try {
  await getAuth().setCustomUserClaims(uid, { deviceId });
  console.log(`Berhasil memasang custom claim { deviceId: "${deviceId}" } pada UID ${uid}.`);
  console.log('Catatan: perangkat ESP32 perlu login ulang atau menyegarkan token agar claim aktif.');
} catch (err) {
  console.error('Gagal memasang custom claim:', err);
  process.exit(1);
}
