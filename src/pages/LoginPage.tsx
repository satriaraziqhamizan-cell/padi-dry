import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, LogIn, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { loginSchema } from '../lib/validation';
import type { UserRole } from '../types/domain';
import { PadiDryLogo } from '../components/PadiDryLogo';

export function LoginPage() {
  const { source, dataMode } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [demoRole, setDemoRole] = useState<UserRole>('admin');
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'reset') {
      if (!email.includes('@')) {
        setError('Masukkan alamat email yang valid untuk reset kata sandi.');
        return;
      }
      setLoading(true);
      try {
        await source.sendPasswordReset(email);
        setNotice(
          dataMode === 'demo'
            ? 'Mode Demo: tidak ada email asli yang dikirim. Gunakan tombol "Coba Mode Demo" di bawah.'
            : 'Tautan reset kata sandi telah dikirim ke email Anda.',
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengirim reset kata sandi.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Input tidak valid.');
      return;
    }

    setLoading(true);
    try {
      await source.login(parsed.data.email, parsed.data.password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setLoading(true);
    try {
      await source.loginDemo(demoRole);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka mode demo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8F6] lg:flex-row">
      {/* Left Brand Showcase (compact on mobile so form is immediately visible) */}
      <div className="flex flex-col justify-between bg-[#143D2A] px-5 py-4 text-white lg:flex-1 lg:px-14 lg:py-14">
        <div className="flex items-center gap-2.5">
          <PadiDryLogo className="h-7 w-7 lg:h-9 lg:w-9" />
          <span className="font-display text-base font-bold tracking-tight lg:text-lg">
            PADI-DRY CONTROL
          </span>
        </div>

        <div className="mt-3 flex items-center gap-4 lg:my-10 lg:flex-col lg:items-start lg:gap-0 lg:text-left">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/95 p-1.5 shadow-md lg:mb-6 lg:h-52 lg:w-52 lg:p-3">
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/Solar_Rice_Drying_Emblem_40cc4861.png`}
              alt="Emblem PADI-DRY Sistem Pengering Gabah Hibrida Surya dan Biomassa"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold leading-snug tracking-tight lg:max-w-lg lg:text-4xl lg:leading-tight">
              Smart Adaptive Hybrid Solar-Biomass Drying System
            </h1>
            <p className="mt-1 hidden max-w-md text-sm leading-relaxed text-[#D7E6DC] sm:block lg:mt-3 lg:text-base">
              Harnessing Sunlight and Agricultural Waste for Smarter Grain Drying.
            </p>
          </div>
        </div>

        <p className="hidden text-xs text-[#A5C1AF] lg:block">
          Pemantauan sensor IoT · Manajemen batch pascapanen · Pemanas biomassa tidak langsung
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-1 items-center justify-center px-6 py-10 lg:px-14">
        <div className="w-full max-w-md rounded-2xl border border-[#D9E2DC] bg-white p-8 shadow-sm">
          <h2 className="font-display text-2xl font-bold text-[#143D2A]">
            {mode === 'login' ? 'Masuk ke Platform' : 'Lupa Kata Sandi'}
          </h2>
          <p className="mt-1 text-sm text-[#4B6356]">
            {mode === 'login'
              ? 'Gunakan akun operator, peneliti, atau admin Anda.'
              : 'Masukkan email terdaftar untuk menerima tautan pemulihan.'}
          </p>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#2F7D4A]/30 bg-[#E9F3EC] px-3.5 py-2.5 text-xs text-[#143D2A]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F7D4A]" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-[#143D2A]">
                Alamat Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@padidry.local"
                className="mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3.5 py-2.5 text-sm text-[#143D2A] focus:border-[#2F7D4A]"
              />
            </div>

            {mode === 'login' && (
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-semibold text-[#143D2A]">
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError(null);
                      setNotice(null);
                    }}
                    className="text-xs font-medium text-[#2F7D4A] hover:underline"
                  >
                    Lupa kata sandi?
                  </button>
                </div>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3.5 py-2.5 text-sm text-[#143D2A] focus:border-[#2F7D4A]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#25643B] disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>
                {loading
                  ? 'Memproses...'
                  : mode === 'login'
                    ? 'Masuk'
                    : 'Kirim Tautan Pemulihan'}
              </span>
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNotice(null);
                }}
                className="w-full text-center text-xs font-medium text-[#4B6356] hover:text-[#143D2A]"
              >
                Kembali ke halaman masuk
              </button>
            )}
          </form>

          {dataMode === 'demo' && (
            <div className="mt-6 border-t border-[#D9E2DC] pt-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#143D2A]">Akses Demonstrasi</span>
                <span className="text-[11px] font-medium text-[#8A6100]">Mode Simulasi</span>
              </div>
              <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-lg bg-[#F6F8F6] p-1">
                {(['admin', 'operator', 'viewer'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDemoRole(r)}
                    className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                      demoRole === r
                        ? 'bg-white text-[#143D2A] shadow-sm font-semibold'
                        : 'text-[#4B6356] hover:text-[#143D2A]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleDemo}
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#F2B417] bg-[#FEF6DC] px-4 py-2.5 text-sm font-semibold text-[#6E4D00] transition-colors hover:bg-[#FCEFB8]"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Coba Mode Demo ({demoRole})</span>
              </button>
              <p className="mt-2 text-center text-[11px] text-[#4B6356]">
                Berjalan lokal di browser tanpa koneksi hardware/Firebase.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
