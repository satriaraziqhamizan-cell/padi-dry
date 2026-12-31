import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleCheck, CircleHelp, Flame, RotateCcw, Scale, TriangleAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatNumber } from '../lib/format';
import { LATENT_HEAT_WATER_MJ_KG } from '../lib/calculations';
import {
  adviseAddedHeat,
  calcHuskBalance,
  calcHuskNeedKg,
  getBatchHuskBalance,
  getHuskAssumptions,
  DEFAULT_HUSK_RATIO_SOURCE,
  type HeatAdviceCode,
  type HuskAssumptions,
  type HuskBalance,
} from '../lib/huskBalance';
import type { BatchStatus } from '../types/domain';

const MANUAL_ID = '__manual__';
/** Jumlah pembacaan suhu terakhir yang dirata-ratakan supaya saran tidak berganti-ganti karena satu bacaan. */
const SMOOTHING_READINGS = 5;
const EFISIENSI_TABEL = [10, 12, 16, 20, 25];
const SURYA_TABEL = [0, 25, 50];

const STATUS_LABEL: Record<BatchStatus, string> = {
  DRAFT: 'Draf',
  RUNNING: 'Berjalan',
  PAUSED: 'Dijeda',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

const ADVICE_STYLE: Record<HeatAdviceCode, string> = {
  SARANKAN_PANAS: 'border-[#C2410C]/40 bg-orange-50 text-[#9A3412]',
  LANJUT: 'border-[#C2410C]/40 bg-orange-50 text-[#9A3412]',
  HENTIKAN: 'border-red-200 bg-red-50 text-[#B91C1C]',
  TAHAN: 'border-red-200 bg-red-50 text-[#B91C1C]',
  SEKAM_KURANG: 'border-red-200 bg-red-50 text-[#B91C1C]',
  SURYA_CUKUP: 'border-[#2F7D4A]/30 bg-[#E9F3EC] text-[#143D2A]',
  SELESAI: 'border-[#2F7D4A]/30 bg-[#E9F3EC] text-[#143D2A]',
  DATA_KURANG: 'border-[#D9E2DC] bg-[#F6F8F6] text-[#4B6356]',
};

const toNumber = (v: string): number | null => {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Dua desimal di bawah 10 kg, satu desimal di atasnya. */
const kg = (v: number | null) =>
  v === null ? 'Tidak cukup data' : `${formatNumber(v, Math.abs(v) < 10 ? 2 : 1)} kg`;
const mj = (v: number | null) => (v === null ? 'Tidak cukup data' : `${formatNumber(v, v < 10 ? 2 : 1)} MJ`);

function BalanceBar({ neraca, butuhKg }: { neraca: HuskBalance; butuhKg: number | null }) {
  const { jatahKg, terpakaiKg } = neraca;
  if (jatahKg === null) return null;
  const butuh = butuhKg ?? 0;
  const max = Math.max(jatahKg, terpakaiKg + butuh) * 1.06;
  const pct = (v: number) => `${(v / max) * 100}%`;
  return (
    <div className="mt-4">
      <div
        className="relative h-8 overflow-hidden rounded-lg bg-[#E9EFEA]"
        role="img"
        aria-label={`Jatah ${kg(jatahKg)}, terpakai ${kg(terpakaiKg)}, masih dibutuhkan ${kg(butuhKg)}`}
      >
        <div className="absolute inset-y-0 left-0 bg-[#C2410C]" style={{ width: pct(terpakaiKg) }} />
        <div
          className="absolute inset-y-0 bg-[#F2B417]"
          style={{ left: pct(terpakaiKg), width: pct(butuh) }}
        />
        <div className="absolute inset-y-0 w-0.5 bg-[#143D2A]" style={{ left: pct(jatahKg) }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#4B6356]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#C2410C]" /> Terpakai {kg(terpakaiKg)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#F2B417]" /> Masih dibutuhkan {kg(butuhKg)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-[#143D2A]" /> Batas jatah {kg(jatahKg)}
        </span>
      </div>
    </div>
  );
}

export function HuskBalancePage() {
  const { snapshot, selectedDeviceId } = useApp();
  const batches = snapshot.batches.filter((b) => b.status !== 'CANCELLED');
  const bawaan =
    batches.find((b) => b.deviceId === selectedDeviceId && b.status === 'RUNNING') ??
    batches.find((b) => b.status === 'RUNNING') ??
    batches[0] ??
    null;

  const [pilihan, setPilihan] = useState<string | null>(null);
  const batchId = pilihan ?? bawaan?.id ?? MANUAL_ID;
  const batch = batches.find((b) => b.id === batchId) ?? null;

  // Contoh hitung sendiri: 1 ton gabah kering panen, 25% menjadi 14%.
  const [manualBerat, setManualBerat] = useState('1000');
  const [manualAwal, setManualAwal] = useState('25');
  const [manualTarget, setManualTarget] = useState('14');

  const asumsiPengaturan = getHuskAssumptions(snapshot.settings);
  const [ubahan, setUbahan] = useState<Partial<HuskAssumptions>>({});
  const asumsi: HuskAssumptions = { ...asumsiPengaturan, ...ubahan };
  const adaUbahan = Object.keys(ubahan).length > 0;

  const neraca = useMemo(() => {
    if (batch) return getBatchHuskBalance(batch, snapshot.moisture[batch.id] ?? [], asumsi);
    return calcHuskBalance({
      beratAwalKg: toNumber(manualBerat),
      kadarAwal: toNumber(manualAwal),
      kadarTarget: toNumber(manualTarget),
      kadarSekarang: toNumber(manualAwal),
      terpakaiKg: 0,
      asumsi,
    });
    // asumsi dibentuk ulang tiap render; nilainya yang diperiksa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    batch,
    snapshot.moisture,
    manualBerat,
    manualAwal,
    manualTarget,
    asumsi.rasioSekamPersen,
    asumsi.nilaiKalorMJPerKg,
    asumsi.efisiensiPersen,
    asumsi.bagianSuryaPersen,
  ]);

  const selesai = batch?.status === 'COMPLETED';
  const berjalan = batch?.status === 'RUNNING' || batch?.status === 'PAUSED';
  const butuhKg = selesai ? 0 : berjalan ? neraca.kebutuhanTersisaKg : neraca.kebutuhanTotalKg;

  // Saran panas tambahan hanya untuk batch yang sedang berjalan
  const device = batch ? snapshot.devices.find((d) => d.id === batch.deviceId) : undefined;
  const advice = (() => {
    if (!batch || batch.status !== 'RUNNING' || !device) return null;
    const terakhir = (snapshot.sensorLogs[batch.id] ?? [])
      .slice(-SMOOTHING_READINGS)
      .map((l) => l.tempInlet)
      .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
    const suhu =
      device.sensors.tempInlet === null || device.sensors.tempInlet === undefined
        ? null
        : terakhir.length > 0
          ? terakhir.reduce((a, v) => a + v, 0) / terakhir.length
          : device.sensors.tempInlet;
    return adviseAddedHeat({
      neraca,
      suhuMasukC: suhu,
      suhuMinC: device.config?.tempMin ?? null,
      perangkatOnline: device.status.online,
      modeSafety: device.status.mode === 'SAFETY',
      pemanasAktif: device.actuators.biomassHeater,
    });
  })();

  const verdict = (() => {
    if (neraca.jatahKg === null || butuhKg === null || (selesai && (batch?.biomassaKg ?? null) === null)) {
      return {
        jenis: 'kosong' as const,
        judul: 'Tidak cukup data',
        isi:
          neraca.missing.length > 0
            ? `Lengkapi: ${neraca.missing.join(', ')}.`
            : 'Berat sekam batch ini belum dicatat.',
      };
    }
    if (selesai) {
      const lebih = neraca.terpakaiKg > neraca.jatahKg;
      return {
        jenis: lebih ? ('kurang' as const) : ('cukup' as const),
        judul: lebih ? 'Pemakaian melewati jatah sekam' : 'Batch selesai dalam jatah sekamnya',
        isi: `Terpakai ${kg(neraca.terpakaiKg)} dari jatah ${kg(neraca.jatahKg)}.`,
      };
    }
    const sisa = Math.max(0, neraca.sisaJatahKg ?? 0);
    return neraca.cukup
      ? {
          jenis: 'cukup' as const,
          judul: 'Sekam sendiri cukup',
          isi: `${berjalan ? 'Untuk menyelesaikan batch dibutuhkan' : 'Dibutuhkan'} ${kg(butuhKg)}, tersedia ${kg(sisa)}.`,
        }
      : {
          jenis: 'kurang' as const,
          judul: 'Sekam sendiri tidak cukup',
          isi: `Dibutuhkan ${kg(butuhKg)}, tersedia ${kg(sisa)}. Kurang ${kg(butuhKg - sisa)}.`,
        };
  })();

  const VerdictIcon =
    verdict.jenis === 'cukup' ? CircleCheck : verdict.jenis === 'kurang' ? TriangleAlert : CircleHelp;
  const verdictColor =
    verdict.jenis === 'cukup' ? 'text-[#2F7D4A]' : verdict.jenis === 'kurang' ? 'text-[#B91C1C]' : 'text-[#4B6356]';

  const simulasi = batch ? batch.dataType === 'simulasi' : false;
  const inputClass =
    'mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm tabular-nums text-[#143D2A]';

  const langkah: Array<{ nama: string; rumus: string; nilai: string }> = [
    { nama: 'Gabah kering pada target', rumus: 'berat awal × (100 − Mi) ÷ (100 − Mf)', nilai: kg(neraca.beratKeringKg) },
    {
      nama: 'Jatah sekam',
      rumus: `${formatNumber(asumsi.rasioSekamPersen, 0)}% × gabah kering`,
      nilai: kg(neraca.jatahKg),
    },
    { nama: 'Air yang harus diuapkan', rumus: 'berat awal × (Mi − Mf) ÷ (100 − Mf)', nilai: kg(neraca.airTotalKg) },
    ...(berjalan
      ? [{ nama: 'Air yang masih tersisa', rumus: 'dari kadar air terukur terakhir', nilai: kg(neraca.airTersisaKg) }]
      : []),
    {
      nama: 'Panas penguapan',
      rumus: `air × ${formatNumber(LATENT_HEAT_WATER_MJ_KG, 3)} MJ/kg`,
      nilai: mj(neraca.panasTotalMJ),
    },
    {
      nama: 'Kebutuhan sekam satu batch',
      rumus: 'panas × (1 − surya) ÷ (nilai kalor × efisiensi)',
      nilai: kg(neraca.kebutuhanTotalKg),
    },
    {
      nama: 'Ambang efisiensi',
      rumus: 'panas × (1 − surya) ÷ (jatah × nilai kalor)',
      nilai:
        neraca.ambangEfisiensiPersen === null
          ? 'Tidak cukup data'
          : `${formatNumber(neraca.ambangEfisiensiPersen, 1)}%`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Pilih batch */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#D9E2DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-[#143D2A]">
            Cukupkah sekam gabah ini untuk mengeringkannya sendiri?
          </h2>
          <p className="mt-0.5 text-xs text-[#4B6356]">
            Jatah adalah sekam yang akan dihasilkan batch itu sendiri saat digiling.
          </p>
        </div>
        <select
          value={batchId}
          onChange={(e) => setPilihan(e.target.value)}
          aria-label="Pilih batch"
          className="rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm font-medium text-[#143D2A]"
        >
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.id} · {STATUS_LABEL[b.status]}
            </option>
          ))}
          <option value={MANUAL_ID}>Hitung sendiri (mis. 1 ton)</option>
        </select>
      </div>

      {!batch && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#D9E2DC] bg-white p-5 sm:grid-cols-3">
          <label className="text-xs font-medium text-[#143D2A]">
            Berat awal gabah (kg)
            <input type="number" min={0} value={manualBerat} onChange={(e) => setManualBerat(e.target.value)} className={inputClass} />
          </label>
          <label className="text-xs font-medium text-[#143D2A]">
            Kadar air awal, Mi (%)
            <input type="number" min={1} max={60} step="0.1" value={manualAwal} onChange={(e) => setManualAwal(e.target.value)} className={inputClass} />
          </label>
          <label className="text-xs font-medium text-[#143D2A]">
            Kadar air target, Mf (%)
            <input type="number" min={1} max={50} step="0.1" value={manualTarget} onChange={(e) => setManualTarget(e.target.value)} className={inputClass} />
          </label>
        </div>
      )}

      {/* Kesimpulan dan saran */}
      <div className={`grid grid-cols-1 gap-5 ${advice ? 'lg:grid-cols-2' : ''}`}>
        <section className="rounded-xl border border-[#D9E2DC] bg-white p-5" aria-live="polite">
          <div className="flex items-start gap-3">
            <VerdictIcon className={`mt-0.5 h-6 w-6 shrink-0 ${verdictColor}`} aria-hidden="true" />
            <div>
              <h3 className={`font-display text-lg font-bold ${verdictColor}`}>{verdict.judul}</h3>
              <p className="mt-0.5 text-sm text-[#143D2A]">{verdict.isi}</p>
            </div>
          </div>
          <BalanceBar neraca={neraca} butuhKg={butuhKg} />
          {simulasi && (
            <p className="mt-3 text-xs font-semibold text-[#8A6100]">
              SIMULASI. Berat dan kadar air batch ini bukan hasil uji alat.
            </p>
          )}
        </section>

        {advice && (
          <section
            className={`rounded-xl border p-5 ${ADVICE_STYLE[advice.kode]}`}
            aria-live="polite"
            data-advice={advice.kode}
          >
            <div className="flex items-start gap-3">
              <Flame className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold">Saran panas tambahan</div>
                <h3 className="mt-0.5 font-display text-lg font-bold">{advice.judul}</h3>
                <p className="mt-1 text-sm">{advice.alasan}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-current/15 pt-3">
              <p className="text-xs">Aplikasi hanya menyarankan. Operator yang menyetujui.</p>
              <Link
                to="/energy"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4D1C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6]"
              >
                Buka Energi & Biomassa
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>
        )}
      </div>

      {/* Rincian hitungan dan asumsi */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <section className="rounded-xl border border-[#D9E2DC] bg-white p-5 lg:col-span-3">
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[#143D2A]">
            <Scale className="h-4 w-4 text-[#2F7D4A]" aria-hidden="true" />
            Rincian Hitungan
          </h3>
          <dl className="mt-3 divide-y divide-[#E9EFEA]">
            {langkah.map((l) => (
              <div key={l.nama} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="min-w-0">
                  <div className="text-sm font-medium text-[#143D2A]">{l.nama}</div>
                  <div className="text-xs text-[#4B6356]">{l.rumus}</div>
                </dt>
                <dd className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#143D2A]">{l.nilai}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-[#4B6356]">
            Mi adalah kadar air awal dan Mf kadar air target, keduanya basis basah. Bila efisiensi alat di atas
            ambang, sekam batch itu cukup.
          </p>
        </section>

        <section className="rounded-xl border border-[#D9E2DC] bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#143D2A]">Asumsi</h3>
            {adaUbahan && (
              <button
                type="button"
                onClick={() => setUbahan({})}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[#2F7D4A] hover:bg-[#E9F3EC]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Kembalikan
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-[#4B6356]">
            Geser untuk mencoba. Nilai tetapnya diatur admin di Pengaturan.
          </p>
          <div className="mt-4 space-y-5">
            <div>
              <label htmlFor="ns-efisiensi" className="flex justify-between text-xs font-medium text-[#143D2A]">
                <span>Efisiensi panas sekam</span>
                <span className="font-mono font-semibold tabular-nums">
                  {asumsi.efisiensiPersen === null ? 'Belum diisi' : `${formatNumber(asumsi.efisiensiPersen, 1)}%`}
                </span>
              </label>
              <input
                id="ns-efisiensi"
                type="range"
                min={5}
                max={40}
                step={0.5}
                value={asumsi.efisiensiPersen ?? 5}
                onChange={(e) => setUbahan((u) => ({ ...u, efisiensiPersen: Number(e.target.value) }))}
                className="mt-1.5 w-full accent-[#2F7D4A]"
              />
              <p className="text-xs text-[#4B6356]">
                {snapshot.settings.neraca?.sumberEfisiensi || 'Sumber belum diisi. Pakai hasil uji alat.'}
              </p>
            </div>
            <div>
              <label htmlFor="ns-surya" className="flex justify-between text-xs font-medium text-[#143D2A]">
                <span>Bagian panas dari surya</span>
                <span className="font-mono font-semibold tabular-nums">{formatNumber(asumsi.bagianSuryaPersen, 0)}%</span>
              </label>
              <input
                id="ns-surya"
                type="range"
                min={0}
                max={90}
                step={5}
                value={asumsi.bagianSuryaPersen}
                onChange={(e) => setUbahan((u) => ({ ...u, bagianSuryaPersen: Number(e.target.value) }))}
                className="mt-1.5 w-full accent-[#2F7D4A]"
              />
              <p className="text-xs text-[#4B6356]">0% berarti mendung penuh, seluruh panas dari sekam.</p>
            </div>
            <dl className="space-y-2.5 border-t border-[#E9EFEA] pt-4 text-xs">
              <div>
                <div className="flex justify-between gap-3">
                  <dt className="font-medium text-[#143D2A]">Nilai kalor sekam</dt>
                  <dd className="font-mono font-semibold tabular-nums">
                    {asumsi.nilaiKalorMJPerKg === null
                      ? 'Belum diisi'
                      : `${formatNumber(asumsi.nilaiKalorMJPerKg, 2)} MJ/kg`}
                  </dd>
                </div>
                <p className="text-[#4B6356]">{snapshot.settings.harga.sumberKalor || 'Sumber belum diisi di Pengaturan'}</p>
              </div>
              <div>
                <div className="flex justify-between gap-3">
                  <dt className="font-medium text-[#143D2A]">Rasio sekam terhadap gabah</dt>
                  <dd className="font-mono font-semibold tabular-nums">{formatNumber(asumsi.rasioSekamPersen, 0)}%</dd>
                </div>
                <p className="text-[#4B6356]">{snapshot.settings.neraca?.sumberRasio || DEFAULT_HUSK_RATIO_SOURCE}</p>
              </div>
            </dl>
          </div>
        </section>
      </div>

      {/* Uji asumsi */}
      {neraca.jatahKg !== null && asumsi.nilaiKalorMJPerKg !== null && (
        <section className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-[#143D2A]">Bila Asumsinya Berubah</h3>
          <p className="mt-1 text-xs text-[#4B6356]">
            Kebutuhan sekam satu batch penuh, dibandingkan dengan jatah {kg(neraca.jatahKg)}.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-b border-[#D9E2DC] text-[#4B6356]">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Panas dari surya</th>
                  {EFISIENSI_TABEL.map((e) => (
                    <th key={e} className="py-2 pr-4 font-semibold">
                      Efisiensi {e}%
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EFEA]">
                {SURYA_TABEL.map((s) => (
                  <tr key={s}>
                    <th scope="row" className="py-2.5 pr-4 font-medium">
                      {s}%
                    </th>
                    {EFISIENSI_TABEL.map((e) => {
                      const v = calcHuskNeedKg({
                        panasMJ: neraca.panasTotalMJ,
                        nilaiKalorMJPerKg: asumsi.nilaiKalorMJPerKg,
                        efisiensiPersen: e,
                        bagianSuryaPersen: s,
                      });
                      const ok = v !== null && neraca.jatahKg !== null && v <= neraca.jatahKg;
                      return (
                        <td key={e} className="py-2.5 pr-4">
                          <span className="font-mono font-semibold tabular-nums">{kg(v)}</span>
                          <span className={`block text-[11px] ${ok ? 'text-[#2F7D4A]' : 'text-[#B91C1C]'}`}>
                            {ok ? 'cukup' : 'tidak cukup'}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Semua batch */}
      <section className="rounded-xl border border-[#D9E2DC] bg-white p-5">
        <h3 className="font-display text-sm font-semibold text-[#143D2A]">Jatah dan Pemakaian Tiap Batch</h3>
        {batches.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#4B6356]">Belum ada batch.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="border-b border-[#D9E2DC] text-[#4B6356]">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Batch</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2 pr-4 font-semibold">Gabah awal</th>
                  <th className="py-2 pr-4 font-semibold">Jatah sekam</th>
                  <th className="py-2 pr-4 font-semibold">Terpakai</th>
                  <th className="py-2 pr-4 font-semibold">Sisa jatah</th>
                  <th className="py-2 font-semibold">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EFEA]">
                {batches.map((b) => {
                  const n = getBatchHuskBalance(b, snapshot.moisture[b.id] ?? [], asumsi);
                  const lebih = n.sisaJatahKg !== null && n.sisaJatahKg < 0;
                  return (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-4 font-mono font-semibold">{b.id}</td>
                      <td className="py-2.5 pr-4">{STATUS_LABEL[b.status]}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums">{kg(b.beratAwal)}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums">{kg(n.jatahKg)}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums">
                        {(b.biomassaKg ?? null) === null ? 'Belum dicatat' : kg(b.biomassaKg)}
                      </td>
                      <td className={`py-2.5 pr-4 font-mono tabular-nums ${lebih ? 'font-semibold text-[#B91C1C]' : ''}`}>
                        {lebih ? `lebih ${kg(-(n.sisaJatahKg ?? 0))}` : kg(n.sisaJatahKg)}
                      </td>
                      <td className="py-2.5">{b.dataType === 'simulasi' ? 'SIMULASI' : 'Alat'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
