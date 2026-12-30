import { useState } from 'react';
import { Flame, ShieldCheck, X } from 'lucide-react';

const CHECKLIST_ITEMS = [
  'Cerobong asap pembakaran bebas hambatan dan terpisah sepenuhnya dari ruang pengering.',
  'Sambungan heat exchanger rapat (tidak ada kebocoran asap ke jalur udara bersih).',
  'Bahan bakar biomassa kering telah ditimbang dan siap digunakan.',
  'Area sekitar tungku aman dari bahan mudah terbakar dan berventilasi baik.',
  'Tombol Emergency Stop fisik dan pemutus suhu independen siap dijangkau.',
  'Operator berada di lokasi untuk mengawasi proses selama pemanas biomassa aktif.',
];

interface SafetyBiomassModalProps {
  open: boolean;
  deviceId: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function SafetyBiomassModal({
  open,
  deviceId,
  onClose,
  onConfirm,
}: SafetyBiomassModalProps) {
  const [checks, setChecks] = useState<boolean[]>(() => CHECKLIST_ITEMS.map(() => false));
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const allChecked = checks.every(Boolean);

  const toggle = (idx: number) => {
    setChecks((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  const handleSubmit = async () => {
    if (!allChecked) return;
    setSubmitting(true);
    try {
      await onConfirm();
      setChecks(CHECKLIST_ITEMS.map(() => false));
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="biomass-safety-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#D9E2DC] bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-[#D9E2DC] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FEF6DC] text-[#9A3412]">
              <Flame className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="biomass-safety-title" className="text-base font-semibold text-[#143D2A]">
                Persetujuan Operator: Aktivasi Biomassa
              </h2>
              <p className="text-xs text-[#4B6356]">
                Perangkat {deviceId} · Pemanas tidak langsung
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#4B6356] hover:bg-[#F6F8F6] hover:text-[#143D2A]"
            aria-label="Tutup dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="rounded-lg border border-[#F2B417]/60 bg-[#FEF6DC] px-4 py-3 text-xs leading-relaxed text-[#6E4D00]">
            Aplikasi web hanya mengirim <strong>permintaan</strong>. Keputusan aktivasi tetap
            berada pada perangkat ESP32 dan sistem pengaman fisik independen. Permintaan akan
            kedaluwarsa dalam 30 detik jika tidak dikonfirmasi.
          </div>

          <fieldset className="space-y-2.5">
            <legend className="mb-1 text-sm font-medium text-[#143D2A]">
              Checklist Keselamatan Wajib
            </legend>
            {CHECKLIST_ITEMS.map((text, idx) => (
              <label
                key={idx}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#D9E2DC] p-3 text-sm text-[#143D2A] transition-colors hover:bg-[#F6F8F6]"
              >
                <input
                  type="checkbox"
                  checked={checks[idx]}
                  onChange={() => toggle(idx)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#9FB1A5] accent-[#2F7D4A]"
                />
                <span>{text}</span>
              </label>
            ))}
          </fieldset>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[#D9E2DC] px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#D9E2DC] bg-white px-4 py-2 text-sm font-medium text-[#143D2A] hover:bg-[#F6F8F6]"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!allChecked || submitting}
            onClick={handleSubmit}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#25643B] disabled:cursor-not-allowed disabled:bg-[#A3B5AA]"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Mengirim permintaan...' : 'Kirim Permintaan Aktivasi'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
