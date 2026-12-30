import type { DryingBatch, MoistureRecord } from '../types/domain';
import { formatDateTimeWIB, formatNumber } from './format';
import {
  calcDryingRate,
  calcMoistureDrop,
  calcWaterEvaporatedKg,
  getBatchDurationHours,
} from './calculations';

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportBatchesToCSV(
  batches: DryingBatch[],
  moistureMap: Record<string, MoistureRecord[]>,
  filename = 'padi-dry-riwayat-batch.csv',
): void {
  const hasSim = batches.some((b) => b.dataType === 'simulasi');
  const headers = [
    'ID Batch',
    'Jenis Data',
    'Perangkat',
    'Perlakuan',
    'Ulangan',
    'Varietas',
    'Status',
    'Waktu Mulai (WIB)',
    'Waktu Selesai (WIB)',
    'Durasi (jam)',
    'Berat Awal (kg)',
    'Berat Akhir (kg)',
    'Kadar Air Awal (%)',
    'Target Kadar Air (%)',
    'Kadar Air Akhir (%)',
    'Penurunan KA (poin %)',
    'Laju Pengeringan (poin %/jam)',
    'Air Teruapkan (kg)',
    'Biomassa (kg)',
    'Jenis Biomassa',
    'Listrik (kWh)',
    'Sumber Listrik',
    'Beras Kepala (%)',
    'Jumlah Titik Ukur KA',
    'Catatan',
  ];

  const rows = batches.map((b) => {
    const dur = getBatchDurationHours(b);
    const drop = calcMoistureDrop(b.kadarAirAwal, b.kadarAirAkhir);
    const rate = calcDryingRate(b.kadarAirAwal, b.kadarAirAkhir, dur);
    const mw = calcWaterEvaporatedKg(b.beratAwal, b.kadarAirAwal, b.kadarAirAkhir);
    const mCount = (moistureMap[b.id] ?? []).length;

    return [
      b.id,
      b.dataType === 'simulasi' ? 'SIMULASI' : 'ALAT ASLI',
      b.deviceId,
      b.perlakuan,
      b.ulangan,
      b.varietas,
      b.status,
      b.startTime ? formatDateTimeWIB(b.startTime) : '',
      b.endTime ? formatDateTimeWIB(b.endTime) : '',
      dur !== null ? dur.toFixed(2) : '',
      b.beratAwal,
      b.beratAkhir ?? '',
      b.kadarAirAwal ?? '',
      b.kadarAirTarget ?? '',
      b.kadarAirAkhir ?? '',
      drop ?? '',
      rate ?? '',
      mw ?? '',
      b.biomassaKg ?? '',
      b.biomassaJenis,
      b.listrikKWh ?? '',
      b.listrikSumber ?? '',
      b.mutuBerasKepalaPersen ?? '',
      mCount,
      b.catatan,
    ]
      .map(csvEscape)
      .join(',');
  });

  const banner = hasSim
    ? `# CATATAN: Berkas ini mengandung DATA SIMULASI untuk keperluan demonstrasi — bukan hasil pengujian lapangan.\n`
    : '';
  const content = `\uFEFF${banner}${headers.join(',')}\n${rows.join('\n')}`;
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = hasSim ? filename.replace(/\.csv$/, '-SIMULASI.csv') : filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportBatchesToPDF(
  batches: DryingBatch[],
  moistureMap: Record<string, MoistureRecord[]>,
  filename = 'padi-dry-laporan-pengeringan.pdf',
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const hasSim = batches.some((b) => b.dataType === 'simulasi');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Header
  doc.setFillColor(20, 61, 42);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text('PADI-DRY CONTROL — Laporan Riwayat Pengeringan Gabah', 14, 11);
  doc.setFontSize(9);
  doc.text(`Dicetak: ${formatDateTimeWIB(Date.now())}`, 14, 17);

  if (hasSim) {
    doc.setFillColor(254, 246, 220);
    doc.setDrawColor(242, 180, 23);
    doc.rect(14, 26, 269, 10, 'FD');
    doc.setTextColor(138, 97, 0);
    doc.setFontSize(9);
    doc.text(
      'LABEL DATA: SIMULASI — Dokumen ini memuat data simulasi untuk demonstrasi, bukan hasil pengujian alat fisik.',
      18,
      32.5,
    );
  }

  const startY = hasSim ? 41 : 28;
  const body = batches.map((b) => {
    const dur = getBatchDurationHours(b);
    const drop = calcMoistureDrop(b.kadarAirAwal, b.kadarAirAkhir);
    const rate = calcDryingRate(b.kadarAirAwal, b.kadarAirAkhir, dur);
    return [
      b.id,
      b.dataType === 'simulasi' ? 'SIMULASI' : 'ASLI',
      `${b.perlakuan} / U${b.ulangan}`,
      b.varietas,
      b.status,
      formatNumber(b.beratAwal, 1),
      b.kadarAirAwal !== null ? `${formatNumber(b.kadarAirAwal, 1)}%` : '-',
      b.kadarAirAkhir !== null ? `${formatNumber(b.kadarAirAkhir, 1)}%` : '-',
      drop !== null ? `${formatNumber(drop, 1)} pp` : '-',
      dur !== null ? `${formatNumber(dur, 2)} j` : '-',
      rate !== null ? `${formatNumber(rate, 2)} pp/j` : '-',
      b.biomassaKg !== null ? `${formatNumber(b.biomassaKg, 2)} kg` : '-',
      String((moistureMap[b.id] ?? []).length),
    ];
  });

  autoTable(doc, {
    startY,
    head: [
      [
        'Batch',
        'Jenis',
        'Perlakuan',
        'Varietas',
        'Status',
        'Berat (kg)',
        'KA Awal',
        'KA Akhir',
        'ΔM',
        'Durasi',
        'Laju (R)',
        'Biomassa',
        'Ukur KA',
      ],
    ],
    body,
    theme: 'grid',
    headStyles: { fillColor: [47, 125, 74], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: [20, 61, 42] },
    alternateRowStyles: { fillColor: [246, 248, 246] },
    margin: { left: 14, right: 14 },
  });

  doc.setTextColor(75, 99, 86);
  doc.setFontSize(7.5);
  doc.text(
    'Rumus: ΔM = Mi - Mf (basis basah); R = ΔM / t (poin persen/jam). Kadar air gabah bersumber dari input manual grain moisture meter.',
    14,
    200,
  );

  doc.save(hasSim ? filename.replace(/\.pdf$/, '-SIMULASI.pdf') : filename);
}
