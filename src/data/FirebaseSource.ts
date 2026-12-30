import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  get,
  getDatabase,
  limitToLast,
  onValue,
  push,
  query,
  ref,
  remove,
  set,
  update,
  type Database,
} from 'firebase/database';
import type {
  AppSettings,
  AppSnapshot,
  CommandType,
  DeviceAlert,
  DeviceCommand,
  DeviceConfig,
  DeviceMetadata,
  DeviceRecord,
  DryingBatch,
  MoistureRecord,
  UserProfile,
  UserRole,
} from '../types/domain';
import type {
  AddMoistureInput,
  CompleteBatchInput,
  CreateBatchInput,
  DataSource,
} from './DataSource';

const EMPTY_SNAPSHOT: AppSnapshot = {
  users: [],
  devices: [],
  batches: [],
  moisture: {},
  sensorLogs: {},
  energyLogs: {},
  commands: [],
  alerts: [],
  settings: {
    harga: {
      biomassaPerKg: null,
      listrikPerKWh: null,
      nilaiKalorBiomassaMJPerKg: null,
      sumberHarga: '',
      sumberKalor: '',
    },
    notifikasiSuhu: true,
    notifikasiOffline: true,
    notifikasiTargetKadarAir: true,
  },
  simulator: {
    active: false,
    running: false,
    speedMultiplier: 1,
    scenario: 'cerah',
    lastTick: 0,
  },
};

export function hasFirebaseEnvConfig(): boolean {
  return Boolean(
    import.meta.env.VITE_FIREBASE_API_KEY &&
      import.meta.env.VITE_FIREBASE_DATABASE_URL &&
      import.meta.env.VITE_FIREBASE_PROJECT_ID,
  );
}

/**
 * Implementasi DataSource untuk Firebase Realtime Database + Authentication (paket Spark gratis).
 * Seluruh listener dilepas dengan benar sebelum memasang listener baru dan saat logout.
 */
export class FirebaseSource implements DataSource {
  readonly mode = 'firebase' as const;
  private app: FirebaseApp;
  private auth: Auth;
  private db: Database;
  private snapshot: AppSnapshot = structuredClone(EMPTY_SNAPSHOT);
  private currentUser: UserProfile | null = null;
  private listeners = new Set<(snapshot: AppSnapshot) => void>();
  private authListeners = new Set<(user: UserProfile | null) => void>();

  private rootUnsubs: Array<() => void> = [];
  private deviceSubUnsubs = new Map<string, Array<() => void>>();
  private batchSubUnsubs = new Map<string, Array<() => void>>();
  private commandsByDevice = new Map<string, DeviceCommand[]>();
  private alertsByDevice = new Map<string, DeviceAlert[]>();

  constructor() {
    if (!hasFirebaseEnvConfig()) {
      throw new Error(
        'Konfigurasi Firebase belum lengkap di .env (VITE_FIREBASE_API_KEY, VITE_FIREBASE_DATABASE_URL, VITE_FIREBASE_PROJECT_ID).',
      );
    }
    this.app = initializeApp({
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    });
    this.auth = getAuth(this.app);
    this.db = getDatabase(this.app);

    onAuthStateChanged(this.auth, async (fbUser) => {
      this.detachDbListeners();

      if (!fbUser) {
        this.currentUser = null;
        this.snapshot = structuredClone(EMPTY_SNAPSHOT);
        this.emit();
        this.authListeners.forEach((fn) => fn(null));
        return;
      }

      const userSnap = await get(ref(this.db, `users/${fbUser.uid}`));
      if (userSnap.exists()) {
        this.currentUser = { uid: fbUser.uid, ...userSnap.val() } as UserProfile;
      } else {
        this.currentUser = {
          uid: fbUser.uid,
          nama: fbUser.displayName || fbUser.email?.split('@')[0] || 'Operator',
          email: fbUser.email || '',
          role: 'viewer',
          createdAt: Date.now(),
        };
      }
      this.authListeners.forEach((fn) => fn(this.currentUser));
      this.attachDbListeners();
    });
  }

