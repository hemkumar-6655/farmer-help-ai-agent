import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ServiceHealth } from '../types';
import { formatDateTime } from '../utils/session';

export function AboutPage() {
  const [health, setHealth] = useState<ServiceHealth | null>(null);
  const [checking, setChecking] = useState(false);

  const checkHealth = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = (await res.json()) as ServiceHealth;
        setHealth(data);
      }
    } catch {
      setHealth(null);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void checkHealth();
  }, []);

  const renderStatusIcon = (status: string) => {
    if (status === 'ok' || status === 'healthy') {
      return <CheckCircle2 className="w-4 h-4 text-[#1B6B3A] shrink-0" aria-hidden="true" />;
    }
    if (status === 'degraded' || status === 'unconfigured') {
      return <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />;
    }
    return <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />;
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-3">
        <h2 className="font-display text-2xl font-bold text-[#14231A]">
          About Farmer Helper
        </h2>
        <p className="text-sm text-[#344A3C] leading-relaxed max-w-3xl">
          Farmer Helper is a bilingual (Telugu and English) smart agriculture assistant built for
          Problem Statement 7 of the Agentic AI Workshop. It combines live Open-Meteo weather
          forecasts, structured crop growing guides, sample market prices, and fictional officer
          demonstration records behind a real Model Context Protocol (MCP) tool server and
          independent safety guardrails.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#14231A]">
            How MCP &amp; Gemini Tool Selection Work
          </h3>
          <p className="text-sm text-[#344A3C] leading-relaxed">
            When you send a message in AI Chat, the backend connects to the MCP server endpoint
            over HTTP JSON-RPC 2.0, discovers the four available tool schemas dynamically
            (<code className="font-mono text-xs bg-[#F3F6F3] px-1 py-0.5 rounded">get_weather</code>,{' '}
            <code className="font-mono text-xs bg-[#F3F6F3] px-1 py-0.5 rounded">get_crop_info</code>,{' '}
            <code className="font-mono text-xs bg-[#F3F6F3] px-1 py-0.5 rounded">get_market_price</code>,{' '}
            <code className="font-mono text-xs bg-[#F3F6F3] px-1 py-0.5 rounded">find_officer</code>),
            and gives those schemas to Gemini. Gemini independently chooses which tool or
            combination of tools to invoke without hardcoded routing rules.
          </p>
        </section>

        <section className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1B6B3A]" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#14231A]">
              Independent Safety Guardrails
            </h3>
          </div>
          <ul className="text-sm text-[#344A3C] space-y-2 list-disc pl-5 leading-relaxed">
            <li>Never recommends pesticide names, dosages, or chemical spraying instructions.</li>
            <li>Automatically detects pesticide queries and refers farmers to an agriculture officer.</li>
            <li>Blocks prompt injection and secret-extraction attempts before tool execution.</li>
            <li>Never guarantees crop yield or farm profit.</li>
            <li>Validates outputs so API keys stay strictly server-side.</li>
          </ul>
        </section>

        <section className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#14231A]">
            Data Sources &amp; Limitations
          </h3>
          <ul className="text-sm text-[#344A3C] space-y-2 list-disc pl-5 leading-relaxed">
            <li>
              <strong>Weather forecasts:</strong> Retrieved live from Open-Meteo Geocoding and
              Forecast APIs with timestamps and graceful error handling.
            </li>
            <li>
              <strong>Crop information:</strong> Loaded from <code className="font-mono text-xs">data/crops.json</code> covering 6 crops.
            </li>
            <li>
              <strong>Market prices:</strong> Sample demonstration prices only — never represented
              as live market rates.
            </li>
            <li>
              <strong>Officer directory:</strong> Fictional sample demonstration records only — not
              real government contact details.
            </li>
          </ul>
        </section>

        <section className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#14231A]">
            Privacy &amp; Sessions
          </h3>
          <p className="text-sm text-[#344A3C] leading-relaxed">
            No account registration is required for the public assistant. Each browser uses an
            isolated random session identifier so one farmer&apos;s chat history is not shown to
            another, and you can clear your conversation at any time from the AI Chat page.
            All API credentials remain strictly on the server.
          </p>
        </section>
      </div>

      {/* Live Health Check Panel */}
      <section className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#14231A]">
              Live Service Status
            </h3>
            <p className="text-xs text-[#54685B]">
              {health ? `Checked ${formatDateTime(health.timestamp)}` : 'Live health check via /api/health'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D2DCD2] text-xs font-medium text-[#2A3F32] hover:bg-[#F3F6F3] disabled:opacity-50 whitespace-nowrap self-start"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh checks</span>
          </button>
        </div>

        {health ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>Backend API</span>
                {renderStatusIcon(health.services.backend.status)}
              </div>
              <div className="text-xs text-[#54685B]">{health.services.backend.message}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>MCP Tool Server</span>
                {renderStatusIcon(health.services.mcp_server.status)}
              </div>
              <div className="text-xs text-[#54685B]">
                {health.services.mcp_server.tool_count !== undefined
                  ? `${health.services.mcp_server.tool_count} tools · ${health.services.mcp_server.transport}`
                  : health.services.mcp_server.message}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>Gemini AI Agent</span>
                {renderStatusIcon(health.services.gemini_api.status)}
              </div>
              <div className="text-xs text-[#54685B]">{health.services.gemini_api.message}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>Open-Meteo Weather</span>
                {renderStatusIcon(health.services.weather_api.status)}
              </div>
              <div className="text-xs text-[#54685B]">{health.services.weather_api.message}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>JSON Datasets</span>
                {renderStatusIcon(health.services.database.status)}
              </div>
              <div className="text-xs text-[#54685B] tabular-nums">
                {health.services.database.crops} crops · {health.services.database.market_records} sample prices ·{' '}
                {health.services.database.officers} sample officers
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[#54685B]">Checking service availability…</p>
        )}
      </section>
    </div>
  );
}
