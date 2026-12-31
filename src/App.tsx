import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginPage } from './pages/LoginPage';

const OverviewPage = lazy(() => import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const LiveMonitoringPage = lazy(() =>
  import('./pages/LiveMonitoringPage').then((m) => ({ default: m.LiveMonitoringPage })),
);
const EnergyManagementPage = lazy(() =>
  import('./pages/EnergyManagementPage').then((m) => ({ default: m.EnergyManagementPage })),
);
const HuskBalancePage = lazy(() =>
  import('./pages/HuskBalancePage').then((m) => ({ default: m.HuskBalancePage })),
);
const BatchManagementPage = lazy(() =>
  import('./pages/BatchManagementPage').then((m) => ({ default: m.BatchManagementPage })),
);
const MoistureTrackingPage = lazy(() =>
  import('./pages/MoistureTrackingPage').then((m) => ({ default: m.MoistureTrackingPage })),
);
const DryingHistoryPage = lazy(() =>
  import('./pages/DryingHistoryPage').then((m) => ({ default: m.DryingHistoryPage })),
);
const Device3DPage = lazy(() => import('./pages/Device3DPage').then((m) => ({ default: m.Device3DPage })));
const AIAssistantPage = lazy(() =>
  import('./pages/AIAssistantPage').then((m) => ({ default: m.AIAssistantPage })),
);
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const SustainabilityPage = lazy(() =>
  import('./pages/SustainabilityPage').then((m) => ({ default: m.SustainabilityPage })),
);
const DeviceManagementPage = lazy(() =>
  import('./pages/DeviceManagementPage').then((m) => ({ default: m.DeviceManagementPage })),
);
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

function PageFallback() {
  return (
    <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-[#D9E2DC] bg-white text-sm text-[#4B6356]">
      Memuat halaman...
    </div>
  );
}

function AppRoutes() {
  const { user, authReady } = useApp();

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8F6] text-sm text-[#4B6356]">
        Memuat PADI-DRY CONTROL...
      </div>
    );
  }

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/monitoring" element={<LiveMonitoringPage />} />
          <Route path="/energy" element={<EnergyManagementPage />} />
          <Route path="/husk-balance" element={<HuskBalancePage />} />
          <Route path="/batches" element={<BatchManagementPage />} />
          <Route path="/moisture" element={<MoistureTrackingPage />} />
          <Route path="/history" element={<DryingHistoryPage />} />
          <Route path="/device-3d" element={<Device3DPage />} />
          <Route path="/assistant" element={<AIAssistantPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/sustainability" element={<SustainabilityPage />} />
          <Route path="/devices" element={<DeviceManagementPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
          <AppRoutes />
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
