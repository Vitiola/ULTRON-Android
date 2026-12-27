import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_MODELS = new Set(['gemini-3.5-flash-lite', 'gemini-helium']);

const SYSTEM_INSTRUCTION =
  "You are ULTRON, a helpful personal assistant. Speak naturally in the user's language, including Hindi or Hinglish. Be concise, honest about limitations, and never claim to perform device actions you cannot perform.";

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function getStatusCode(error: unknown): number {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status <= 599) {
      return status;
    }
  }
  return 502;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/ultron/ask', async (req, res) => {
    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const requestedModel = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];

    if (!rawQuestion) {
      res.status(400).json({ error: 'Please provide a question or command.' });
      return;
    }
    if (rawQuestion.length > 4000) {
      res.status(400).json({ error: 'Input is too long. Please keep your request under 4,000 characters.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const contextLines: string[] = [];
    for (const turn of rawHistory.slice(-6)) {
      if (
        turn &&
        typeof turn === 'object' &&
        typeof turn.userText === 'string' &&
        typeof turn.assistantText === 'string'
      ) {
        const u = turn.userText.trim().slice(0, 400);
        const a = turn.assistantText.trim().slice(0, 600);
        if (u && a) {
          contextLines.push(`User: ${u}\nULTRON: ${a}`);
        }
      }
    }

    const composedInput =
      contextLines.length > 0
        ? `Recent conversation context:\n${contextLines.join('\n\n')}\n\nCurrent user request:\n${rawQuestion}`
        : rawQuestion;

    try {
      const interaction = await ai.interactions.create({
        model,
        input: composedInput,
        system_instruction: SYSTEM_INSTRUCTION,
        store: false,
      });

      const answer = (interaction.output_text ?? '').trim();
      if (!answer) {
        res.status(502).json({
          error: 'Gemini returned an empty response. Please try again.',
        });
        return;
      }

      res.json({ answer, model });
    } catch (error) {
      const status = getStatusCode(error);
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Failed to connect to the Gemini API.';
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.use((_req, res) => {
      res.status(500).send('Production build not found. Run npm run build first.');
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`ULTRON server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ULTRON server:', err);
  process.exit(1);
});
