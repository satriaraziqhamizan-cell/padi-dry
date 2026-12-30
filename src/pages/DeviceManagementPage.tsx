import { useState } from 'react';
import { Cpu, Plus, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DeviceRecord, SensorKey } from '../types/domain';
import { formatDataAge, formatShortTimeWIB, isDeviceOffline } from '../lib/format';
import { ConnectionStatus } from '../components/StatusLabel';

const SENSOR_LABELS: Record<SensorKey, string> = {
  tempInlet: 'Suhu Udara Masuk (SHT31)',
  tempOutlet: 'Suhu Udara Keluar (SHT31)',
  tempGrain: 'Suhu Gabah (DS18B20)',
  humidity: 'Kelembapan Udara RH (SHT31)',
  lightLux: 'Intensitas Cahaya (opsional)',
  airSpeed: 'Anemometer Aliran Udara (opsional)',
  sampleMassKg: 'Load Cell Massa Sampel (opsional)',
};

export function DeviceManagementPage() {
  const { snapshot, source, user } = useApp();
  const [showAdd, setShowAdd] = useState(false);
  const [newId, setNewId] = useState('');
  const [newNama, setNewNama] = useState('');
  const [newLokasi, setNewLokasi] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (user?.role !== 'admin') {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#D9E2DC] bg-white p-10 text-center">
        <ShieldAlert className="mb-3 h-8 w-8 text-[#B91C1C]" aria-hidden="true" />
        <h2 className="font-display text-base font-bold text-[#143D2A]">Akses Khusus Admin</h2>
        <p className="mt-1 text-xs text-[#4B6356]">
          Hanya pengguna dengan role admin yang dapat menambah atau mengubah konfigurasi perangkat.
        </p>
      </div>
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const id = newId.trim().toUpperCase();
    if (!id || !newNama.trim()) {
      setError('ID perangkat dan nama wajib diisi.');
      return;
    }
    try {
      await source.addDevice({
        id,
        metadata: {
          nama: newNama.trim(),
          lokasi: newLokasi.trim() || 'Belum diisi',
          versiFirmware: 'belum terhubung',
          daftarSensor: {
            tempInlet: true,
            tempOutlet: true,
            tempGrain: true,
            humidity: true,
            lightLux: false,
            airSpeed: false,
            sampleMassKg: false,
          },
          dayaKipasWatt: null,
          luasSaluranM2: null,
        },
        config: {
          tempMin: null,
          tempMax: null,
          grainTempMax: null,
          intervalDetik: 5,
          sumberBatas: '',
        },
      });
      setShowAdd(false);
      setNewId('');
      setNewNama('');
      setNewLokasi('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah perangkat.');
    }
  };

  const toggleSensor = async (dev: DeviceRecord, key: SensorKey) => {
    setError(null);
    try {
      await source.updateDevice(dev.id, {
        metadata: {
          ...dev.metadata,
          daftarSensor: {
            ...dev.metadata.daftarSensor,
            [key]: !dev.metadata.daftarSensor[key],
          },
        },
        config: dev.config,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah daftar sensor.');
    }
  };

  const errorAlerts = snapshot.alerts.filter(
    (a) => a.level === 'critical' || a.level === 'warning',
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-[#143D2A]">Manajemen Perangkat</h2>
          <p className="text-xs text-[#4B6356]">
            Sensor yang tidak dicentang akan bernilai null dan ditampilkan sebagai "Tidak tersedia".
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#25643B]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah Perangkat</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-xl border border-[#2F7D4A]/40 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#143D2A]">
              Perangkat Baru
            </h3>
            <button type="button" onClick={() => setShowAdd(false)} className="rounded p-1 text-[#4B6356]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">ID Perangkat *</label>
              <input
                type="text"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="PADI-DRY-003"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Nama Unit *</label>
              <input
                type="text"
                value={newNama}
                onChange={(e) => setNewNama(e.target.value)}
                placeholder="Unit Uji Lapangan"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Lokasi</label>
              <input
                type="text"
                value={newLokasi}
                onChange={(e) => setNewLokasi(e.target.value)}
                placeholder="Kab. Muaro Jambi"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-[#D9E2DC] px-4 py-2 text-xs font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#2F7D4A] px-4 py-2 text-xs font-semibold text-white"
            >
              Simpan Perangkat
            </button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {snapshot.devices.map((dev) => {
          const offline = isDeviceOffline(
            dev.status.lastSeen,
            dev.config.intervalDetik,
            dev.status.online,
          );
          return (
            <div key={dev.id} className="rounded-xl border border-[#D9E2DC] bg-white p-5">
              <div className="flex flex-col gap-2 border-b border-[#E9EFEA] pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E9F3EC] text-[#2F7D4A]">
                    <Cpu className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B6356]">
                      <span className="font-mono font-semibold text-[#143D2A]">{dev.id}</span>
                      <span>·</span>
                      <span>Firmware: {dev.metadata.versiFirmware}</span>
                      <span>·</span>
                      <ConnectionStatus offline={offline} />
                    </div>
                    <h3 className="font-display text-base font-bold text-[#143D2A]">
                      {dev.metadata.nama}
                    </h3>
                  </div>
                </div>
                <div className="text-xs text-[#4B6356]">
                  {dev.metadata.lokasi} ·{' '}
                  {dev.status.lastSeen > 0 ? formatDataAge(dev.status.lastSeen) : 'Belum terhubung'}
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-2 text-xs font-semibold text-[#143D2A]">
                  Sensor Terpasang
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(Object.keys(SENSOR_LABELS) as SensorKey[]).map((key) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E5ECE7] px-3 py-2 text-xs hover:bg-[#F6F8F6]"
                    >
                      <input
                        type="checkbox"
                        checked={dev.metadata.daftarSensor[key]}
                        onChange={() => toggleSensor(dev, key)}
                        className="h-4 w-4 accent-[#2F7D4A]"
                      />
                      <span>{SENSOR_LABELS[key]}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Error History */}
      <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
        <h3 className="font-display text-sm font-semibold text-[#143D2A]">
          Riwayat Error & Peringatan Sistem
        </h3>
        {errorAlerts.length === 0 ? (
          <p className="py-5 text-center text-xs text-[#4B6356]">Tidak ada riwayat error.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#E9EFEA]">
            {errorAlerts.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                <div>
                  <span
                    className={`font-mono font-semibold ${
                      a.level === 'critical' ? 'text-[#B91C1C]' : 'text-[#8A6100]'
                    }`}
                  >
                    [{a.kode}]
                  </span>{' '}
                  <span className="text-[#143D2A]">{a.pesan}</span>
                  <div className="mt-0.5 text-[11px] text-[#4B6356]">Perangkat: {a.deviceId}</div>
                </div>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#4B6356]">
                  {formatShortTimeWIB(a.waktu)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
