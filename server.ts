import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { runFarmerHelperAgent } from './server/agent.ts';
import {
  getDatabaseStats,
  loadCrops,
  loadMarketPrices,
  loadOfficers,
} from './server/data.ts';
import { createMcpRouter, discoverMcpTools } from './server/mcp.ts';
import {
  appendSessionMessages,
  clearSessionMessages,
  getSessionMessages,
  isValidSessionId,
} from './server/store.ts';
import {
  checkWeatherApiHealth,
  fetchWeatherForecast,
  WeatherError,
} from './server/weather.ts';
import type { ChatMessage, ServiceHealth } from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX_PER_MINUTE || 40);

const ipBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || 'local';
  const now = Date.now();
  const bucket = ipBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    ipBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    res.status(429).json({
      error: 'Too many requests. Please wait a minute and try again.',
    });
    return;
  }
  bucket.count += 1;
  next();
}

function getInternalMcpUrl(): string {
  const configured = process.env.MCP_SERVER_URL?.trim();
  if (configured) return configured;
  return `http://127.0.0.1:${PORT}/mcp`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Basic safe headers (avoid X-Frame-Options so AI Studio iframe preview works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Genuine MCP JSON-RPC 2.0 server endpoint
  app.use('/mcp', createMcpRouter());

  // Health monitoring endpoint (no secrets exposed)
  app.get('/api/health', async (_req, res) => {
    const mcpUrl = getInternalMcpUrl();
    let mcpStatus: ServiceHealth['services']['mcp_server'];
    try {
      const tools = await discoverMcpTools(mcpUrl);
      mcpStatus = {
        status: 'ok',
        message: 'MCP HTTP server reachable.',
        tool_count: tools.length,
        transport: 'HTTP JSON-RPC 2.0',
      };
    } catch {
      mcpStatus = {
        status: 'error',
        message: 'MCP server did not respond to tools/list.',
        transport: 'HTTP JSON-RPC 2.0',
      };
    }

    let dbStatus: ServiceHealth['services']['database'];
    try {
      const stats = getDatabaseStats();
      dbStatus = {
        status: 'ok',
        message: 'Agricultural JSON datasets loaded.',
        ...stats,
      };
    } catch {
      dbStatus = {
        status: 'error',
        message: 'Could not read JSON datasets.',
        crops: 0,
        market_records: 0,
        officers: 0,
      };
    }

    const weatherStatus = await checkWeatherApiHealth();
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-helium';

    const geminiStatus: ServiceHealth['services']['gemini_api'] = geminiConfigured
      ? { status: 'ok', message: 'Server-side Gemini API key is configured.', model }
      : { status: 'unconfigured', message: 'Gemini API key is not set in server environment.', model };

    const overall: ServiceHealth['status'] =
      mcpStatus.status === 'error' || dbStatus.status === 'error'
        ? 'unavailable'
        : weatherStatus.status === 'degraded' || geminiStatus.status !== 'ok'
          ? 'degraded'
          : 'healthy';

    const payload: ServiceHealth = {
      status: overall,
      timestamp: new Date().toISOString(),
      services: {
        backend: { status: 'ok', message: 'Express API server is running.' },
        mcp_server: mcpStatus,
        gemini_api: geminiStatus,
        weather_api: weatherStatus,
        database: dbStatus,
      },
    };
    res.json(payload);
  });

  // Live weather endpoint (Open-Meteo)
  app.get('/api/weather', rateLimit, async (req, res) => {
    const place = typeof req.query.place === 'string' ? req.query.place : '';
    try {
      const forecast = await fetchWeatherForecast(place);
      res.json(forecast);
    } catch (err) {
      if (err instanceof WeatherError) {
        const status = err.code === 'LOCATION_NOT_FOUND' ? 404 : err.code === 'INVALID_LOCATION' ? 400 : 502;
        res.status(status).json({
          code: err.code,
          error: err.message,
          telugu_error: err.teluguMessage,
        });
        return;
      }
      res.status(502).json({
        error: 'Unable to retrieve live weather forecast right now.',
        telugu_error: 'లైవ్ వాతావరణ సమాచారం పొందలేకపోయాము.',
      });
    }
  });

  // Crop information dataset endpoint
  app.get('/api/crops', (req, res) => {
    try {
      const crops = loadCrops();
      const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const filtered = query
        ? crops.filter(
            (c) =>
              c.name.toLowerCase().includes(query) ||
              c.telugu_name.includes(query) ||
              c.season.toLowerCase().includes(query) ||
              c.soil.toLowerCase().includes(query)
          )
        : crops;
      res.json({ crops: filtered });
    } catch {
      res.status(500).json({ error: 'Unable to load crops dataset.' });
    }
  });

  // Sample market prices endpoint
  app.get('/api/markets', (req, res) => {
    try {
      const data = loadMarketPrices();
      const crop = typeof req.query.crop === 'string' ? req.query.crop.trim().toLowerCase() : '';
      const market = typeof req.query.market === 'string' ? req.query.market.trim().toLowerCase() : '';
      const filtered = data.records.filter((r) => {
        const cOk = !crop || crop === 'all' || r.crop.toLowerCase() === crop;
        const mOk = !market || market === 'all' || r.market.toLowerCase() === market;
        return cOk && mOk;
      });
      res.json({
        ...data,
        records: filtered,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load sample market prices dataset.' });
    }
  });

  // Fictional demonstration officers endpoint
  app.get('/api/officers', (req, res) => {
    try {
      const data = loadOfficers();
      const q = typeof req.query.mandal === 'string' ? req.query.mandal.trim().toLowerCase() : '';
      const filtered = q
        ? data.officers.filter(
            (o) =>
              o.mandal.toLowerCase().includes(q) ||
              o.telugu_mandal.includes(q) ||
              o.district.toLowerCase().includes(q)
          )
        : data.officers;
      res.json({
        ...data,
        officers: filtered,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load officer demonstration records.' });
    }
  });

  // Session chat history endpoints
  app.get('/api/sessions/:sessionId', (req, res) => {
    const sessionId = req.params.sessionId;
    if (!isValidSessionId(sessionId)) {
      res.status(400).json({ error: 'Invalid session identifier.' });
      return;
    }
    res.json({ messages: getSessionMessages(sessionId) });
  });

  app.delete('/api/sessions/:sessionId', (req, res) => {
    const sessionId = req.params.sessionId;
    if (!isValidSessionId(sessionId)) {
      res.status(400).json({ error: 'Invalid session identifier.' });
      return;
    }
    clearSessionMessages(sessionId);
    res.json({ ok: true });
  });

  // Autonomous Gemini AI Agent endpoint
  app.post('/api/chat', rateLimit, async (req, res) => {
    const body = req.body as { message?: unknown; sessionId?: unknown };
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const message = typeof body.message === 'string' ? body.message : '';

    if (!isValidSessionId(sessionId)) {
      res.status(400).json({ error: 'Valid sessionId is required.' });
      return;
    }

    const history = getSessionMessages(sessionId);
    const mcpUrl = getInternalMcpUrl();

    const agentResult = await runFarmerHelperAgent(message, history, mcpUrl);

    const nowIso = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: message.trim(),
      language: agentResult.language,
      timestamp: nowIso,
    };
    const assistantMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      content: agentResult.reply,
      language: agentResult.language,
      timestamp: new Date().toISOString(),
      trace: agentResult.trace,
      guardrail_blocked: agentResult.guardrail_blocked,
      error: agentResult.error,
    };

    const updatedHistory = appendSessionMessages(sessionId, [userMsg, assistantMsg]);

    res.json({
      message: assistantMsg,
      messages: updatedHistory,
    });
  });

  // Serve Vite in dev or built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Farmer Helper server listening on http://localhost:${PORT}`);
    console.log(`MCP endpoint available at ${getInternalMcpUrl()}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Farmer Helper server:', err);
  process.exit(1);
});
