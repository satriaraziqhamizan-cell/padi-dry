import { useMemo, useState } from 'react';
import {
  Activity,
  Fan,
  Flame,
  Gauge,
  Scale,
  ShieldAlert,
  Sun,
  Wind,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  formatDataAge,
  formatInt,
  formatNumber,
  formatShortTimeWIB,
  isDeviceOffline,
} from '../lib/format';
import {
  CommandStateText,
  ConnectionStatus,
  ModeStatus,
} from '../components/StatusLabel';

type WindowRange = '15m' | '1h' | 'all';

export function LiveMonitoringPage() {
  const { snapshot, source, user, selectedDeviceId, setSelectedDeviceId } = useApp();
  const [windowRange, setWindowRange] = useState<WindowRange>('1h');
  const [cmdError, setCmdError] = useState<string | null>(null);

  const device = snapshot.devices.find((d) => d.id === selectedDeviceId) ?? snapshot.devices[0];
  const activeBatch =
    snapshot.batches.find((b) => b.deviceId === device?.id && b.status === 'RUNNING') ?? null;

  const offline = device
    ? isDeviceOffline(device.status.lastSeen, device.config.intervalDetik, device.status.online)
    : true;

  const canControl = user?.role === 'admin' || user?.role === 'operator';
  const rawLogs = activeBatch ? (snapshot.sensorLogs[activeBatch.id] ?? []) : [];

  const filteredLogs = useMemo(() => {
    const now = Date.now();
    if (windowRange === '15m') return rawLogs.filter((l) => now - l.timestamp <= 15 * 60_000);
    if (windowRange === '1h') return rawLogs.filter((l) => now - l.timestamp <= 60 * 60_000);
    return rawLogs;
  }, [rawLogs, windowRange]);

  const chartData = filteredLogs.map((l) => ({
    waktu: formatShortTimeWIB(l.timestamp),
    inlet: l.tempInlet,
    outlet: l.tempOutlet,
    grain: l.tempGrain,
    rh: l.humidity,
  }));

  const latestCommands = device
    ? snapshot.commands.filter((c) => c.deviceId === device.id).slice(0, 4)
    : [];

  const sendSimpleCommand = async (
    type: 'SET_FAN' | 'SET_DAMPER' | 'RESET_SAFETY',
    value: boolean | string | null,
  ) => {
    if (!device) return;
    setCmdError(null);
    try {
      await source.sendCommand({ deviceId: device.id, type, value });
    } catch (err) {
      setCmdError(err instanceof Error ? err.message : 'Gagal mengirim permintaan.');
    }
  };

  if (!device) {
    return (
      <div className="rounded-xl border border-[#D9E2DC] bg-white p-8 text-center text-sm text-[#4B6356]">
        Belum ada perangkat terdaftar.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#D9E2DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#4B6356]">
            <ConnectionStatus offline={offline} />
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Umur data:{' '}
              <strong className={offline ? 'text-[#B91C1C]' : 'text-[#143D2A]'}>
                {device.status.lastSeen > 0 ? formatDataAge(device.status.lastSeen) : 'Belum ada data'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Interval kirim: {device.config.intervalDetik ?? 'Belum ditetapkan'} detik
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ModeStatus mode={device.status.mode} />
            {device.status.errorCode && (
              <span className="text-xs font-mono font-semibold text-[#B91C1C]">
                Kode: {device.status.errorCode}
              </span>
            )}
          </div>
        </div>

        <select
          value={device.id}
          onChange={(e) => setSelectedDeviceId(e.target.value)}
          aria-label="Pilih perangkat"
          className="rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm font-medium text-[#143D2A]"
        >
          {snapshot.devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.id} — {d.metadata.nama}
            </option>
          ))}
        </select>
      </div>

      {/* Sensor Readouts Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <SensorCard
          label="Suhu Udara Masuk"
          value={device.sensors.tempInlet}
          unit="°C"
          digits={1}
          installed={device.metadata.daftarSensor.tempInlet}
          note={device.config.tempMax !== null ? `Batas atas ${device.config.tempMax}°C` : 'Batas belum ditetapkan'}
          stale={offline}
        />
        <SensorCard
          label="Suhu Udara Keluar"
          value={device.sensors.tempOutlet}
          unit="°C"
          digits={1}
          installed={device.metadata.daftarSensor.tempOutlet}
          note="Exhaust ruang pengering"
          stale={offline}
        />
        <SensorCard
          label="Suhu Gabah (DS18B20)"
          value={device.sensors.tempGrain}
          unit="°C"
          digits={1}
          installed={device.metadata.daftarSensor.tempGrain}
          note={device.config.grainTempMax !== null ? `Batas ${device.config.grainTempMax}°C` : 'Batas belum ditetapkan'}
          stale={offline}
        />
        <SensorCard
          label="Kelembapan Udara (RH)"
          value={device.sensors.humidity}
          unit="%"
          digits={1}
          installed={device.metadata.daftarSensor.humidity}
          note="SHT31 · bukan kadar air gabah"
          stale={offline}
        />
        <SensorCard
          label="Intensitas Cahaya"
          value={device.sensors.lightLux}
          unit="lux"
          digits={0}
          installed={device.metadata.daftarSensor.lightLux}
          note="Sensor penyinaran opsional"
          stale={offline}
          icon={Sun}
        />
        <SensorCard
          label="Kecepatan Aliran Udara"
          value={device.sensors.airSpeed}
          unit="m/s"
          digits={2}
          installed={device.metadata.daftarSensor.airSpeed}
          note="Anemometer opsional"
          stale={offline}
          icon={Wind}
        />
        <SensorCard
          label="Massa Sampel (Load Cell)"
          value={device.sensors.sampleMassKg}
          unit="kg"
          digits={3}
          installed={device.metadata.daftarSensor.sampleMassKg}
          note="Bukan kadar air langsung"
          stale={offline}
          icon={Scale}
        />
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#4B6356]">
            <span>Status Aktuator</span>
            <Gauge className="h-4 w-4 text-[#2F7D4A]" aria-hidden="true" />
          </div>
          <div className="mt-2 space-y-1 text-xs text-[#143D2A]">
            <div className="flex justify-between">
              <span className="text-[#4B6356]">Kipas DC</span>
              <span className="font-mono font-semibold tabular-nums">
                {device.actuators.fan ? `ON (PWM ${device.actuators.fanPwm})` : 'OFF'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B6356]">Damper</span>
              <span className="font-mono font-semibold">{device.actuators.damper}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B6356]">Biomassa</span>
              <span className="font-mono font-semibold">
                {device.actuators.biomassHeater ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Rolling Chart */}
      <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#143D2A]">
              Grafik Sensor Bergulir {device.dataType === 'simulasi' ? '(SIMULASI)' : ''}
            </h2>
            <p className="text-xs text-[#4B6356]">
              {activeBatch
                ? `Batch aktif ${activeBatch.id} · ${filteredLogs.length} titik pembacaan ditampilkan`
                : 'Belum ada batch aktif pada perangkat ini'}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-[#D9E2DC] bg-[#F6F8F6] p-1">
            {(
              [
                ['15m', '15 menit'],
                ['1h', '1 jam'],
                ['all', 'Seluruh batch'],
              ] as [WindowRange, string][]
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setWindowRange(val)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  windowRange === val
                    ? 'bg-white text-[#143D2A] shadow-sm font-semibold'
                    : 'text-[#4B6356] hover:text-[#143D2A]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {chartData.length > 0 ? (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE7" />
                <XAxis dataKey="waktu" tick={{ fontSize: 11, fill: '#4B6356' }} minTickGap={24} />
                <YAxis yAxisId="temp" tick={{ fontSize: 11, fill: '#4B6356' }} unit="°" />
                <YAxis yAxisId="rh" orientation="right" tick={{ fontSize: 11, fill: '#4B6356' }} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#D9E2DC', fontSize: 12 }} />
                <Line yAxisId="temp" type="monotone" dataKey="inlet" name="Suhu Masuk (°C)" stroke="#C2410C" strokeWidth={2} dot={false} connectNulls={false} />
                <Line yAxisId="temp" type="monotone" dataKey="outlet" name="Suhu Keluar (°C)" stroke="#D97706" strokeWidth={1.75} dot={false} connectNulls={false} />
                <Line yAxisId="temp" type="monotone" dataKey="grain" name="Suhu Gabah (°C)" stroke="#2F7D4A" strokeWidth={2} dot={false} connectNulls={false} />
                <Line yAxisId="rh" type="monotone" dataKey="rh" name="RH Udara (%)" stroke="#2563EB" strokeWidth={1.75} strokeDasharray="4 4" dot={false} connectNulls={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-[#D9E2DC] text-xs text-[#4B6356]">
            Tidak ada titik sensor dalam rentang waktu ini.
          </div>
        )}
      </div>

      {/* Actuator Request Panel + Handshake Log */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-[#143D2A]">
            Permintaan Kendali Aktuator
          </h3>
          <p className="mt-1 text-xs text-[#4B6356]">
            Tampilan status tidak berubah sebelum ESP32 mengirim konfirmasi (maks. 30 detik).
            Untuk aktivasi biomassa, gunakan halaman <strong>Energi & Biomassa</strong>.
          </p>

          {cmdError && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
              {cmdError}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canControl}
              onClick={() => sendSimpleCommand('SET_FAN', !device.actuators.fan)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#C4D1C8] bg-white px-3.5 py-2 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Fan className="h-4 w-4 text-[#2F7D4A]" aria-hidden="true" />
              <span>{device.actuators.fan ? 'Minta Matikan Kipas' : 'Minta Nyalakan Kipas'}</span>
            </button>

            <button
              type="button"
              disabled={!canControl}
              onClick={() => sendSimpleCommand('SET_DAMPER', 'SOLAR')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4D1C8] bg-white px-3.5 py-2 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6] disabled:opacity-50"
            >
              <Sun className="h-3.5 w-3.5 text-[#D99B00]" aria-hidden="true" />
              <span>Damper Surya</span>
            </button>

            <button
              type="button"
              disabled={!canControl}
              onClick={() => sendSimpleCommand('SET_DAMPER', 'MIXED')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4D1C8] bg-white px-3.5 py-2 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6] disabled:opacity-50"
            >
              <Flame className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
              <span>Damper Campuran</span>
            </button>

            {device.status.mode === 'SAFETY' && (
              <button
                type="button"
                disabled={!canControl}
                onClick={() => sendSimpleCommand('RESET_SAFETY', true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-red-100 disabled:opacity-50"
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Minta Reset SAFETY</span>
              </button>
            )}
          </div>
          {!canControl && (
            <p className="mt-2 text-[11px] text-[#8A6100]">
              Role Anda saat ini (viewer) hanya dapat membaca data.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-[#143D2A]">
            Status Permintaan Terakhir
          </h3>
          {latestCommands.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#4B6356]">
              Belum ada permintaan kendali dikirim ke perangkat ini.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E9EFEA]">
              {latestCommands.map((cmd) => (
                <li key={cmd.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#143D2A]">{cmd.type}</span>
                    <CommandStateText state={cmd.state} />
                  </div>
                  <p className="mt-0.5 text-[#4B6356]">{cmd.reason}</p>
                  <p className="mt-0.5 text-[11px] text-[#4B6356] tabular-nums">
                    Oleh {cmd.requestedByName} · {formatShortTimeWIB(cmd.createdAt)} WIB
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function SensorCard({
  label,
  value,
  unit,
  digits,
  installed,
  note,
  stale,
  icon: Icon = Activity,
}: {
  label: string;
  value: number | null;
  unit: string;
  digits: number;
  installed: boolean;
  note: string;
  stale: boolean;
  icon?: typeof Activity;
}) {
  const unavailable = !installed || value === null;
  return (
    <div className={`rounded-xl border p-4 ${stale ? 'border-amber-300 bg-amber-50/40' : 'border-[#D9E2DC] bg-white'}`}>
      <div className="flex items-center justify-between text-xs font-medium text-[#4B6356]">
        <span className="truncate">{label}</span>
        <Icon className="h-4 w-4 shrink-0 text-[#2F7D4A]" aria-hidden="true" />
      </div>
      <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#143D2A] sm:text-2xl">
        {unavailable ? (
          <span className="text-sm font-sans font-medium text-[#4B6356]">Tidak tersedia</span>
        ) : (
          <>
            {digits === 0 ? formatInt(value) : formatNumber(value, digits)}
            <span className="ml-1 text-xs font-normal text-[#4B6356]">{unit}</span>
          </>
        )}
      </div>
      <div className="mt-1 truncate text-[11px] text-[#4B6356]">
        {stale ? 'Data lama (perangkat offline)' : note}
      </div>
    </div>
  );
}
