import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Power, Scale, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDuration, formatNumber, formatShortTimeWIB } from '../lib/format';
import { getBatchHuskBalance, getHuskAssumptions } from '../lib/huskBalance';
import { biomassLogSchema } from '../lib/validation';
import { SafetyBiomassModal } from '../components/SafetyBiomassModal';
import { CommandStateText, ModeStatus } from '../components/StatusLabel';

export function EnergyManagementPage() {
  const { snapshot, source, user, selectedDeviceId, setSelectedDeviceId } = useApp();
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const device = snapshot.devices.find((d) => d.id === selectedDeviceId) ?? snapshot.devices[0];
  const activeBatch =
    snapshot.batches.find((b) => b.deviceId === device?.id && b.status === 'RUNNING') ??
    snapshot.batches.find((b) => b.deviceId === device?.id) ??
    null;

  const [bioJenis, setBioJenis] = useState(activeBatch?.biomassaJenis || 'Sekam padi');
  const [bioKg, setBioKg] = useState('');

  const canControl = user?.role === 'admin' || user?.role === 'operator';
  const energyLogs = activeBatch ? (snapshot.energyLogs[activeBatch.id] ?? []) : [];

  const neraca = activeBatch
    ? getBatchHuskBalance(
        activeBatch,
        snapshot.moisture[activeBatch.id] ?? [],
        getHuskAssumptions(snapshot.settings),
      )
    : null;

  const now = Date.now();
  const durations = { SOLAR: 0, HYBRID: 0, BIOMASS: 0, IDLE: 0, SAFETY: 0 };
  for (const log of energyLogs) {
    const end = log.selesai ?? now;
    durations[log.mode] += Math.max(0, end - log.mulai);
  }

  const biomassCommands = device
    ? snapshot.commands
        .filter(
          (c) =>
            c.deviceId === device.id &&
            (c.type === 'REQUEST_BIOMASS_ON' || c.type === 'REQUEST_BIOMASS_OFF'),
        )
        .slice(0, 6)
    : [];

  const handleRequestBiomassOn = async () => {
    if (!device) return;
    setError(null);
    setFeedback(null);
    try {
      await source.sendCommand({
        deviceId: device.id,
        type: 'REQUEST_BIOMASS_ON',
        value: true,
        safetyChecklistConfirmed: true,
      });
      setFeedback('Permintaan aktivasi biomassa dikirim. Menunggu konfirmasi perangkat (maks. 30 detik).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim permintaan.');
    }
  };

  const handleRequestBiomassOff = async () => {
    if (!device) return;
    setError(null);
    setFeedback(null);
    try {
      await source.sendCommand({
        deviceId: device.id,
        type: 'REQUEST_BIOMASS_OFF',
        value: false,
      });
      setFeedback('Permintaan mematikan pemanas biomassa dikirim. Menunggu konfirmasi perangkat.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim permintaan.');
    }
  };

  const handleLogBiomass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBatch) return;
    setError(null);
    setFeedback(null);
    const parsed = biomassLogSchema.safeParse({
      batchId: activeBatch.id,
      biomassaJenis: bioJenis,
      tambahanKg: bioKg,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Input biomassa tidak valid.');
      return;
    }
    try {
      await source.logBiomassWeight(
        parsed.data.batchId,
        parsed.data.biomassaJenis,
        parsed.data.tambahanKg,
      );
      setBioKg('');
      setFeedback(`Berhasil mencatat +${formatNumber(parsed.data.tambahanKg, 2)} kg ${parsed.data.biomassaJenis}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan timbangan biomassa.');
    }
  };

  if (!device) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-[#D9E2DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs text-[#4B6356]">
            {device.id} · Pemanas tidak langsung melalui heat exchanger
          </div>
          <div className="mt-1 flex items-center gap-3">
            <ModeStatus mode={device.status.mode} />
          </div>
        </div>
        <select
          value={device.id}
          onChange={(e) => setSelectedDeviceId(e.target.value)}
          className="rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm font-medium text-[#143D2A]"
        >
          {snapshot.devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.id} — {d.metadata.nama}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-[#2F7D4A]/30 bg-[#E9F3EC] px-4 py-3 text-xs text-[#143D2A]">
          {feedback}
        </div>
      )}

      {/* Dual Heat Source Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FEF6DC] text-[#8A6100]">
                <Sun className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#143D2A]">
                  Kolektor Surya Termal
                </h2>
                <p className="text-xs text-[#4B6356]">Sumber panas utama</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#2F7D4A]">
              {device.status.mode === 'SOLAR' || device.status.mode === 'HYBRID' ? 'Aktif' : 'Siaga'}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#E9EFEA] pt-4 text-sm">
            <div>
              <div className="text-xs text-[#4B6356]">Intensitas cahaya</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums">
                {device.sensors.lightLux !== null ? `${formatNumber(device.sensors.lightLux, 0)} lux` : 'Tidak tersedia'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#4B6356]">Total durasi SOLAR</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums">
                {formatDuration(durations.SOLAR)}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-50 text-[#C2410C]">
                <Flame className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#143D2A]">
                  Pemanas Biomassa (Tidak Langsung)
                </h2>
                <p className="text-xs text-[#4B6356]">Wajib persetujuan operator setiap aktivasi</p>
              </div>
            </div>
            <span
              className={`text-xs font-semibold ${
                device.actuators.biomassHeater ? 'text-[#C2410C]' : 'text-[#4B6356]'
              }`}
            >
              {device.actuators.biomassHeater ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#E9EFEA] pt-4 text-sm">
            <div>
              <div className="text-xs text-[#4B6356]">Durasi HYBRID + BIOMASS</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums">
                {formatDuration(durations.HYBRID + durations.BIOMASS)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#4B6356]">Total biomassa ditimbang</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums">
                {activeBatch?.biomassaKg !== null && activeBatch?.biomassaKg !== undefined
                  ? `${formatNumber(activeBatch.biomassaKg, 2)} kg`
                  : 'Belum ada'}
              </div>
            </div>
          </div>

          {neraca && neraca.jatahKg !== null && neraca.sisaJatahKg !== null && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F6F8F6] px-3 py-2 text-xs">
              <span className="text-[#143D2A]">
                {neraca.sisaJatahKg >= 0 ? (
                  <>
                    Sisa jatah sekam <strong>{formatNumber(neraca.sisaJatahKg, 2)} kg</strong> dari{' '}
                    {formatNumber(neraca.jatahKg, 2)} kg
                  </>
                ) : (
                  <strong className="text-[#B91C1C]">
                    Jatah sekam terlewati {formatNumber(-neraca.sisaJatahKg, 2)} kg
                  </strong>
                )}
              </span>
              <Link to="/husk-balance" className="font-semibold text-[#2F7D4A] hover:underline">
                Lihat Neraca Sekam
              </Link>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canControl || device.actuators.biomassHeater}
              onClick={() => setSafetyModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#25643B] disabled:cursor-not-allowed disabled:bg-[#A3B5AA]"
            >
              <Flame className="h-4 w-4" aria-hidden="true" />
              <span>Minta Aktifkan Biomassa</span>
            </button>
            <button
              type="button"
              disabled={!canControl || !device.actuators.biomassHeater}
              onClick={handleRequestBiomassOff}
              className="inline-flex items-center gap-2 rounded-lg border border-[#C4D1C8] bg-white px-4 py-2 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Power className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
              <span>Minta Matikan</span>
            </button>
          </div>
          {!canControl && (
            <p className="mt-2 text-[11px] text-[#8A6100]">
              Hanya operator atau admin yang dapat mengirim permintaan aktivasi biomassa.
            </p>
          )}
        </div>
      </div>

      {/* Log Weighed Biomass Fuel + Command History */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[#2F7D4A]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[#143D2A]">
              Catat Konsumsi Biomassa (Hasil Timbang)
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#4B6356]">
            {activeBatch
              ? `Batch ${activeBatch.id} (${activeBatch.status}) · Masukkan berat bahan bakar yang benar-benar ditimbang.`
              : 'Buat atau pilih batch terlebih dahulu.'}
          </p>
          <form onSubmit={handleLogBiomass} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="bio-jenis" className="block text-xs font-medium text-[#143D2A]">
                  Jenis Biomassa
                </label>
                <input
                  id="bio-jenis"
                  type="text"
                  value={bioJenis}
                  onChange={(e) => setBioJenis(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
                  placeholder="Sekam padi"
                />
              </div>
              <div>
                <label htmlFor="bio-kg" className="block text-xs font-medium text-[#143D2A]">
                  Tambahan Berat (kg)
                </label>
                <input
                  id="bio-kg"
                  type="number"
                  step="0.01"
                  value={bioKg}
                  onChange={(e) => setBioKg(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
                  placeholder="0.50"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!canControl || !activeBatch}
              className="rounded-lg border border-[#2F7D4A] bg-[#E9F3EC] px-4 py-2 text-xs font-semibold text-[#143D2A] hover:bg-[#D8ECDE] disabled:opacity-50"
            >
              Simpan Catatan Biomassa
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-[#143D2A]">
            Riwayat Permintaan Biomassa
          </h3>
          {biomassCommands.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#4B6356]">
              Belum ada permintaan aktivasi/penonaktifan biomassa.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E9EFEA]">
              {biomassCommands.map((c) => (
                <li key={c.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#143D2A]">{c.type}</span>
                    <CommandStateText state={c.state} />
                  </div>
                  <p className="mt-0.5 text-[#4B6356]">{c.reason}</p>
                  <p className="mt-0.5 text-[11px] text-[#4B6356] tabular-nums">
                    {c.requestedByName} · {formatShortTimeWIB(c.createdAt)} WIB
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Mode Transition Timeline */}
      <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
        <h3 className="font-display text-sm font-semibold text-[#143D2A]">
          Linimasa Perpindahan Mode Energi {activeBatch ? `· ${activeBatch.id}` : ''}
        </h3>
        {energyLogs.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#4B6356]">
            Belum ada log perpindahan mode energi untuk batch ini.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-[#D9E2DC] text-[#4B6356]">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Mulai (WIB)</th>
                  <th className="py-2 pr-4 font-semibold">Selesai</th>
                  <th className="py-2 pr-4 font-semibold">Mode</th>
                  <th className="py-2 pr-4 font-semibold">Durasi</th>
                  <th className="py-2 font-semibold">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EFEA]">
                {energyLogs.map((el) => (
                  <tr key={el.id}>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{formatShortTimeWIB(el.mulai)}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">
                      {el.selesai ? formatShortTimeWIB(el.selesai) : 'Berlangsung'}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold">{el.mode}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">
                      {formatDuration((el.selesai ?? now) - el.mulai)}
                    </td>
                    <td className="py-2.5 text-[#4B6356]">{el.alasan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SafetyBiomassModal
        open={safetyModalOpen}
        deviceId={device.id}
        onClose={() => setSafetyModalOpen(false)}
        onConfirm={handleRequestBiomassOn}
      />
    </div>
  );
}