  private emit(): void {
    const cloned = structuredClone(this.snapshot);
    this.listeners.forEach((fn) => fn(cloned));
  }

  private rebuildMergedCommands(): void {
    const merged: DeviceCommand[] = [];
    this.commandsByDevice.forEach((arr) => merged.push(...arr));
    merged.sort((a, b) => b.createdAt - a.createdAt);
    this.snapshot.commands = merged.slice(0, 80);
  }

  private rebuildMergedAlerts(): void {
    const merged: DeviceAlert[] = [];
    this.alertsByDevice.forEach((arr) => merged.push(...arr));
    merged.sort((a, b) => b.waktu - a.waktu);
    this.snapshot.alerts = merged.slice(0, 80);
  }

  private detachGroup(map: Map<string, Array<() => void>>): void {
    map.forEach((unsubs) => unsubs.forEach((u) => u()));
    map.clear();
  }

  private detachDbListeners(): void {
    this.rootUnsubs.forEach((u) => u());
    this.rootUnsubs = [];
    this.detachGroup(this.deviceSubUnsubs);
    this.detachGroup(this.batchSubUnsubs);
    this.commandsByDevice.clear();
    this.alertsByDevice.clear();
  }

  private syncDeviceSubListeners(deviceIds: string[]): void {
    const desired = new Set(deviceIds);
    // Lepas listener perangkat yang sudah tidak ada
    for (const [id, unsubs] of this.deviceSubUnsubs.entries()) {
      if (!desired.has(id)) {
        unsubs.forEach((u) => u());
        this.deviceSubUnsubs.delete(id);
        this.commandsByDevice.delete(id);
        this.alertsByDevice.delete(id);
      }
    }

    // Pasang listener commands & alerts untuk perangkat baru
    for (const deviceId of deviceIds) {
      if (this.deviceSubUnsubs.has(deviceId)) continue;

      const cmdQuery = query(ref(this.db, `commands/${deviceId}`), limitToLast(50));
      const unsubCmd = onValue(cmdQuery, (snap) => {
        const val = snap.val() as Record<string, Omit<DeviceCommand, 'id' | 'deviceId'>> | null;
        const list: DeviceCommand[] = val
          ? Object.entries(val).map(([id, c]) => ({
              id,
              deviceId,
              type: c.type,
              value: c.value ?? null,
              requestedBy: c.requestedBy,
              requestedByName: c.requestedByName ?? c.requestedBy,
              createdAt: c.createdAt,
              expiresAt: c.expiresAt,
              state: c.state,
              reason: c.reason ?? null,
              safetyChecklistConfirmed: c.safetyChecklistConfirmed,
            }))
          : [];
        this.commandsByDevice.set(deviceId, list);
        this.rebuildMergedCommands();
        this.emit();
      });

      const alertQuery = query(ref(this.db, `alerts/${deviceId}`), limitToLast(60));
      const unsubAlert = onValue(alertQuery, (snap) => {
        const val = snap.val() as Record<string, any> | null;
        const list: DeviceAlert[] = val
          ? Object.entries(val).map(([id, a]) => ({
              id,
              deviceId,
              level: a.level ?? 'info',
              kode: a.kode ?? 'ALERT',
              pesan: a.pesan ?? '',
              waktu: a.waktu ?? Date.now(),
              dibacaOleh: a.dibacaOleh
                ? Array.isArray(a.dibacaOleh)
                  ? a.dibacaOleh
                  : Object.keys(a.dibacaOleh)
                : [],
              dataType: 'real',
            }))
          : [];
        this.alertsByDevice.set(deviceId, list);
        this.rebuildMergedAlerts();
        this.emit();
      });

      this.deviceSubUnsubs.set(deviceId, [unsubCmd, unsubAlert]);
    }
  }

