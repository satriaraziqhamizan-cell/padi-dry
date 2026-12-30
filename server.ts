import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/assistant', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Layanan AI server belum dikonfigurasi. Gunakan mode Analisis Berbasis Aturan (Lokal).',
      });
      return;
    }

    const { question, contextSummary } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      return;
    }
    if (typeof contextSummary !== 'string' || !contextSummary.trim()) {
      res.status(400).json({ error: 'Data konteks batch tidak tersedia.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const systemInstruction = [
        'Anda adalah asisten analisis data baca-saja (read-only) untuk platform PADI-DRY CONTROL.',
        'Aturan ketat:',
        '1. Jawab HANYA berdasarkan data batch yang diberikan pada konteks pengguna.',
        '2. Jika data tidak tersedia atau tidak mencukupi untuk menjawab, jawab secara jujur: "Data tidak cukup untuk menjawab pertanyaan tersebut." dan sebutkan data apa yang kurang.',
        '3. Selalu sebutkan label jenis data (SIMULASI atau DATA ALAT ASLI) serta angka/satuan persis dari konteks.',
        '4. DILARANG mengarang angka, membuat klaim penghematan/emisi tanpa data, atau menyimpulkan kadar air gabah dari kelembapan udara (RH) atau load cell.',
        '5. DILARANG memberikan perintah kendali ke alat (Anda tidak pernah mengendalikan pemanas, kipas, atau damper).',
        '6. Gunakan bahasa Indonesia yang jelas, singkat, dan ilmiah.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: `KONTEKS DATA:\n${contextSummary.slice(0, 12000)}\n\nPERTANYAAN PENGGUNA:\n${question.trim().slice(0, 1000)}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const answer = interaction.output_text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'Model tidak menghasilkan jawaban teks.' });
        return;
      }

      res.json({ answer, source: 'gemini-server' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi layanan AI server.';
      res.status(500).json({ error: msg });
    }
  });

  if (isProd) {
    const distDir = path.resolve(__dirname);
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PADI-DRY CONTROL berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
