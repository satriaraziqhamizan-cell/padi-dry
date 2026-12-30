import { useState } from 'react';
import { MessageSquareText, Send, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildBatchContextSummary,
  runRuleBasedAnalysis,
} from '../lib/analysisEngine';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  usedData?: string[];
  engineLabel?: string;
}

const QUICK_PROMPTS = [
  'Bagaimana tren suhu ruang pengering pada batch ini?',
  'Bagaimana ringkasan kelembapan udara (RH)?',
  'Berapa lama sumber panas biomassa digunakan?',
  'Ringkas pengukuran kadar air gabah manual.',
  'Bandingkan dua batch yang dipilih.',
];

export function AIAssistantPage() {
  const { snapshot } = useApp();
  const [batchId, setBatchId] = useState(snapshot.batches[0]?.id ?? '');
  const [compareId, setCompareId] = useState(snapshot.batches[1]?.id ?? '');
  const [engine, setEngine] = useState<'rules' | 'gemini'>('rules');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Pilih batch yang ingin dianalisis lalu ajukan pertanyaan. Asisten ini hanya membaca data batch terpilih, selalu menyebut sumber data, dan tidak pernah mengendalikan perangkat.',
      engineLabel: 'Baca-saja (Read-only)',
    },
  ]);

  const batch = snapshot.batches.find((b) => b.id === batchId) ?? null;
  const compareBatch = snapshot.batches.find((b) => b.id === compareId && b.id !== batchId) ?? null;

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    setInput('');
    setLoading(true);

    try {
      const sensorLogs = batch ? (snapshot.sensorLogs[batch.id] ?? []) : [];
      const moistureRecords = batch ? (snapshot.moisture[batch.id] ?? []) : [];
      const energyLogs = batch ? (snapshot.energyLogs[batch.id] ?? []) : [];
      const compareMoisture = compareBatch ? (snapshot.moisture[compareBatch.id] ?? []) : [];

      if (engine === 'gemini' && batch) {
        const contextSummary = buildBatchContextSummary({
          batch,
          compareBatch,
          sensorLogs,
          moistureRecords,
          energyLogs,
          compareMoisture,
        });
        const resp = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, contextSummary }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data?.error || 'Gagal menghubungi layanan AI server.');
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.answer,
            usedData: [
              `Batch ${batch.id} (${batch.dataType === 'simulasi' ? 'SIMULASI' : 'ALAT ASLI'})`,
              ...(compareBatch ? [`Pembanding ${compareBatch.id}`] : []),
            ],
            engineLabel: 'Model AI Server (Gemini)',
          },
        ]);
      } else {
        const res = runRuleBasedAnalysis({
          question: q,
          batch,
          compareBatch,
          sensorLogs,
          moistureRecords,
          energyLogs,
          compareMoisture,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.answer,
            usedData: res.usedData,
            engineLabel: 'Analisis Berbasis Aturan (Lokal)',
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Terjadi kesalahan saat menganalisis data.',
          engineLabel: 'Peringatan Layanan',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#2F7D4A]/30 bg-[#E9F3EC] px-4 py-2.5 text-xs text-[#143D2A]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#2F7D4A]" aria-hidden="true" />
        <span>
          Asisten AI bersifat <strong>baca-saja</strong>, tidak pernah mengendalikan pemanas/kipas,
          dan akan menjawab <em>"Data tidak cukup"</em> apabila parameter belum tersedia.
        </span>
      </div>

      {/* Context Selector */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#D9E2DC] bg-white p-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-[#4B6356]">Batch Utama</label>
          <select
            value={batchId}
            onChange={(e) => setBatchId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm"
          >
            {snapshot.batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.id} — {b.perlakuan} ({b.dataType === 'simulasi' ? 'SIMULASI' : 'ASLI'})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#4B6356]">
            Batch Pembanding (opsional)
          </label>
          <select
            value={compareId}
            onChange={(e) => setCompareId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm"
          >
            <option value="">Tidak dipilih</option>
            {snapshot.batches
              .filter((b) => b.id !== batchId)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.id} — {b.perlakuan} ({b.dataType === 'simulasi' ? 'SIMULASI' : 'ASLI'})
                </option>
              ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#4B6356]">Mesin Analisis</label>
          <select
            value={engine}
            onChange={(e) => setEngine(e.target.value as 'rules' | 'gemini')}
            className="mt-1 w-full rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm"
          >
            <option value="rules">Berbasis Aturan (Lokal, tanpa API)</option>
            <option value="gemini">Model AI Server (Gemini)</option>
          </select>
        </div>
      </div>

      {/* Chat Container */}
      <div className="flex flex-col rounded-xl border border-[#D9E2DC] bg-white">
        <div className="flex-1 space-y-4 overflow-y-auto p-5" style={{ minHeight: '300px', maxHeight: '460px' }}>
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#2F7D4A] text-white'
                    : 'border border-[#D9E2DC] bg-[#F6F8F6] text-[#143D2A]'
                }`}
              >
                {m.engineLabel && (
                  <div className="mb-1 text-[11px] font-semibold text-[#4B6356]">
                    {m.engineLabel}
                  </div>
                )}
                <p>{m.text}</p>
                {m.usedData && m.usedData.length > 0 && (
                  <div className="mt-2 border-t border-[#D9E2DC] pt-1.5 text-[11px] text-[#4B6356]">
                    Data dipakai: {m.usedData.join(' · ')}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-[#4B6356]">Menganalisis data batch terpilih...</div>
          )}
        </div>

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-1.5 border-t border-[#E9EFEA] px-4 py-2.5">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={loading}
              onClick={() => ask(qp)}
              className="rounded-lg border border-[#D9E2DC] bg-[#F6F8F6] px-2.5 py-1 text-[11px] font-medium text-[#143D2A] hover:bg-[#E9F3EC] disabled:opacity-50"
            >
              {qp}
            </button>
          ))}
        </div>

        {/* Input Row */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex items-center gap-2 border-t border-[#D9E2DC] p-3"
        >
          <MessageSquareText className="ml-1 hidden h-4 w-4 text-[#4B6356] sm:block" aria-hidden="true" />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan berdasarkan data batch terpilih..."
            className="flex-1 rounded-lg border border-[#C4D1C8] bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F7D4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#25643B] disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );
}
