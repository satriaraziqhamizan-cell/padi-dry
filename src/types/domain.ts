export type UserRole = 'admin' | 'operator' | 'viewer';

export type DataType = 'real' | 'simulasi';

export type DeviceMode = 'IDLE' | 'SOLAR' | 'HYBRID' | 'BIOMASS' | 'SAFETY';

export type BatchStatus = 'DRAFT' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';

export type TreatmentCode = 'P1' | 'P2' | 'P3';

export type CommandType =
  | 'REQUEST_BIOMASS_ON'
  | 'REQUEST_BIOMASS_OFF'
  | 'SET_FAN'
  | 'SET_FAN_PWM'
  | 'SET_DAMPER'
  | 'SET_MODE_AUTO'
  | 'RESET_SAFETY';

export type CommandState = 'pending' | 'accepted' | 'rejected' | 'expired';

export type AlertLevel = 'info' | 'warning' | 'critical';

export type SensorKey =
  | 'tempInlet'
  | 'tempOutlet'
  | 'tempGrain'
  | 'humidity'
  | 'lightLux'
  | 'airSpeed'
  | 'sampleMassKg';

export type SimulatorScenario =
  | 'cerah'
  | 'mendung'
  | 'hujan'
  | 'sensor_rusak'
  | 'suhu_berlebih'
  | 'wifi_putus'
  | 'biomassa_ditolak';

export interface UserProfile {
  uid: string;
  nama: string;
  email: string;
  role: UserRole;
  createdAt: number;
}

export interface DeviceMetadata {
  nama: string;
  lokasi: string;
  versiFirmware: string;
  daftarSensor: Record<SensorKey, boolean>;
  dayaKipasWatt: number | null;
  luasSaluranM2: number | null;
}

export interface DeviceStatus {
  online: boolean;
  lastSeen: number;
  mode: DeviceMode;
  errorCode: string | null;
}

export interface SensorReadings {
  tempInlet: number | null;
  tempOutlet: number | null;
  tempGrain: number | null;
  humidity: number | null;
  lightLux: number | null;
  airSpeed: number | null;
  sampleMassKg: number | null;
  timestamp: number;
}

export interface ActuatorState {
  fan: boolean;
  fanPwm: number;
  damper: 'SOLAR' | 'MIXED' | 'BIOMASS' | 'CLOSED';
  biomassHeater: boolean;
}

export interface DeviceConfig {
  tempMin: number | null;
  tempMax: number | null;
  grainTempMax: number | null;
  intervalDetik: number | null;
  sumberBatas: string;
}

export interface DeviceRecord {
  id: string;
  dataType: DataType;
  metadata: DeviceMetadata;
  status: DeviceStatus;
  sensors: SensorReadings;
  actuators: ActuatorState;
  config: DeviceConfig;
  activeBatchId?: string | null;
}

export interface DeviceCommand {
  id: string;
  deviceId: string;
  type: CommandType;
  value: boolean | number | string | null;
  requestedBy: string;
  requestedByName: string;
  createdAt: number;
  expiresAt: number;
  state: CommandState;
  reason: string | null;
  safetyChecklistConfirmed?: boolean;
}

export interface DryingBatch {
  id: string;
  deviceId: string;
  dataType: DataType;
  perlakuan: TreatmentCode;
  ulangan: number;
  varietas: string;
  beratAwal: number;
  beratAkhir: number | null;
  kadarAirAwal: number | null;
  kadarAirTarget: number | null;
  kadarAirAkhir: number | null;
  startTime: number | null;
  endTime: number | null;
  status: BatchStatus;
  catatan: string;
  biomassaJenis: string;
  biomassaKg: number | null;
  listrikKWh: number | null;
  listrikSumber: 'meter' | 'estimasi' | null;
  mutuBerasKepalaPersen: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface MoistureRecord {
  id: string;
  batchId: string;
  nilaiPersen: number;
  waktuUkur: number;
  titikSampel: string;
  alatUkur: string;
  operator: string;
  dataType: DataType;
}

export interface SensorLogEntry extends SensorReadings {
  id: string;
  deviceId: string;
  batchId: string;
  mode: DeviceMode;
  fan: boolean;
  biomassHeater: boolean;
  dataType: DataType;
}

export interface EnergyLogEntry {
  id: string;
  deviceId: string;
  batchId: string;
  mode: DeviceMode;
  mulai: number;
  selesai: number | null;
  alasan: string;
  dataType: DataType;
}

export interface DeviceAlert {
  id: string;
  deviceId: string;
  level: AlertLevel;
  kode: string;
  pesan: string;
  waktu: number;
  dibacaOleh: string[];
  dataType: DataType;
}

export interface UnitPrices {
  biomassaPerKg: number | null;
  listrikPerKWh: number | null;
  nilaiKalorBiomassaMJPerKg: number | null;
  sumberHarga: string;
  sumberKalor: string;
}

/** Asumsi neraca sekam. Opsional agar data lama yang belum memilikinya tetap terbaca. */
export interface HuskBalanceSettings {
  rasioSekamPersen: number | null;
  sumberRasio: string;
  efisiensiPersen: number | null;
  sumberEfisiensi: string;
  bagianSuryaPersen: number | null;
}

export interface AppSettings {
  harga: UnitPrices;
  neraca?: HuskBalanceSettings;
  notifikasiSuhu: boolean;
  notifikasiOffline: boolean;
  notifikasiTargetKadarAir: boolean;
}

export interface SimulatorState {
  active: boolean;
  running: boolean;
  speedMultiplier: 1 | 5;
  scenario: SimulatorScenario;
  lastTick: number;
}

export interface AppSnapshot {
  users: UserProfile[];
  devices: DeviceRecord[];
  batches: DryingBatch[];
  moisture: Record<string, MoistureRecord[]>;
  sensorLogs: Record<string, SensorLogEntry[]>;
  energyLogs: Record<string, EnergyLogEntry[]>;
  commands: DeviceCommand[];
  alerts: DeviceAlert[];
  settings: AppSettings;
  simulator: SimulatorState;
}
