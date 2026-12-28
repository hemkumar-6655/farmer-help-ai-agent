import { useState, type ReactNode } from 'react';
import {
  CloudSun,
  Home,
  Info,
  Menu,
  MessageSquare,
  PhoneCall,
  Sprout,
  Store,
  X,
} from 'lucide-react';
import type { PageId } from '../types';

interface NavItem {
  id: PageId;
  label: string;
  teluguLabel: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', teluguLabel: 'హోమ్', icon: Home },
  { id: 'chat', label: 'AI Chat', teluguLabel: 'AI చాట్', icon: MessageSquare },
  { id: 'weather', label: 'Weather', teluguLabel: 'వాతావరణం', icon: CloudSun },
  { id: 'crops', label: 'Crop Info', teluguLabel: 'పంట వివరాలు', icon: Sprout },
  { id: 'markets', label: 'Market Prices', teluguLabel: 'మార్కెట్ ధరలు', icon: Store },
  { id: 'officers', label: 'Officers', teluguLabel: 'వ్యవసాయ అధికారులు', icon: PhoneCall },
  { id: 'about', label: 'About & Safety', teluguLabel: 'గురించి & భద్రత', icon: Info },
];

const PAGE_TITLES: Record<PageId, string> = {
  home: 'Overview',
  chat: 'AI Assistant',
  weather: 'Live Weather Forecast',
  crops: 'Crop Information',
  markets: 'Sample Market Prices',
  officers: 'Agriculture Officers',
  about: 'About & Safety',
  admin: 'Admin Console',
};

interface LayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  children: ReactNode;
}

export function Layout({ activePage, onNavigate, children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelect = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F7F9F7] text-[#14231A]">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[#DDE5DD] bg-white sticky top-0 h-screen"
      >
        <div className="h-16 px-6 flex items-center border-b border-[#E8EEE8]">
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B3A] rounded-md"
          >
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#1B6B3A] text-white shrink-0">
              <Sprout className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-display font-bold text-[17px] tracking-tight text-[#14231A] whitespace-nowrap">
              Farmer Helper
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B3A] ${
                  isActive
                    ? 'bg-[#EAF3EC] text-[#14532D] font-semibold'
                    : 'text-[#405447] hover:bg-[#F3F6F3] hover:text-[#14231A] font-medium'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#1B6B3A]' : 'text-[#5A7062]'}`}
                  aria-hidden="true"
                />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-6 py-4 border-t border-[#E8EEE8] text-xs text-[#54685B] leading-relaxed space-y-2">
          <div>
            <div className="font-medium text-[#2A3F32]">Telugu &amp; English</div>
            <div>Open-Meteo live weather · Workshop dataset</div>
          </div>
          <button
            type="button"
            onClick={() => handleSelect('admin')}
            aria-current={activePage === 'admin' ? 'page' : undefined}
            className={`text-xs font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B3A] rounded ${
              activePage === 'admin' ? 'text-[#14532D] font-semibold' : 'text-[#5A7062]'
            }`}
          >
            Admin
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 bg-[#14231A]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-white h-full flex flex-col border-r border-[#DDE5DD]">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E8EEE8]">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#1B6B3A] text-white">
                  <Sprout className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="font-display font-bold text-base text-[#14231A]">
                  Farmer Helper
                </span>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-[#405447] hover:bg-[#F3F6F3] min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm transition-colors text-left min-h-[44px] ${
                      isActive
                        ? 'bg-[#EAF3EC] text-[#14532D] font-semibold'
                        : 'text-[#405447] hover:bg-[#F3F6F3] font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">{item.label}</span>
                    <span className="ml-auto text-xs text-[#6B7E71]">{item.teluguLabel}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Header (single compact row, ≤ 64px) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur border-b border-[#DDE5DD] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#2A3F32] hover:bg-[#F3F6F3] min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#5A7062] hidden sm:inline whitespace-nowrap">
                Farmer Helper
              </span>
              <span className="text-[#A4B3A8] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-[#14231A] text-base truncate whitespace-nowrap">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activePage !== 'chat' && (
              <button
                type="button"
                onClick={() => handleSelect('chat')}
                className="px-4 py-2 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B3A] focus-visible:ring-offset-2"
              >
                Start Chatting
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="border-t border-[#E2E8E2] bg-white px-4 py-4 lg:px-8 text-xs text-[#54685B] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>Farmer Helper — Smart Agriculture Assistant</div>
          <div className="flex items-center gap-3 flex-wrap">
            <span>Weather: Open-Meteo</span>
            <span aria-hidden="true">·</span>
            <span>Market &amp; Officer entries are sample data</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => handleSelect('about')}
              className="text-[#1B6B3A] hover:underline font-medium"
            >
              Safety &amp; Disclaimers
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => handleSelect('admin')}
              className="text-[#5A7062] hover:text-[#14231A] hover:underline font-medium"
            >
              Admin
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
