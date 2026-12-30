import { Pause, Play, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { SimulatorScenario } from '../types/domain';

const SCENARIOS: { id: SimulatorScenario; label: string; desc: string }[] = [
  { id: 'cerah', label: 'Cerah', desc: 'Radiasi tinggi, suhu optimal untuk mode Surya Termal.' },
  { id: 'mendung', label: 'Mendung', desc: 'Penyinaran turun, suhu ruang melemah.' },
  { id: 'hujan', label: 'Hujan', desc: 'Cahaya sangat rendah, kelembapan udara tinggi.' },
  { id: 'sensor_rusak', label: 'Sensor suhu rusak', desc: 'SHT31 gagal baca; alat masuk mode SAFETY.' },
  { id: 'suhu_berlebih', label: 'Suhu berlebih', desc: 'Melebihi batas operasi; pemanas dimatikan paksa.' },
  { id: 'wifi_putus', label: 'Wi-Fi putus', desc: 'Alat menjadi offline; data ditandai lama.' },
  { id: 'biomassa_ditolak', label: 'Permintaan biomassa ditolak', desc: 'Simulasi penolakan interlock ESP32.' },
];

export function SimulatorDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { source, snapshot, dataMode } = useApp();

  if (dataMode !== 'demo' || !open) return null;

  const sim = snapshot.simulator;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="Panel Kontrol Simulator"
    >
      <div className="flex h-full w-full max-w-sm flex-col bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D9E2DC] px-5 py-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-[#2F7D4A]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-[#143D2A]">Panel Simulator</h2>
              <p className="text-xs text-[#4B6356]">Data demonstrasi · Bukan alat asli</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#4B6356] hover:bg-[#F6F8F6]"
            aria-label="Tutup panel simulator"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="rounded-lg border border-[#F2B417]/60 bg-[#FEF6DC] px-3.5 py-2.5 text-xs text-[#6E4D00]">
            Simulator menghasilkan pembacaan sensor setiap{' '}
            {sim.speedMultiplier === 5 ? '1 detik (5×)' : '5 detik (1×)'} untuk pengujian UI dan
            demonstrasi juri.
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => source.setSimulatorRunning(!sim.running)}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                sim.running
                  ? 'border border-[#D9E2DC] bg-white text-[#143D2A] hover:bg-[#F6F8F6]'
                  : 'bg-[#2F7D4A] text-white hover:bg-[#25643B]'
              }`}
            >
              {sim.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{sim.running ? 'Jeda' : 'Jalankan'}</span>
            </button>
            <div className="flex rounded-lg border border-[#D9E2DC] bg-[#F6F8F6] p-0.5">
              {([1, 5] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => source.setSimulatorSpeed(sp)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    sim.speedMultiplier === sp
                      ? 'bg-white text-[#143D2A] shadow-sm'
                      : 'text-[#4B6356] hover:text-[#143D2A]'
                  }`}
                >
                  {sp}×
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#4B6356]">
              Pilih Skenario
            </h3>
            <div className="space-y-2">
              {SCENARIOS.map((sc) => {
                const active = sim.scenario === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => source.setSimulatorScenario(sc.id)}
                    className={`w-full rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#2F7D4A] bg-[#E9F3EC]'
                        : 'border-[#D9E2DC] bg-white hover:bg-[#F6F8F6]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-[#143D2A]">{sc.label}</div>
                    <div className="mt-0.5 text-xs text-[#4B6356]">{sc.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="border-t border-[#D9E2DC] px-5 py-3">
          <button
            type="button"
            onClick={() => source.resetDemoData()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#D9E2DC] bg-white px-4 py-2 text-sm font-medium text-[#143D2A] hover:bg-[#F6F8F6]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset Data Demo Awal</span>
          </button>
        </div>
      </div>
    </div>
  );
}