  private syncBatchSubListeners(batches: DryingBatch[]): void {
    const targetBatches = batches.slice(0, 5);
    const desired = new Set(targetBatches.map((b) => b.id));

    for (const [id, unsubs] of this.batchSubUnsubs.entries()) {
      if (!desired.has(id)) {
        unsubs.forEach((u) => u());
        this.batchSubUnsubs.delete(id);
      }
    }

    for (const batch of targetBatches) {
      if (this.batchSubUnsubs.has(batch.id)) continue;

      const logQuery = query(
        ref(this.db, `sensor_logs/${batch.deviceId}/${batch.id}`),
        limitToLast(200),
      );
      const unsubLog = onValue(logQuery, (logSnap) => {
        const logs = logSnap.val() as Record<string, any> | null;
        this.snapshot.sensorLogs[batch.id] = logs
          ? Object.entries(logs).map(([id, entry]) => ({ id, ...entry }))
          : [];
        this.emit();
      });

      const unsubMoisture = onValue(ref(this.db, `moisture/${batch.id}`), (mSnap) => {
        const m = mSnap.val() as Record<string, any> | null;
        this.snapshot.moisture[batch.id] = m
          ? Object.entries(m)
              .map(([id, entry]) => ({ id, batchId: batch.id, ...entry }))
              .sort((a, b) => a.waktuUkur - b.waktuUkur)
          : [];
        this.emit();
      });

      const unsubEnergy = onValue(
        ref(this.db, `energy_logs/${batch.deviceId}/${batch.id}`),
        (eSnap) => {
          const e = eSnap.val() as Record<string, any> | null;
          this.snapshot.energyLogs[batch.id] = e
            ? Object.entries(e).map(([id, entry]) => ({ id, ...entry }))
            : [];
          this.emit();
        },
      );

      this.batchSubUnsubs.set(batch.id, [unsubLog, unsubMoisture, unsubEnergy]);
    }
  }

  private attachDbListeners(): void {
    // Pastikan listener lama selalu bersih sebelum mendaftarkan yang baru
    this.detachDbListeners();

    const unsubDevices = onValue(ref(this.db, 'devices'), (snap) => {
      const val = snap.val() as Record<string, Omit<DeviceRecord, 'id'>> | null;
      this.snapshot.devices = val
        ? Object.entries(val).map(([id, d]) => ({
            ...d,
            id,
            dataType: d.dataType ?? 'real',
            status: d.status ?? { online: false, lastSeen: 0, mode: 'IDLE', errorCode: null },
            sensors: d.sensors ?? {
              tempInlet: null,
              tempOutlet: null,
              tempGrain: null,
              humidity: null,
              lightLux: null,
              airSpeed: null,
              sampleMassKg: null,
              timestamp: 0,
            },
            actuators: d.actuators ?? {
              fan: false,
              fanPwm: 0,
              damper: 'CLOSED',
              biomassHeater: false,
            },
          }))
        : [];
      this.syncDeviceSubListeners(this.snapshot.devices.map((d) => d.id));
      this.emit();
    });

    const unsubBatches = onValue(ref(this.db, 'batches'), (snap) => {
      const val = snap.val() as Record<string, Omit<DryingBatch, 'id'>> | null;
      this.snapshot.batches = val
        ? Object.entries(val)
            .map(([id, b]) => ({ ...b, id }))
            .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
        : [];
      this.syncBatchSubListeners(this.snapshot.batches);
      this.emit();
    });

    const unsubUsers = onValue(ref(this.db, 'users'), (snap) => {
      const val = snap.val() as Record<string, Omit<UserProfile, 'uid'>> | null;
      this.snapshot.users = val
        ? Object.entries(val).map(([uid, u]) => ({ uid, ...u }))
        : [];
      this.emit();
    });

    const unsubSettings = onValue(ref(this.db, 'settings'), (snap) => {
      if (snap.exists()) {
        this.snapshot.settings = snap.val() as AppSettings;
        this.emit();
      }
    });

    this.rootUnsubs.push(unsubDevices, unsubBatches, unsubUsers, unsubSettings);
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
    const cred = await signInWithEmailAndPassword(this.auth, email, password);
    const snap = await get(ref(this.db, `users/${cred.user.uid}`));
    const profile: UserProfile = snap.exists()
      ? { uid: cred.user.uid, ...snap.val() }
      : {
          uid: cred.user.uid,
          nama: cred.user.email?.split('@')[0] || 'Operator',
          email: cred.user.email || '',
          role: 'viewer',
          createdAt: Date.now(),
        };
    this.currentUser = profile;
    return profile;
  }

