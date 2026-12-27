import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

const DEFAULT_MODEL =
  (process.env.GEMINI_DEFAULT_MODEL || '').trim() || 'gemini-3.5-flash-lite';
const ALLOWED_MODELS = new Set(['gemini-3.5-flash-lite', 'gemini-helium']);
if (!ALLOWED_MODELS.has(DEFAULT_MODEL)) {
  ALLOWED_MODELS.add(DEFAULT_MODEL);
}

const ALLOWED_ACTION_TYPES = new Set([
  'save_note',
  'recall_notes',
  'set_timer',
  'set_alarm',
  'set_reminder',
  'web_search',
  'maps_navigation',
  'open_app',
  'open_url',
  'open_dialer',
  'draft_sms',
  'toggle_flashlight',
  'open_settings',
  'get_time',
  'get_date',
]);

const ALLOWED_EMOTIONS = new Set([
  'neutral',
  'thinking',
  'success',
  'warning',
  'error',
]);

const SYSTEM_INSTRUCTION = `You are ULTRON, a sharp, concise, helpful personal AI assistant running on both Android and Web.
Speak naturally in the user's language, including English, Hindi (Devanagari), or Hinglish.
Be honest about capabilities and never pretend an action succeeded before the client executes it.

When the user asks you to perform a task or multi-step request, return structured actions in the "actions" array so the client can validate and execute them.
Available action types:
- save_note: Save a private note. Use "text".
- recall_notes: Read back saved notes/memory.
- set_timer: Start a countdown timer. Use "seconds" (positive integer) and "label".
- set_alarm: Set an alarm. Use "hour" (0-23), "minute" (0-59), and "label".
- set_reminder: Save a reminder. Use "text" and optional "timeText" (e.g. "tomorrow 9 AM").
- web_search: Search the web on Google. Use "query".
- maps_navigation: Open Google Maps directions. Use "destination".
- open_app: Launch an installed Android app. Use "appName" (e.g. "YouTube", "WhatsApp", "Chrome", "Maps").
- open_url: Open a safe https URL. Use "url".
- open_dialer: Open the phone dialer (never silently calls). Optional "phoneNumber". Set "requiresConfirmation": true.
- draft_sms: Prepare an SMS draft (never silently sends). Use "recipient" and "message". Set "requiresConfirmation": true.
- toggle_flashlight: Turn device flashlight on/off. Use "enabled" (boolean).
- open_settings: Open Android settings or Wi-Fi settings. Use "setting" ("general" or "wifi").
- get_time: Report current local time.
- get_date: Report today's date.

For normal conversation, questions, explanations, or planning without needing a device action, return an empty "actions" array and give a clear, concise answer in "reply".`;

const ACTION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description: 'Concise natural response to speak to the user in their language.',
    },
    emotion: {
      type: 'string',
      enum: ['neutral', 'thinking', 'success', 'warning', 'error'],
      description: 'Suggested ULTRON facial expression state for this response.',
    },
    actions: {
      type: 'array',
      description: 'Validated actions requested by the user. Empty array for pure conversation.',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: Array.from(ALLOWED_ACTION_TYPES),
          },
          label: { type: 'string' },
          text: { type: 'string' },
          query: { type: 'string' },
          destination: { type: 'string' },
          appName: { type: 'string' },
          url: { type: 'string' },
          recipient: { type: 'string' },
          message: { type: 'string' },
          phoneNumber: { type: 'string' },
          timeText: { type: 'string' },
          setting: { type: 'string' },
          seconds: { type: 'integer' },
          hour: { type: 'integer' },
          minute: { type: 'integer' },
          enabled: { type: 'boolean' },
          requiresConfirmation: { type: 'boolean' },
        },
        required: ['type'],
      },
    },
  },
  required: ['reply', 'emotion', 'actions'],
};

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getConfiguredApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !key.trim()) return null;
  return key.trim();
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) return null;
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function sanitizeSafeHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeAction(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === 'string' ? obj.type.trim() : '';
  if (!ALLOWED_ACTION_TYPES.has(type)) return null;

  const clean: Record<string, unknown> = { type };
  const copyString = (field: string, maxLen = 400) => {
    if (typeof obj[field] === 'string') {
      const val = (obj[field] as string).trim().slice(0, maxLen);
      if (val) clean[field] = val;
    }
  };

  copyString('label', 120);
  copyString('text', 800);
  copyString('query', 300);
  copyString('destination', 300);
  copyString('appName', 80);
  copyString('recipient', 120);
  copyString('message', 500);
  copyString('phoneNumber', 40);
  copyString('timeText', 100);
  copyString('setting', 20);

  if (type === 'open_url') {
    const safeUrl = sanitizeSafeHttpsUrl(obj.url);
    if (!safeUrl) return null;
    clean.url = safeUrl;
  }

  if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
    clean.seconds = Math.max(1, Math.min(86400, Math.round(obj.seconds)));
  }
  if (typeof obj.hour === 'number' && Number.isFinite(obj.hour)) {
    clean.hour = Math.max(0, Math.min(23, Math.round(obj.hour)));
  }
  if (typeof obj.minute === 'number' && Number.isFinite(obj.minute)) {
    clean.minute = Math.max(0, Math.min(59, Math.round(obj.minute)));
  }
  if (typeof obj.enabled === 'boolean') {
    clean.enabled = obj.enabled;
  }

  // Enforce confirmation on sensitive communication actions regardless of model output
  if (type === 'open_dialer' || type === 'draft_sms') {
    clean.requiresConfirmation = true;
  } else if (typeof obj.requiresConfirmation === 'boolean') {
    clean.requiresConfirmation = obj.requiresConfirmation;
  }

  return clean;
}

