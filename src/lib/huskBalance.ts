import type { AppSettings, DryingBatch, MoistureRecord } from '../types/domain';
import { LATENT_HEAT_WATER_MJ_KG, calcWaterEvaporatedKg, getLatestMoistureFromRecords } from './calculations';

/**
 * NERACA SEKAM
 * Pertanyaan yang dijawab: cukupkah sekam dari gabah itu sendiri untuk mengeringkannya?
 *
 * m_kering = m_awal × (100 − Mi) / (100 − Mf)
 * jatah    = rasio sekam × m_kering
 * m_air    = m × (Mi − Mf) / (100 − Mf)
 * Q        = m_air × L
 * kebutuhan = Q × (1 − s) / (NK × η)
 * ambang η  = Q × (1 − s) / (jatah × NK)
 *
 * s = bagian panas dari surya, NK = nilai kalor sekam (MJ/kg), η = efisiensi panas sekam menjadi penguapan.
 */
export const DEFAULT_HUSK_RATIO_PERCENT = 20;
export const DEFAULT_HUSK_RATIO_SOURCE = 'Sekitar 20% bobot gabah (Morimoto dkk., 2023)';
export const DEFAULT_HUSK_HEATING_VALUE_MJ_KG = 14.59;
export const DEFAULT_HUSK_HEATING_VALUE_SOURCE =
  'Rata-rata uji biopelet sekam (Prasetyo dkk., 2022)';
export const DEMO_HUSK_EFFICIENCY_PERCENT = 16;
export const DEMO_HUSK_EFFICIENCY_SOURCE = 'Asumsi rancangan, ganti dengan hasil uji alat';

export interface HuskAssumptions {
  rasioSekamPersen: number | null;
  nilaiKalorMJPerKg: number | null;
  efisiensiPersen: number | null;
  bagianSuryaPersen: number;
}

export interface HuskBalance {
  missing: string[];
  beratKeringKg: number | null;
  jatahKg: number | null;
  airTotalKg: number | null;
  airTersisaKg: number | null;
  panasTotalMJ: number | null;
  panasTersisaMJ: number | null;
  ambangEfisiensiPersen: number | null;
  kebutuhanTotalKg: number | null;
  kebutuhanTersisaKg: number | null;
  terpakaiKg: number;
  sisaJatahKg: number | null;
  /** true bila sekam sisa jatah cukup untuk menyelesaikan batch */
  cukup: boolean | null;
}

