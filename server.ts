import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  orchestratedCloseInject,
  orchestratedGenerateAAR,
  orchestratedNextInject,
  orchestratedProcessDecision,
  orchestratedStartExercise,
  orchestratedSuggestScenarios,
} from './server/agents/orchestrator.ts';
import { decideForAutonomousRole } from './server/agents/roleAgent.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/sim/suggest-scenarios', async (req, res) => {
    try {
      const { company } = req.body;
      if (!company?.companyName || (!company?.sector && !company?.customProfileNotes)) {
        res.status(400).json({ error: 'Şirket adı ve sektör veya serbest profil açıklaması gereklidir.' });
        return;
      }
      const scenarios = await orchestratedSuggestScenarios(company);
      res.json({ scenarios });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Senaryo önerileri üretilemedi.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sim/start-exercise', async (req, res) => {
    try {
      const { exerciseId, setup, lockedObjectives } = req.body;
      if (!exerciseId || !setup || !Array.isArray(lockedObjectives) || lockedObjectives.length !== 5) {
        res.status(400).json({ error: 'Geçerli kurulum verisi ve tam 5 kilitli hedef gereklidir.' });
        return;
      }
      const result = await orchestratedStartExercise(exerciseId, setup, lockedObjectives);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Egzersiz başlatılamadı.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sim/process-decision', async (req, res) => {
    try {
      const result = await orchestratedProcessDecision(req.body);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Katılımcı kararı işlenemedi.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sim/ai-role-decide', async (req, res) => {
    try {
      const result = await decideForAutonomousRole(req.body);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI rol kararı üretilemedi.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sim/resolve-authority', async (req, res) => {
    try {
      const result = await orchestratedProcessDecision(req.body);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Yetki onayı işlenemedi.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sim/close-inject', async (req, res) => {
    try {
      const result = await orchestratedCloseInject(req.body);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Inject kapanış analizi üretilemedi.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sim/next-inject', async (req, res) => {
    try {
      const result = await orchestratedNextInject(req.body);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sonraki inject üretilemedi.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sim/generate-aar', async (req, res) => {
    try {
      const result = await orchestratedGenerateAAR(req.body);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ISO 22398 AAR raporu oluşturulamadı.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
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
    console.log(`Kriz Egzersizi Yöneticisi sunucusu http://0.0.0.0:${PORT} adresinde hazır.`);
  });
}

startServer();
