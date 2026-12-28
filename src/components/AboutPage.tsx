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
          Farmer Helper is a bilingual (Telugu and English) smart agriculture assistant designed to
          help farmers make better daily decisions. It brings together live weather forecasts,
          practical crop growing guides, sample market price references, and demonstration
          agriculture officer contacts in one easy-to-use place.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#14231A]">
            How Farmer Helper Assists You
          </h3>
          <p className="text-sm text-[#344A3C] leading-relaxed">
            Ask questions naturally in Telugu or English — whether you want tomorrow&apos;s rainfall
            forecast for your town, irrigation timing for a specific crop, sample market rates, or
            an officer contact for your mandal. Farmer Helper combines relevant information into a
            clear, practical answer without requiring any technical commands.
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
            <li>Never recommends pesticide names, dosages, or chemical-mixing instructions.</li>
            <li>Detects chemical or pest-control questions and refers farmers to an agriculture officer.</li>
            <li>Protects against misleading prompts and keeps credentials strictly server-side.</li>
            <li>Never guarantees crop yield or farm profit.</li>
            <li>Clearly labels sample prices and fictional demonstration records.</li>
          </ul>
        </section>

        <section className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#14231A]">
            Data Sources &amp; Limitations
          </h3>
          <ul className="text-sm text-[#344A3C] space-y-2 list-disc pl-5 leading-relaxed">
            <li>
              <strong>Weather forecasts:</strong> Retrieved live from Open-Meteo with timestamps and
              clear error messages if a location is unavailable.
            </li>
            <li>
              <strong>Crop information:</strong> Curated reference guide covering six major crops in
              English and Telugu.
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
            No account registration is required. Each browser uses an isolated session identifier so
            one farmer&apos;s chat history is kept separate from another&apos;s, and you can clear
            your conversation at any time from the AI Chat page.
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
              {health ? `Checked ${formatDateTime(health.timestamp)}` : 'Live availability check'}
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
                <span>Application Service</span>
                {renderStatusIcon(health.services.backend.status)}
              </div>
              <div className="text-xs text-[#54685B]">{health.services.backend.message}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>Data Bridge</span>
                {renderStatusIcon(health.services.assistant_bridge.status)}
              </div>
              <div className="text-xs text-[#54685B]">{health.services.assistant_bridge.message}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>AI Assistant</span>
                {renderStatusIcon(health.services.gemini_api.status)}
              </div>
              <div className="text-xs text-[#54685B]">{health.services.gemini_api.message}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>Live Weather</span>
                {renderStatusIcon(health.services.weather_api.status)}
              </div>
              <div className="text-xs text-[#54685B]">{health.services.weather_api.message}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-[#14231A]">
                <span>Crop &amp; Market Data</span>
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