function isNum(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function calcDryWeightAtTargetKg(
  beratAwalKg: number | null | undefined,
  kadarAwal: number | null | undefined,
  kadarTarget: number | null | undefined,
): number | null {
  const air = calcWaterEvaporatedKg(beratAwalKg, kadarAwal, kadarTarget);
  if (air === null || air < 0 || !isNum(beratAwalKg)) return null;
  return beratAwalKg - air;
}

export function calcHuskAllowanceKg(
  beratKeringKg: number | null | undefined,
  rasioPersen: number | null | undefined,
): number | null {
  if (!isNum(beratKeringKg) || !isNum(rasioPersen)) return null;
  if (beratKeringKg <= 0 || rasioPersen <= 0 || rasioPersen > 100) return null;
  return beratKeringKg * (rasioPersen / 100);
}

export function calcHuskNeedKg(params: {
  panasMJ: number | null;
  nilaiKalorMJPerKg: number | null;
  efisiensiPersen: number | null;
  bagianSuryaPersen?: number;
}): number | null {
  const { panasMJ, nilaiKalorMJPerKg, efisiensiPersen, bagianSuryaPersen = 0 } = params;
  if (!isNum(panasMJ) || panasMJ < 0) return null;
  if (!isNum(nilaiKalorMJPerKg) || nilaiKalorMJPerKg <= 0) return null;
  if (!isNum(efisiensiPersen) || efisiensiPersen <= 0 || efisiensiPersen > 100) return null;
  if (!isNum(bagianSuryaPersen) || bagianSuryaPersen < 0 || bagianSuryaPersen > 100) return null;
  return (panasMJ * (1 - bagianSuryaPersen / 100)) / (nilaiKalorMJPerKg * (efisiensiPersen / 100));
}

/** Efisiensi terendah agar jatah sekam sendiri cukup untuk seluruh batch. */
export function calcHuskThresholdPercent(params: {
  panasMJ: number | null;
  jatahKg: number | null;
  nilaiKalorMJPerKg: number | null;
  bagianSuryaPersen?: number;
}): number | null {
  const { panasMJ, jatahKg, nilaiKalorMJPerKg, bagianSuryaPersen = 0 } = params;
  if (!isNum(panasMJ) || panasMJ < 0) return null;
  if (!isNum(jatahKg) || jatahKg <= 0) return null;
  if (!isNum(nilaiKalorMJPerKg) || nilaiKalorMJPerKg <= 0) return null;
  if (!isNum(bagianSuryaPersen) || bagianSuryaPersen < 0 || bagianSuryaPersen > 100) return null;
  return ((panasMJ * (1 - bagianSuryaPersen / 100)) / (jatahKg * nilaiKalorMJPerKg)) * 100;
}

export function calcHuskBalance(params: {
  beratAwalKg: number | null;
  kadarAwal: number | null;
  kadarTarget: number | null;
  kadarSekarang: number | null;
  terpakaiKg: number | null;
  asumsi: HuskAssumptions;
}): HuskBalance {
  const { beratAwalKg, kadarAwal, kadarTarget, kadarSekarang, asumsi } = params;
  const terpakaiKg = isNum(params.terpakaiKg) && params.terpakaiKg > 0 ? params.terpakaiKg : 0;
  const missing: string[] = [];

  if (!isNum(beratAwalKg) || beratAwalKg <= 0) missing.push('Berat awal gabah');
  if (!isNum(kadarAwal)) missing.push('Kadar air awal');
  if (!isNum(kadarTarget)) missing.push('Kadar air target');
  if (isNum(kadarAwal) && isNum(kadarTarget) && kadarAwal <= kadarTarget) {
    missing.push('Kadar air awal harus lebih tinggi daripada target');
  }
  if (!isNum(kadarSekarang)) missing.push('Kadar air terukur saat ini');
  if (!isNum(asumsi.rasioSekamPersen) || asumsi.rasioSekamPersen <= 0) missing.push('Rasio sekam terhadap gabah');
  if (!isNum(asumsi.nilaiKalorMJPerKg) || asumsi.nilaiKalorMJPerKg <= 0) missing.push('Nilai kalor sekam');
  if (!isNum(asumsi.efisiensiPersen) || asumsi.efisiensiPersen <= 0) missing.push('Efisiensi panas sekam');

  const dataBatchLengkap =
    isNum(beratAwalKg) && beratAwalKg > 0 && isNum(kadarAwal) && isNum(kadarTarget) && kadarAwal > kadarTarget;

  const airTotalKg = dataBatchLengkap ? calcWaterEvaporatedKg(beratAwalKg, kadarAwal, kadarTarget) : null;
  const beratKeringKg = dataBatchLengkap ? calcDryWeightAtTargetKg(beratAwalKg, kadarAwal, kadarTarget) : null;
  const jatahKg = calcHuskAllowanceKg(beratKeringKg, asumsi.rasioSekamPersen);
  const panasTotalMJ = airTotalKg !== null ? airTotalKg * LATENT_HEAT_WATER_MJ_KG : null;

  let airTersisaKg: number | null = null;
  if (dataBatchLengkap && isNum(kadarSekarang) && kadarSekarang < 100) {
    if (kadarSekarang <= kadarTarget) {
      airTersisaKg = 0;
    } else {
      // Bahan kering tetap, jadi berat sekarang dihitung dari berat awal dan kadar air terukur.
      const beratSekarang = (beratAwalKg * (100 - kadarAwal)) / (100 - kadarSekarang);
      airTersisaKg = calcWaterEvaporatedKg(beratSekarang, kadarSekarang, kadarTarget);
    }
  }
  const panasTersisaMJ = airTersisaKg !== null ? airTersisaKg * LATENT_HEAT_WATER_MJ_KG : null;

  const umum = {
    nilaiKalorMJPerKg: asumsi.nilaiKalorMJPerKg,
    bagianSuryaPersen: asumsi.bagianSuryaPersen,
  };
  const kebutuhanTotalKg = calcHuskNeedKg({ panasMJ: panasTotalMJ, efisiensiPersen: asumsi.efisiensiPersen, ...umum });
  const kebutuhanTersisaKg = calcHuskNeedKg({
    panasMJ: panasTersisaMJ,
    efisiensiPersen: asumsi.efisiensiPersen,
    ...umum,
  });
  const sisaJatahKg = jatahKg !== null ? jatahKg - terpakaiKg : null;

  return {
    missing,
    beratKeringKg,
    jatahKg,
    airTotalKg,
    airTersisaKg,
    panasTotalMJ,
    panasTersisaMJ,
    ambangEfisiensiPersen: calcHuskThresholdPercent({ panasMJ: panasTotalMJ, jatahKg, ...umum }),
    kebutuhanTotalKg,
    kebutuhanTersisaKg,
    terpakaiKg,
    sisaJatahKg,
    cukup:
      kebutuhanTersisaKg !== null && sisaJatahKg !== null ? kebutuhanTersisaKg <= sisaJatahKg + 1e-9 : null,
  };
}

export function getHuskAssumptions(settings: AppSettings): HuskAssumptions {
  return {
    rasioSekamPersen: settings.neraca?.rasioSekamPersen ?? DEFAULT_HUSK_RATIO_PERCENT,
    nilaiKalorMJPerKg: settings.harga.nilaiKalorBiomassaMJPerKg ?? null,
    efisiensiPersen: settings.neraca?.efisiensiPersen ?? null,
    bagianSuryaPersen: settings.neraca?.bagianSuryaPersen ?? 0,
  };
}

export function getBatchHuskBalance(
  batch: DryingBatch,
  records: MoistureRecord[],
  asumsi: HuskAssumptions,
): HuskBalance {
  // Firebase menghapus nilai null, jadi kolom kosong bisa terbaca undefined.
  const akhir = batch.status === 'COMPLETED' ? (batch.kadarAirAkhir ?? null) : null;
  const terukur = akhir ?? getLatestMoistureFromRecords(records) ?? batch.kadarAirAwal ?? null;
  return calcHuskBalance({
    beratAwalKg: batch.beratAwal,
    kadarAwal: batch.kadarAirAwal,
    kadarTarget: batch.kadarAirTarget,
    kadarSekarang: terukur,
    terpakaiKg: batch.biomassaKg,
    asumsi,
  });
}

export type HeatAdviceCode =
  | 'DATA_KURANG'
  | 'TAHAN'
  | 'SELESAI'
  | 'HENTIKAN'
  | 'LANJUT'
  | 'SURYA_CUKUP'
  | 'SEKAM_KURANG'
  | 'SARANKAN_PANAS';

export interface HeatAdvice {
  kode: HeatAdviceCode;
  judul: string;
  alasan: string;
}

const id2 = (v: number, d = 2) =>
  new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);

