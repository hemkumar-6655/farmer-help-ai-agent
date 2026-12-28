import { useState } from 'react';
import { ArrowRight, CloudSun, PhoneCall, Sprout, Store } from 'lucide-react';
import type { PageId } from '../types';

const HERO_IMAGE = '/src/assets/images/hero_andhra_farmland_1798433186409.jpg';

interface HomePageProps {
  onNavigate: (page: PageId) => void;
  onStartPrompt: (prompt: string) => void;
}

export function HomePage({ onNavigate, onStartPrompt }: HomePageProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const quickCards: Array<{
    id: PageId;
    title: string;
    telugu: string;
    desc: string;
    icon: typeof CloudSun;
  }> = [
    {
      id: 'weather',
      title: 'Weather Forecast',
      telugu: 'వాతావరణ సూచన',
      desc: 'Check live today and tomorrow rain chances, temperature, and humidity from Open-Meteo.',
      icon: CloudSun,
    },
    {
      id: 'crops',
      title: 'Crop Information',
      telugu: 'పంటల సమాచారం',
      desc: 'Explore season, soil, water requirements, and irrigation tips for six major crops.',
      icon: Sprout,
    },
    {
      id: 'markets',
      title: 'Market Prices',
      telugu: 'మార్కెట్ ధరలు',
      desc: 'Compare sample demonstration prices across Guntur, Tenali, and Narasaraopet markets.',
      icon: Store,
    },
    {
      id: 'officers',
      title: 'Agriculture Officers',
      telugu: 'వ్యవసాయ అధికారులు',
      desc: 'Find sample mandal agriculture officer contacts for field-level crop guidance.',
      icon: PhoneCall,
    },
  ];

  const sampleQuestions = [
    'రేపు నరసరావుపేటలో వర్షం పడుతుందా? నా మిర్చి పంటకు నీళ్లు పెట్టాలా?',
    'What is the soil and irrigation guide for Paddy?',
    'Compare sample Chilli prices in Guntur and Narasaraopet.',
    'Which pesticide should I spray on my chilli crop in Narasaraopet?',
  ];

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-xl overflow-hidden border border-[#DDE5DD] bg-[#173322] min-h-[360px] lg:min-h-[420px] flex items-end">
        {!imgFailed ? (
          <img
            src={HERO_IMAGE}
            alt="Sunlit green chilli and paddy farmland in Andhra Pradesh"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#143D25] via-[#1B5733] to-[#284E36]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0D2115]/90 via-[#0D2115]/50 to-[#0D2115]/15"
        />

        <div className="relative z-10 p-6 sm:p-8 lg:p-12 max-w-2xl space-y-4">
          <div className="text-xs font-medium text-[#CBE4D3] tracking-wide">
            Telugu &amp; English Agriculture Assistant
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold text-white leading-[1.12] tracking-tight">
            Smart Farming Starts With Better Information.
          </h2>
          <p className="text-[15px] sm:text-base text-[#E5F0E8] leading-relaxed max-w-xl">
            Your intelligent agriculture assistant for live weather forecasts, crop growing guides,
            sample market prices, and agriculture officer lookups — powered by real tool execution
            and independent safety checks.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] text-white font-semibold text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span>Start Chatting</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('weather')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white/95 hover:bg-white text-[#14231A] font-medium text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span>Check Live Weather</span>
            </button>
          </div>
        </div>
      </section>

      {/* Four Primary Services */}
      <section aria-labelledby="services-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h3 id="services-heading" className="font-display text-xl font-semibold text-[#14231A]">
            Core Agricultural Tools
          </h3>
          <p className="text-sm text-[#54685B]">
            Available directly or automatically selected inside AI Chat
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className="group text-left bg-white border border-[#DDE5DD] hover:border-[#1B6B3A]/50 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B3A]"
              >
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-[#EEF4EF] text-[#1B6B3A] flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="font-display font-semibold text-[#14231A] text-base">
                      {card.title}
                    </div>
                    <div className="text-xs text-[#54685B] mt-0.5">{card.telugu}</div>
                  </div>
                  <p className="text-sm text-[#405447] leading-relaxed">{card.desc}</p>
                </div>
                <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1B6B3A] group-hover:translate-x-0.5 transition-transform">
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Try asking directly */}
      <section aria-labelledby="try-heading" className="bg-white border border-[#DDE5DD] rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <h3 id="try-heading" className="font-display text-lg font-semibold text-[#14231A]">
            Try a Real Multi-Tool or Safety Question
          </h3>
          <p className="text-sm text-[#54685B]">
            Select any prompt below to open AI Chat and inspect the live tool execution trace.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sampleQuestions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onStartPrompt(q)}
              className="text-left p-4 rounded-lg border border-[#E2E8E2] bg-[#F7F9F7] hover:bg-[#EAF3EC] hover:border-[#1B6B3A]/40 transition-colors text-sm text-[#1F3327] leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B3A]"
            >
              {q}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
