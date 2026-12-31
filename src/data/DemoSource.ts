import type {
  AppSettings,
  AppSnapshot,
  CommandType,
  DeviceAlert,
  DeviceCommand,
  DeviceConfig,
  DeviceMetadata,
  DeviceMode,
  DeviceRecord,
  DryingBatch,
  MoistureRecord,
  SimulatorScenario,
  UserProfile,
  UserRole,
} from '../types/domain';
import type {
  AddMoistureInput,
  CompleteBatchInput,
  CreateBatchInput,
  DataSource,
} from './DataSource';
import { DEMO_BATCH_003_HUSK_KG, buildDemoHuskSettings, buildSeedSnapshot } from './seedData';
import {
  DEFAULT_HUSK_HEATING_VALUE_MJ_KG,
  DEFAULT_HUSK_HEATING_VALUE_SOURCE,
} from '../lib/huskBalance';

const STORAGE_KEY = 'padidry_demo_snapshot_v1';
const AUTH_KEY = 'padidry_demo_user_v1';
const MAX_LOGS_PER_BATCH = 240;

function randomId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Melengkapi data demo versi lama di browser tanpa menghapus batch yang sudah dibuat pengguna. */
export function migrateDemoSnapshot(snap: AppSnapshot): AppSnapshot {
  if (snap.settings?.neraca) return snap;
  const harga = { ...snap.settings.harga };
  if (harga.nilaiKalorBiomassaMJPerKg === null || harga.nilaiKalorBiomassaMJPerKg === undefined) {
    harga.nilaiKalorBiomassaMJPerKg = DEFAULT_HUSK_HEATING_VALUE_MJ_KG;
    harga.sumberKalor = harga.sumberKalor || DEFAULT_HUSK_HEATING_VALUE_SOURCE;
  }
  return {
    ...snap,
    settings: { ...snap.settings, harga, neraca: buildDemoHuskSettings() },
    batches: snap.batches.map((b) =>
      b.id === 'PDR-SIM-003' && b.biomassaKg === 1.35 ? { ...b, biomassaKg: DEMO_BATCH_003_HUSK_KG } : b,
    ),
  };
}

export class DemoSource implements DataSource {
  readonly mode = 'demo' as const;
  private snapshot: AppSnapshot;
  private currentUser: UserProfile | null;
  private listeners = new Set<(snapshot: AppSnapshot) => void>();
  private authListeners = new Set<(user: UserProfile | null) => void>();
  private timerId: number | null = null;

  constructor() {
    this.snapshot = this.loadSnapshot();
    this.currentUser = this.loadUser();
    this.startSimulatorTimer();
  }