/**
 * Saran panas tambahan. Hasilnya hanya saran: tungku tidak pernah dinyalakan otomatis,
 * operator tetap menyetujui enam pemeriksaan keselamatan lebih dulu.
 */
export function adviseAddedHeat(params: {
  neraca: HuskBalance;
  suhuMasukC: number | null;
  suhuMinC: number | null;
  perangkatOnline: boolean;
  modeSafety: boolean;
  pemanasAktif: boolean;
}): HeatAdvice {
  const { neraca, suhuMasukC, suhuMinC, perangkatOnline, modeSafety, pemanasAktif } = params;

  if (modeSafety) {
    return {
      kode: 'TAHAN',
      judul: 'Tahan, alat dalam mode SAFETY',
      alasan: 'Periksa penyebabnya di alat sebelum menambah panas apa pun.',
    };
  }
  if (neraca.airTersisaKg === 0) {
    return {
      kode: 'SELESAI',
      judul: 'Target kadar air tercapai',
      alasan: pemanasAktif
        ? 'Matikan pemanas sekam, lalu selesaikan batch.'
        : 'Tidak perlu panas tambahan. Batch dapat diselesaikan.',
    };
  }

  const kurang = [...neraca.missing];
  if (!perangkatOnline) kurang.push('Data sensor terbaru (perangkat offline)');
  if (suhuMasukC === null) kurang.push('Suhu udara masuk');
  if (suhuMinC === null) kurang.push('Batas suhu minimum perangkat');
  if (
    kurang.length > 0 ||
    neraca.kebutuhanTersisaKg === null ||
    neraca.sisaJatahKg === null ||
    suhuMasukC === null ||
    suhuMinC === null
  ) {
    return { kode: 'DATA_KURANG', judul: 'Tidak cukup data', alasan: `Lengkapi: ${kurang.join(', ')}.` };
  }

  const butuh = `${id2(neraca.kebutuhanTersisaKg)} kg`;
  const sisa = `${id2(Math.max(0, neraca.sisaJatahKg))} kg`;

  if (pemanasAktif) {
    if (neraca.sisaJatahKg <= 0) {
      return {
        kode: 'HENTIKAN',
        judul: 'Jatah sekam batch ini habis',
        alasan: 'Matikan pemanas sekam dan lanjutkan dengan surya. Sekam tambahan berarti memakai milik batch lain.',
      };
    }
    return {
      kode: 'LANJUT',
      judul: 'Pemanas sekam sedang aktif',
      alasan: `Sisa jatah ${sisa}, perkiraan kebutuhan ${butuh}. Timbang dan catat setiap tambahan sekam.`,
    };
  }
  if (suhuMasukC >= suhuMinC) {
    return {
      kode: 'SURYA_CUKUP',
      judul: 'Lanjutkan dengan surya',
      alasan: `Udara masuk ${id2(suhuMasukC, 1)}°C, masih di atas batas ${id2(suhuMinC, 1)}°C. Simpan sekam untuk saat mendung.`,
    };
  }
  if (!neraca.cukup) {
    return {
      kode: 'SEKAM_KURANG',
      judul: 'Jangan nyalakan tungku dulu',
      alasan: `Kebutuhan ${butuh} melebihi sisa jatah ${sisa}. Tunggu surya, atau cari kebocoran panas lebih dulu.`,
    };
  }
  return {
    kode: 'SARANKAN_PANAS',
    judul: 'Disarankan menambah panas sekam',
    alasan: `Udara masuk ${id2(suhuMasukC, 1)}°C, di bawah batas ${id2(suhuMinC, 1)}°C. Kebutuhan ${butuh} masih dalam sisa jatah ${sisa}.`,
  };
}
