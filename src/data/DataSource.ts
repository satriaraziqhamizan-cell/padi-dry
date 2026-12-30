import type {
  AppSettings,
  AppSnapshot,
  CommandType,
  DeviceConfig,
  DeviceMetadata,
  DeviceRecord,
  DryingBatch,
  MoistureRecord,
  SimulatorScenario,
  UserProfile,
  UserRole,
} from '../types/domain';

export interface CreateBatchInput {
  deviceId: string;
  perlakuan: 'P1' | 'P2' | 'P3';
  ulangan: number;
  varietas: string;
  beratAwal: number;
  kadarAirAwal: number | null;
  kadarAirTarget: number | null;
  biomassaJenis: string;
  catatan: string;
}

export interface CompleteBatchInput {
  beratAkhir: number;
  kadarAirAkhir: number | null;
  biomassaKg: number | null;
  listrikKWh: number | null;
  listrikSumber: 'meter' | 'estimasi' | null;
  mutuBerasKepalaPersen: number | null;
  catatan: string;
}

export interface AddMoistureInput {
  batchId: string;
  nilaiPersen: number;
  waktuUkur: number;
  titikSampel: string;
  alatUkur: string;
  operator: string;
}

export interface DataSource {
  readonly mode: 'demo' | 'firebase';

  // Subscriptions
  subscribe(listener: (snapshot: AppSnapshot) => void): () => void;
  getSnapshot(): AppSnapshot;

  // Auth
  getCurrentUser(): UserProfile | null;
  subscribeAuth(listener: (user: UserProfile | null) => void): () => void;
  login(email: string, password: string): Promise<UserProfile>;
  loginDemo(role?: UserRole): Promise<UserProfile>;
  logout(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;

  // Batches
  createBatch(input: CreateBatchInput): Promise<DryingBatch>;
  startBatch(batchId: string): Promise<void>;
  pauseBatch(batchId: string): Promise<void>;
  resumeBatch(batchId: string): Promise<void>;
  completeBatch(batchId: string, input: CompleteBatchInput): Promise<void>;
  cancelBatch(batchId: string, reason: string): Promise<void>;
  logBiomassWeight(batchId: string, jenis: string, tambahanKg: number): Promise<void>;

  // Moisture (manual grain moisture meter only)
  addMoistureRecord(input: AddMoistureInput): Promise<MoistureRecord>;
  deleteMoistureRecord(batchId: string, recordId: string): Promise<void>;

  // Commands (always requested; device decides)
  sendCommand(params: {
    deviceId: string;
    type: CommandType;
    value: boolean | number | string | null;
    safetyChecklistConfirmed?: boolean;
  }): Promise<void>;

  // Alerts
  markAlertRead(alertId: string): Promise<void>;
  markAllAlertsRead(): Promise<void>;

  // Devices (admin)
  addDevice(params: { id: string; metadata: DeviceMetadata; config: DeviceConfig }): Promise<DeviceRecord>;
  updateDevice(deviceId: string, params: { metadata: DeviceMetadata; config: DeviceConfig }): Promise<void>;

  // Settings & Users (admin)
  updateSettings(settings: AppSettings): Promise<void>;
  updateUserRole(uid: string, role: UserRole): Promise<void>;

  // Simulator controls (only active in demo mode)
  setSimulatorRunning(running: boolean): void;
  setSimulatorScenario(scenario: SimulatorScenario): void;
  setSimulatorSpeed(speed: 1 | 5): void;
  resetDemoData(): void;
}
