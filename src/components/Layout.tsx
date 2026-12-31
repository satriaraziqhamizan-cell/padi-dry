import { Suspense, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Box,
  Cpu,
  Droplets,
  Flame,
  History,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  Scale,
  Settings,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ErrorBoundary } from './ErrorBoundary';
import { PadiDryLogo } from './PadiDryLogo';
import { SimulatorDrawer } from './SimulatorDrawer';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Ringkasan', icon: LayoutDashboard },
  { to: '/monitoring', label: 'Pemantauan Live', icon: Activity },
  { to: '/energy', label: 'Energi & Biomassa', icon: Flame },
  { to: '/husk-balance', label: 'Neraca Sekam', icon: Scale },
  { to: '/batches', label: 'Batch Pengeringan', icon: Package },
  { to: '/moisture', label: 'Kadar Air Manual', icon: Droplets },
  { to: '/history', label: 'Riwayat & Ekspor', icon: History },
  { to: '/device-3d', label: 'Model 3D Alat', icon: Box },
  { to: '/assistant', label: 'Asisten Data AI', icon: MessageSquareText },
  { to: '/analytics', label: 'Analisis Performa', icon: BarChart3 },
  { to: '/sustainability', label: 'Keberlanjutan', icon: Leaf },
  { to: '/devices', label: 'Kelola Perangkat', icon: Cpu, adminOnly: true },
  { to: '/settings', label: 'Pengaturan', icon: Settings },
];

const MOBILE_TABS = [
  { to: '/', label: 'Beranda', icon: LayoutDashboard },
  { to: '/monitoring', label: 'Live', icon: Activity },
  { to: '/batches', label: 'Batch', icon: Package },
  { to: '/moisture', label: 'Kadar Air', icon: Droplets },
];

export function Layout() {
  const { source, user, snapshot, dataMode, configWarning } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);
  const location = useLocation();

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'admin');
  const currentTitle =
    NAV_ITEMS.find((i) => (i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to)))
      ?.label ?? 'PADI-DRY CONTROL';

  const unreadAlerts = snapshot.alerts.filter(
    (a) => user && !a.dibacaOleh.includes(user.uid),
  ).length;

  return (
    <div className="flex min-h-screen bg-[#F6F8F6] text-[#143D2A]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[#D9E2DC] bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-[#D9E2DC] px-5">
          <PadiDryLogo className="h-8 w-8 shrink-0" />
          <span className="truncate font-display text-base font-bold tracking-tight text-[#143D2A]">
            PADI-DRY CONTROL
          </span>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="Navigasi utama">
          {visibleNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#E9F3EC] text-[#143D2A] font-semibold'
                    : 'text-[#4B6356] hover:bg-[#F6F8F6] hover:text-[#143D2A]'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[#D9E2DC] p-3">
          {user && (
            <div className="mb-2 px-2 py-1.5">
              <div className="truncate text-sm font-semibold text-[#143D2A]">{user.nama}</div>
              <div className="truncate text-xs text-[#4B6356]">
                {user.role === 'admin'
                  ? 'Admin'
                  : user.role === 'operator'
                    ? 'Operator'
                    : 'Viewer'}{' '}
                · {user.email}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => source.logout()}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-[#4B6356] transition-colors hover:bg-[#F6F8F6] hover:text-[#B91C1C]"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Menu */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/45 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div className="flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-[#D9E2DC] px-4">
              <div className="flex items-center gap-2">
                <PadiDryLogo className="h-7 w-7" />
                <span className="font-display text-sm font-bold text-[#143D2A]">PADI-DRY CONTROL</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-[#4B6356] hover:bg-[#F6F8F6]"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
              {visibleNav.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-[#E9F3EC] text-[#143D2A] font-semibold' : 'text-[#4B6356]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="border-t border-[#D9E2DC] p-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  source.logout();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-[#B91C1C] hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            className="flex-1"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (Clean, concise, single-line controls) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#D9E2DC] bg-white px-4 lg:h-16 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-[#143D2A] hover:bg-[#F6F8F6] lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-base font-bold text-[#143D2A] lg:text-lg">
              {currentTitle}
            </h1>
            {unreadAlerts > 0 && (
              <span className="hidden text-xs font-medium text-[#8A6100] sm:inline whitespace-nowrap shrink-0">
                · {unreadAlerts} peringatan belum dibaca
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {dataMode === 'demo' && (
              <button
                type="button"
                onClick={() => setSimDrawerOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#F2B417] bg-[#FEF6DC] px-3 py-1.5 text-xs font-semibold text-[#6E4D00] transition-colors hover:bg-[#FCEFB8] whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Simulator: {snapshot.simulator.scenario.replace('_', ' ')}</span>
              </button>
            )}
          </div>
        </header>

        {/* Honest Persistent Simulation Banner (single-line on mobile) */}
        {dataMode === 'demo' && (
          <div className="w-full overflow-hidden border-b border-[#F2B417]/60 bg-[#FEF6DC] px-4 py-1.5 text-[11px] text-[#6E4D00] sm:text-xs lg:px-6">
            <p className="truncate whitespace-nowrap sm:whitespace-normal">
              <strong>MODE SIMULASI:</strong>{' '}
              <span className="sm:hidden">Data demo browser — bukan alat asli</span>
              <span className="hidden sm:inline">
                Seluruh pembacaan sensor, status alat, dan batch demo dihasilkan simulator browser — bukan hasil pengujian hardware fisik.
                {configWarning ? ` ${configWarning}` : ''}
              </span>
            </p>
          </div>
        )}

        {/* Page Content */}
        <main className="mx-auto w-full min-w-0 max-w-[1380px] flex-1 overflow-x-hidden px-4 py-4 pb-20 lg:px-6 lg:py-6 lg:pb-8">
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<div className="py-16 text-center text-sm text-[#4B6356]">Memuat halaman...</div>}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Mobile Bottom Navigation (Compact <= 60px) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around border-t border-[#D9E2DC] bg-white px-1 lg:hidden"
        aria-label="Navigasi cepat ponsel"
      >
        {MOBILE_TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                isActive ? 'text-[#2F7D4A] font-semibold' : 'text-[#4B6356]'
              }`
            }
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium text-[#4B6356]"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          <span>Lainnya</span>
        </button>
      </nav>

      <SimulatorDrawer open={simDrawerOpen} onClose={() => setSimDrawerOpen(false)} />
    </div>
  );
}
