import type {
  AppSnapshot,
  DeviceRecord,
  DryingBatch,
  EnergyLogEntry,
  HuskBalanceSettings,
  MoistureRecord,
  SensorLogEntry,
  UserProfile,
} from '../types/domain';
import {
  DEFAULT_HUSK_HEATING_VALUE_MJ_KG,
  DEFAULT_HUSK_HEATING_VALUE_SOURCE,
  DEFAULT_HUSK_RATIO_PERCENT,
  DEFAULT_HUSK_RATIO_SOURCE,
  DEMO_HUSK_EFFICIENCY_PERCENT,
  DEMO_HUSK_EFFICIENCY_SOURCE,
} from '../lib/huskBalance';

export function buildDemoHuskSettings(): HuskBalanceSettings {
  return {
    rasioSekamPersen: DEFAULT_HUSK_RATIO_PERCENT,
    sumberRasio: DEFAULT_HUSK_RATIO_SOURCE,
    efisiensiPersen: DEMO_HUSK_EFFICIENCY_PERCENT,
    sumberEfisiensi: DEMO_HUSK_EFFICIENCY_SOURCE,
    bagianSuryaPersen: 0,
  };
}

/** Berat sekam demo PDR-SIM-003, di bawah jatah sekam batch 5 kg (sekitar 0,88 kg). */
export const DEMO_BATCH_003_HUSK_KG = 0.78;

