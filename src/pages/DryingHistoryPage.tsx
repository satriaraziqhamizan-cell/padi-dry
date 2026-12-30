import { useMemo, useState } from 'react';
import { Download, Eye, FileSpreadsheet, FileText, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DryingBatch } from '../types/domain';
import {
  calcDryingRate,
  calcMoistureDrop,
  calcWaterEvaporatedKg,
  getBatchDurationHours,
} from '../lib/calculations';
import { exportBatchesToCSV, exportBatchesToPDF } from '../lib/exportUtils';
import { formatDateTimeWIB, formatNumber } from '../lib/format';
import { BatchStatusText } from '../components/StatusLabel';

export function DryingHistoryPage() {
  const { snapshot } = useApp();
  const [search, setSearch] = useState('');
  const [treatmentFilter, setTreatmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [detailBatch, setDetailBatch] = useState<DryingBatch | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportBatchesToPDF(filtered, snapshot.moisture);
    } finally {
      setExportingPdf(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.batches.filter((b) => {
      if (treatmentFilter !== 'ALL' && b.perlakuan !== treatmentFilter) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && b.dataType !== typeFilter) return false;
      if (q) {
        return (
          b.id.toLowerCase().includes(q) ||
          b.varietas.toLowerCase().includes(q) ||
          b.deviceId.toLowerCase().includes(q) ||
          b.catatan.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [snapshot.batches, search, treatmentFilter, statusFilter, typeFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#D9E2DC] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4B6356]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID batch, varietas, atau catatan..."
              className="w-full rounded-lg border border-[#C4D1C8] bg-white py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={treatmentFilter}
            onChange={(e) => setTreatmentFilter(e.target.value)}
            aria-label="Filter perlakuan"
            className="rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Semua Perlakuan</option>
            <option value="P1">P1 (Matahari)</option>
            <option value="P2">P2 (Solar Dryer)</option>
            <option value="P3">P3 (PADI-DRY)</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter status"
            className="rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Semua Status</option>
            <option value="RUNNING">Berjalan</option>
            <option value="COMPLETED">Selesai</option>
            <option value="DRAFT">Draf</option>
            <option value="CANCELLED">Dibatalkan</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter jenis data"
            className="rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Semua Jenis Data</option>
            <option value="real">Alat Asli</option>
            <option value="simulasi">Simulasi</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportBatchesToCSV(filtered, snapshot.moisture)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6] disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#2F7D4A]" aria-hidden="true" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            disabled={filtered.length === 0 || exportingPdf}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F7D4A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#25643B] disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>{exportingPdf ? 'Menyiapkan PDF...' : 'Ekspor PDF'}</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
        <div className="mb-2 flex items-center justify-between text-xs text-[#4B6356]">
          <span>
            Menampilkan <strong className="tabular-nums text-[#143D2A]">{filtered.length}</strong> batch
          </span>
          <span className="inline-flex items-center gap-1">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            File ekspor otomatis diberi label SIMULASI jika memuat data demo.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-[#D9E2DC] text-[#4B6356]">
              <tr>
                <th className="py-2.5 pr-3 font-semibold">Batch & Jenis</th>
                <th className="py-2.5 pr-3 font-semibold">Perlakuan</th>
                <th className="py-2.5 pr-3 font-semibold">Varietas</th>
                <th className="py-2.5 pr-3 font-semibold">Status</th>
                <th className="py-2.5 pr-3 text-right font-semibold">Berat Awal / Akhir</th>
                <th className="py-2.5 pr-3 text-right font-semibold">KA Awal / Akhir</th>
                <th className="py-2.5 pr-3 text-right font-semibold">Durasi</th>
                <th className="py-2.5 pr-3 text-right font-semibold">Laju (R)</th>
                <th className="py-2.5 text-right font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9EFEA]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#4B6356]">
                    Tidak ada batch yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const dur = getBatchDurationHours(b);
                  const rate = calcDryingRate(b.kadarAirAwal, b.kadarAirAkhir, dur);
                  return (
                    <tr key={b.id} className="hover:bg-[#F6F8F6]/70">
                      <td className="py-3 pr-3">
                        <div className="font-mono font-semibold text-[#143D2A]">{b.id}</div>
                        <div className={`text-[11px] ${b.dataType === 'simulasi' ? 'text-[#8A6100] font-medium' : 'text-[#2F7D4A]'}`}>
                          {b.dataType === 'simulasi' ? 'SIMULASI' : 'ALAT ASLI'}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-medium">
                        {b.perlakuan} / U{b.ulangan}
                      </td>
                      <td className="py-3 pr-3">{b.varietas}</td>
                      <td className="py-3 pr-3">
                        <BatchStatusText status={b.status} />
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                        {formatNumber(b.beratAwal, 2)} / {b.beratAkhir !== null ? formatNumber(b.beratAkhir, 2) : '-'} kg
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                        {b.kadarAirAwal !== null ? `${formatNumber(b.kadarAirAwal, 1)}%` : '-'} /{' '}
                        {b.kadarAirAkhir !== null ? `${formatNumber(b.kadarAirAkhir, 1)}%` : '-'}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                        {dur !== null ? `${formatNumber(dur, 2)} j` : '-'}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                        {rate !== null ? `${formatNumber(rate, 2)} pp/j` : '-'}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailBatch(b)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#C4D1C8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#143D2A] hover:bg-[#E9F3EC]"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lihat</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Batch Detail Modal */}
      {detailBatch && (
        <BatchDetailModal
          batch={detailBatch}
          moistureCount={(snapshot.moisture[detailBatch.id] ?? []).length}
          onClose={() => setDetailBatch(null)}
        />
      )}
    </div>
  );
}

function BatchDetailModal({
  batch,
  moistureCount,
  onClose,
}: {
  batch: DryingBatch;
  moistureCount: number;
  onClose: () => void;
}) {
  const dur = getBatchDurationHours(batch);
  const drop = calcMoistureDrop(batch.kadarAirAwal, batch.kadarAirAkhir);
  const rate = calcDryingRate(batch.kadarAirAwal, batch.kadarAirAkhir, dur);
  const mw = calcWaterEvaporatedKg(batch.beratAwal, batch.kadarAirAwal, batch.kadarAirAkhir);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl rounded-xl border border-[#D9E2DC] bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-[#D9E2DC] px-6 py-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#4B6356]">
              <span className="font-mono font-semibold text-[#143D2A]">{batch.id}</span>
              <span>·</span>
              <span className={batch.dataType === 'simulasi' ? 'font-semibold text-[#8A6100]' : 'text-[#2F7D4A]'}>
                {batch.dataType === 'simulasi' ? 'SIMULASI' : 'ALAT ASLI'}
              </span>
            </div>
            <h3 className="mt-1 font-display text-lg font-bold text-[#143D2A]">
              {batch.varietas} ({batch.perlakuan} / Ulangan {batch.ulangan})
            </h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#4B6356] hover:bg-[#F6F8F6]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 px-6 py-5 text-xs sm:grid-cols-3">
          <DetailItem label="Status" value={batch.status} />
          <DetailItem label="Perangkat" value={batch.deviceId} />
          <DetailItem label="Durasi" value={dur !== null ? `${formatNumber(dur, 2)} jam` : '-'} />
          <DetailItem label="Berat Awal" value={`${formatNumber(batch.beratAwal, 2)} kg`} />
          <DetailItem label="Berat Akhir" value={batch.beratAkhir !== null ? `${formatNumber(batch.beratAkhir, 2)} kg` : '-'} />
          <DetailItem label="Air Teruapkan (mw)" value={mw !== null ? `${formatNumber(mw, 3)} kg` : '-'} />
          <DetailItem label="KA Awal / Akhir" value={`${batch.kadarAirAwal ?? '-'}% / ${batch.kadarAirAkhir ?? '-'}%`} />
          <DetailItem label="Penurunan (ΔM)" value={drop !== null ? `${formatNumber(drop, 1)} pp` : '-'} />
          <DetailItem label="Laju (R)" value={rate !== null ? `${formatNumber(rate, 2)} pp/jam` : '-'} />
          <DetailItem label="Biomassa" value={batch.biomassaKg !== null ? `${formatNumber(batch.biomassaKg, 2)} kg (${batch.biomassaJenis})` : '-'} />
          <DetailItem label="Listrik" value={batch.listrikKWh !== null ? `${formatNumber(batch.listrikKWh, 3)} kWh (${batch.listrikSumber ?? '-'})` : '-'} />
          <DetailItem label="Catatan KA Manual" value={`${moistureCount} titik ukur`} />
          <div className="col-span-2 sm:col-span-3">
            <div className="text-[#4B6356]">Waktu</div>
            <div className="mt-0.5 font-mono text-[#143D2A]">
              Mulai: {formatDateTimeWIB(batch.startTime)} · Selesai: {formatDateTimeWIB(batch.endTime)}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-3">
            <div className="text-[#4B6356]">Catatan Operator</div>
            <div className="mt-0.5 text-[#143D2A]">{batch.catatan || 'Tidak ada catatan.'}</div>
          </div>
        </div>
        <div className="flex justify-end border-t border-[#D9E2DC] px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#2F7D4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#25643B]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[#4B6356]">{label}</div>
      <div className="mt-0.5 font-mono font-semibold text-[#143D2A]">{value}</div>
    </div>
  );
}
