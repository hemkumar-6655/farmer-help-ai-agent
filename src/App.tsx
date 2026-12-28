import { useState } from 'react';
import { AboutPage } from './components/AboutPage';
import { AdminMcpPage } from './components/AdminMcpPage';
import { ChatPage } from './components/ChatPage';
import { CropsPage } from './components/CropsPage';
import { HomePage } from './components/HomePage';
import { Layout } from './components/Layout';
import { MarketsPage } from './components/MarketsPage';
import { OfficersPage } from './components/OfficersPage';
import { WeatherPage } from './components/WeatherPage';
import type { PageId } from './types';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('home');
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  const handleStartPrompt = (prompt: string) => {
    setPendingPrompt(prompt);
    setActivePage('chat');
  };

  return (
    <Layout activePage={activePage} onNavigate={setActivePage}>
      {activePage === 'home' && (
        <HomePage onNavigate={setActivePage} onStartPrompt={handleStartPrompt} />
      )}
      {activePage === 'chat' && (
        <ChatPage
          initialPrompt={pendingPrompt}
          onConsumeInitialPrompt={() => setPendingPrompt(null)}
        />
      )}
      {activePage === 'weather' && <WeatherPage />}
      {activePage === 'crops' && <CropsPage />}
      {activePage === 'markets' && <MarketsPage />}
      {activePage === 'officers' && <OfficersPage />}
      {activePage === 'about' && <AboutPage />}
      {activePage === 'admin' && <AdminMcpPage />}
    </Layout>
  );
}