export function buildSeedSnapshot(now = Date.now()): AppSnapshot {
  const hour = 3_600_000;
  const min = 60_000;

  const users: UserProfile[] = [
    {
      uid: 'demo-admin',
      nama: 'Satria Raziq (Admin Demo)',
      email: 'admin@padidry.local',
      role: 'admin',
      createdAt: now - 30 * 24 * hour,
    },
    {
      uid: 'demo-operator',
      nama: 'Budi Santoso (Operator Demo)',
      email: 'operator@padidry.local',
      role: 'operator',
      createdAt: now - 20 * 24 * hour,
    },
    {
      uid: 'demo-viewer',
      nama: 'Dewan Juri (Viewer Demo)',
      email: 'juri@padidry.local',
      role: 'viewer',
      createdAt: now - 5 * 24 * hour,
    },
  ];

  const devices: DeviceRecord[] = [
    {
      id: 'PADI-DRY-001',
      dataType: 'simulasi',
      metadata: {
        nama: 'Unit Prototipe Lab 01',
        lokasi: 'Laboratorium Pascapanen · Jambi',
        versiFirmware: 'v1.0.0-sim',
        daftarSensor: {
          tempInlet: true,
          tempOutlet: true,
          tempGrain: true,
          humidity: true,
          lightLux: true,
          airSpeed: true,
          sampleMassKg: true,
        },
        dayaKipasWatt: 18,
        luasSaluranM2: 0.04,
      },
      status: {
        online: true,
        lastSeen: now,
        mode: 'SOLAR',
        errorCode: null,
      },
      sensors: {
        tempInlet: 48.2,
        tempOutlet: 39.4,
        tempGrain: 37.8,
        humidity: 44.5,
        lightLux: 68500,
        airSpeed: 1.8,
        sampleMassKg: 4.52,
        timestamp: now,
      },
      actuators: {
        fan: true,
        fanPwm: 195,
        damper: 'SOLAR',
        biomassHeater: false,
      },
      config: {
        tempMin: 38,
        tempMax: 52,
        grainTempMax: 43,
        intervalDetik: 5,
        sumberBatas: 'Contoh simulasi demo — wajib diganti dengan acuan literatur & hasil validasi sebelum uji fisik.',
      },
    },
    {
      id: 'PADI-DRY-002',
      dataType: 'simulasi',
      metadata: {
        nama: 'Unit Pembanding Surya 02',
        lokasi: 'Area Uji Terbuka · Jambi',
        versiFirmware: 'v1.0.0-sim',
        daftarSensor: {
          tempInlet: true,
          tempOutlet: true,
          tempGrain: true,
          humidity: true,
          lightLux: true,
          airSpeed: false,
          sampleMassKg: false,
        },
        dayaKipasWatt: 12,
        luasSaluranM2: null,
      },
      status: {
        online: true,
        lastSeen: now - 3000,
        mode: 'IDLE',
        errorCode: null,
      },
      sensors: {
        tempInlet: 33.1,
        tempOutlet: 32.4,
        tempGrain: 31.0,
        humidity: 66.2,
        lightLux: 64000,
        airSpeed: null,
        sampleMassKg: null,
        timestamp: now - 3000,
      },
      actuators: {
        fan: false,
        fanPwm: 0,
        damper: 'CLOSED',
        biomassHeater: false,
      },
      config: {
        tempMin: 38,
        tempMax: 52,
        grainTempMax: 43,
        intervalDetik: 5,
        sumberBatas: 'Contoh simulasi demo — wajib diganti dengan acuan literatur & hasil validasi.',
      },
    },
  ];

  // Historical completed batches (SIMULASI) covering P1, P2, P3
  const batches: DryingBatch[] = [
    {
      id: 'PDR-SIM-001',
      deviceId: 'PADI-DRY-002',
      dataType: 'simulasi',
      perlakuan: 'P1',
      ulangan: 1,
      varietas: 'Ciherang',
      beratAwal: 5.0,
      beratAkhir: 4.41,
      kadarAirAwal: 24.0,
      kadarAirTarget: 14.0,
      kadarAirAkhir: 14.2,
      startTime: now - 14 * 24 * hour,
      endTime: now - 14 * 24 * hour + 10.5 * hour,
      status: 'COMPLETED',
      catatan: 'SIMULASI: Pengeringan matahari langsung, sempat jeda mendung siang.',
      biomassaJenis: '-',
      biomassaKg: 0,
      listrikKWh: 0,
      listrikSumber: 'meter',
      mutuBerasKepalaPersen: null,
      createdAt: now - 14 * 24 * hour - 30 * min,
      updatedAt: now - 14 * 24 * hour + 10.5 * hour,
    },
    {
      id: 'PDR-SIM-002',
      deviceId: 'PADI-DRY-002',
      dataType: 'simulasi',
      perlakuan: 'P2',
      ulangan: 1,
      varietas: 'Ciherang',
      beratAwal: 5.0,
      beratAkhir: 4.39,
      kadarAirAwal: 23.8,
      kadarAirTarget: 14.0,
      kadarAirAkhir: 13.9,
      startTime: now - 10 * 24 * hour,
      endTime: now - 10 * 24 * hour + 8.2 * hour,
      status: 'COMPLETED',
      catatan: 'SIMULASI: Solar dryer tanpa dukungan biomassa.',
      biomassaJenis: '-',
      biomassaKg: 0,
      listrikKWh: 0.1,
      listrikSumber: 'estimasi',
      mutuBerasKepalaPersen: null,
      createdAt: now - 10 * 24 * hour - 30 * min,
      updatedAt: now - 10 * 24 * hour + 8.2 * hour,
    },
    {
      id: 'PDR-SIM-003',
      deviceId: 'PADI-DRY-001',
      dataType: 'simulasi',
      perlakuan: 'P3',
      ulangan: 1,
      varietas: 'Ciherang',
      beratAwal: 5.0,
      beratAkhir: 4.38,
      kadarAirAwal: 24.2,
      kadarAirTarget: 14.0,
      kadarAirAkhir: 13.8,
      startTime: now - 5 * 24 * hour,
      endTime: now - 5 * 24 * hour + 6.4 * hour,
      status: 'COMPLETED',
      catatan: 'SIMULASI: Mode hibrida surya + biomassa sekam saat mendung sore.',
      biomassaJenis: 'Sekam padi',
      biomassaKg: DEMO_BATCH_003_HUSK_KG,
      listrikKWh: 0.12,
      listrikSumber: 'estimasi',
      mutuBerasKepalaPersen: null,
      createdAt: now - 5 * 24 * hour - 30 * min,
      updatedAt: now - 5 * 24 * hour + 6.4 * hour,
    },
    {
      id: 'PDR-SIM-004',
      deviceId: 'PADI-DRY-001',
      dataType: 'simulasi',
      perlakuan: 'P3',
      ulangan: 2,
      varietas: 'Inpari 32',
      beratAwal: 5.0,
      beratAkhir: null,
      kadarAirAwal: 23.6,
      kadarAirTarget: 14.0,
      kadarAirAkhir: null,
      startTime: now - 3.5 * hour,
      endTime: null,
      status: 'RUNNING',
      catatan: 'SIMULASI: Batch aktif demonstrasi dengan sensor SHT31 + DS18B20.',
      biomassaJenis: 'Sekam padi',
      biomassaKg: 0.45,
      listrikKWh: 0.06,
      listrikSumber: 'estimasi',
      mutuBerasKepalaPersen: null,
      createdAt: now - 3.7 * hour,
      updatedAt: now,
    },
  ];

  // Manual moisture records (only discrete readings with tool & sample point)
  const moisture: Record<string, MoistureRecord[]> = {
    'PDR-SIM-001': [
      { id: 'm1', batchId: 'PDR-SIM-001', nilaiPersen: 24.0, waktuUkur: now - 14 * 24 * hour, titikSampel: 'Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm2', batchId: 'PDR-SIM-001', nilaiPersen: 19.6, waktuUkur: now - 14 * 24 * hour + 5 * hour, titikSampel: 'Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm3', batchId: 'PDR-SIM-001', nilaiPersen: 14.2, waktuUkur: now - 14 * 24 * hour + 10.5 * hour, titikSampel: 'Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
    ],
    'PDR-SIM-002': [
      { id: 'm4', batchId: 'PDR-SIM-002', nilaiPersen: 23.8, waktuUkur: now - 10 * 24 * hour, titikSampel: 'Baki Atas - Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm5', batchId: 'PDR-SIM-002', nilaiPersen: 18.4, waktuUkur: now - 10 * 24 * hour + 4 * hour, titikSampel: 'Baki Atas - Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm6', batchId: 'PDR-SIM-002', nilaiPersen: 13.9, waktuUkur: now - 10 * 24 * hour + 8.2 * hour, titikSampel: 'Baki Atas - Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
    ],
    'PDR-SIM-003': [
      { id: 'm7', batchId: 'PDR-SIM-003', nilaiPersen: 24.2, waktuUkur: now - 5 * 24 * hour, titikSampel: 'Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm8', batchId: 'PDR-SIM-003', nilaiPersen: 19.1, waktuUkur: now - 5 * 24 * hour + 3 * hour, titikSampel: 'Depan', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm9', batchId: 'PDR-SIM-003', nilaiPersen: 18.5, waktuUkur: now - 5 * 24 * hour + 3 * hour + 2 * min, titikSampel: 'Belakang', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm10', batchId: 'PDR-SIM-003', nilaiPersen: 13.8, waktuUkur: now - 5 * 24 * hour + 6.4 * hour, titikSampel: 'Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
    ],
    'PDR-SIM-004': [
      { id: 'm11', batchId: 'PDR-SIM-004', nilaiPersen: 23.6, waktuUkur: now - 3.5 * hour, titikSampel: 'Baki - Depan', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm12', batchId: 'PDR-SIM-004', nilaiPersen: 23.4, waktuUkur: now - 3.5 * hour + 1 * min, titikSampel: 'Baki - Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm13', batchId: 'PDR-SIM-004', nilaiPersen: 21.1, waktuUkur: now - 2.2 * hour, titikSampel: 'Baki - Depan', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm14', batchId: 'PDR-SIM-004', nilaiPersen: 20.6, waktuUkur: now - 2.2 * hour + 1 * min, titikSampel: 'Baki - Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm15', batchId: 'PDR-SIM-004', nilaiPersen: 18.4, waktuUkur: now - 1.0 * hour, titikSampel: 'Baki - Depan', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm16', batchId: 'PDR-SIM-004', nilaiPersen: 17.9, waktuUkur: now - 1.0 * hour + 2 * min, titikSampel: 'Baki - Tengah', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
      { id: 'm17', batchId: 'PDR-SIM-004', nilaiPersen: 18.2, waktuUkur: now - 1.0 * hour + 3 * min, titikSampel: 'Baki - Belakang', alatUkur: 'Grain Moisture Meter (Contoh Demo)', operator: 'Budi Santoso', dataType: 'simulasi' },
    ],
  };

  // Pre-seed 60 points over last 3.5h for active batch PDR-SIM-004
  const activeLogs: SensorLogEntry[] = [];
  const logCount = 50;
  for (let i = 0; i < logCount; i++) {
    const progress = i / (logCount - 1);
    const ts = Math.round(now - 3.5 * hour + progress * 3.5 * hour);
    const wave = Math.sin(i * 0.45);
    const isHybridDip = i >= 22 && i <= 31;
    activeLogs.push({
      id: `log-init-${i}`,
      deviceId: 'PADI-DRY-001',
      batchId: 'PDR-SIM-004',
      tempInlet: Number((isHybridDip ? 45.2 + wave * 1.1 : 47.8 + wave * 1.8).toFixed(1)),
      tempOutlet: Number((isHybridDip ? 38.0 + wave * 0.8 : 39.2 + wave * 1.1).toFixed(1)),
      tempGrain: Number((33.5 + progress * 4.3 + wave * 0.4).toFixed(1)),
      humidity: Number((62 - progress * 17.5 + wave * 2.1).toFixed(1)),
      lightLux: Math.round(isHybridDip ? 18500 + wave * 2500 : 62000 + wave * 7000),
      airSpeed: Number((1.75 + wave * 0.12).toFixed(2)),
      sampleMassKg: Number((5.0 - progress * 0.48).toFixed(2)),
      timestamp: ts,
      mode: isHybridDip ? 'HYBRID' : 'SOLAR',
      fan: true,
      biomassHeater: isHybridDip,
      dataType: 'simulasi',
    });
  }

  const energyLogs: Record<string, EnergyLogEntry[]> = {
    'PDR-SIM-003': [
      { id: 'el-1', deviceId: 'PADI-DRY-001', batchId: 'PDR-SIM-003', mode: 'SOLAR', mulai: now - 5 * 24 * hour, selesai: now - 5 * 24 * hour + 3.6 * hour, alasan: 'Penyinaran matahari mencukupi', dataType: 'simulasi' },
      { id: 'el-2', deviceId: 'PADI-DRY-001', batchId: 'PDR-SIM-003', mode: 'HYBRID', mulai: now - 5 * 24 * hour + 3.6 * hour, selesai: now - 5 * 24 * hour + 5.1 * hour, alasan: 'Mendung sore, operator menyetujui aktivasi biomassa tambahan', dataType: 'simulasi' },
      { id: 'el-3', deviceId: 'PADI-DRY-001', batchId: 'PDR-SIM-003', mode: 'BIOMASS', mulai: now - 5 * 24 * hour + 5.1 * hour, selesai: now - 5 * 24 * hour + 6.4 * hour, alasan: 'Penyinaran sangat rendah menjelang petang', dataType: 'simulasi' },
    ],
    'PDR-SIM-004': [
      { id: 'el-4', deviceId: 'PADI-DRY-001', batchId: 'PDR-SIM-004', mode: 'SOLAR', mulai: now - 3.5 * hour, selesai: now - 1.95 * hour, alasan: 'Mode awal surya termal (cuaca cerah)', dataType: 'simulasi' },
      { id: 'el-5', deviceId: 'PADI-DRY-001', batchId: 'PDR-SIM-004', mode: 'HYBRID', mulai: now - 1.95 * hour, selesai: now - 1.3 * hour, alasan: 'Awan tebal menurunkan suhu ruang pengering; operator menyetujui biomassa', dataType: 'simulasi' },
      { id: 'el-6', deviceId: 'PADI-DRY-001', batchId: 'PDR-SIM-004', mode: 'SOLAR', mulai: now - 1.3 * hour, selesai: null, alasan: 'Cahaya matahari kembali stabil; pemanas biomassa dimatikan', dataType: 'simulasi' },
    ],
  };

  return {
    users,
    devices,
    batches,
    moisture,
    sensorLogs: {
      'PDR-SIM-004': activeLogs,
    },
    energyLogs,
    commands: [],
    alerts: [
      {
        id: 'alert-sim-1',
        deviceId: 'PADI-DRY-001',
        level: 'info',
        kode: 'SIM_INIT',
        pesan: 'Mode SIMULASI aktif. Seluruh angka sensor pada perangkat demo dihasilkan oleh simulator browser.',
        waktu: now - 20 * min,
        dibacaOleh: [],
        dataType: 'simulasi',
      },
      {
        id: 'alert-sim-2',
        deviceId: 'PADI-DRY-001',
        level: 'warning',
        kode: 'BIOMASS_OFF',
        pesan: 'Pemanas biomassa dimatikan setelah radiasi surya pulih kembali ke kondisi stabil (contoh log).',
        waktu: now - 1.3 * hour,
        dibacaOleh: [],
        dataType: 'simulasi',
      },
    ],
    settings: {
      harga: {
        biomassaPerKg: null,
        listrikPerKWh: null,
        nilaiKalorBiomassaMJPerKg: DEFAULT_HUSK_HEATING_VALUE_MJ_KG,
        sumberHarga: '',
        sumberKalor: DEFAULT_HUSK_HEATING_VALUE_SOURCE,
      },
      neraca: buildDemoHuskSettings(),
      notifikasiSuhu: true,
      notifikasiOffline: true,
      notifikasiTargetKadarAir: true,
    },
    simulator: {
      active: true,
      running: true,
      speedMultiplier: 1,
      scenario: 'cerah',
      lastTick: now,
    },
  };
}
