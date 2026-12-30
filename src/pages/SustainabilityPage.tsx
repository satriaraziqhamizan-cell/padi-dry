import { Link } from 'react-router-dom';
import { Flame, Leaf, Scale, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calcOperationalCost } from '../lib/calculations';
import { formatCurrency, formatNumber } from '../lib/format';

export function SustainabilityPage() {
  const { snapshot } = useApp();
  const completed = snapshot.batches.filter((b) => b.status === 'COMPLETED');
  const hasSim = completed.some((b) => b.dataType === 'simulasi');

  const totalGrainKg = completed.reduce((acc, b) => acc + (b.beratAwal || 0), 0);
  const totalBiomassKg = completed.reduce((acc, b) => acc + (b.biomassaKg ?? 0), 0);
  const totalElectricKWh = completed.reduce((acc, b) => acc + (b.listrikKWh ?? 0), 0);

  const harga = snapshot.settings.harga;
  const cost = calcOperationalCost({
    biomassaKg: totalBiomassKg,
    listrikKWh: totalElectricKWh,
    biomassaPerKg: harga.biomassaPerKg,
    listrikPerKWh: harga.listrikPerKWh,
  });

  const biomassEnergyMJ =
    harga.nilaiKalorBiomassaMJPerKg !== null
      ? totalBiomassKg * harga.nilaiKalorBiomassaMJPerKg
      : null;

  return (
    <div className="space-y-6">
      {hasSim && (
        <div className="rounded-xl border border-[#F2B417]/70 bg-[#FEF6DC] px-4 py-2.5 text-xs text-[#6E4D00]">
          <strong>Label Data: SIMULASI</strong> — Angka agregat di bawah berasal dari batch demo,
          bukan klaim dampak lingkungan atau penghematan operasional lapangan.
        </div>
      )}

      {/* Key Indicators */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#4B6356]">
            <span>Gabah Dikeringkan</span>
            <Scale className="h-4 w-4 text-[#2F7D4A]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#143D2A]">
            {formatNumber(totalGrainKg, 2)} kg
          </div>
          <div className="mt-1 text-[11px] text-[#4B6356]">{completed.length} batch selesai</div>
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#4B6356]">
            <span>Biomassa Dimanfaatkan</span>
            <Flame className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#143D2A]">
            {formatNumber(totalBiomassKg, 2)} kg
          </div>
          <div className="mt-1 text-[11px] text-[#4B6356]">
            {biomassEnergyMJ !== null
              ? `≈ ${formatNumber(biomassEnergyMJ, 2)} MJ`
              : 'Nilai kalor belum ditetapkan'}
          </div>
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#4B6356]">
            <span>Konsumsi Listrik</span>
            <Zap className="h-4 w-4 text-[#D99B00]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#143D2A]">
            {formatNumber(totalElectricKWh, 3)} kWh
          </div>
          <div className="mt-1 text-[11px] text-[#4B6356]">
            ≈ {formatNumber(totalElectricKWh * 3.6, 2)} MJ
          </div>
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#4B6356]">
            <span>Estimasi Biaya Operasional</span>
            <Leaf className="h-4 w-4 text-[#2F7D4A]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#143D2A]">
            {cost.totalCost !== null ? formatCurrency(cost.totalCost) : 'Belum ditetapkan'}
          </div>
          <div className="mt-1 text-[11px] text-[#4B6356]">
            {cost.totalCost !== null ? 'Dari tarif di Pengaturan' : 'Lengkapi harga satuan'}
          </div>
        </div>
      </div>

      {/* Cost & Assumptions Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#143D2A]">
              Rincian Estimasi Biaya
            </h2>
            <Link to="/settings" className="text-xs font-medium text-[#2F7D4A] hover:underline">
              Atur Harga Satuan
            </Link>
          </div>
          {cost.missing.length > 0 ? (
            <div className="mt-3 rounded-lg border border-[#F2B417]/60 bg-[#FEF6DC] p-3.5 text-xs text-[#6E4D00]">
              <p className="font-semibold">Perhitungan biaya belum dapat diselesaikan:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {cost.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          ) : (
            <dl className="mt-4 divide-y divide-[#E9EFEA] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#4B6356]">
                  Biaya biomassa ({formatNumber(totalBiomassKg, 2)} kg × {formatCurrency(harga.biomassaPerKg)})
                </dt>
                <dd className="font-mono font-semibold tabular-nums">{formatCurrency(cost.biomassaCost)}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#4B6356]">
                  Biaya listrik ({formatNumber(totalElectricKWh, 3)} kWh × {formatCurrency(harga.listrikPerKWh)})
                </dt>
                <dd className="font-mono font-semibold tabular-nums">{formatCurrency(cost.listrikCost)}</dd>
              </div>
              <div className="flex justify-between py-2.5 text-sm font-bold text-[#143D2A]">
                <dt>Total Estimasi</dt>
                <dd className="font-mono tabular-nums">{formatCurrency(cost.totalCost)}</dd>
              </div>
              <div className="py-2 text-[11px] text-[#4B6356]">
                Sumber harga: {harga.sumberHarga || 'Belum dicantumkan oleh pengguna'}
              </div>
            </dl>
          )}
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h2 className="font-display text-base font-semibold text-[#143D2A]">
            Asumsi & Keterbatasan Ilmiah
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-[#4B6356]">
            <li>
              <strong>Tidak ada klaim penurunan emisi CO₂ otomatis.</strong> Perhitungan emisi
              memerlukan faktor emisi bahan bakar pembanding, efisiensi pembakaran aktual, kadar
              air biomassa, serta biaya pengangkutan.
            </li>
            <li>
              Pemanfaatan limbah pertanian (mis. sekam padi) hanya ekonomis apabila lokasi
              ketersediaan dekat dan biaya pengumpulan telah diperhitungkan.
            </li>
            <li>
              Biaya operasional yang ditampilkan hanya mencakup konsumsi biomassa dan listrik
              yang tercatat; belum termasuk biaya investasi awal, perawatan, dan tenaga kerja.
            </li>
            <li>
              Rumus biaya:{' '}
              <span className="font-mono text-[#143D2A]">
                Biaya = (kg biomassa × Rp/kg) + (kWh listrik × Rp/kWh)
              </span>
              .
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
