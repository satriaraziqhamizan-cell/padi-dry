import { useState } from 'react';
import {
  CheckCircle2,
  Package,
  Pause,
  Play,
  Plus,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DryingBatch, TreatmentCode } from '../types/domain';
import { batchSchema, completeBatchSchema } from '../lib/validation';
import { formatDateTimeWIB, formatDuration, formatNumber } from '../lib/format';
import { BatchStatusText } from '../components/StatusLabel';
import { EmptyState } from '../components/EmptyState';

export function BatchManagementPage() {
  const { snapshot, source, user } = useApp();
  const canEdit = user?.role === 'admin' || user?.role === 'operator';

  const [showCreate, setShowCreate] = useState(false);
  const [completingBatch, setCompletingBatch] = useState<DryingBatch | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create form state
  const [deviceId, setDeviceId] = useState(snapshot.devices[0]?.id ?? 'PADI-DRY-001');
  const [perlakuan, setPerlakuan] = useState<TreatmentCode>('P3');
  const [ulangan, setUlangan] = useState('1');
  const [varietas, setVarietas] = useState('');
  const [beratAwal, setBeratAwal] = useState('5');
  const [kadarAirAwal, setKadarAirAwal] = useState('');
  const [kadarAirTarget, setKadarAirTarget] = useState('');
  const [biomassaJenis, setBiomassaJenis] = useState('Sekam padi');
  const [catatan, setCatatan] = useState('');

  // Complete modal state
  const [beratAkhir, setBeratAkhir] = useState('');
  const [kadarAirAkhir, setKadarAirAkhir] = useState('');
  const [biomassaKg, setBiomassaKg] = useState('');
  const [listrikKWh, setListrikKWh] = useState('');
  const [listrikSumber, setListrikSumber] = useState<'meter' | 'estimasi'>('estimasi');
  const [mutu, setMutu] = useState('');
  const [catatanAkhir, setCatatanAkhir] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = batchSchema.safeParse({
      deviceId,
      perlakuan,
      ulangan,
      varietas,
      beratAwal,
      kadarAirAwal,
      kadarAirTarget,
      biomassaJenis,
      catatan,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Periksa kembali input batch.');
      return;
    }
    try {
      await source.createBatch(parsed.data);
      setShowCreate(false);
      setVarietas('');
      setKadarAirAwal('');
      setKadarAirTarget('');
      setCatatan('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat batch.');
    }
  };

  const openComplete = (b: DryingBatch) => {
    setCompletingBatch(b);
    setBeratAkhir(b.beratAkhir !== null ? String(b.beratAkhir) : '');
    setKadarAirAkhir(b.kadarAirAkhir !== null ? String(b.kadarAirAkhir) : '');
    setBiomassaKg(b.biomassaKg !== null ? String(b.biomassaKg) : '0');
    setListrikKWh(b.listrikKWh !== null ? String(b.listrikKWh) : '');
    setListrikSumber(b.listrikSumber ?? 'estimasi');
    setMutu(b.mutuBerasKepalaPersen !== null ? String(b.mutuBerasKepalaPersen) : '');
    setCatatanAkhir(b.catatan);
    setError(null);
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingBatch) return;
    setError(null);
    const parsed = completeBatchSchema.safeParse({
      beratAkhir,
      kadarAirAkhir,
      biomassaKg,
      listrikKWh,
      listrikSumber: listrikKWh === '' ? null : listrikSumber,
      mutuBerasKepalaPersen: mutu,
      catatan: catatanAkhir,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Input penyelesaian batch tidak valid.');
      return;
    }
    try {
      await source.completeBatch(completingBatch.id, parsed.data);
      setCompletingBatch(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyelesaikan batch.');
    }
  };

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aksi gagal.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-[#143D2A]">Daftar Batch Pengeringan</h2>
          <p className="text-xs text-[#4B6356]">
            Setiap perangkat hanya boleh menjalankan satu batch aktif. Data simulasi dan data alat asli tidak dicampur.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setShowCreate(!showCreate);
              setError(null);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#25643B] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Buat Batch Baru</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#2F7D4A]/40 bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#143D2A]">
              Form Batch Pengeringan Baru
            </h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg p-1 text-[#4B6356] hover:bg-[#F6F8F6]"
              aria-label="Tutup form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Perangkat</label>
              <select
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm"
              >
                {snapshot.devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.id}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Perlakuan</label>
              <select
                value={perlakuan}
                onChange={(e) => setPerlakuan(e.target.value as TreatmentCode)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm"
              >
                <option value="P1">P1 — Matahari langsung</option>
                <option value="P2">P2 — Solar dryer</option>
                <option value="P3">P3 — PADI-DRY hibrida</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Ulangan</label>
              <input
                type="number"
                min={1}
                value={ulangan}
                onChange={(e) => setUlangan(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Varietas Gabah *</label>
              <input
                type="text"
                value={varietas}
                onChange={(e) => setVarietas(e.target.value)}
                placeholder="Contoh: Inpari 32"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Berat Awal (kg) *</label>
              <input
                type="number"
                step="0.01"
                value={beratAwal}
                onChange={(e) => setBeratAwal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Kadar Air Awal (%)</label>
              <input
                type="number"
                step="0.1"
                value={kadarAirAwal}
                onChange={(e) => setKadarAirAwal(e.target.value)}
                placeholder="Dari moisture meter"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Target Kadar Air (%)</label>
              <input
                type="number"
                step="0.1"
                value={kadarAirTarget}
                onChange={(e) => setKadarAirTarget(e.target.value)}
                placeholder="Kosongkan jika belum ditetapkan"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Jenis Biomassa</label>
              <input
                type="text"
                value={biomassaJenis}
                onChange={(e) => setBiomassaJenis(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="block text-xs font-medium text-[#143D2A]">Catatan Operator</label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              placeholder="Kondisi cuaca awal atau catatan prosedur..."
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-[#D9E2DC] px-4 py-2 text-sm font-medium text-[#143D2A]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#2F7D4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#25643B]"
            >
              Simpan Draf Batch
            </button>
          </div>
        </form>
      )}

      {snapshot.batches.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Belum ada batch pengeringan"
          description="Buat batch pertama untuk mulai mencatat suhu, kelembapan, dan pengukuran kadar air manual."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {snapshot.batches.map((b) => {
            const durMs =
              b.startTime !== null
                ? (b.endTime ?? (b.status === 'RUNNING' ? Date.now() : b.startTime)) - b.startTime
                : null;
            return (
              <div key={b.id} className="rounded-xl border border-[#D9E2DC] bg-white p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4B6356]">
                      <span className="font-mono font-semibold text-[#143D2A]">{b.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.perlakuan} / Ulangan {b.ulangan}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.deviceId}</span>
                      {b.dataType === 'simulasi' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#8A6100]">SIMULASI</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-[#143D2A]">
                      {b.varietas}
                    </h3>
                  </div>
                  <BatchStatusText status={b.status} />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#E9EFEA] pt-3 text-xs">
                  <div>
                    <div className="text-[#4B6356]">Berat Awal</div>
                    <div className="font-mono font-semibold tabular-nums">
                      {formatNumber(b.beratAwal, 2)} kg
                    </div>
                  </div>
                  <div>
                    <div className="text-[#4B6356]">KA Awal / Target</div>
                    <div className="font-mono font-semibold tabular-nums">
                      {b.kadarAirAwal !== null ? `${formatNumber(b.kadarAirAwal, 1)}%` : '-'} /{' '}
                      {b.kadarAirTarget !== null ? `${formatNumber(b.kadarAirTarget, 1)}%` : 'Belum ditetapkan'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#4B6356]">Durasi</div>
                    <div className="font-mono font-semibold tabular-nums">
                      {durMs !== null && durMs > 0 ? formatDuration(durMs) : '-'}
                    </div>
                  </div>
                </div>

                {b.startTime && (
                  <p className="mt-2 text-[11px] text-[#4B6356]">
                    Mulai: {formatDateTimeWIB(b.startTime)}
                  </p>
                )}

                {canEdit && (b.status === 'DRAFT' || b.status === 'RUNNING' || b.status === 'PAUSED') && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E9EFEA] pt-3">
                    {b.status === 'DRAFT' && (
                      <button
                        type="button"
                        onClick={() => runAction(() => source.startBatch(b.id))}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F7D4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#25643B]"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mulai</span>
                      </button>
                    )}
                    {b.status === 'RUNNING' && (
                      <button
                        type="button"
                        onClick={() => runAction(() => source.pauseBatch(b.id))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4D1C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6]"
                      >
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Jeda</span>
                      </button>
                    )}
                    {b.status === 'PAUSED' && (
                      <button
                        type="button"
                        onClick={() => runAction(() => source.resumeBatch(b.id))}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F7D4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#25643B]"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Lanjutkan</span>
                      </button>
                    )}
                    {(b.status === 'RUNNING' || b.status === 'PAUSED') && (
                      <button
                        type="button"
                        onClick={() => openComplete(b)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F7D4A] bg-[#E9F3EC] px-3 py-1.5 text-xs font-semibold text-[#143D2A] hover:bg-[#D8ECDE]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#2F7D4A]" aria-hidden="true" />
                        <span>Selesaikan</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        runAction(() => source.cancelBatch(b.id, 'Dibatalkan oleh operator'))
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Batalkan</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Complete Batch Modal */}
      {completingBatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Selesaikan Batch"
        >
          <form
            onSubmit={handleCompleteSubmit}
            className="w-full max-w-lg rounded-xl border border-[#D9E2DC] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D9E2DC] px-6 py-4">
              <h3 className="font-display text-base font-semibold text-[#143D2A]">
                Selesaikan Batch {completingBatch.id}
              </h3>
              <button
                type="button"
                onClick={() => setCompletingBatch(null)}
                className="rounded-lg p-1 text-[#4B6356] hover:bg-[#F6F8F6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3.5 px-6 py-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#143D2A]">Berat Akhir (kg) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={beratAkhir}
                  onChange={(e) => setBeratAkhir(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#143D2A]">Kadar Air Akhir (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={kadarAirAkhir}
                  onChange={(e) => setKadarAirAkhir(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#143D2A]">Total Biomassa (kg)</label>
                <input
                  type="number"
                  step="0.01"
                  value={biomassaKg}
                  onChange={(e) => setBiomassaKg(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#143D2A]">Listrik (kWh)</label>
                <input
                  type="number"
                  step="0.001"
                  value={listrikKWh}
                  onChange={(e) => setListrikKWh(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#143D2A]">Sumber Data Listrik</label>
                <select
                  value={listrikSumber}
                  onChange={(e) => setListrikSumber(e.target.value as 'meter' | 'estimasi')}
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm"
                >
                  <option value="meter">kWh Meter</option>
                  <option value="estimasi">Estimasi (P × t)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#143D2A]">Beras Kepala (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={mutu}
                  onChange={(e) => setMutu(e.target.value)}
                  placeholder="Opsional (uji giling)"
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#143D2A]">Catatan Hasil</label>
                <textarea
                  rows={2}
                  value={catatanAkhir}
                  onChange={(e) => setCatatanAkhir(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#D9E2DC] px-6 py-4">
              <button
                type="button"
                onClick={() => setCompletingBatch(null)}
                className="rounded-lg border border-[#D9E2DC] px-4 py-2 text-sm font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#2F7D4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#25643B]"
              >
                Simpan & Selesaikan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
