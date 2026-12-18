export type SubscriptionPlan = 'free' | 'standard' | 'standard_annual' | 'premium' | 'premium_annual' | 'lifetime';

export interface RaceHistory {
  /** TUR 13: softCalibrateFromResults tarafından eklenen yapay kayıt; gerçek geçmiş değildir. */
  synthetic?: boolean;
  date: string;
  position: number; // 1 = 1st, 2 = 2nd, etc. (0 or null for did not finish/unplaced)
  trackCondition: 'firm' | 'good' | 'soft' | 'heavy';
  trackType: 'Çim' | 'Kum' | 'Sentetik';
  distance: number; // in meters
}

export interface Gallop {
  date: string;
  distance: number;
  timeSeconds: number;
  rating: number; // 1-10
}

export interface HorseCondition {
  fitness: number; // 0-100
  stamina: number; // 0-100
  injuryRisk: number; // 0-100
  muscleTone: 'Mükemmel' | 'İyi' | 'Orta' | 'Zayıf';
}

export interface BettingHistory {
  openingOdds: number;
  closingOdds: number;
  volume: 'Yüksek' | 'Orta' | 'Düşük';
  trend: 'Düşüyor' | 'Yükseliyor' | 'Sabit';
}

export interface Horse {
  id: string;
  name: string;
  age: number;
  /** TJK age / sex / colour cell, e.g. "2y k a" */
  ageStr?: string;
  jockey: string;
  trainer: string;
  weight: number; // in kg
  preferredTrack: 'firm' | 'good' | 'soft' | 'heavy';
  preferredTrackType: 'Çim' | 'Kum' | 'Sentetik';
  history: RaceHistory[];
  imageUrl: string;
  gallops: Gallop[];
  condition: HorseCondition;
  bettingHistory: BettingHistory;
  agf?: number;
  liveOdds?: number;
  /** TJK Son6 form string, e.g. "123451" */
  lastSix?: string;
  /** TJK program number */
  programNo?: number;
  /** TUR 13: sonuç arşivinden (ve runs.json) türetilmiş gerçek son koşular, yeniden eskiye. */
  pastRaces?: PastRace[];
  /** TJK start (gate) number — 'St' column */
  gateNumber?: number;
  /** 'DS' Tercihli Start */
  preferredStart?: boolean;
  scratched?: boolean;
}

export interface Trophy {
  id: string;
  name: string;
  year: number;
}

export interface Jockey {
  id: string;
  name: string;
  avatarUrl: string;
  experienceYears: number;
  winRate: number; // percentage
  totalRaces: number;
  trophies: Trophy[];
  recentHorses: string[]; // names of horses they ride
  hippodromeId?: string;
  isApprentice?: boolean;
  weightAllowance?: number; // in kg (e.g. 3 or 4)
}

export interface RiskAnalysis {
  horseId: string;
  horseName: string;
  riskScore: number; // 0-100 (Higher = more risky/volatile)
  confidenceScore: number; // 0-100 (Higher = more confident in our analysis based on available data)
  rewardPotential: number; // 0-100 (Higher = better potential payout relative to risk)
  /** true when the horse has no real past-race data (no TJK history, no Son6) — UI must show an empty state, not numbers. */
  noData?: boolean;
  dataSource?: 'history' | 'lastSix' | 'none';
  runsCount?: number;
  explanation: RiskExplanation;
}

export interface RiskExplanation {
  summary: string;
  pros: string[];
  cons: string[];
}

export interface Race {
  id: string;
  hippodromeId: string;
  datetime: string;
  name: string;
  condition: string;
  distance: number;
  trackType: 'Çim' | 'Kum' | 'Sentetik';
  prize: number;
  horseIds: string[];
}

/** TUR 13: at detay kartındaki geçmiş koşu satırı. Eksik alan null kalır, uydurulmaz. */
export interface PastRace {
  date: string;
  hippodrome: string | null;
  raceNo: number | null;
  distance: number | null;
  position: number | null;
  top3: { position: number; name: string; programNo: number | null }[];
  fieldSize: number | null;
  source: 'archive' | 'runs';
}
