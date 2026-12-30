import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Flame,
  PauseCircle,
  ShieldAlert,
  Sun,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type { BatchStatus, CommandState, DeviceMode } from '../types/domain';

export function ModeStatus({ mode }: { mode: DeviceMode }) {
  switch (mode) {
    case 'SOLAR':
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8A6100]">
          <Sun className="h-4 w-4 text-[#D99B00]" aria-hidden="true" />
          <span>Surya Termal</span>
        </span>
      );
    case 'HYBRID':
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2F7D4A]">
          <Sun className="h-4 w-4 text-[#D99B00]" aria-hidden="true" />
          <Flame className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
          <span>Hibrida (Surya + Biomassa)</span>
        </span>
      );
    case 'BIOMASS':
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#9A3412]">
          <Flame className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
          <span>Biomassa</span>
        </span>
      );
    case 'SAFETY':
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B91C1C]">
          <ShieldAlert className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
          <span>Mode SAFETY</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B6356]">
          <CircleDashed className="h-4 w-4" aria-hidden="true" />
          <span>Siaga (IDLE)</span>
        </span>
      );
  }
}

export function ConnectionStatus({ offline }: { offline: boolean }) {
  return offline ? (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C]">
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Offline</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F7D4A]">
      <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Online</span>
    </span>
  );
}

export function BatchStatusText({ status }: { status: BatchStatus }) {
  switch (status) {
    case 'RUNNING':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2F7D4A]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Berjalan</span>
        </span>
      );
    case 'PAUSED':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A6100]">
          <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Dijeda</span>
        </span>
      );
    case 'COMPLETED':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#143D2A]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[#2F7D4A]" aria-hidden="true" />
          <span>Selesai</span>
        </span>
      );
    case 'CANCELLED':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C]">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Dibatalkan</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4B6356]">
          <CircleDashed className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Draf</span>
        </span>
      );
  }
}

export function CommandStateText({ state }: { state: CommandState }) {
  switch (state) {
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A6100]">
          <CircleDashed className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Menunggu konfirmasi alat</span>
        </span>
      );
    case 'accepted':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2F7D4A]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Diterima</span>
        </span>
      );
    case 'rejected':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C]">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ditolak</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#4B6356]">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kedaluwarsa</span>
        </span>
      );
  }
}
