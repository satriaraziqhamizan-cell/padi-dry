import { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { UserRole } from '../types/domain';
import { DEFAULT_HUSK_RATIO_PERCENT, DEFAULT_HUSK_RATIO_SOURCE } from '../lib/huskBalance';
import { deviceConfigSchema, huskSettingsSchema } from '../lib/validation';

export function SettingsPage() {
  const { snapshot, source, user, dataMode, selectedDeviceId } = useApp();
  const isAdmin = user?.role === 'admin';

  const device = snapshot.devices.find((d) => d.id === selectedDeviceId) ?? snapshot.devices[0];

  const [tempMin, setTempMin] = useState(device?.config.tempMin !== null ? String(device?.config.tempMin ?? '') : '');
  const [tempMax, setTempMax] = useState(device?.config.tempMax !== null ? String(device?.config.tempMax ?? '') : '');
  const [grainTempMax, setGrainTempMax] = useState(device?.config.grainTempMax !== null ? String(device?.config.grainTempMax ?? '') : '');
  const [intervalDetik, setIntervalDetik] = useState(device?.config.intervalDetik !== null ? String(device?.config.intervalDetik ?? '') : '');
  const [sumberBatas, setSumberBatas] = useState(device?.config.sumberBatas ?? '');

  const [hargaBiomassa, setHargaBiomassa] = useState(
    (snapshot.settings.harga.biomassaPerKg ?? null) !== null ? String(snapshot.settings.harga.biomassaPerKg) : '',
  );
  const [hargaListrik, setHargaListrik] = useState(
    (snapshot.settings.harga.listrikPerKWh ?? null) !== null ? String(snapshot.settings.harga.listrikPerKWh) : '',
  );
  const [nilaiKalor, setNilaiKalor] = useState(
    (snapshot.settings.harga.nilaiKalorBiomassaMJPerKg ?? null) !== null
      ? String(snapshot.settings.harga.nilaiKalorBiomassaMJPerKg)
      : '',
  );
  const [sumberHarga, setSumberHarga] = useState(snapshot.settings.harga.sumberHarga);
  const [sumberKalor, setSumberKalor] = useState(snapshot.settings.harga.sumberKalor);

  const neracaAwal = snapshot.settings.neraca;
  const [rasioSekam, setRasioSekam] = useState(String(neracaAwal?.rasioSekamPersen ?? DEFAULT_HUSK_RATIO_PERCENT));
  const [sumberRasio, setSumberRasio] = useState(neracaAwal?.sumberRasio ?? DEFAULT_HUSK_RATIO_SOURCE);
  const [efisiensiSekam, setEfisiensiSekam] = useState(
    neracaAwal?.efisiensiPersen !== null && neracaAwal?.efisiensiPersen !== undefined
      ? String(neracaAwal.efisiensiPersen)
      : '',
  );
  const [sumberEfisiensi, setSumberEfisiensi] = useState(neracaAwal?.sumberEfisiensi ?? '');
  const [bagianSurya, setBagianSurya] = useState(String(neracaAwal?.bagianSuryaPersen ?? 0));

  const [notifSuhu, setNotifSuhu] = useState(snapshot.settings.notifikasiSuhu);
  const [notifOffline, setNotifOffline] = useState(snapshot.settings.notifikasiOffline);
  const [notifKA, setNotifKA] = useState(snapshot.settings.notifikasiTargetKadarAir);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!device || !isAdmin) return;
    setError(null);
    setFeedback(null);
    const parsed = deviceConfigSchema.safeParse({
      tempMin,
      tempMax,
      grainTempMax,
      intervalDetik,
      sumberBatas,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Konfigurasi tidak valid.');
      return;
    }
    try {
      await source.updateDevice(device.id, {
        metadata: device.metadata,
        config: parsed.data,
      });
      setFeedback(`Batas operasi perangkat ${device.id} berhasil disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan batas operasi.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const neraca = huskSettingsSchema.safeParse({
      nilaiKalorMJPerKg: nilaiKalor,
      rasioSekamPersen: rasioSekam,
      sumberRasio,
      efisiensiPersen: efisiensiSekam,
      sumberEfisiensi,
      bagianSuryaPersen: bagianSurya,
    });
    if (!neraca.success) {
      setError(neraca.error.issues[0]?.message ?? 'Asumsi neraca sekam tidak valid.');
      return;
    }
    const { nilaiKalorMJPerKg, ...asumsiNeraca } = neraca.data;
    try {
      await source.updateSettings({
        neraca: asumsiNeraca,
        harga: {
          biomassaPerKg: hargaBiomassa === '' ? null : Number(hargaBiomassa),
          listrikPerKWh: hargaListrik === '' ? null : Number(hargaListrik),
          nilaiKalorBiomassaMJPerKg: nilaiKalorMJPerKg,
          sumberHarga: sumberHarga.trim(),
          sumberKalor: sumberKalor.trim(),
        },
        notifikasiSuhu: notifSuhu,
        notifikasiOffline: notifOffline,
        notifikasiTargetKadarAir: notifKA,
      });
      setFeedback('Pengaturan harga satuan dan notifikasi berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Profile & Data Mode */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h2 className="font-display text-base font-semibold text-[#143D2A]">Profil Pengguna</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[#4B6356]">Nama</dt>
              <dd className="font-medium">{user?.nama ?? '-'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#4B6356]">Email</dt>
              <dd className="font-mono text-xs">{user?.email ?? '-'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#4B6356]">Role</dt>
              <dd className="font-semibold capitalize text-[#2F7D4A]">{user?.role ?? '-'}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h2 className="font-display text-base font-semibold text-[#143D2A]">Mode Sumber Data</h2>
          <p className="mt-2 text-sm text-[#4B6356]">
            Aktif:{' '}
            <strong className="text-[#143D2A]">
              {dataMode === 'demo' ? 'MODE DEMO (Simulator + localStorage)' : 'FIREBASE REALTIME DATABASE'}
            </strong>
          </p>
          <p className="mt-1 text-xs text-[#4B6356]">
            Ubah variabel <code className="font-mono">VITE_DATA_MODE=firebase</code> beserta kunci
            Firebase di file <code className="font-mono">.env</code> untuk beralih ke alat asli.
          </p>
          {dataMode === 'demo' && (
            <button
              type="button"
              onClick={() => source.resetDemoData()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#C4D1C8] bg-white px-3.5 py-2 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Data Demo</span>
            </button>
          )}
        </div>
      </div>

      {/* Operating Limits with Mandatory Source Citation */}
      {device && (
        <form onSubmit={handleSaveConfig} className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h2 className="font-display text-base font-semibold text-[#143D2A]">
            Batas Operasi Perangkat ({device.id})
          </h2>
          <p className="mt-1 text-xs text-[#4B6356]">
            Kosongkan nilai bila belum ditetapkan berdasarkan literatur atau hasil uji. Aplikasi tidak mengarang batas suhu universal.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Suhu Min (°C)</label>
              <input
                type="number"
                step="0.5"
                disabled={!isAdmin}
                value={tempMin}
                onChange={(e) => setTempMin(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums disabled:bg-[#F6F8F6]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Suhu Maks Udara (°C)</label>
              <input
                type="number"
                step="0.5"
                disabled={!isAdmin}
                value={tempMax}
                onChange={(e) => setTempMax(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums disabled:bg-[#F6F8F6]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Suhu Maks Gabah (°C)</label>
              <input
                type="number"
                step="0.5"
                disabled={!isAdmin}
                value={grainTempMax}
                onChange={(e) => setGrainTempMax(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums disabled:bg-[#F6F8F6]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#143D2A]">Interval Kirim (detik)</label>
              <input
                type="number"
                min={1}
                disabled={!isAdmin}
                value={intervalDetik}
                onChange={(e) => setIntervalDetik(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums disabled:bg-[#F6F8F6]"
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="block text-xs font-medium text-[#143D2A]">
              Sumber Referensi Batas Operasi
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={sumberBatas}
              onChange={(e) => setSumberBatas(e.target.value)}
              placeholder="Contoh: Jurnal / SNI / hasil validasi laboratorium..."
              className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm disabled:bg-[#F6F8F6]"
            />
          </div>
          {isAdmin && (
            <button
              type="submit"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#25643B]"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simpan Batas Operasi</span>
            </button>
          )}
        </form>
      )}

      {/* Unit Prices & Notifications */}
      <form onSubmit={handleSaveSettings} className="rounded-xl border border-[#D9E2DC] bg-white p-5">
        <h2 className="font-display text-base font-semibold text-[#143D2A]">
          Harga Satuan, Nilai Kalor, Neraca Sekam & Notifikasi
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">Harga Biomassa (Rp/kg)</label>
            <input
              type="number"
              value={hargaBiomassa}
              onChange={(e) => setHargaBiomassa(e.target.value)}
              placeholder="Belum ditetapkan"
              className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">Tarif Listrik (Rp/kWh)</label>
            <input
              type="number"
              value={hargaListrik}
              onChange={(e) => setHargaListrik(e.target.value)}
              placeholder="Belum ditetapkan"
              className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">Nilai Kalor Biomassa (MJ/kg)</label>
            <input
              type="number"
              step="0.01"
              value={nilaiKalor}
              onChange={(e) => setNilaiKalor(e.target.value)}
              placeholder="Belum ditetapkan"
              className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#143D2A]">Sumber Data Harga</label>
            <input
              type="text"
              value={sumberHarga}
              onChange={(e) => setSumberHarga(e.target.value)}
              placeholder="Mis. Tarif listrik PLN / survei penggilingan Jambi"
              className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">Sumber Nilai Kalor</label>
            <input
              type="text"
              value={sumberKalor}
              onChange={(e) => setSumberKalor(e.target.value)}
              placeholder="Mis. Sitasi jurnal"
              className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#E9EFEA] pt-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">
              Rasio Sekam terhadap Gabah (%)
              <input
                type="number" step="0.5"
                value={rasioSekam}
                onChange={(e) => setRasioSekam(e.target.value)}
                placeholder="20"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm font-normal tabular-nums"
              />
            </label>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">
              Efisiensi Panas Sekam (%)
              <input
                type="number" step="0.1"
                value={efisiensiSekam}
                onChange={(e) => setEfisiensiSekam(e.target.value)}
                placeholder="Isi dari hasil uji alat"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm font-normal tabular-nums"
              />
            </label>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">
              Bagian Panas dari Surya (%)
              <input
                type="number" step="5"
                value={bagianSurya}
                onChange={(e) => setBagianSurya(e.target.value)}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm font-normal tabular-nums"
              />
            </label>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">
              Sumber Rasio Sekam
              <input
                type="text"
                value={sumberRasio}
                onChange={(e) => setSumberRasio(e.target.value)}
                placeholder="Mis. Sitasi jurnal"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm font-normal tabular-nums"
              />
            </label>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#143D2A]">
              Sumber Efisiensi
              <input
                type="text"
                value={sumberEfisiensi}
                onChange={(e) => setSumberEfisiensi(e.target.value)}
                placeholder="Mis. Uji alat, tanggal"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] px-3 py-2 text-sm font-normal tabular-nums"
              />
            </label>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-5 border-t border-[#E9EFEA] pt-4 text-xs text-[#143D2A]">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={notifSuhu} onChange={(e) => setNotifSuhu(e.target.checked)} className="accent-[#2F7D4A]" />
            <span>Peringatan suhu berlebih</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={notifOffline} onChange={(e) => setNotifOffline(e.target.checked)} className="accent-[#2F7D4A]" />
            <span>Peringatan perangkat offline</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={notifKA} onChange={(e) => setNotifKA(e.target.checked)} className="accent-[#2F7D4A]" />
            <span>Peringatan target kadar air (manual)</span>
          </label>
        </div>

        <button
          type="submit"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#25643B]"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Simpan Pengaturan</span>
        </button>
      </form>

      {/* Users & Role Table (Admin) */}
      {isAdmin && (
        <div className="rounded-xl border border-[#D9E2DC] bg-white p-5">
          <h2 className="font-display text-base font-semibold text-[#143D2A]">
            Pengguna & Hak Akses
          </h2>
          <p className="mt-1 text-xs text-[#4B6356]">
            Pengguna tidak dapat mengubah role miliknya sendiri (dijaga di aplikasi dan database rules).
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="border-b border-[#D9E2DC] text-[#4B6356]">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Nama</th>
                  <th className="py-2 pr-4 font-semibold">Email</th>
                  <th className="py-2 font-semibold">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EFEA]">
                {snapshot.users.map((u) => {
                  const isSelf = u.uid === user?.uid;
                  return (
                    <tr key={u.uid}>
                      <td className="py-2.5 pr-4 font-medium">{u.nama}</td>
                      <td className="py-2.5 pr-4 font-mono">{u.email}</td>
                      <td className="py-2.5">
                        <select
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) =>
                            source.updateUserRole(u.uid, e.target.value as UserRole)
                          }
                          className="rounded-md border border-[#C4D1C8] bg-white px-2.5 py-1 text-xs disabled:bg-[#F6F8F6] disabled:text-[#4B6356]"
                        >
                          <option value="admin">admin</option>
                          <option value="operator">operator</option>
                          <option value="viewer">viewer</option>
                        </select>
                        {isSelf && (
                          <span className="ml-2 text-[11px] text-[#4B6356]">(Akun Anda)</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
