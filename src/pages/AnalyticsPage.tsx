import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  calcThermalEfficiency,
  calcWaterEvaporatedKg,
  getBatchDurationHours,
  summarizeByTreatment,
} from '../lib/calculations';
import { formatNumber } from '../lib/format';

export function AnalyticsPage() {
  const { snapshot } = useApp();
  const summaries = summarizeByTreatment(snapshot.batches, snapshot.moisture);
  const completed = snapshot.batches.filter((b) => b.status === 'COMPLETED');

  const chartData = summaries.map((s) => ({
    perlakuan: s.perlakuan,
    durasi: s.durationMean ?? 0,
    laju: s.rateMean ?? 0,
    n: s.replicates,
  }));

  const hasSim = completed.some((b) => b.dataType === 'simulasi');

  // Check thermal efficiency requirements for the latest completed batch
  const sampleBatch = completed[0] ?? null;
  const effCheck = sampleBatch
    ? calcThermalEfficiency({
        waterEvaporatedKg: calcWaterEvaporatedKg(
          sampleBatch.beratAwal,
          sampleBatch.kadarAirAwal,
          sampleBatch.kadarAirAkhir,
        ),
        solarEnergyMJ: null,
        biomassEnergyMJ:
          sampleBatch.biomassaKg !== null &&
          snapshot.settings.harga.nilaiKalorBiomassaMJPerKg !== null
            ? sampleBatch.biomassaKg * snapshot.settings.harga.nilaiKalorBiomassaMJPerKg
            : null,
        electricEnergyMJ: sampleBatch.listrikKWh !== null ? sampleBatch.listrikKWh * 3.6 : null,
      })
    : null;

  return (
    <div className="space-y-6">
      {hasSim && (
        <div className="rounded-xl border border-[#F2B417]/70 bg-[#FEF6DC] px-4 py-2.5 text-xs text-[#6E4D00]">
          <strong>Catatan Kejujuran:</strong> Rata-rata P1/P2/P3 di bawah menggunakan batch berlabel{' '}
          <strong>SIMULASI</strong> untuk demonstrasi rumus. Jangan digunakan sebagai bukti hasil penelitian.
        </div>
      )}

      {/* P1 / P2 / P3 Summary Table */}
      <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
        <h2 className="font-display text-base font-bold text-[#143D2A]">
          Perbandingan Perlakuan (P1 / P2 / P3)
        </h2>
        <p className="mt-0.5 text-xs text-[#4B6356]">
          Hanya menghitung batch berstatus COMPLETED · Menampilkan rata-rata, simpangan baku (SD), dan jumlah ulangan (n).
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-[#D9E2DC] text-[#4B6356]">
              <tr>
                <th className="py-2 pr-4 font-semibold">Perlakuan</th>
                <th className="py-2 pr-4 text-right font-semibold">Ulangan (n)</th>
                <th className="py-2 pr-4 text-right font-semibold">Durasi (jam)</th>
                <th className="py-2 pr-4 text-right font-semibold">ΔM (poin %)</th>
                <th className="py-2 pr-4 text-right font-semibold">Laju R (pp/jam)</th>
                <th className="py-2 pr-4 text-right font-semibold">Biomassa (kg)</th>
                <th className="py-2 text-right font-semibold">Listrik (kWh)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9EFEA]">
              {summaries.map((s) => (
                <tr key={s.perlakuan}>
                  <td className="py-3 pr-4 font-semibold text-[#143D2A]">
                    {s.perlakuan === 'P1'
                      ? 'P1 — Matahari langsung'
                      : s.perlakuan === 'P2'
                        ? 'P2 — Solar dryer'
                        : 'P3 — PADI-DRY hibrida'}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">{s.replicates}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">
                    {s.durationMean !== null
                      ? `${formatNumber(s.durationMean, 2)}${s.durationSD !== null ? ` ± ${formatNumber(s.durationSD, 2)}` : ''}`
                      : '-'}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">
                    {s.dropMean !== null
                      ? `${formatNumber(s.dropMean, 1)}${s.dropSD !== null ? ` ± ${formatNumber(s.dropSD, 1)}` : ''}`
                      : '-'}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">
                    {s.rateMean !== null
                      ? `${formatNumber(s.rateMean, 2)}${s.rateSD !== null ? ` ± ${formatNumber(s.rateSD, 2)}` : ''}`
                      : '-'}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">
                    {s.biomassMean !== null ? formatNumber(s.biomassMean, 2) : '-'}
                  </td>
                  <td className="py-3 text-right font-mono tabular-nums">
                    {s.electricMean !== null ? formatNumber(s.electricMean, 3) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Comparison Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-[#143D2A]">
            Rata-rata Durasi Pengeringan (jam)
          </h3>
          <div className="mt-3 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE7" />
                <XAxis dataKey="perlakuan" tick={{ fontSize: 12, fill: '#143D2A' }} />
                <YAxis tick={{ fontSize: 11, fill: '#4B6356' }} unit=" j" />
                <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#D9E2DC', fontSize: 12 }} />
                <Bar dataKey="durasi" name="Durasi (jam)" fill="#2F7D4A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-[#143D2A]">
            Rata-rata Laju Pengeringan (poin % / jam)
          </h3>
          <div className="mt-3 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE7" />
                <XAxis dataKey="perlakuan" tick={{ fontSize: 12, fill: '#143D2A' }} />
                <YAxis tick={{ fontSize: 11, fill: '#4B6356' }} />
                <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#D9E2DC', fontSize: 12 }} />
                <Bar dataKey="laju" name="Laju R (pp/jam)" fill="#F2B417" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Thermal Efficiency Guard + Formulas */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-[#143D2A]">
            Status Perhitungan Efisiensi Termal
          </h3>
          {sampleBatch && effCheck ? (
            <div className="mt-3 space-y-2 text-xs text-[#4B6356]">
              <p>
                Pemeriksaan pada batch selesai terbaru (<strong className="font-mono text-[#143D2A]">{sampleBatch.id}</strong>):
              </p>
              {effCheck.valuePercent !== null ? (
                <div className="font-mono text-xl font-bold text-[#2F7D4A]">
                  η = {formatNumber(effCheck.valuePercent, 2)}%
                </div>
              ) : (
                <div className="rounded-lg border border-[#F2B417]/60 bg-[#FEF6DC] p-3 text-[#6E4D00]">
                  <div className="font-semibold">
                    Efisiensi termal belum dapat dihitung (tidak boleh mengarang angka).
                  </div>
                  <p className="mt-1">Data masuk yang belum tersedia:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {effCheck.missing.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-[11px]">
                Air teruapkan batch {sampleBatch.id}:{' '}
                <strong className="font-mono text-[#143D2A]">
                  {formatNumber(
                    calcWaterEvaporatedKg(
                      sampleBatch.beratAwal,
                      sampleBatch.kadarAirAwal,
                      sampleBatch.kadarAirAkhir,
                    ),
                    3,
                  )}{' '}
                  kg
                </strong>{' '}
                · Durasi:{' '}
                <strong className="font-mono text-[#143D2A]">
                  {formatNumber(getBatchDurationHours(sampleBatch), 2)} jam
                </strong>
              </p>
            </div>
          ) : (
            <p className="mt-3 text-xs text-[#4B6356]">Belum ada batch selesai.</p>
          )}
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-[#143D2A]">
            Rumus yang Digunakan
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-[#4B6356]">
            <li>
              <strong className="font-mono text-[#143D2A]">ΔM = Mi − Mf</strong> — Penurunan kadar air (poin persen, basis basah).
            </li>
            <li>
              <strong className="font-mono text-[#143D2A]">R = (Mi − Mf) / t</strong> — Laju pengeringan sederhana (pp/jam).
            </li>
            <li>
              <strong className="font-mono text-[#143D2A]">mw = m_awal × (Mi − Mf) / (100 − Mf)</strong> — Air teruapkan (kg).
            </li>
            <li>
              <strong className="font-mono text-[#143D2A]">E = P × t</strong> — Estimasi listrik (kWh) bila kWh meter tidak terpasang.
            </li>
            <li>
              <strong className="font-mono text-[#143D2A]">Q = ṁ × cp × ΔT</strong> — Daya termal udara (hanya bila laju aliran & luas saluran tersedia).
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
