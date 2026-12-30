import { useMemo, useState } from 'react';
import { Droplets, Plus, Trash2 } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { calcStats } from '../lib/calculations';
import {
  formatDateTimeWIB,
  formatNumber,
  formatShortTimeWIB,
  toDateTimeLocalValue,
} from '../lib/format';
import { moistureRecordSchema } from '../lib/validation';

export function MoistureTrackingPage() {
  const { snapshot, source, user } = useApp();
  const canEdit = user?.role === 'admin' || user?.role === 'operator';

  const defaultBatchId =
    snapshot.batches.find((b) => b.status === 'RUNNING')?.id ?? snapshot.batches[0]?.id ?? '';
  const [selectedBatchId, setSelectedBatchId] = useState(defaultBatchId);

  const [nilaiPersen, setNilaiPersen] = useState('');
  const [waktuUkur, setWaktuUkur] = useState(() => toDateTimeLocalValue(Date.now()));
  const [titikSampel, setTitikSampel] = useState('Baki - Tengah');
  const [alatUkur, setAlatUkur] = useState('');
  const [operator, setOperator] = useState(user?.nama ?? '');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const batch = snapshot.batches.find((b) => b.id === selectedBatchId) ?? null;
  const records = batch ? (snapshot.moisture[batch.id] ?? []) : [];

  const latestClusterStats = useMemo(() => {
    if (records.length === 0) return { count: 0, mean: null, stdDev: null, min: null, max: null };
    const latestTs = Math.max(...records.map((r) => r.waktuUkur));
    const cluster = records.filter((r) => latestTs - r.waktuUkur <= 15 * 60_000);
    return calcStats(cluster.map((r) => r.nilaiPersen));
  }, [records]);

  const scatterData = records.map((r) => ({
    x: r.waktuUkur,
    y: r.nilaiPersen,
    label: r.titikSampel,
    alat: r.alatUkur,
    waktuStr: formatDateTimeWIB(r.waktuUkur),
  }));

  const massLogs = batch
    ? (snapshot.sensorLogs[batch.id] ?? []).filter((l) => l.sampleMassKg !== null)
    : [];
  const massData = massLogs.map((l) => ({
    waktu: formatShortTimeWIB(l.timestamp).slice(0, 5),
    massa: l.sampleMassKg,
  }));

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const ts = new Date(waktuUkur).getTime();
    const parsed = moistureRecordSchema.safeParse({
      batchId: selectedBatchId,
      nilaiPersen,
      waktuUkur: ts,
      titikSampel,
      alatUkur,
      operator,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Input tidak valid.');
      return;
    }
    try {
      await source.addMoistureRecord(parsed.data);
      setNilaiPersen('');
      setNotice('Pengukuran manual grain moisture meter berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengukuran.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#F2B417]/70 bg-[#FEF6DC] px-4 py-3 text-xs text-[#6E4D00]">
        <strong>Penting:</strong> Kadar air gabah <strong>bukan data real-time</strong>. Seluruh
        nilai pada halaman ini berasal dari input manual <em>grain moisture meter</em> terkalibrasi,
        bukan dihitung dari kelembapan udara (RH) atau load cell.
      </div>

      {/* Batch selector + summary */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#D9E2DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-[#143D2A]">
            Pemantauan Kadar Air Gabah (Manual)
          </h2>
          <p className="text-xs text-[#4B6356]">
            {batch
              ? `${batch.id} · ${batch.varietas} · Target: ${batch.kadarAirTarget !== null ? `${formatNumber(batch.kadarAirTarget, 1)}%` : 'Belum ditetapkan'}`
              : 'Pilih batch'}
          </p>
        </div>
        <select
          value={selectedBatchId}
          onChange={(e) => setSelectedBatchId(e.target.value)}
          className="rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm font-medium text-[#143D2A]"
        >
          {snapshot.batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.id} — {b.varietas} ({b.status})
            </option>
          ))}
        </select>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="text-xs text-[#4B6356]">Rata-rata Sesi Terakhir</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#143D2A]">
            {latestClusterStats.mean !== null ? `${formatNumber(latestClusterStats.mean, 1)}%` : '-'}
          </div>
          <div className="text-[11px] text-[#4B6356]">n = {latestClusterStats.count} titik sampel</div>
        </div>
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="text-xs text-[#4B6356]">Sebaran Min–Maks</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#143D2A]">
            {latestClusterStats.min !== null && latestClusterStats.max !== null
              ? `${formatNumber(latestClusterStats.min, 1)}–${formatNumber(latestClusterStats.max, 1)}%`
              : '-'}
          </div>
          <div className="text-[11px] text-[#4B6356]">Sesi ukur terbaru</div>
        </div>
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="text-xs text-[#4B6356]">Simpangan Baku (SD)</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#143D2A]">
            {latestClusterStats.stdDev !== null ? `±${formatNumber(latestClusterStats.stdDev, 2)}` : '-'}
          </div>
          <div className="text-[11px] text-[#4B6356]">Keseragaman (min. 2 titik)</div>
        </div>
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="text-xs text-[#4B6356]">Total Pengukuran</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#143D2A]">
            {records.length}
          </div>
          <div className="text-[11px] text-[#4B6356]">
            {batch?.dataType === 'simulasi' ? 'Label: SIMULASI' : 'Input manual'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Manual Entry Form */}
        <form onSubmit={handleAdd} className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <div className="mb-3 flex items-center gap-2">
            <Droplets className="h-4 w-4 text-[#2F7D4A]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[#143D2A]">
              Catat Pengukuran Manual
            </h3>
          </div>
          {error && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-3 rounded-lg border border-[#2F7D4A]/30 bg-[#E9F3EC] px-3 py-2 text-xs text-[#143D2A]">
              {notice}
            </div>
          )}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Kadar Air (%) *</label>
              <input
                type="number"
                step="0.1"
                required
                value={nilaiPersen}
                onChange={(e) => setNilaiPersen(e.target.value)}
                placeholder="Mis. 18.4"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Waktu Pengukuran *</label>
              <input
                type="datetime-local"
                required
                value={waktuUkur}
                onChange={(e) => setWaktuUkur(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Titik Sampel *</label>
              <input
                type="text"
                required
                value={titikSampel}
                onChange={(e) => setTitikSampel(e.target.value)}
                placeholder="Baki - Depan / Tengah / Belakang"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">
                Nama/Model Alat Ukur *
              </label>
              <input
                type="text"
                required
                value={alatUkur}
                onChange={(e) => setAlatUkur(e.target.value)}
                placeholder="Mis. Grain Moisture Meter Terkalibrasi"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Operator *</label>
              <input
                type="text"
                required
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={!canEdit || !batch}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#25643B] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Simpan Pengukuran</span>
            </button>
          </div>
        </form>

        {/* Discrete Scatter Chart (NO continuous line claiming real-time) */}
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
            <h3 className="font-display text-sm font-semibold text-[#143D2A]">
              Titik Pengukuran Kadar Air Gabah terhadap Waktu
            </h3>
            <p className="mb-3 text-xs text-[#4B6356]">
              Ditampilkan sebagai titik diskrit hasil ukur manual (bukan garis kontinu real-time).
            </p>
            {scatterData.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE7" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      domain={['auto', 'auto']}
                      tickFormatter={(v) => formatShortTimeWIB(Number(v)).slice(0, 5)}
                      tick={{ fontSize: 11, fill: '#4B6356' }}
                      name="Waktu"
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      unit="%"
                      domain={['auto', 'auto']}
                      tick={{ fontSize: 11, fill: '#4B6356' }}
                      name="Kadar Air"
                    />
                    <ZAxis range={[70, 70]} />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      content={({ payload }) => {
                        const d = payload?.[0]?.payload;
                        if (!d) return null;
                        return (
                          <div className="rounded-lg border border-[#D9E2DC] bg-white p-2.5 text-xs shadow-sm">
                            <div className="font-semibold text-[#143D2A]">
                              {formatNumber(d.y, 1)}% · {d.label}
                            </div>
                            <div className="text-[#4B6356]">{d.waktuStr}</div>
                            <div className="text-[11px] text-[#4B6356]">Alat: {d.alat}</div>
                          </div>
                        );
                      }}
                    />
                    {batch?.kadarAirTarget !== null && batch?.kadarAirTarget !== undefined && (
                      <ReferenceLine
                        y={batch.kadarAirTarget}
                        stroke="#2F7D4A"
                        strokeDasharray="4 4"
                        label={{
                          value: `Target ${batch.kadarAirTarget}%`,
                          fontSize: 11,
                          fill: '#2F7D4A',
                        }}
                      />
                    )}
                    <Scatter name="Kadar Air Manual" data={scatterData} fill="#C2410C" />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-[#D9E2DC] text-xs text-[#4B6356]">
                Belum ada titik pengukuran manual pada batch ini.
              </div>
            )}
          </div>

          {massData.length > 0 && (
            <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
              <h3 className="font-display text-sm font-semibold text-[#143D2A]">
                Perubahan Massa Sampel (Load Cell)
              </h3>
              <p className="mb-3 text-xs text-[#4B6356]">
                Hanya menunjukkan perubahan massa selama pengeringan; tidak otomatis mengonversi ke kadar air.
              </p>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={massData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE7" />
                    <XAxis dataKey="waktu" tick={{ fontSize: 11, fill: '#4B6356' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#4B6356' }} domain={['auto', 'auto']} unit=" kg" />
                    <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#D9E2DC', fontSize: 12 }} />
                    <Line type="monotone" dataKey="massa" name="Massa (kg)" stroke="#2F7D4A" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Records Table */}
      <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
        <h3 className="mb-3 font-display text-sm font-semibold text-[#143D2A]">
          Daftar Catatan Pengukuran
        </h3>
        {records.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#4B6356]">Belum ada catatan.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-[#D9E2DC] text-[#4B6356]">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Waktu (WIB)</th>
                  <th className="py-2 pr-4 font-semibold">Titik Sampel</th>
                  <th className="py-2 pr-4 font-semibold">Kadar Air</th>
                  <th className="py-2 pr-4 font-semibold">Alat Ukur</th>
                  <th className="py-2 pr-4 font-semibold">Operator</th>
                  {canEdit && <th className="py-2 text-right font-semibold">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EFEA]">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{formatDateTimeWIB(r.waktuUkur)}</td>
                    <td className="py-2.5 pr-4">{r.titikSampel}</td>
                    <td className="py-2.5 pr-4 font-mono font-semibold tabular-nums">
                      {formatNumber(r.nilaiPersen, 1)}%
                    </td>
                    <td className="py-2.5 pr-4 text-[#4B6356]">{r.alatUkur}</td>
                    <td className="py-2.5 pr-4 text-[#4B6356]">{r.operator}</td>
                    {canEdit && (
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => source.deleteMoistureRecord(r.batchId, r.id)}
                          className="rounded p-1 text-[#4B6356] hover:bg-red-50 hover:text-[#B91C1C]"
                          aria-label="Hapus pengukuran"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
