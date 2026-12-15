/**
 * QA harness (yalnız yerel/dev): BettingTicketSimulation'ı 13.10.2026 gerçek TJK
 * program fixture'ı ile, giriş yapmadan render eder. Prod build'e girmez (vite build yalnız index.html).
 */
import { createRoot } from 'react-dom/client';
import '../src/index.css';
import { LanguageProvider } from '../src/context/LanguageContext';
import { BettingTicketSimulation } from '../src/components/BettingTicket';
import fx from '../src/utils/__fixtures__/daily-program-2026-10-13.json';

const races = (fx as any).races;
const allHorses = (fx as any).horses;
const raceIdx = Number(new URLSearchParams(location.search).get('race') || 0);
const race = races[raceIdx];
const horses = race.horseIds.map((id: string) => allHorses.find((h: any) => h.id === id)).filter(Boolean);
const Any = BettingTicketSimulation as any;

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: 16 }}>
      <Any horses={horses} selectedRace={race} races={races} allHorses={allHorses} jockeys={[]} recentResults={[]} />
    </div>
  </LanguageProvider>,
);
