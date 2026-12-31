import type { DryingBatch, MoistureRecord, TreatmentCode } from '../types/domain';

/**
 * Penurunan kadar air (basis basah) dalam poin persen:
 * ΔM = Mi - Mf
 */
export function calcMoistureDrop(
  mi: number | null | undefined,
  mf: number | null | undefined,
): number | null {
  if (mi === null || mi === undefined || mf === null || mf === undefined) return null;
  if (!Number.isFinite(mi) || !Number.isFinite(mf)) return null;
  return Number((mi - mf).toFixed(4));
}

/**
 * Laju pengeringan sederhana dalam poin persen per jam:
 * R = (Mi - Mf) / t_jam
 */
export function calcDryingRate(
  mi: number | null | undefined,
  mf: number | null | undefined,
  durationHours: number | null | undefined,
): number | null {
  const delta = calcMoistureDrop(mi, mf);
  if (delta === null || durationHours === null || durationHours === undefined) return null;
  if (!Number.isFinite(durationHours) || durationHours <= 0) return null;
  return Number((delta / durationHours).toFixed(4));
}

/**
 * Massa air yang teruapkan (kg) berdasarkan keseimbangan bahan kering:
 * mw = m_awal * (Mi - Mf) / (100 - Mf)
 */
export function calcWaterEvaporatedKg(
  initialWeightKg: number | null | undefined,
  mi: number | null | undefined,
  mf: number | null | undefined,
): number | null {
  if (
    initialWeightKg === null ||
    initialWeightKg === undefined ||
    mi === null ||
    mi === undefined ||
    mf === null ||
    mf === undefined
  ) {
    return null;
  }
  if (!Number.isFinite(initialWeightKg) || initialWeightKg <= 0) return null;
  if (!Number.isFinite(mi) || !Number.isFinite(mf)) return null;
  if (mf >= 100) return null;
  const mw = (initialWeightKg * (mi - mf)) / (100 - mf);
  return Number(mw.toFixed(4));
}

/**
 * Estimasi energi listrik dari daya (Watt) dan durasi (jam):
 * E = (P_watt * t_jam) / 1000  [kWh]
 */
export function calcElectricEnergyKWh(
  powerWatt: number | null | undefined,
  durationHours: number | null | undefined,
): number | null {
  if (powerWatt === null || powerWatt === undefined || durationHours === null || durationHours === undefined) {
    return null;
  }
  if (!Number.isFinite(powerWatt) || !Number.isFinite(durationHours) || powerWatt < 0 || durationHours < 0) {
    return null;
  }
  return Number(((powerWatt * durationHours) / 1000).toFixed(4));
}

/**
 * Laju energi termal udara (Watt):
 * Q = m_dot * cp * ΔT
 * m_dot = rho * v * A
 * Asumsi udara kering tipikal rho = 1,15 kg/m³ dan cp = 1005 J/(kg·K) pada ~40°C (harus disebutkan sebagai asumsi).
 */
export const DEFAULT_AIR_DENSITY_KG_M3 = 1.15;
export const DEFAULT_AIR_CP_J_KG_K = 1005;

export function calcAirThermalPowerW(
  airSpeedMs: number | null | undefined,
  ductAreaM2: number | null | undefined,
  deltaTC: number | null | undefined,
  rhoKgM3 = DEFAULT_AIR_DENSITY_KG_M3,
  cpJKgK = DEFAULT_AIR_CP_J_KG_K,
): number | null {
  if (
    airSpeedMs === null ||
    airSpeedMs === undefined ||
    ductAreaM2 === null ||
    ductAreaM2 === undefined ||
    deltaTC === null ||
    deltaTC === undefined
  ) {
    return null;
  }
  if (airSpeedMs < 0 || ductAreaM2 <= 0) return null;
  if (!Number.isFinite(airSpeedMs) || !Number.isFinite(ductAreaM2) || !Number.isFinite(deltaTC)) {
    return null;
  }
  const massFlowKgS = rhoKgM3 * airSpeedMs * ductAreaM2;
  return Number((massFlowKgS * cpJKgK * deltaTC).toFixed(2));
}

/**
 * Efisiensi termal hanya dihitung bila SELURUH energi masuk (surya, biomassa, listrik) tersedia dalam MJ.
 * η = (E_evap / (E_solar + E_biomass + E_electric)) * 100%
 * Kalor laten penguapan air referensi: L = 2,405 MJ/kg pada 40°C,
 * dari L = 4,186 × (597 − 0,56 T) kJ/kg (persamaan 4, Mihret dkk., 2023).
 */
export const LATENT_HEAT_WATER_MJ_KG = 2.405;

export interface ThermalEfficiencyResult {
  valuePercent: number | null;
  missing: string[];
  evapEnergyMJ: number | null;
  totalInputMJ: number | null;
}

export function calcThermalEfficiency(params: {
  waterEvaporatedKg: number | null;
  solarEnergyMJ: number | null;
  biomassEnergyMJ: number | null;
  electricEnergyMJ: number | null;
}): ThermalEfficiencyResult {
  const missing: string[] = [];
  if (params.waterEvaporatedKg === null || params.waterEvaporatedKg <= 0) {
    missing.push('Air teruapkan (mw) dari data kadar air awal & akhir');
  }
  if (params.solarEnergyMJ === null) {
    missing.push('Energi radiasi surya masuk (MJ)');
  }
  if (params.biomassEnergyMJ === null) {
    missing.push('Energi biomassa masuk (massa kg × nilai kalor MJ/kg)');
  }
  if (params.electricEnergyMJ === null) {
    missing.push('Energi listrik masuk (kWh × 3,6 MJ/kWh)');
  }
  if (missing.length > 0) {
    return { valuePercent: null, missing, evapEnergyMJ: null, totalInputMJ: null };
  }
  const evapEnergyMJ = params.waterEvaporatedKg! * LATENT_HEAT_WATER_MJ_KG;
  const totalInputMJ =
    params.solarEnergyMJ! + params.biomassEnergyMJ! + params.electricEnergyMJ!;
  if (totalInputMJ <= 0) {
    return {
      valuePercent: null,
      missing: ['Total energi masuk harus > 0 MJ'],
      evapEnergyMJ,
      totalInputMJ,
    };
  }
  return {
    valuePercent: Number(((evapEnergyMJ / totalInputMJ) * 100).toFixed(2)),
    missing: [],
    evapEnergyMJ: Number(evapEnergyMJ.toFixed(3)),
    totalInputMJ: Number(totalInputMJ.toFixed(3)),
  };
}

