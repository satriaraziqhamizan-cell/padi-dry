import React from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Ganti nilainya (mis. alamat halaman) untuk mencoba lagi secara otomatis. */
  resetKey?: string;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Menahan galat satu halaman supaya menu dan halaman lain tetap berjalan. */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown): void {
    console.error('Halaman gagal ditampilkan:', error);
  }

  componentDidUpdate(prev: ErrorBoundaryProps): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render(): React.ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-[#D9E2DC] bg-white px-6 py-12 text-center"
      >
        <TriangleAlert className="h-8 w-8 text-[#8A6100]" aria-hidden="true" />
        <h2 className="mt-3 font-display text-base font-semibold text-[#143D2A]">Halaman ini gagal ditampilkan</h2>
        <p className="mt-1 max-w-md text-sm text-[#4B6356]">
          Halaman lain tetap bisa dibuka lewat menu. Muat ulang bila masalahnya berlanjut.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#2F7D4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#25643B]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Muat Ulang
        </button>
      </div>
    );
  }
}
