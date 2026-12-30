import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCheck,
  Clock,
  Droplets,
  Flame,
  Info,
  Package,
  ShieldAlert,
  Thermometer,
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
  formatDateTimeWIB,
  formatDuration,
  formatNumber,
  formatShortTimeWIB,
  isDeviceOffline,
} from '../lib/format';
import { getLatestMoistureFromRecords } from '../lib/calculations';
import { ConnectionStatus } from '../components/StatusLabel';
import { SystemFlowDiagram } from '../components/SystemFlowDiagram';

export function OverviewPage() {
  const { snapshot, source, user, selectedDeviceId, setSelectedDeviceId } = useApp();
  const device = snapshot.devices.find((d) => d.id === selectedDeviceId) ?? snapshot.devices[0];
  const onlineCount = snapshot.devices.filter(
    (d) => !isDeviceOffline(d.status.lastSeen, d.config.intervalDetik, d.status.online),
  ).length;

  const activeBatch =
    snapshot.batches.find((b) => b.deviceId === device?.id && b.status === 'RUNNING') ??
    snapshot.batches.find((b) => b.status === 'RUNNING') ??
    null;

  const offline = device
    ? isDeviceOffline(device.status.lastSeen, device.config.intervalDetik, device.status.online)
    : true;

  const logs = activeBatch ? (snapshot.sensorLogs[activeBatch.id] ?? []).slice(-30) : [];
  const chartData = logs.map((l) => ({
    waktu: formatShortTimeWIB(l.timestamp).slice(0, 5),
    inlet: l.tempInlet,
    grain: l.tempGrain,
    rh: l.humidity,
  }));

  const moistureRecords = activeBatch ? (snapshot.moisture[activeBatch.id] ?? []) : [];
  const latestMoistureRecord =
    moistureRecords.length > 0 ? moistureRecords[moistureRecords.length - 1] : null;
  const latestMoisture = getLatestMoistureFromRecords(moistureRecords);

  const durationMs =
    activeBatch && activeBatch.startTime ? Date.now() - activeBatch.startTime : null;

  // Progress bar percentage from initial -> latest manual moisture toward target
  const progressPct = (() => {
    if (!activeBatch) return null;
    if (
      activeBatch.kadarAirAwal === null ||
      activeBatch.kadarAirTarget === null ||
      latestMoisture === null
    ) {
      return null;
    }
    const span = activeBatch.kadarAirAwal - activeBatch.kadarAirTarget;
    if (span <= 0) return null;
    const done = activeBatch.kadarAirAwal - latestMoisture;
    return Math.max(0, Math.min(100, Math.round((done / span) * 100)));
  })();

  const recentAlerts = snapshot.alerts.slice(0, 5);
  const recentEnergy = activeBatch
    ? (snapshot.energyLogs[activeBatch.id] ?? []).slice(-4).reverse()
    : [];

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Device Selector Bar — strictly responsive so Live button never clips at 390px */}
      <div className="flex w-full min-w-0 flex-col gap-3 rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4B6356]">
            <span>
              Online:{' '}
              <strong className="tabular-nums text-[#143D2A]">
                {onlineCount}/{snapshot.devices.length}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            {device && <ConnectionStatus offline={offline} />}
            {device && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {device.status.lastSeen > 0 ? formatDataAge(device.status.lastSeen) : 'Belum terhubung'}
                </span>
              </>
            )}
          </div>
          {device && (
            <h2 className="truncate font-display text-lg font-bold text-[#143D2A]">
              {device.metadata.nama}
            </h2>
          )}
        </div>

        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label htmlFor="overview-device" className="sr-only">
            Pilih perangkat
          </label>
          <select
            id="overview-device"
            value={device?.id ?? ''}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="min-w-0 flex-1 truncate rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm font-medium text-[#143D2A] sm:w-60 sm:flex-none"
          >
            {snapshot.devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id} — {d.metadata.nama}
              </option>
            ))}
          </select>
          <Link
            to="/monitoring"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#2F7D4A] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#25643B] whitespace-nowrap"
          >
            <span>Live</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* 1. First thing judges see: Live Animated Process Flow Diagram */}
      <SystemFlowDiagram device={device} offline={offline} />

      {/* 2. Batch Progress Card */}
      <section
        aria-label="Progres batch aktif"
        className="w-full min-w-0 rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B6356]">
              <Package className="h-4 w-4 shrink-0 text-[#2F7D4A]" aria-hidden="true" />
              <span className="font-semibold text-[#143D2A]">Progres Batch Aktif</span>
              {activeBatch && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#143D2A]">{activeBatch.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeBatch.perlakuan} / {activeBatch.varietas}
                  </span>
                </>
              )}
            </div>
            <p className="mt-1 text-xs text-[#4B6356]">
              {activeBatch
                ? latestMoistureRecord
                  ? `Pengukuran manual terakhir: ${formatDateTimeWIB(latestMoistureRecord.waktuUkur)}`
                  : 'Belum ada input manual dari grain moisture meter.'
                : 'Belum ada batch yang sedang berjalan.'}
            </p>
          </div>
          {activeBatch && (
            <Link
              to="/moisture"
              className="shrink-0 text-xs font-semibold text-[#2F7D4A] hover:underline whitespace-nowrap"
            >
              Input Kadar Air
            </Link>
          )}
        </div>

        {activeBatch ? (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="text-[11px] font-medium text-[#4B6356]">KA Awal (Manual)</div>
                <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#143D2A]">
                  {activeBatch.kadarAirAwal !== null ? `${formatNumber(activeBatch.kadarAirAwal, 1)}%` : '-'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#4B6356]">KA Terakhir (Manual)</div>
                <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#2F7D4A]">
                  {latestMoisture !== null ? `${formatNumber(latestMoisture, 1)}%` : 'Belum ada'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#4B6356]">Target Kadar Air</div>
                <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#8A6100]">
                  {activeBatch.kadarAirTarget !== null
                    ? `${formatNumber(activeBatch.kadarAirTarget, 1)}%`
                    : 'Belum ditetapkan'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#4B6356]">Durasi Berjalan</div>
                <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#143D2A]">
                  {durationMs !== null ? formatDuration(durationMs) : '-'}
                </div>
              </div>
            </div>

            {progressPct !== null ? (
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#4B6356]">
                    Kemajuan menuju target (berdasarkan pengukuran manual)
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[#143D2A]">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-[#E9EFEA]">
                  <div
                    className="h-full rounded-full bg-[#2F7D4A] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#8A6100]">
                Bar progres ditampilkan setelah kadar air awal, target, dan minimal satu pengukuran manual tersedia.
              </p>
            )}
          </div>
        ) : (
          <div className="mt-3">
            <Link
              to="/batches"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F7D4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#25643B]"
            >
              <span>Kelola Batch</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>

      {/* Primary KPI Strip (Stronger visual hierarchy) */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-4">
        <div className="rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#4B6356]">
            <span>Suhu Udara Masuk</span>
            <Thermometer className="h-4 w-4 shrink-0 text-[#C2410C]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#143D2A] sm:text-3xl lg:text-4xl">
            {device?.sensors.tempInlet !== null && device?.sensors.tempInlet !== undefined
              ? `${formatNumber(device.sensors.tempInlet, 1)}°`
              : 'N/A'}
          </div>
          <div className="mt-1 text-xs text-[#4B6356]">
            Batas: {device?.config.tempMax !== null ? `≤ ${device?.config.tempMax}°C` : 'Belum ditetapkan'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#4B6356]">
            <span>Kelembapan (RH)</span>
            <Droplets className="h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#143D2A] sm:text-3xl lg:text-4xl">
            {device?.sensors.humidity !== null && device?.sensors.humidity !== undefined
              ? `${formatNumber(device.sensors.humidity, 1)}%`
              : 'N/A'}
          </div>
          <div className="mt-1 text-xs text-[#4B6356]">RH udara · bukan KA gabah</div>
        </div>

        <div className="rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#4B6356]">
            <span>Suhu Gabah</span>
            <Activity className="h-4 w-4 shrink-0 text-[#2F7D4A]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#143D2A] sm:text-3xl lg:text-4xl">
            {device?.sensors.tempGrain !== null && device?.sensors.tempGrain !== undefined
              ? `${formatNumber(device.sensors.tempGrain, 1)}°`
              : 'N/A'}
          </div>
          <div className="mt-1 text-xs text-[#4B6356]">
            Batas: {device?.config.grainTempMax !== null ? `≤ ${device?.config.grainTempMax}°C` : 'Belum ditetapkan'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#4B6356]">
            <span>Aliran Udara</span>
            <Clock className="h-4 w-4 shrink-0 text-[#8A6100]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#143D2A] sm:text-3xl lg:text-4xl">
            {device?.sensors.airSpeed !== null && device?.sensors.airSpeed !== undefined
              ? `${formatNumber(device.sensors.airSpeed, 2)}`
              : 'N/A'}
          </div>
          <div className="mt-1 text-xs text-[#4B6356]">
            {device?.sensors.airSpeed !== null ? 'm/s (anemometer)' : 'Sensor tidak tersedia'}
          </div>
        </div>
      </div>

      {/* Offline / SAFETY Notice */}
      {device && (offline || device.status.mode === 'SAFETY') && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#991B1B]">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="font-semibold">
              {offline
                ? 'Perangkat Offline — Data Lama'
                : `Mode SAFETY Aktif (${device.status.errorCode ?? 'Proteksi'})`}
            </div>
            <p className="mt-0.5 text-xs">
              {offline
                ? 'Perangkat tidak mengirim data dalam 3× interval kirim. Nilai di atas adalah rekaman terakhir yang diterima.'
                : 'Sistem proteksi menghentikan suplai panas secara otomatis. Periksa sensor atau gunakan Panel Simulator untuk menguji pemulihan.'}
            </p>
          </div>
        </div>
      )}

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-[#143D2A]">Grafik Suhu (°C)</h3>
              <p className="text-xs text-[#4B6356]">
                Udara masuk & gabah {activeBatch?.dataType === 'simulasi' ? '· SIMULASI' : ''}
              </p>
            </div>
            <Link to="/monitoring" className="shrink-0 text-xs font-semibold text-[#2F7D4A] hover:underline">
              Detail Live
            </Link>
          </div>
          {chartData.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE7" />
                  <XAxis dataKey="waktu" tick={{ fontSize: 11, fill: '#4B6356' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#4B6356' }} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#D9E2DC', fontSize: 12 }} />
                  <Line type="monotone" dataKey="inlet" name="Udara Masuk (°C)" stroke="#C2410C" strokeWidth={2.2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="grain" name="Suhu Gabah (°C)" stroke="#2F7D4A" strokeWidth={2.2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-[#D9E2DC] text-xs text-[#4B6356]">
              Belum ada data sensor untuk batch aktif.
            </div>
          )}
        </div>

        <div className="min-w-0 rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-[#143D2A]">
                Grafik Kelembapan Udara (RH %)
              </h3>
              <p className="text-xs text-[#4B6356]">
                Sensor SHT31 udara {activeBatch?.dataType === 'simulasi' ? '· SIMULASI' : ''}
              </p>
            </div>
            <Link to="/moisture" className="shrink-0 text-xs font-semibold text-[#2F7D4A] hover:underline">
              Kadar Air Gabah
            </Link>
          </div>
          {chartData.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE7" />
                  <XAxis dataKey="waktu" tick={{ fontSize: 11, fill: '#4B6356' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#4B6356' }} domain={[0, 100]} />
                  <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#D9E2DC', fontSize: 12 }} />
                  <Line type="monotone" dataKey="rh" name="RH Udara (%)" stroke="#2563EB" strokeWidth={2.2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-[#D9E2DC] text-xs text-[#4B6356]">
              Belum ada data kelembapan udara untuk batch aktif.
            </div>
          )}
        </div>
      </div>

      {/* Activity & Alerts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#143D2A]">Peringatan Terbaru</h3>
            {snapshot.alerts.length > 0 && (
              <button
                type="button"
                onClick={() => source.markAllAlertsRead()}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#2F7D4A] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tandai dibaca</span>
              </button>
            )}
          </div>
          {recentAlerts.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#4B6356]">Tidak ada peringatan.</p>
          ) : (
            <ul className="divide-y divide-[#E9EFEA]">
              {recentAlerts.map((a) => {
                const unread = user ? !a.dibacaOleh.includes(user.uid) : false;
                const Icon =
                  a.level === 'critical'
                    ? ShieldAlert
                    : a.level === 'warning'
                      ? AlertTriangle
                      : Info;
                const color =
                  a.level === 'critical'
                    ? 'text-[#B91C1C]'
                    : a.level === 'warning'
                      ? 'text-[#8A6100]'
                      : 'text-[#2F7D4A]';
                return (
                  <li key={a.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className={`text-xs break-words ${unread ? 'font-semibold text-[#143D2A]' : 'text-[#4B6356]'}`}>
                          {a.pesan}
                        </p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[#4B6356]">
                          {a.deviceId} · {formatShortTimeWIB(a.waktu)} WIB
                          {a.dataType === 'simulasi' ? ' · SIMULASI' : ''}
                        </p>
                      </div>
                    </div>
                    {unread && (
                      <button
                        type="button"
                        onClick={() => source.markAlertRead(a.id)}
                        className="shrink-0 text-[11px] font-semibold text-[#2F7D4A] hover:underline"
                      >
                        Baca
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="min-w-0 rounded-2xl border border-[#D9E2DC] bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#143D2A]">
              Aktivitas Sumber Energi
            </h3>
            <Link to="/energy" className="shrink-0 text-xs font-semibold text-[#2F7D4A] hover:underline">
              Kelola Energi
            </Link>
          </div>
          {recentEnergy.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-[#4B6356]">
              <Package className="mb-2 h-6 w-6 text-[#9FB1A5]" aria-hidden="true" />
              <p>Belum ada riwayat perpindahan mode energi untuk batch aktif.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E9EFEA]">
              {recentEnergy.map((el) => (
                <li key={el.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#143D2A]">
                      <Flame className="h-3.5 w-3.5 shrink-0 text-[#D99B00]" aria-hidden="true" />
                      <span>{el.mode}</span>
                      <span className="font-normal text-[#4B6356]">
                        · {el.selesai === null ? 'Berlangsung' : formatDuration(el.selesai - el.mulai)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#4B6356] break-words">{el.alasan}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#4B6356]">
                    {formatShortTimeWIB(el.mulai)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
