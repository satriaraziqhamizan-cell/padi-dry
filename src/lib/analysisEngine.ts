import type {
  DryingBatch,
  EnergyLogEntry,
  MoistureRecord,
  SensorLogEntry,
} from '../types/domain';
import {
  calcDryingRate,
  calcMoistureDrop,
  calcStats,
  getBatchDurationHours,
} from './calculations';
import { formatDuration, formatNumber } from './format';

export interface AnalysisResult {
  answer: string;
  usedData: string[];
  insufficientData: boolean;
}

export function buildBatchContextSummary(params: {
  batch: DryingBatch;
  compareBatch?: DryingBatch | null;
  sensorLogs: SensorLogEntry[];
  moistureRecords: MoistureRecord[];
  energyLogs: EnergyLogEntry[];
  compareMoisture?: MoistureRecord[];
}): string {
  const { batch, compareBatch, sensorLogs, moistureRecords, energyLogs, compareMoisture } = params;
  const label = batch.dataType === 'simulasi' ? 'SIMULASI' : 'DATA ALAT ASLI';
  const dur = getBatchDurationHours(batch);
  const inletStats = calcStats(
    sensorLogs.map((l) => l.tempInlet).filter((v): v is number => v !== null),
  );
  const rhStats = calcStats(
    sensorLogs.map((l) => l.humidity).filter((v): v is number => v !== null),
  );
  const grainStats = calcStats(
    sensorLogs.map((l) => l.tempGrain).filter((v): v is number => v !== null),
  );

  const lines = [
    `Label jenis data: ${label}`,
    `Batch utama: ${batch.id} (${batch.perlakuan} Ulangan ${batch.ulangan}, varietas ${batch.varietas}, status ${batch.status})`,
    `Berat awal: ${batch.beratAwal} kg, Berat akhir: ${batch.beratAkhir ?? 'belum ada'} kg`,
    `Kadar air awal (manual): ${batch.kadarAirAwal ?? 'belum ada'}%, Target: ${batch.kadarAirTarget ?? 'belum ada'}%, Akhir: ${batch.kadarAirAkhir ?? 'belum ada'}%`,
    `Durasi tercatat: ${dur !== null ? dur.toFixed(2) + ' jam' : 'belum tersedia'}`,
    `Biomassa ditimbang: ${batch.biomassaKg ?? 'belum ada'} kg (${batch.biomassaJenis})`,
    `Listrik: ${batch.listrikKWh ?? 'belum ada'} kWh (${batch.listrikSumber ?? 'tidak ada'})`,
    `Log sensor (${sensorLogs.length} titik): Suhu masuk rata-rata=${inletStats.mean ?? 'tidak ada'}°C (min=${inletStats.min ?? '-'}, maks=${inletStats.max ?? '-'}), RH rata-rata=${rhStats.mean ?? 'tidak ada'}%, Suhu gabah rata-rata=${grainStats.mean ?? 'tidak ada'}°C`,
    `Pengukuran manual grain moisture meter (${moistureRecords.length} catatan): ${moistureRecords
      .map((m) => `${m.nilaiPersen}% @ ${m.titikSampel}`)
      .join('; ') || 'belum ada'}`,
    `Log perpindahan energi (${energyLogs.length} segmen): ${energyLogs
      .map((e) => `${e.mode} (${formatDuration((e.selesai ?? Date.now()) - e.mulai)} - ${e.alasan})`)
      .join('; ') || 'belum ada'}`,
  ];

  if (compareBatch) {
    const cDur = getBatchDurationHours(compareBatch);
    const cMf = compareBatch.kadarAirAkhir ?? (compareMoisture?.length ? compareMoisture[compareMoisture.length - 1].nilaiPersen : null);
    lines.push(
      `Batch pembanding: ${compareBatch.id} (${compareBatch.perlakuan} U${compareBatch.ulangan}, ${compareBatch.dataType === 'simulasi' ? 'SIMULASI' : 'ALAT ASLI'}), durasi=${cDur !== null ? cDur.toFixed(2) + ' jam' : 'belum ada'}, KA awal=${compareBatch.kadarAirAwal ?? '-'}%, KA akhir=${cMf ?? '-'}%, biomassa=${compareBatch.biomassaKg ?? '-'} kg`,
    );
  }
  return lines.join('\n');
}