  async loginDemo(): Promise<UserProfile> {
    throw new Error('Mode Demo dinonaktifkan saat aplikasi berjalan dalam mode Firebase.');
  }

  async logout(): Promise<void> {
    this.detachDbListeners();
    await signOut(this.auth);
  }

  async sendPasswordReset(email: string): Promise<void> {
    await sendPasswordResetEmail(this.auth, email);
  }

  async createBatch(input: CreateBatchInput): Promise<DryingBatch> {
    const newRef = push(ref(this.db, 'batches'));
    const now = Date.now();
    const batch: DryingBatch = {
      id: newRef.key || `batch-${now}`,
      deviceId: input.deviceId,
      dataType: 'real',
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
      biomassaJenis: input.biomassaJenis,
      biomassaKg: 0,
      listrikKWh: null,
      listrikSumber: null,
      mutuBerasKepalaPersen: null,
      createdAt: now,
      updatedAt: now,
    };
    const { id: _id, ...payload } = batch;
    await set(newRef, payload);
    return batch;
  }

  private async setDeviceActiveBatch(deviceId: string | null, batchId: string | null): Promise<void> {
    if (!deviceId) return;
    await set(ref(this.db, `devices/${deviceId}/activeBatchId`), batchId);
  }

  private async clearDeviceActiveBatchIfMatches(batchId: string): Promise<void> {
    const devSnap = await get(ref(this.db, `batches/${batchId}/deviceId`));
    const deviceId = devSnap.exists() ? String(devSnap.val()) : null;
    if (!deviceId) return;
    const activeSnap = await get(ref(this.db, `devices/${deviceId}/activeBatchId`));
    if (activeSnap.exists() && activeSnap.val() === batchId) {
      await set(ref(this.db, `devices/${deviceId}/activeBatchId`), null);
    }
  }

  async startBatch(batchId: string): Promise<void> {
    const devSnap = await get(ref(this.db, `batches/${batchId}/deviceId`));
    const deviceId = devSnap.exists() ? String(devSnap.val()) : null;
    await update(ref(this.db, `batches/${batchId}`), {
      status: 'RUNNING',
      startTime: Date.now(),
      updatedAt: Date.now(),
    });
    await this.setDeviceActiveBatch(deviceId, batchId);
  }

  async pauseBatch(batchId: string): Promise<void> {
    await update(ref(this.db, `batches/${batchId}`), {
      status: 'PAUSED',
      updatedAt: Date.now(),
    });
    await this.clearDeviceActiveBatchIfMatches(batchId);
  }

  async resumeBatch(batchId: string): Promise<void> {
    const devSnap = await get(ref(this.db, `batches/${batchId}/deviceId`));
    const deviceId = devSnap.exists() ? String(devSnap.val()) : null;
    await update(ref(this.db, `batches/${batchId}`), {
      status: 'RUNNING',
      updatedAt: Date.now(),
    });
    await this.setDeviceActiveBatch(deviceId, batchId);
  }

  async completeBatch(batchId: string, input: CompleteBatchInput): Promise<void> {
    await update(ref(this.db, `batches/${batchId}`), {
      ...input,
      status: 'COMPLETED',
      endTime: Date.now(),
      updatedAt: Date.now(),
    });
    await this.clearDeviceActiveBatchIfMatches(batchId);
  }

  async cancelBatch(batchId: string, reason: string): Promise<void> {
    await update(ref(this.db, `batches/${batchId}`), {
      status: 'CANCELLED',
      endTime: Date.now(),
      catatan: reason,
      updatedAt: Date.now(),
    });
    await this.clearDeviceActiveBatchIfMatches(batchId);
  }

  async logBiomassWeight(batchId: string, jenis: string, tambahanKg: number): Promise<void> {
    const snap = await get(ref(this.db, `batches/${batchId}/biomassaKg`));
    const current = Number(snap.val() ?? 0);
    await update(ref(this.db, `batches/${batchId}`), {
      biomassaJenis: jenis,
      biomassaKg: Number((current + tambahanKg).toFixed(3)),
      updatedAt: Date.now(),
    });
  }

