import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { AppSnapshot, UserProfile } from '../types/domain';
import type { DataSource } from '../data/DataSource';
import { DemoSource } from '../data/DemoSource';
import { FirebaseSource, hasFirebaseEnvConfig } from '../data/FirebaseSource';

interface AppContextValue {
  source: DataSource;
  snapshot: AppSnapshot;
  user: UserProfile | null;
  authReady: boolean;
  dataMode: 'demo' | 'firebase';
  selectedDeviceId: string;
  setSelectedDeviceId: (id: string) => void;
  configWarning: string | null;
}

const AppContext = createContext<AppContextValue | null>(null);

function createDataSource(): { source: DataSource; warning: string | null } {
  const requested = (import.meta.env.VITE_DATA_MODE || 'demo').toLowerCase();
  if (requested === 'firebase') {
    if (hasFirebaseEnvConfig()) {
      return { source: new FirebaseSource(), warning: null };
    }
    return {
      source: new DemoSource(),
      warning:
        'VITE_DATA_MODE=firebase dipilih tetapi variabel Firebase di .env belum lengkap. Aplikasi sementara berjalan dalam MODE SIMULASI.',
    };
  }
  return { source: new DemoSource(), warning: null };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { source, warning } = useMemo(() => createDataSource(), []);
  const [snapshot, setSnapshot] = useState<AppSnapshot>(() => source.getSnapshot());
  const [user, setUser] = useState<UserProfile | null>(() => source.getCurrentUser());
  const [authReady, setAuthReady] = useState(source.mode === 'demo');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('PADI-DRY-001');

  useEffect(() => {
    const unsubSnap = source.subscribe((next) => {
      setSnapshot(next);
      if (next.devices.length > 0 && !next.devices.some((d) => d.id === selectedDeviceId)) {
        setSelectedDeviceId(next.devices[0].id);
      }
    });
    const unsubAuth = source.subscribeAuth((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => {
      unsubSnap();
      unsubAuth();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  const value = useMemo<AppContextValue>(
    () => ({
      source,
      snapshot,
      user,
      authReady,
      dataMode: source.mode,
      selectedDeviceId,
      setSelectedDeviceId,
      configWarning: warning,
    }),
    [source, snapshot, user, authReady, selectedDeviceId, warning],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider.');
  return ctx;
}