function classifyGeminiError(error: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const rawStatus =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : NaN;
  const rawMessage = error instanceof Error ? error.message : 'Unexpected server error.';
  const lower = rawMessage.toLowerCase();

  if (
    rawStatus === 400 &&
    (lower.includes('api_key_invalid') || lower.includes('api key not valid'))
  ) {
    return {
      status: 401,
      code: 'API_KEY_INVALID',
      message: 'The server GEMINI_API_KEY is invalid. Check it in Settings > Secrets.',
    };
  }
  if (rawStatus === 401 || rawStatus === 403 || lower.includes('permission_denied')) {
    return {
      status: rawStatus === 401 ? 401 : 403,
      code: 'PERMISSION_DENIED',
      message: 'Gemini rejected the server API key. Verify permissions in Settings > Secrets.',
    };
  }
  if (rawStatus === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'The selected Gemini model is unavailable. Switch models in Settings.',
    };
  }
  if (rawStatus === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Gemini quota or rate limit reached. Wait a moment or check your billing tier.',
    };
  }
  if (Number.isFinite(rawStatus) && rawStatus >= 400 && rawStatus <= 599) {
    return {
      status: rawStatus,
      code: 'UPSTREAM_ERROR',
      message: 'Gemini returned an error while processing your request. Please try again.',
    };
  }
  return {
    status: 502,
    code: 'NETWORK_ERROR',
    message: 'Could not reach Gemini. Check server connectivity and try again.',
  };
}

function parseStructuredReply(rawText: string): {
  reply: string;
  emotion: string;
  actions: Record<string, unknown>[];
} {
  const trimmed = rawText.trim();
  try {
    const parsed = JSON.parse(trimmed) as {
      reply?: unknown;
      emotion?: unknown;
      actions?: unknown;
    };
    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : trimmed;
    const emotion =
      typeof parsed.emotion === 'string' && ALLOWED_EMOTIONS.has(parsed.emotion)
        ? parsed.emotion
        : 'neutral';
    const actions = Array.isArray(parsed.actions)
      ? parsed.actions
          .slice(0, 6)
          .map(sanitizeAction)
          .filter((a): a is Record<string, unknown> => a !== null)
      : [];
    return { reply, emotion, actions };
  } catch {
    return { reply: trimmed, emotion: 'neutral', actions: [] };
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Optional CORS allowlist for deployed HTTPS Android clients (never wildcard with credentials)
  const configuredOrigin = (process.env.ALLOWED_ORIGIN || '').trim();
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (configuredOrigin && origin === configuredOrigin) {
      res.setHeader('Access-Control-Allow-Origin', configuredOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configured: getConfiguredApiKey() !== null,
      defaultModel: DEFAULT_MODEL,
      supportedModels: Array.from(ALLOWED_MODELS),
      structuredActions: true,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/ultron/ask', async (req, res) => {
    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const requestedModel = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const platform = req.body?.platform === 'android' ? 'android' : 'web';

    if (!rawQuestion) {
      res.status(400).json({
        code: 'EMPTY_REQUEST',
        error: 'Please provide a question or command.',
      });
      return;
    }
    if (rawQuestion.length > 4000) {
      res.status(400).json({
        code: 'INPUT_TOO_LONG',
        error: 'Input is too long. Please keep your request under 4,000 characters.',
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI responses.',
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

    const nowStamp = new Date().toISOString();
    const composedInput = [
      `Client platform: ${platform}`,
      `Current UTC timestamp: ${nowStamp}`,
      contextLines.length > 0 ? `Recent conversation:\n${contextLines.join('\n\n')}` : '',
      `User request:\n${rawQuestion}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await ai.interactions.create({
        model,
        input: composedInput,
        system_instruction: SYSTEM_INSTRUCTION,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ACTION_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawOutput = (interaction.output_text ?? '').trim();
      if (!rawOutput) {
        res.status(502).json({
          code: 'EMPTY_RESPONSE',
          error: 'Gemini returned an empty response. Please try again.',
        });
        return;
      }

      const structured = parseStructuredReply(rawOutput);
      res.json({
        answer: structured.reply,
        reply: structured.reply,
        emotion: structured.emotion,
        actions: structured.actions,
        model,
      });
    } catch (error) {
      const info = classifyGeminiError(error);
      res.status(info.status).json({
        code: info.code,
        error: info.message,
      });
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
    const configured = getConfiguredApiKey() !== null;
    console.log(
      `ULTRON server listening on http://${HOST}:${PORT} (GEMINI_API_KEY: ${configured ? 'configured' : 'missing'}, default model: ${DEFAULT_MODEL})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start ULTRON server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