export function runRuleBasedAnalysis(params: {
  question: string;
  batch: DryingBatch | null;
  compareBatch?: DryingBatch | null;
  sensorLogs: SensorLogEntry[];
  moistureRecords: MoistureRecord[];
  energyLogs: EnergyLogEntry[];
  compareMoisture?: MoistureRecord[];
}): AnalysisResult {
  const { question, batch, compareBatch, sensorLogs, moistureRecords, energyLogs, compareMoisture } = params;
  if (!batch) {
    return {
      answer: 'Data tidak cukup: belum ada batch yang dipilih untuk dianalisis.',
      usedData: [],
      insufficientData: true,
    };
  }

  const q = question.toLowerCase();
  const dataLabel = batch.dataType === 'simulasi' ? 'SIMULASI' : 'DATA ALAT ASLI';
  const usedData: string[] = [`Batch ${batch.id} (${dataLabel})`];

  // Temperature trend question
  if (q.includes('suhu') || q.includes('panas') || q.includes('menurun')) {
    const vals = sensorLogs
      .map((l) => l.tempInlet)
      .filter((v): v is number => v !== null);
    if (vals.length < 3) {
      return {
        answer: `Data tidak cukup untuk menganalisis tren suhu pada batch ${batch.id} (${dataLabel}). Diperlukan minimal 3 pembacaan sensor suhu udara masuk, saat ini tersedia ${vals.length} pembacaan.`,
        usedData,
        insufficientData: true,
      };
    }
    const stats = calcStats(vals);
    const firstSlice = vals.slice(0, Math.min(5, Math.floor(vals.length / 2)));
    const lastSlice = vals.slice(-Math.min(5, Math.floor(vals.length / 2)));
    const avgFirst = calcStats(firstSlice).mean ?? 0;
    const avgLast = calcStats(lastSlice).mean ?? 0;
    const diff = avgLast - avgFirst;
    const trendText =
      diff > 1.0
        ? 'meningkat'
        : diff < -1.0
          ? 'menurun'
          : 'relatif stabil';

    usedData.push(`${vals.length} titik log sensor tempInlet`);
    const safetyCount = sensorLogs.filter((l) => l.mode === 'SAFETY').length;
    const safetyNote =
      safetyCount > 0
        ? ` Terdeteksi ${safetyCount} pembacaan dalam mode SAFETY.`
        : '';

    return {
      answer: `Berdasarkan ${vals.length} data sensor (${dataLabel}) pada ${batch.id}, suhu udara masuk memiliki rata-rata ${formatNumber(stats.mean, 1)}°C (rentang ${formatNumber(stats.min, 1)}–${formatNumber(stats.max, 1)}°C). Tren suhu ${trendText} sebesar ${formatNumber(Math.abs(diff), 1)}°C dari awal rekaman (${formatNumber(avgFirst, 1)}°C) menuju akhir (${formatNumber(avgLast, 1)}°C).${safetyNote} Catatan: analisis ini tidak dapat menentukan penyebab cuaca eksternal tanpa data radiasi/pengamatan lapangan.`,
      usedData,
      insufficientData: false,
    };
  }

  // Humidity question
  if (q.includes('kelembapan') || q.includes('rh') || q.includes('lembap')) {
    const vals = sensorLogs
      .map((l) => l.humidity)
      .filter((v): v is number => v !== null);
    if (vals.length < 2) {
      return {
        answer: `Data tidak cukup untuk merangkum kelembapan udara (RH) pada batch ${batch.id} (${dataLabel}). Tersedia ${vals.length} pembacaan sensor RH.`,
        usedData,
        insufficientData: true,
      };
    }
    const stats = calcStats(vals);
    usedData.push(`${vals.length} titik log sensor humidity (RH udara)`);
    return {
      answer: `Ringkasan kelembapan udara (RH) dari ${vals.length} titik sensor (${dataLabel}) pada ${batch.id}: rata-rata ${formatNumber(stats.mean, 1)}%, minimum ${formatNumber(stats.min, 1)}%, maksimum ${formatNumber(stats.max, 1)}%. Penting: RH udara BUKAN kadar air gabah; gunakan catatan manual grain moisture meter untuk kadar air gabah.`,
      usedData,
      insufficientData: false,
    };
  }

  // Biomass duration question
  if (q.includes('biomassa') || q.includes('energi') || q.includes('berapa lama')) {
    if (energyLogs.length === 0) {
      return {
        answer: `Data tidak cukup untuk menghitung durasi penggunaan biomassa pada batch ${batch.id} (${dataLabel}) karena belum ada log perpindahan mode energi.`,
        usedData,
        insufficientData: true,
      };
    }
    const now = Date.now();
    const totals: Record<string, number> = { SOLAR: 0, HYBRID: 0, BIOMASS: 0, IDLE: 0, SAFETY: 0 };
    for (const e of energyLogs) {
      const dur = Math.max(0, (e.selesai ?? now) - e.mulai);
      totals[e.mode] = (totals[e.mode] ?? 0) + dur;
    }
    const bioTotal = totals.HYBRID + totals.BIOMASS;
    usedData.push(`${energyLogs.length} segmen energy_logs`);
    if (batch.biomassaKg !== null) usedData.push(`Timbangan biomassa: ${formatNumber(batch.biomassaKg, 2)} kg`);

    return {
      answer: `Berdasarkan ${energyLogs.length} segmen log energi (${dataLabel}) pada ${batch.id}: mode SOLAR berjalan ${formatDuration(totals.SOLAR)}, HYBRID ${formatDuration(totals.HYBRID)}, BIOMASS ${formatDuration(totals.BIOMASS)} (total keterlibatan biomassa ${formatDuration(bioTotal)}). Total bahan bakar biomassa hasil timbang yang tercatat: ${batch.biomassaKg !== null ? `${formatNumber(batch.biomassaKg, 2)} kg (${batch.biomassaJenis})` : 'belum diinput'}.`,
      usedData,
      insufficientData: false,
    };
  }

  // Comparison question
  if (q.includes('banding') || q.includes('komparasi') || q.includes('vs')) {
    if (!compareBatch) {
      return {
        answer: 'Data tidak cukup: pilih batch pembanding pada dropdown di atas terlebih dahulu untuk membandingkan dua batch.',
        usedData,
        insufficientData: true,
      };
    }
    const durA = getBatchDurationHours(batch);
    const durB = getBatchDurationHours(compareBatch);
    const mfA = batch.kadarAirAkhir ?? (moistureRecords.length ? moistureRecords[moistureRecords.length - 1].nilaiPersen : null);
    const mfB = compareBatch.kadarAirAkhir ?? (compareMoisture?.length ? compareMoisture[compareMoisture.length - 1].nilaiPersen : null);
    const dropA = calcMoistureDrop(batch.kadarAirAwal, mfA);
    const dropB = calcMoistureDrop(compareBatch.kadarAirAwal, mfB);
    const rateA = calcDryingRate(batch.kadarAirAwal, mfA, durA);
    const rateB = calcDryingRate(compareBatch.kadarAirAwal, mfB, durB);
    usedData.push(`Batch pembanding ${compareBatch.id} (${compareBatch.dataType === 'simulasi' ? 'SIMULASI' : 'ALAT ASLI'})`);

    return {
      answer: `Perbandingan ${batch.id} (${batch.perlakuan}, ${dataLabel}) vs ${compareBatch.id} (${compareBatch.perlakuan}, ${compareBatch.dataType === 'simulasi' ? 'SIMULASI' : 'ALAT ASLI'}):\n• Durasi: ${durA !== null ? formatNumber(durA, 2) + ' jam' : 'belum tersedia'} vs ${durB !== null ? formatNumber(durB, 2) + ' jam' : 'belum tersedia'}.\n• Penurunan kadar air (ΔM): ${dropA !== null ? formatNumber(dropA, 1) + ' poin %' : 'belum cukup'} vs ${dropB !== null ? formatNumber(dropB, 1) + ' poin %' : 'belum cukup'}.\n• Laju pengeringan (R): ${rateA !== null ? formatNumber(rateA, 2) + ' pp/jam' : 'belum cukup'} vs ${rateB !== null ? formatNumber(rateB, 2) + ' pp/jam' : 'belum cukup'}.\n• Biomassa ditimbang: ${batch.biomassaKg !== null ? formatNumber(batch.biomassaKg, 2) + ' kg' : '-'} vs ${compareBatch.biomassaKg !== null ? formatNumber(compareBatch.biomassaKg, 2) + ' kg' : '-'}.\nCatatan: perbandingan hanya bermakna ilmiah apabila varietas, berat awal, dan kondisi cuaca sebanding.`,
      usedData,
      insufficientData: false,
    };
  }

  // Moisture summary or general overview
  if (q.includes('kadar air') || q.includes('moisture') || q.includes('gabah') || q.includes('ringkas')) {
    if (moistureRecords.length === 0) {
      return {
        answer: `Data tidak cukup untuk menganalisis kadar air gabah pada ${batch.id} (${dataLabel}) karena belum ada pengukuran manual dari grain moisture meter.`,
        usedData,
        insufficientData: true,
      };
    }
    const first = moistureRecords[0];
    const last = moistureRecords[moistureRecords.length - 1];
    const drop = calcMoistureDrop(first.nilaiPersen, last.nilaiPersen);
    usedData.push(`${moistureRecords.length} catatan manual grain moisture meter`);
    return {
      answer: `Berdasarkan ${moistureRecords.length} pengukuran manual (${dataLabel}) pada ${batch.id}: pembacaan awal ${formatNumber(first.nilaiPersen, 1)}% (${first.titikSampel}) dan pembacaan terbaru ${formatNumber(last.nilaiPersen, 1)}% (${last.titikSampel}), dengan penurunan sebesar ${drop !== null ? formatNumber(drop, 1) : '-'} poin persen. Alat ukur yang dicatat: ${last.alatUkur}.`,
      usedData,
      insufficientData: false,
    };
  }

  return {
    answer: `Data tidak cukup untuk menafsirkan pertanyaan di luar cakupan analisis terstruktur (tren suhu, kelembapan udara RH, durasi biomassa/energi, kadar air manual, atau perbandingan dua batch). Anda dapat mencoba salah satu pertanyaan cepat atau beralih ke mode Model AI Server jika tersedia.`,
    usedData,
    insufficientData: true,
  };
}