export function calcStats(values: number[]): {
  count: number;
  mean: number | null;
  stdDev: number | null;
  min: number | null;
  max: number | null;
} {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) {
    return { count: 0, mean: null, stdDev: null, min: null, max: null };
  }
  const count = valid.length;
  const sum = valid.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  if (count < 2) {
    return { count, mean: Number(mean.toFixed(3)), stdDev: null, min, max };
  }
  const variance = valid.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (count - 1);
  return {
    count,
    mean: Number(mean.toFixed(3)),
    stdDev: Number(Math.sqrt(variance).toFixed(3)),
    min,
    max,
  };
}

export function getBatchDurationHours(batch: DryingBatch, nowMs = Date.now()): number | null {
  if (!batch.startTime) return null;
  const end = batch.endTime ?? (batch.status === 'RUNNING' ? nowMs : null);
  if (!end || end <= batch.startTime) return null;
  return (end - batch.startTime) / 3_600_000;
}

export function getLatestMoistureFromRecords(records: MoistureRecord[]): number | null {
  if (records.length === 0) return null;
  const latestTime = Math.max(...records.map((r) => r.waktuUkur));
  // Rata-rata jika ada beberapa titik sampel pada sesi ukur yang berdekatan (<= 15 menit)
  const latestCluster = records.filter((r) => latestTime - r.waktuUkur <= 15 * 60 * 1000);
  const stats = calcStats(latestCluster.map((r) => r.nilaiPersen));
  return stats.mean;
}

export interface TreatmentSummary {
  perlakuan: TreatmentCode;
  batchCount: number;
  durationMean: number | null;
  durationSD: number | null;
  rateMean: number | null;
  rateSD: number | null;
  dropMean: number | null;
  dropSD: number | null;
  biomassMean: number | null;
  electricMean: number | null;
  replicates: number;
}

export function summarizeByTreatment(
  batches: DryingBatch[],
  moistureMap: Record<string, MoistureRecord[]>,
): TreatmentSummary[] {
  const treatments: TreatmentCode[] = ['P1', 'P2', 'P3'];
  return treatments.map((perlakuan) => {
    const group = batches.filter((b) => b.perlakuan === perlakuan && b.status === 'COMPLETED');
    const durations: number[] = [];
    const rates: number[] = [];
    const drops: number[] = [];
    const biomassVals: number[] = [];
    const elecVals: number[] = [];

    for (const b of group) {
      const dur = getBatchDurationHours(b);
      if (dur !== null) durations.push(dur);

      const mf = b.kadarAirAkhir ?? getLatestMoistureFromRecords(moistureMap[b.id] ?? []);
      const drop = calcMoistureDrop(b.kadarAirAwal, mf);
      if (drop !== null) drops.push(drop);

      const rate = calcDryingRate(b.kadarAirAwal, mf, dur);
      if (rate !== null) rates.push(rate);

      if (b.biomassaKg !== null && Number.isFinite(b.biomassaKg)) biomassVals.push(b.biomassaKg);
      if (b.listrikKWh !== null && Number.isFinite(b.listrikKWh)) elecVals.push(b.listrikKWh);
    }

    const durS = calcStats(durations);
    const rateS = calcStats(rates);
    const dropS = calcStats(drops);
    const bioS = calcStats(biomassVals);
    const elecS = calcStats(elecVals);

    return {
      perlakuan,
      batchCount: group.length,
      durationMean: durS.mean,
      durationSD: durS.stdDev,
      rateMean: rateS.mean,
      rateSD: rateS.stdDev,
      dropMean: dropS.mean,
      dropSD: dropS.stdDev,
      biomassMean: bioS.mean,
      electricMean: elecS.mean,
      replicates: group.length,
    };
  });
}

export function calcOperationalCost(params: {
  biomassaKg: number | null;
  listrikKWh: number | null;
  biomassaPerKg: number | null;
  listrikPerKWh: number | null;
}): {
  biomassaCost: number | null;
  listrikCost: number | null;
  totalCost: number | null;
  missing: string[];
} {
  const missing: string[] = [];
  let biomassaCost: number | null = null;
  let listrikCost: number | null = null;

  if (params.biomassaKg !== null && params.biomassaKg > 0) {
    if (params.biomassaPerKg !== null) {
      biomassaCost = params.biomassaKg * params.biomassaPerKg;
    } else {
      missing.push('Harga biomassa per kg belum ditetapkan di Pengaturan');
    }
  } else {
    biomassaCost = 0;
  }

  if (params.listrikKWh !== null && params.listrikKWh > 0) {
    if (params.listrikPerKWh !== null) {
      listrikCost = params.listrikKWh * params.listrikPerKWh;
    } else {
      missing.push('Tarif listrik per kWh belum ditetapkan di Pengaturan');
    }
  } else {
    listrikCost = 0;
  }

  const totalCost = missing.length === 0 ? (biomassaCost ?? 0) + (listrikCost ?? 0) : null;
  return { biomassaCost, listrikCost, totalCost, missing };
}
