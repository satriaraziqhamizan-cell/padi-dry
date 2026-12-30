/**
 * Uji aturan keamanan database.rules.json terhadap Firebase Realtime Database Emulator.
 *
 * Prasyarat:
 *   Java Runtime (JRE 11+) terpasang di komputer lokal.
 *   npm install -D @firebase/rules-unit-testing
 *
 * Jalankan:
 *   firebase emulators:exec --only database "node scripts/test-rules.mjs"
 */

import fs from 'fs';
import assert from 'assert/strict';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { ref, set, update, get } from 'firebase/database';

const testEnv = await initializeTestEnvironment({
  projectId: 'padi-dry-rules-test',
  database: {
    rules: fs.readFileSync('database.rules.json', 'utf8'),
    host: '127.0.0.1',
    port: 9000,
  },
});

try {
  // Seed roles menggunakan konteks tanpa batas keamanan
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    await set(ref(db, 'users/admin-uid'), { nama: 'Admin', email: 'a@x.id', role: 'admin' });
    await set(ref(db, 'users/op-uid'), { nama: 'Op', email: 'o@x.id', role: 'operator' });
    await set(ref(db, 'users/view-uid'), { nama: 'View', email: 'v@x.id', role: 'viewer' });
  });

  const anon = testEnv.unauthenticatedContext().database();
  const admin = testEnv.authenticatedContext('admin-uid').database();
  const op = testEnv.authenticatedContext('op-uid').database();
  const viewer = testEnv.authenticatedContext('view-uid').database();
  const esp = testEnv.authenticatedContext('esp-uid', { deviceId: 'PADI-DRY-001' }).database();
  const espOther = testEnv.authenticatedContext('esp2-uid', { deviceId: 'PADI-DRY-002' }).database();

  // 1. Default tolak semua untuk anonim
  await assertFails(get(ref(anon, 'devices')));
  await assertFails(set(ref(anon, 'batches/b1'), { beratAwal: 5 }));

  // 2. Admin bisa menambah perangkat (dataType, metadata, config), TETAPI dilarang menulis sensor/status/actuators
  await assertSucceeds(
    update(ref(admin, 'devices/PADI-DRY-001'), {
      dataType: 'real',
      metadata: {
        nama: 'Unit 01',
        lokasi: 'Lab',
        versiFirmware: '1.0',
        daftarSensor: { tempInlet: true },
      },
      config: { tempMin: 35, tempMax: 52, grainTempMax: 43, intervalDetik: 5 },
    }),
  );
  await assertFails(set(ref(admin, 'devices/PADI-DRY-001/sensors/tempInlet'), 45.0));
  await assertFails(set(ref(admin, 'devices/PADI-DRY-001/status/online'), true));
  await assertFails(set(ref(admin, 'devices/PADI-DRY-001/actuators/biomassHeater'), true));

  // 3. Hanya ESP32 dengan custom claim deviceId yang cocok yang boleh menulis telemetri alatnya
  await assertSucceeds(set(ref(esp, 'devices/PADI-DRY-001/sensors/tempInlet'), 47.2));
  await assertFails(set(ref(espOther, 'devices/PADI-DRY-001/sensors/tempInlet'), 47.2));

  // 4. Pengguna tidak boleh mengubah role miliknya sendiri
  await assertFails(set(ref(admin, 'users/admin-uid/role'), 'viewer'));
  await assertFails(set(ref(viewer, 'users/view-uid/role'), 'admin'));

  // 5. Viewer hanya baca; Operator boleh buat batch & perintah pending; ESP32 boleh jawab perintah
  await assertFails(set(ref(viewer, 'batches/b1'), { beratAwal: 5, perlakuan: 'P3', dataType: 'real' }));
  await assertSucceeds(set(ref(op, 'batches/b1'), { beratAwal: 5, perlakuan: 'P3', dataType: 'real' }));
  await assertSucceeds(
    set(ref(op, 'commands/PADI-DRY-001/cmd1'), {
      type: 'SET_FAN',
      requestedBy: 'op-uid',
      createdAt: Date.now(),
      expiresAt: Date.now() + 30000,
      state: 'pending',
    }),
  );
  await assertSucceeds(
    update(ref(esp, 'commands/PADI-DRY-001/cmd1'), { state: 'accepted', reason: 'OK' }),
  );
  await assertFails(set(ref(esp, 'commands/PADI-DRY-001/cmd-fake'), { type: 'SET_FAN', state: 'pending' }));

  // 6. activeBatchId hanya boleh diubah admin/operator (ESP32 hanya membaca)
  await assertSucceeds(set(ref(op, 'devices/PADI-DRY-001/activeBatchId'), 'b1'));
  await assertFails(set(ref(viewer, 'devices/PADI-DRY-001/activeBatchId'), 'b1'));
  await assertFails(set(ref(esp, 'devices/PADI-DRY-001/activeBatchId'), 'b1'));
  await assertSucceeds(get(ref(esp, 'devices/PADI-DRY-001/activeBatchId')));

  console.log('SEMUA TES database.rules.json LOLOS.');
} finally {
  await testEnv.cleanup();
}