  async addMoistureRecord(input: AddMoistureInput): Promise<MoistureRecord> {
    const newRef = push(ref(this.db, `moisture/${input.batchId}`));
    const record: MoistureRecord = {
      id: newRef.key || `mr-${Date.now()}`,
      ...input,
      dataType: 'real',
    };
    const { id: _id, batchId: _bid, ...payload } = record;
    await set(newRef, payload);
    return record;
  }

  async deleteMoistureRecord(batchId: string, recordId: string): Promise<void> {
    await remove(ref(this.db, `moisture/${batchId}/${recordId}`));
  }

  async sendCommand(params: {
    deviceId: string;
    type: CommandType;
    value: boolean | number | string | null;
    safetyChecklistConfirmed?: boolean;
  }): Promise<void> {
    if (!this.currentUser) throw new Error('Anda harus masuk terlebih dahulu.');
    if (params.type === 'REQUEST_BIOMASS_ON' && !params.safetyChecklistConfirmed) {
      throw new Error('Checklist keselamatan wajib dikonfirmasi sebelum meminta aktivasi biomassa.');
    }
    const newRef = push(ref(this.db, `commands/${params.deviceId}`));
    const now = Date.now();
    await set(newRef, {
      type: params.type,
      value: params.value,
      requestedBy: this.currentUser.uid,
      requestedByName: this.currentUser.nama,
      createdAt: now,
      expiresAt: now + 30_000,
      state: 'pending',
      reason: 'Menunggu konfirmasi perangkat ESP32...',
      safetyChecklistConfirmed: Boolean(params.safetyChecklistConfirmed),
    });
  }

  async markAlertRead(alertId: string): Promise<void> {
    if (!this.currentUser) return;
    for (const dev of this.snapshot.devices) {
      const target = this.snapshot.alerts.find((a) => a.id === alertId && a.deviceId === dev.id);
      if (target) {
        await set(ref(this.db, `alerts/${dev.id}/${alertId}/dibacaOleh/${this.currentUser.uid}`), true);
      }
    }
  }

  async markAllAlertsRead(): Promise<void> {
    for (const alert of this.snapshot.alerts) {
      await this.markAlertRead(alert.id);
    }
  }

  /**
   * Admin hanya menulis dataType, metadata, dan config (BUKAN sensors/status/actuators)
   * agar sesuai dengan database.rules.json yang memisahkan izin admin vs ESP32.
   */
  async addDevice(params: { id: string; metadata: DeviceMetadata; config: DeviceConfig }): Promise<DeviceRecord> {
    await update(ref(this.db, `devices/${params.id}`), {
      dataType: 'real',
      metadata: params.metadata,
      config: params.config,
      activeBatchId: null,
    });
    return {
      id: params.id,
      dataType: 'real',
      metadata: params.metadata,
      config: params.config,
      activeBatchId: null,
      status: { online: false, lastSeen: 0, mode: 'IDLE', errorCode: null },
      sensors: {
        tempInlet: null,
        tempOutlet: null,
        tempGrain: null,
        humidity: null,
        lightLux: null,
        airSpeed: null,
        sampleMassKg: null,
        timestamp: 0,
      },
      actuators: { fan: false, fanPwm: 0, damper: 'CLOSED', biomassHeater: false },
    };
  }

  async updateDevice(deviceId: string, params: { metadata: DeviceMetadata; config: DeviceConfig }): Promise<void> {
    await update(ref(this.db, `devices/${deviceId}`), {
      metadata: params.metadata,
      config: params.config,
    });
  }

  async updateSettings(settings: AppSettings): Promise<void> {
    await set(ref(this.db, 'settings'), settings);
  }

  async updateUserRole(uid: string, role: UserRole): Promise<void> {
    await update(ref(this.db, `users/${uid}`), { role });
  }

  setSimulatorRunning(): void {}
  setSimulatorScenario(): void {}
  setSimulatorSpeed(): void {}
  resetDemoData(): void {}
}