  private loadSnapshot(): AppSnapshot {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppSnapshot;
        if (parsed && Array.isArray(parsed.devices) && Array.isArray(parsed.batches)) {
          return migrateDemoSnapshot(parsed);
        }
      }
    } catch {
      // Fall back to fresh seed data
    }
    const seed = buildSeedSnapshot();
    this.saveSnapshot(seed);
    return seed;
  }

  private saveSnapshot(snap: AppSnapshot): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // Storage quota full: ignore gracefully
    }
  }

  private loadUser(): UserProfile | null {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      if (raw) return JSON.parse(raw) as UserProfile;
    } catch {
      // ignore
    }
    return null;
  }

  private saveUser(user: UserProfile | null): void {
    try {
      if (user) localStorage.setItem(AUTH_KEY, JSON.stringify(user));
      else localStorage.removeItem(AUTH_KEY);
    } catch {
      // ignore
    }
  }

  private emit(): void {
    this.saveSnapshot(this.snapshot);
    const cloned = structuredClone(this.snapshot);
    this.listeners.forEach((fn) => fn(cloned));
  }

  private emitAuth(): void {
    this.saveUser(this.currentUser);
    this.authListeners.forEach((fn) => fn(this.currentUser));
  }

  private pushAlert(deviceId: string, level: DeviceAlert['level'], kode: string, pesan: string): void {
    const recentSame = this.snapshot.alerts.find(
      (a) => a.deviceId === deviceId && a.kode === kode && Date.now() - a.waktu < 45_000,
    );
    if (recentSame) return;

    this.snapshot.alerts.unshift({
      id: randomId('alt'),
      deviceId,
      level,
      kode,
      pesan,
      waktu: Date.now(),
      dibacaOleh: [],
      dataType: 'simulasi',
    });
    if (this.snapshot.alerts.length > 60) {
      this.snapshot.alerts = this.snapshot.alerts.slice(0, 60);
    }
  }

  private startSimulatorTimer(): void {
    if (this.timerId !== null) window.clearInterval(this.timerId);
    const intervalMs = this.snapshot.simulator.speedMultiplier === 5 ? 1000 : 5000;
    this.timerId = window.setInterval(() => {
      if (!this.snapshot.simulator.running) return;
      this.tickSimulator();
    }, intervalMs);
  }

  private tickSimulator(): void {
    const now = Date.now();
    const scenario = this.snapshot.simulator.scenario;
    this.snapshot.simulator.lastTick = now;

    // Expire old pending commands (>30s)
    for (const cmd of this.snapshot.commands) {
      if (cmd.state === 'pending' && now > cmd.expiresAt) {
        cmd.state = 'expired';
        cmd.reason = 'Permintaan kedaluwarsa (melebihi 30 detik tanpa jawaban alat).';
      }
    }

    const dev = this.snapshot.devices.find((d) => d.id === 'PADI-DRY-001');
    if (!dev) {
      this.emit();
      return;
    }

    const activeBatch = this.snapshot.batches.find(
      (b) => b.deviceId === dev.id && b.status === 'RUNNING',
    );

    if (scenario === 'wifi_putus') {
      dev.status.online = false;
      dev.status.errorCode = 'WIFI_LOST';
      if (this.snapshot.settings.notifikasiOffline) {
        this.pushAlert(dev.id, 'warning', 'OFFLINE', 'Koneksi Wi-Fi terputus (skenario simulasi). Data terakhir ditandai lama.');
      }
      this.emit();
      return;
    }

    dev.status.online = true;
    dev.status.lastSeen = now;

    const jitter = (amp: number) => (Math.random() - 0.5) * 2 * amp;

    // Compute scenario targets
    if (scenario === 'sensor_rusak') {
      dev.sensors.tempInlet = null;
      dev.sensors.timestamp = now;
      dev.status.mode = 'SAFETY';
      dev.status.errorCode = 'SHT31_ERR';
      dev.actuators.biomassHeater = false;
      dev.actuators.damper = 'CLOSED';
      dev.actuators.fan = true;
      this.pushAlert(
        dev.id,
        'critical',
        'SENSOR_ERROR',
        'Sensor suhu utama (SHT31) tidak terbaca! Perangkat beralih ke mode SAFETY dan menghentikan suplai panas.',
      );
    } else if (scenario === 'suhu_berlebih') {
      const targetTemp = (dev.config.tempMax ?? 52) + 5.8 + jitter(0.8);
      dev.sensors.tempInlet = Number(targetTemp.toFixed(1));
      dev.sensors.tempOutlet = Number((targetTemp - 6.2 + jitter(0.5)).toFixed(1));
      dev.sensors.tempGrain = Number(((dev.config.grainTempMax ?? 43) + 2.4 + jitter(0.4)).toFixed(1));
      dev.sensors.humidity = Number(clamp((dev.sensors.humidity ?? 42) - 0.4 + jitter(0.6), 20, 95).toFixed(1));
      dev.sensors.lightLux = dev.metadata.daftarSensor.lightLux ? Math.round(70000 + jitter(4000)) : null;
      dev.sensors.airSpeed = dev.metadata.daftarSensor.airSpeed ? Number((1.9 + jitter(0.1)).toFixed(2)) : null;
      dev.sensors.timestamp = now;
      dev.status.mode = 'SAFETY';
      dev.status.errorCode = 'OVER_TEMP';
      dev.actuators.biomassHeater = false;
      dev.actuators.damper = 'CLOSED';
      dev.actuators.fan = true;
      dev.actuators.fanPwm = 255;
      if (this.snapshot.settings.notifikasiSuhu) {
        this.pushAlert(
          dev.id,
          'critical',
          'OVER_TEMP',
          `Suhu ruang pengering (${dev.sensors.tempInlet}°C) melampaui batas operasi! Pemanas dihentikan oleh proteksi perangkat.`,
        );
      }
    } else {
      dev.status.errorCode = null;
      let inletBase = 48.0;
      let luxBase = 68000;
      let rhBase = 44.0;
      let desiredMode: DeviceMode = dev.actuators.biomassHeater ? 'HYBRID' : 'SOLAR';

      if (scenario === 'mendung') {
        inletBase = dev.actuators.biomassHeater ? 45.8 : 37.2;
        luxBase = 21000;
        rhBase = 61.0;
        desiredMode = dev.actuators.biomassHeater ? 'HYBRID' : 'SOLAR';
      } else if (scenario === 'hujan') {
        inletBase = dev.actuators.biomassHeater ? 44.5 : 29.8;
        luxBase = 6200;
        rhBase = 82.0;
        desiredMode = dev.actuators.biomassHeater ? 'BIOMASS' : 'IDLE';
      } else {
        inletBase = dev.actuators.biomassHeater ? 50.4 : 48.0;
        luxBase = 68500;
        rhBase = 44.0;
      }

      if (!activeBatch && !dev.actuators.biomassHeater) {
        desiredMode = 'IDLE';
      }

      const prevMode = dev.status.mode;
      dev.status.mode = desiredMode;

      const nextInlet = Number(clamp(inletBase + jitter(1.1), 24, 65).toFixed(1));
      const nextOutlet = Number(clamp(nextInlet - (7.5 + jitter(0.8)), 22, 60).toFixed(1));
      const prevGrain = dev.sensors.tempGrain ?? 34;
      const nextGrain = Number(clamp(prevGrain + (nextInlet - 5 - prevGrain) * 0.12 + jitter(0.25), 25, 50).toFixed(1));

      dev.sensors.tempInlet = dev.metadata.daftarSensor.tempInlet ? nextInlet : null;
      dev.sensors.tempOutlet = dev.metadata.daftarSensor.tempOutlet ? nextOutlet : null;
      dev.sensors.tempGrain = dev.metadata.daftarSensor.tempGrain ? nextGrain : null;
      dev.sensors.humidity = dev.metadata.daftarSensor.humidity ? Number(clamp(rhBase + jitter(1.8), 18, 96).toFixed(1)) : null;
      dev.sensors.lightLux = dev.metadata.daftarSensor.lightLux ? Math.max(0, Math.round(luxBase + jitter(3200))) : null;
      dev.sensors.airSpeed = dev.metadata.daftarSensor.airSpeed
        ? Number((dev.actuators.fan ? clamp(1.2 + (dev.actuators.fanPwm / 255) * 0.8 + jitter(0.08), 0.3, 4.0) : 0).toFixed(2))
        : null;
      if (dev.metadata.daftarSensor.sampleMassKg && activeBatch) {
        const currentMass = dev.sensors.sampleMassKg ?? activeBatch.beratAwal;
        dev.sensors.sampleMassKg = Number(clamp(currentMass - 0.002, activeBatch.beratAwal * 0.78, activeBatch.beratAwal).toFixed(3));
      } else if (!dev.metadata.daftarSensor.sampleMassKg) {
        dev.sensors.sampleMassKg = null;
      }
      dev.sensors.timestamp = now;

      if (activeBatch && prevMode !== desiredMode) {
        this.recordEnergyTransition(
          dev.id,
          activeBatch.id,
          desiredMode,
          `Perubahan kondisi skenario "${scenario}"`,
        );
      }
    }

    // Append sensor log to active batch
    if (activeBatch) {
      const list = this.snapshot.sensorLogs[activeBatch.id] ?? [];
      list.push({
        id: randomId('log'),
        deviceId: dev.id,
        batchId: activeBatch.id,
        ...dev.sensors,
        mode: dev.status.mode,
        fan: dev.actuators.fan,
        biomassHeater: dev.actuators.biomassHeater,
        dataType: 'simulasi',
      });
      if (list.length > MAX_LOGS_PER_BATCH) {
        list.splice(0, list.length - MAX_LOGS_PER_BATCH);
      }
      this.snapshot.sensorLogs[activeBatch.id] = list;
    }

    this.emit();
  }

  private recordEnergyTransition(deviceId: string, batchId: string, mode: DeviceMode, alasan: string): void {
    const now = Date.now();
    const list = this.snapshot.energyLogs[batchId] ?? [];
    const last = list[list.length - 1];
    if (last && last.selesai === null) {
      last.selesai = now;
    }
    list.push({
      id: randomId('en'),
      deviceId,
      batchId,
      mode,
      mulai: now,
      selesai: null,
      alasan,
      dataType: 'simulasi',
    });
    this.snapshot.energyLogs[batchId] = list;
  }

  subscribe(listener: (snapshot: AppSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(structuredClone(this.snapshot));
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): AppSnapshot {
    return structuredClone(this.snapshot);
  }

  getCurrentUser(): UserProfile | null {
    return this.currentUser;
  }

  subscribeAuth(listener: (user: UserProfile | null) => void): () => void {
    this.authListeners.add(listener);
    listener(this.currentUser);
    return () => this.authListeners.delete(listener);
  }

  async login(email: string, password: string): Promise<UserProfile> {
    if (!email.includes('@') || password.length < 6) {
      throw new Error('Email atau kata sandi tidak valid.');
    }
    const found = this.snapshot.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    const user: UserProfile =
      found ?? {
        uid: randomId('usr'),
        nama: email.split('@')[0],
        email: email.trim(),
        role: 'operator',
        createdAt: Date.now(),
      };
    this.currentUser = user;
    this.emitAuth();
    return user;
  }

  async loginDemo(role: UserRole = 'admin'): Promise<UserProfile> {
    const found = this.snapshot.users.find((u) => u.role === role) ?? this.snapshot.users[0];
    this.currentUser = found;
    this.emitAuth();
    return found;
  }

  async logout(): Promise<void> {
    this.currentUser = null;
    this.emitAuth();
  }

  async sendPasswordReset(email: string): Promise<void> {
    if (!email.includes('@')) throw new Error('Masukkan alamat email yang valid.');
    // Demo mode does not send real email
  }

  async createBatch(input: CreateBatchInput): Promise<DryingBatch> {
    const now = Date.now();
    const num = String(this.snapshot.batches.length + 1).padStart(3, '0');
    const batch: DryingBatch = {
      id: `PDR-SIM-${num}`,
      deviceId: input.deviceId,
      dataType: 'simulasi',
      perlakuan: input.perlakuan,
      ulangan: input.ulangan,
      varietas: input.varietas,
      beratAwal: input.beratAwal,
      beratAkhir: null,
      kadarAirAwal: input.kadarAirAwal,
      kadarAirTarget: input.kadarAirTarget,
      kadarAirAkhir: null,
      startTime: null,
      endTime: null,
      status: 'DRAFT',
      catatan: input.catatan,
      biomassaJenis: input.biomassaJenis || 'Sekam padi',
      biomassaKg: 0,
      listrikKWh: null,
      listrikSumber: null,
      mutuBerasKepalaPersen: null,
      createdAt: now,
      updatedAt: now,
    };
    this.snapshot.batches.unshift(batch);
    this.emit();
    return batch;
  }

  async startBatch(batchId: string): Promise<void> {
    const batch = this.snapshot.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Batch tidak ditemukan.');
    const activeOnDevice = this.snapshot.batches.find(
      (b) => b.deviceId === batch.deviceId && (b.status === 'RUNNING' || b.status === 'PAUSED') && b.id !== batchId,
    );
    if (activeOnDevice) {
      throw new Error(
        `Perangkat ${batch.deviceId} masih memiliki batch aktif (${activeOnDevice.id}). Selesaikan atau batalkan terlebih dahulu.`,
      );
    }
    const now = Date.now();
    batch.status = 'RUNNING';
    batch.startTime = batch.startTime ?? now;
    batch.updatedAt = now;

    const dev = this.snapshot.devices.find((d) => d.id === batch.deviceId);
    if (dev) {
      dev.status.mode = 'SOLAR';
      dev.actuators.fan = true;
      dev.actuators.fanPwm = 190;
      dev.actuators.damper = 'SOLAR';
      dev.sensors.sampleMassKg = dev.metadata.daftarSensor.sampleMassKg ? batch.beratAwal : null;
      this.recordEnergyTransition(dev.id, batch.id, 'SOLAR', 'Batch dimulai (mode surya termal awal)');
    }
    this.emit();
  }

  async pauseBatch(batchId: string): Promise<void> {
    const batch = this.snapshot.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Batch tidak ditemukan.');
    batch.status = 'PAUSED';
    batch.updatedAt = Date.now();
    this.emit();
  }

  async resumeBatch(batchId: string): Promise<void> {
    const batch = this.snapshot.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Batch tidak ditemukan.');
    batch.status = 'RUNNING';
    batch.updatedAt = Date.now();
    this.emit();
  }

  async completeBatch(batchId: string, input: CompleteBatchInput): Promise<void> {
    const batch = this.snapshot.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Batch tidak ditemukan.');
    const now = Date.now();
    batch.status = 'COMPLETED';
    batch.endTime = now;
    batch.beratAkhir = input.beratAkhir;
    batch.kadarAirAkhir = input.kadarAirAkhir;
    batch.biomassaKg = input.biomassaKg;
    batch.listrikKWh = input.listrikKWh;
    batch.listrikSumber = input.listrikSumber;
    batch.mutuBerasKepalaPersen = input.mutuBerasKepalaPersen;
    batch.catatan = input.catatan;
    batch.updatedAt = now;

    const eLogs = this.snapshot.energyLogs[batch.id];
    if (eLogs && eLogs.length > 0) {
      const last = eLogs[eLogs.length - 1];
      if (last.selesai === null) last.selesai = now;
    }

    const dev = this.snapshot.devices.find((d) => d.id === batch.deviceId);
    if (dev) {
      dev.status.mode = 'IDLE';
      dev.actuators.biomassHeater = false;
      dev.actuators.fan = false;
      dev.actuators.fanPwm = 0;
      dev.actuators.damper = 'CLOSED';
    }
    this.emit();
  }

  async cancelBatch(batchId: string, reason: string): Promise<void> {
    const batch = this.snapshot.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Batch tidak ditemukan.');
    const now = Date.now();
    batch.status = 'CANCELLED';
    batch.endTime = now;
    batch.catatan = `${batch.catatan ? batch.catatan + ' | ' : ''}Dibatalkan: ${reason}`;
    batch.updatedAt = now;

    const dev = this.snapshot.devices.find((d) => d.id === batch.deviceId);
    if (dev) {
      dev.status.mode = 'IDLE';
      dev.actuators.biomassHeater = false;
      dev.actuators.fan = false;
    }
    this.emit();
  }

  async logBiomassWeight(batchId: string, jenis: string, tambahanKg: number): Promise<void> {
    const batch = this.snapshot.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Batch tidak ditemukan.');
    batch.biomassaJenis = jenis;
    batch.biomassaKg = Number(((batch.biomassaKg ?? 0) + tambahanKg).toFixed(3));
    batch.updatedAt = Date.now();
    this.emit();
  }

  async addMoistureRecord(input: AddMoistureInput): Promise<MoistureRecord> {
    const batch = this.snapshot.batches.find((b) => b.id === input.batchId);
    if (!batch) throw new Error('Batch tidak ditemukan.');
    const record: MoistureRecord = {
      id: randomId('mr'),
      batchId: input.batchId,
      nilaiPersen: input.nilaiPersen,
      waktuUkur: input.waktuUkur,
      titikSampel: input.titikSampel,
      alatUkur: input.alatUkur,
      operator: input.operator,
      dataType: 'simulasi',
    };
    const list = this.snapshot.moisture[input.batchId] ?? [];
    list.push(record);
    list.sort((a, b) => a.waktuUkur - b.waktuUkur);
    this.snapshot.moisture[input.batchId] = list;

    if (
      this.snapshot.settings.notifikasiTargetKadarAir &&
      batch.kadarAirTarget !== null &&
      input.nilaiPersen <= batch.kadarAirTarget
    ) {
      this.pushAlert(
        batch.deviceId,
        'info',
        'MOISTURE_TARGET',
        `Pengukuran manual (${input.nilaiPersen.toFixed(1)}% di ${input.titikSampel}) telah mencapai target kadar air batch ${batch.id} (${batch.kadarAirTarget}%). Pertimbangkan menyelesaikan proses.`,
      );
    }

    this.emit();
    return record;
  }

  async deleteMoistureRecord(batchId: string, recordId: string): Promise<void> {
    const list = this.snapshot.moisture[batchId];
    if (!list) return;
    this.snapshot.moisture[batchId] = list.filter((r) => r.id !== recordId);
    this.emit();
  }

  async sendCommand(params: {
    deviceId: string;
    type: CommandType;
    value: boolean | number | string | null;
    safetyChecklistConfirmed?: boolean;
  }): Promise<void> {
    const user = this.currentUser;
    if (!user || user.role === 'viewer') {
      throw new Error('Peran viewer tidak memiliki izin mengirim permintaan kendali.');
    }
    if (params.type === 'REQUEST_BIOMASS_ON' && !params.safetyChecklistConfirmed) {
      throw new Error('Checklist keselamatan wajib dikonfirmasi sebelum meminta aktivasi biomassa.');
    }

    const now = Date.now();
    const cmd: DeviceCommand = {
      id: randomId('cmd'),
      deviceId: params.deviceId,
      type: params.type,
      value: params.value,
      requestedBy: user.uid,
      requestedByName: user.nama,
      createdAt: now,
      expiresAt: now + 30_000,
      state: 'pending',
      reason: 'Menunggu konfirmasi perangkat...',
      safetyChecklistConfirmed: params.safetyChecklistConfirmed,
    };
    this.snapshot.commands.unshift(cmd);
    if (this.snapshot.commands.length > 50) {
      this.snapshot.commands = this.snapshot.commands.slice(0, 50);
    }
    this.emit();

    // Simulate realistic device response latency (1.2s)
    window.setTimeout(() => {
      const target = this.snapshot.commands.find((c) => c.id === cmd.id);
      const dev = this.snapshot.devices.find((d) => d.id === params.deviceId);
      if (!target || target.state !== 'pending') return;

      if (!dev || !dev.status.online || this.snapshot.simulator.scenario === 'wifi_putus') {
        target.state = 'expired';
        target.reason = 'Perangkat sedang offline; perintah tidak diterima.';
        this.emit();
        return;
      }

      if (params.type === 'REQUEST_BIOMASS_ON') {
        if (this.snapshot.simulator.scenario === 'biomassa_ditolak') {
          target.state = 'rejected';
          target.reason = 'Interlock perangkat menolak aktivasi: sensor suhu cerobong/batas keamanan belum memenuhi syarat (simulasi).';
          this.pushAlert(dev.id, 'warning', 'CMD_REJECTED', target.reason);
          this.emit();
          return;
        }
        if (dev.status.mode === 'SAFETY' || this.snapshot.simulator.scenario === 'sensor_rusak' || this.snapshot.simulator.scenario === 'suhu_berlebih') {
          target.state = 'rejected';
          target.reason = `Ditolak oleh perangkat: sistem dalam mode SAFETY (${dev.status.errorCode ?? 'proteksi aktif'}).`;
          this.pushAlert(dev.id, 'warning', 'CMD_REJECTED', target.reason);
          this.emit();
          return;
        }
        dev.actuators.biomassHeater = true;
        dev.actuators.damper = 'MIXED';
        dev.status.mode = this.snapshot.simulator.scenario === 'hujan' ? 'BIOMASS' : 'HYBRID';
        target.state = 'accepted';
        target.reason = 'Dikonfirmasi oleh ESP32 (simulasi): pemanas biomassa tidak langsung diaktifkan.';
        const activeBatch = this.snapshot.batches.find((b) => b.deviceId === dev.id && b.status === 'RUNNING');
        if (activeBatch) {
          this.recordEnergyTransition(dev.id, activeBatch.id, dev.status.mode, `Aktivasi biomassa disetujui oleh ${user.nama}`);
        }
      } else if (params.type === 'REQUEST_BIOMASS_OFF') {
        dev.actuators.biomassHeater = false;
        dev.actuators.damper = 'SOLAR';
        if (dev.status.mode === 'HYBRID' || dev.status.mode === 'BIOMASS') {
          dev.status.mode = this.snapshot.simulator.scenario === 'hujan' ? 'IDLE' : 'SOLAR';
        }
        target.state = 'accepted';
        target.reason = 'Dikonfirmasi oleh ESP32 (simulasi): pemanas biomassa dimatikan.';
        const activeBatch = this.snapshot.batches.find((b) => b.deviceId === dev.id && b.status === 'RUNNING');
        if (activeBatch) {
          this.recordEnergyTransition(dev.id, activeBatch.id, dev.status.mode, `Pemanas biomassa dimatikan oleh ${user.nama}`);
        }
      } else if (params.type === 'SET_FAN') {
        dev.actuators.fan = Boolean(params.value);
        dev.actuators.fanPwm = dev.actuators.fan ? Math.max(dev.actuators.fanPwm, 180) : 0;
        target.state = 'accepted';
        target.reason = `Kipas ${dev.actuators.fan ? 'dinyalakan' : 'dimatikan'} (konfirmasi simulasi).`;
      } else if (params.type === 'SET_FAN_PWM') {
        const pwm = clamp(Number(params.value) || 0, 0, 255);
        dev.actuators.fanPwm = pwm;
        dev.actuators.fan = pwm > 0;
        target.state = 'accepted';
        target.reason = `Kecepatan kipas diatur ke PWM ${pwm} (konfirmasi simulasi).`;
      } else if (params.type === 'SET_DAMPER') {
        dev.actuators.damper = String(params.value) as DeviceRecord['actuators']['damper'];
        target.state = 'accepted';
        target.reason = `Damper dialihkan ke posisi ${dev.actuators.damper} (konfirmasi simulasi).`;
      } else if (params.type === 'RESET_SAFETY') {
        if (this.snapshot.simulator.scenario === 'sensor_rusak' || this.snapshot.simulator.scenario === 'suhu_berlebih') {
          target.state = 'rejected';
          target.reason = 'Tidak dapat reset SAFETY: kondisi bahaya masih aktif pada simulator. Ubah skenario ke Cerah terlebih dahulu.';
        } else {
          dev.status.mode = 'SOLAR';
          dev.status.errorCode = null;
          target.state = 'accepted';
          target.reason = 'Mode SAFETY direset setelah kondisi sensor normal (konfirmasi simulasi).';
        }
      } else {
        target.state = 'accepted';
        target.reason = 'Perintah diterima (simulasi).';
      }

      this.emit();
    }, 1200);
  }

  async markAlertRead(alertId: string): Promise<void> {
    const uid = this.currentUser?.uid;
    if (!uid) return;
    const alert = this.snapshot.alerts.find((a) => a.id === alertId);
    if (alert && !alert.dibacaOleh.includes(uid)) {
      alert.dibacaOleh.push(uid);
      this.emit();
    }
  }

  async markAllAlertsRead(): Promise<void> {
    const uid = this.currentUser?.uid;
    if (!uid) return;
    for (const a of this.snapshot.alerts) {
      if (!a.dibacaOleh.includes(uid)) a.dibacaOleh.push(uid);
    }
    this.emit();
  }

  async addDevice(params: { id: string; metadata: DeviceMetadata; config: DeviceConfig }): Promise<DeviceRecord> {
    const exists = this.snapshot.devices.some((d) => d.id === params.id);
    if (exists) throw new Error(`ID perangkat ${params.id} sudah digunakan.`);
    const dev: DeviceRecord = {
      id: params.id,
      dataType: 'simulasi',
      metadata: params.metadata,
      status: {
        online: false,
        lastSeen: 0,
        mode: 'IDLE',
        errorCode: null,
      },
      sensors: {
        tempInlet: null,
        tempOutlet: null,
        tempGrain: null,
        humidity: null,
        lightLux: null,
        airSpeed: null,
        sampleMassKg: null,
        timestamp: Date.now(),
      },
      actuators: {
        fan: false,
        fanPwm: 0,
        damper: 'CLOSED',
        biomassHeater: false,
      },
      config: params.config,
    };
    this.snapshot.devices.push(dev);
    this.emit();
    return dev;
  }

  async updateDevice(deviceId: string, params: { metadata: DeviceMetadata; config: DeviceConfig }): Promise<void> {
    const dev = this.snapshot.devices.find((d) => d.id === deviceId);
    if (!dev) throw new Error('Perangkat tidak ditemukan.');
    dev.metadata = params.metadata;
    dev.config = params.config;
    // Reflect uninstalled sensors as null immediately
    (Object.keys(params.metadata.daftarSensor) as (keyof DeviceMetadata['daftarSensor'])[]).forEach((k) => {
      if (!params.metadata.daftarSensor[k]) {
        dev.sensors[k] = null;
      }
    });
    this.emit();
  }

  async updateSettings(settings: AppSettings): Promise<void> {
    this.snapshot.settings = settings;
    this.emit();
  }

  async updateUserRole(uid: string, role: UserRole): Promise<void> {
    if (this.currentUser?.uid === uid) {
      throw new Error('Pengguna tidak dapat mengubah role miliknya sendiri.');
    }
    const target = this.snapshot.users.find((u) => u.uid === uid);
    if (!target) throw new Error('Pengguna tidak ditemukan.');
    target.role = role;
    this.emit();
  }

  setSimulatorRunning(running: boolean): void {
    this.snapshot.simulator.running = running;
    this.emit();
  }

  setSimulatorScenario(scenario: SimulatorScenario): void {
    this.snapshot.simulator.scenario = scenario;
    if (scenario !== 'wifi_putus') {
      const dev = this.snapshot.devices.find((d) => d.id === 'PADI-DRY-001');
      if (dev) dev.status.online = true;
    }
    this.tickSimulator();
  }

  setSimulatorSpeed(speed: 1 | 5): void {
    this.snapshot.simulator.speedMultiplier = speed;
    this.startSimulatorTimer();
    this.emit();
  }

  resetDemoData(): void {
    this.snapshot = buildSeedSnapshot();
    this.startSimulatorTimer();
    this.emit();
  }
}
