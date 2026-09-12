import { Horse, Jockey, Race } from '../types';

export interface Hippodrome {
  id: string;
  country: string;
  name: string;
  city: string;
  lat?: number;
  lng?: number;
}

export const HIPPODROMES: Hippodrome[] = [
  { id: 'tr_ist', country: 'Türkiye', name: 'Veliefendi Hipodromu', city: 'İstanbul', lat: 40.9858, lng: 28.8872 },
  { id: 'tr_ank', country: 'Türkiye', name: '75. Yıl Hipodromu', city: 'Ankara', lat: 39.9547, lng: 32.8464 },
  { id: 'tr_izm', country: 'Türkiye', name: 'Şirinyer Hipodromu', city: 'İzmir', lat: 38.3842, lng: 27.1467 },
  { id: 'tr_ada', country: 'Türkiye', name: 'Yeşiloba Hipodromu', city: 'Adana', lat: 36.9833, lng: 35.3333 },
  { id: 'tr_bur', country: 'Türkiye', name: 'Osmangazi Hipodromu', city: 'Bursa', lat: 40.2333, lng: 29.0000 },
  { id: 'tr_san', country: 'Türkiye', name: 'Şanlıurfa Hipodromu', city: 'Şanlıurfa', lat: 37.1667, lng: 38.7997 },
  { id: 'tr_ela', country: 'Türkiye', name: 'Elazığ Hipodromu', city: 'Elazığ', lat: 38.6800, lng: 39.2200 },
  { id: 'tr_diy', country: 'Türkiye', name: 'Diyarbakır Hipodromu', city: 'Diyarbakır', lat: 37.9100, lng: 40.2300 },
  { id: 'tr_koc', country: 'Türkiye', name: 'Kartepe Hipodromu', city: 'Kocaeli', lat: 40.7600, lng: 30.0000 },
  { id: 'tr_ant', country: 'Türkiye', name: 'Antalya Hipodromu', city: 'Antalya', lat: 36.9081, lng: 30.6956 },
  { id: 'uk_ascot', country: 'İngiltere', name: 'Ascot Racecourse', city: 'Ascot', lat: 51.4158, lng: -0.6728 },
  { id: 'uk_eps', country: 'İngiltere', name: 'Epsom Downs', city: 'Epsom', lat: 51.3090, lng: -0.2520 },
  { id: 'uk_new', country: 'İngiltere', name: 'Newmarket Racecourse', city: 'Newmarket', lat: 52.2410, lng: 0.3800 },
  { id: 'ger_baden', country: 'Almanya', name: 'Baden-Baden Racetrack', city: 'Baden-Baden', lat: 48.7904, lng: 8.1633 },
  { id: 'ger_hop', country: 'Almanya', name: 'Hoppegarten Racecourse', city: 'Berlin', lat: 52.5186, lng: 13.6661 },
  { id: 'esp_zar', country: 'İspanya', name: 'Hipódromo de la Zarzuela', city: 'Madrid', lat: 40.4578, lng: -3.7533 },
  { id: 'fra_long', country: 'Fransa', name: 'ParisLongchamp', city: 'Paris', lat: 48.8572, lng: 2.2333 },
  { id: 'fra_cha', country: 'Fransa', name: 'Chantilly Racecourse', city: 'Chantilly', lat: 49.1925, lng: 2.4770 },
  { id: 'ita_cap', country: 'İtalya', name: 'Capannelle Racecourse', city: 'Rome', lat: 41.8157, lng: 12.5694 },
  { id: 'irl_cur', country: 'İrlanda', name: 'Curragh Racecourse', city: 'Kildare', lat: 53.1558, lng: -6.8458 },
  { id: 'usa_chu', country: 'Amerika', name: 'Churchill Downs', city: 'Louisville', lat: 38.2045, lng: -85.7729 },
  { id: 'ksa_kaa', country: 'Suudi Arabistan', name: 'King Abdulaziz Racetrack', city: 'Riyadh', lat: 24.9667, lng: 46.7554 },
  { id: 'qat_ray', country: 'Katar', name: 'Al Rayyan Racecourse', city: 'Doha', lat: 25.2917, lng: 51.4333 },
  { id: 'uae_mey', country: 'BAE', name: 'Meydan Racecourse', city: 'Dubai', lat: 25.1561, lng: 55.3023 },
  { id: 'irn_gon', country: 'İran', name: 'Gonbad-e Kavus Racetrack', city: 'Gonbad-e Kavus', lat: 37.2435, lng: 55.1534 },
  { id: 'ind_mah', country: 'Hindistan', name: 'Mahalaxmi Racecourse', city: 'Mumbai', lat: 18.9818, lng: 72.8152 },
  { id: 'chn_st', country: 'Çin', name: 'Sha Tin Racecourse', city: 'Hong Kong', lat: 22.3980, lng: 114.2046 },
  { id: 'aus_fle', country: 'Avustralya', name: 'Flemington Racecourse', city: 'Melbourne', lat: -37.7885, lng: 144.9157 },
];

export const INTERNATIONAL_JOCKEYS: (Jockey & { hippodromeId: string })[] = [
  {
    hippodromeId: 'uk_ascot', id: 'j_uk1', name: 'W. Buick', experienceYears: 18, totalRaces: 3200, winRate: 21.4,
    avatarUrl: 'https://images.unsplash.com/photo-1544723795-3cj3a4f6cfc7?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Hurricane Lane', 'Adayar'], trophies: [{ id: 't_uk1', name: 'Epsom Derby', year: 2021 }]
  },
  {
    hippodromeId: 'fra_long', id: 'j_fr1', name: 'C. Soumillon', experienceYears: 25, totalRaces: 5100, winRate: 19.8,
    avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Zarkava', 'Tarnawa'], trophies: [{ id: 't_fr1', name: 'Prix de l\'Arc de Triomphe', year: 2020 }]
  },
  {
    hippodromeId: 'usa_chu', id: 'j_us1', name: 'J. Ortiz', experienceYears: 12, totalRaces: 2200, winRate: 18.5,
    avatarUrl: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Early Voting', 'Good Magic'], trophies: [{ id: 't_us1', name: 'Kentucky Derby', year: 2022 }]
  },
  {
    hippodromeId: 'uae_mey', id: 'j_uae1', name: 'L. Dettori', experienceYears: 35, totalRaces: 8000, winRate: 25.1,
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Country Grammer', 'Dubai Millennium'], trophies: [{ id: 't_uae1', name: 'Dubai World Cup', year: 2022 }]
  },
  {
    hippodromeId: 'aus_fle', id: 'j_aus1', name: 'J. McDonald', experienceYears: 16, totalRaces: 2900, winRate: 20.2,
    avatarUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Verry Elleegant', 'Nature Strip'], trophies: [{ id: 't_aus1', name: 'Melbourne Cup', year: 2021 }]
  },
  {
    hippodromeId: 'ger_baden', id: 'j_ger1', name: 'A. Starke', experienceYears: 20, totalRaces: 4200, winRate: 17.5,
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Danedream', 'Novellist'], trophies: [{ id: 't_ger1', name: 'Deutsches Derby', year: 2019 }]
  },
  {
    hippodromeId: 'esp_zar', id: 'j_esp1', name: 'J.L. Martinez', experienceYears: 18, totalRaces: 3100, winRate: 15.2,
    avatarUrl: 'https://images.unsplash.com/photo-1544723795-3cj3a4f6cfc7?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Noozhoh Canarias'], trophies: []
  },
  {
    hippodromeId: 'ksa_kaa', id: 'j_ksa1', name: 'C. Ospina', experienceYears: 14, totalRaces: 1500, winRate: 16.0,
    avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Emblem Road'], trophies: [{ id: 't_ksa1', name: 'Saudi Cup', year: 2022 }]
  },
  {
    hippodromeId: 'qat_ray', id: 'j_qat1', name: 'R. Thomas', experienceYears: 10, totalRaces: 1200, winRate: 14.5,
    avatarUrl: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Ebraz'], trophies: [{ id: 't_qat1', name: 'HH The Amir Sword', year: 2021 }]
  },
  {
    hippodromeId: 'irn_gon', id: 'j_irn1', name: 'A. Moradi', experienceYears: 8, totalRaces: 800, winRate: 11.2,
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Persian King (Local)'], trophies: []
  },
  {
    hippodromeId: 'ind_mah', id: 'j_ind1', name: 'S. Zervan', experienceYears: 12, totalRaces: 1600, winRate: 15.0,
    avatarUrl: 'https://images.unsplash.com/photo-1544723795-3cj3a4f6cfc7?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Quasar', 'Desert God'], trophies: [{ id: 't_ind1', name: 'Indian Derby', year: 2016 }]
  },
  {
    hippodromeId: 'chn_st', id: 'j_chn1', name: 'Z. Purton', experienceYears: 22, totalRaces: 6000, winRate: 18.9,
    avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Beauty Generation', 'Exultant'], trophies: [{ id: 't_chn1', name: 'Hong Kong Cup', year: 2020 }]
  },
  {
    hippodromeId: 'tr_ist', id: 'j1', name: 'H. Karataş', experienceYears: 30, totalRaces: 6500, winRate: 28.5,
    avatarUrl: 'https://images.unsplash.com/photo-1544723795-3cj3a4f6cfc7?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Bolt Pilotion', 'Burgas'], trophies: [{ id: 't1', name: 'Gazi Koşusu', year: 2022 }]
  },
  {
    hippodromeId: 'tr_ank', id: 'j2', name: 'G. Kocakaya', experienceYears: 15, totalRaces: 2400, winRate: 22.3,
    avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Long Runner', 'Mister Görkem'], trophies: [{ id: 't2', name: 'Cumhurbaşkanlığı Koşusu', year: 2021 }]
  },
  {
    hippodromeId: 'tr_izm', id: 'j3', name: 'Ö. Yıldırım', experienceYears: 18, totalRaces: 3500, winRate: 21.0,
    avatarUrl: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?auto=format&fit=crop&q=80&w=150',
    recentHorses: ['Call To Victory', 'Yamanlarbeyi'], trophies: [{ id: 't3', name: 'Ege Derbisi', year: 2021 }]
  }
];

export const INTERNATIONAL_HORSES: (Horse & { hippodromeId: string })[] = [
  // ... Keep extending horses similarly ...
  // UK
  {
    hippodromeId: 'uk_ascot', id: 'h_uk1', name: 'Baaeed', age: 4, jockey: 'W. Buick', trainer: 'W. Haggas', weight: 58,
    preferredTrack: 'good', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-09-01', position: 1, trackCondition: 'good', trackType: 'Çim', distance: 1600 }],
    gallops: [{ date: '2023-10-01', distance: 800, timeSeconds: 47.5, rating: 10 }],
    condition: { fitness: 98, stamina: 90, injuryRisk: 5, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 1.5, closingOdds: 1.2, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  // France
  {
    hippodromeId: 'fra_long', id: 'h_fr1', name: 'Treve', age: 5, jockey: 'C. Soumillon', trainer: 'C. Head-Maarek', weight: 56,
    preferredTrack: 'soft', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1598974357801-cbca100e65d3?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-10-01', position: 1, trackCondition: 'soft', trackType: 'Çim', distance: 2400 }],
    gallops: [{ date: '2023-10-15', distance: 1000, timeSeconds: 61.5, rating: 9 }],
    condition: { fitness: 95, stamina: 96, injuryRisk: 10, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 3.5, closingOdds: 2.8, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  // USA
  {
    hippodromeId: 'usa_chu', id: 'h_us1', name: 'Flightline', age: 4, jockey: 'J. Ortiz', trainer: 'J. Sadler', weight: 57,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1588610547000-845873919da0?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-11-05', position: 1, trackCondition: 'firm', trackType: 'Kum', distance: 2000 }],
    gallops: [{ date: '2023-10-05', distance: 1000, timeSeconds: 59.0, rating: 10 }],
    condition: { fitness: 100, stamina: 95, injuryRisk: 2, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 1.2, closingOdds: 1.05, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  // UAE
  {
    hippodromeId: 'uae_mey', id: 'h_uae1', name: 'Thunder Snow', age: 5, jockey: 'L. Dettori', trainer: 'S. bin Suroor', weight: 57,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1549479361-ec2eefd08f72?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-03-30', position: 1, trackCondition: 'firm', trackType: 'Kum', distance: 2000 }],
    gallops: [{ date: '2023-03-15', distance: 1200, timeSeconds: 73.0, rating: 9 }],
    condition: { fitness: 92, stamina: 94, injuryRisk: 8, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 4.5, closingOdds: 4.0, volume: 'Orta', trend: 'Sabit' }
  },
  // Australia
  {
    hippodromeId: 'aus_fle', id: 'h_aus1', name: 'Winx', age: 7, jockey: 'J. McDonald', trainer: 'C. Waller', weight: 57,
    preferredTrack: 'good', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1534067783941-51c9c238bd34?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-04-13', position: 1, trackCondition: 'good', trackType: 'Çim', distance: 2000 }],
    gallops: [{ date: '2023-04-01', distance: 800, timeSeconds: 46.5, rating: 10 }],
    condition: { fitness: 99, stamina: 98, injuryRisk: 1, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 1.1, closingOdds: 1.01, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  // Turkey (adapted)
  {
    hippodromeId: 'tr_ist', id: 'h_tr1', name: 'Call To Victory', age: 3, jockey: 'H. Karataş', trainer: 'A. Trainer', weight: 58,
    preferredTrack: 'good', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1534073828943-f801091bb18c?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-09-01', position: 1, trackCondition: 'good', trackType: 'Çim', distance: 1200 }],
    gallops: [{ date: '2023-10-01', distance: 800, timeSeconds: 48.5, rating: 9 }],
    condition: { fitness: 90, stamina: 85, injuryRisk: 10, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 2.5, closingOdds: 2.1, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  {
    hippodromeId: 'tr_ist', id: 'h_tr1_2', name: 'Mister Görkem', age: 4, jockey: 'G. Kocakaya', trainer: 'B. Trainer', weight: 59,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1576672843344-f01907a9d40c?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-08-15', position: 2, trackCondition: 'firm', trackType: 'Kum', distance: 1400 }],
    gallops: [{ date: '2023-09-01', distance: 1000, timeSeconds: 61.5, rating: 8 }],
    condition: { fitness: 88, stamina: 92, injuryRisk: 15, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 3.0, closingOdds: 3.5, volume: 'Orta', trend: 'Yükseliyor' }
  },
  {
    hippodromeId: 'tr_ist', id: 'h_tr1_3', name: 'Long Runner', age: 5, jockey: 'Ö. Yıldırım', trainer: 'M. Trainer', weight: 60,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1549479361-ec2eefd08f72?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-07-20', position: 1, trackCondition: 'firm', trackType: 'Kum', distance: 1600 }],
    gallops: [{ date: '2023-08-10', distance: 800, timeSeconds: 49.0, rating: 8 }],
    condition: { fitness: 92, stamina: 88, injuryRisk: 5, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 4.0, closingOdds: 3.8, volume: 'Orta', trend: 'Sabit' }
  },
  {
    hippodromeId: 'tr_ist', id: 'h_tr1_4', name: 'Hasafet', age: 4, jockey: 'A. Çelik', trainer: 'S. Trainer', weight: 58,
    preferredTrack: 'good', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1516245834210-c4c142787335?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-09-10', position: 3, trackCondition: 'good', trackType: 'Çim', distance: 2400 }],
    gallops: [{ date: '2023-08-25', distance: 1000, timeSeconds: 62.0, rating: 9 }],
    condition: { fitness: 94, stamina: 96, injuryRisk: 8, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 6.0, closingOdds: 5.5, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  {
    hippodromeId: 'tr_ist', id: 'h_tr1_5', name: 'Yamanlarbeyi', age: 6, jockey: 'T. Yıldız', trainer: 'E. Trainer', weight: 58,
    preferredTrack: 'firm', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1537210249814-b9a10a161ae4?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-06-15', position: 1, trackCondition: 'firm', trackType: 'Çim', distance: 1600 }],
    gallops: [{ date: '2023-06-01', distance: 1200, timeSeconds: 74.5, rating: 8 }],
    condition: { fitness: 91, stamina: 89, injuryRisk: 12, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 2.1, closingOdds: 2.0, volume: 'Orta', trend: 'Sabit' }
  },
  {
    hippodromeId: 'tr_ist', id: 'h_tr1_6', name: 'Finesse', age: 4, jockey: 'M. Kaya', trainer: 'M. Al Mulawah', weight: 57,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1551884831-bbf3cdc6469e?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-02-25', position: 1, trackCondition: 'firm', trackType: 'Kum', distance: 1800 }],
    gallops: [{ date: '2023-02-10', distance: 1000, timeSeconds: 61.2, rating: 9 }],
    condition: { fitness: 96, stamina: 92, injuryRisk: 7, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 10.0, closingOdds: 8.5, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  {
    hippodromeId: 'tr_ank', id: 'h_tr2', name: 'Long Runner', age: 4, jockey: 'G. Kocakaya', trainer: 'B. Trainer', weight: 60,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1528659613045-8c7af961023a?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-08-15', position: 1, trackCondition: 'firm', trackType: 'Kum', distance: 1600 }],
    gallops: [{ date: '2023-09-01', distance: 1000, timeSeconds: 61.5, rating: 8 }],
    condition: { fitness: 88, stamina: 92, injuryRisk: 15, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 3.0, closingOdds: 3.5, volume: 'Orta', trend: 'Yükseliyor' }
  },
  {
    hippodromeId: 'tr_izm', id: 'h_tr3', name: 'Yamanlarbeyi', age: 5, jockey: 'Ö. Yıldırım', trainer: 'M. Trainer', weight: 59,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1549479361-ec2eefd08f72?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-07-20', position: 2, trackCondition: 'firm', trackType: 'Kum', distance: 1400 }],
    gallops: [{ date: '2023-08-10', distance: 800, timeSeconds: 49.0, rating: 8 }],
    condition: { fitness: 92, stamina: 88, injuryRisk: 5, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 4.0, closingOdds: 3.8, volume: 'Orta', trend: 'Sabit' }
  },
  {
    hippodromeId: 'ger_baden', id: 'h_ger1', name: 'Danedream', age: 4, jockey: 'A. Starke', trainer: 'P. Schiergen', weight: 55,
    preferredTrack: 'good', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1588610547000-845873919da0?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-09-10', position: 1, trackCondition: 'good', trackType: 'Çim', distance: 2400 }],
    gallops: [{ date: '2023-08-25', distance: 1000, timeSeconds: 62.0, rating: 9 }],
    condition: { fitness: 94, stamina: 96, injuryRisk: 8, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 6.0, closingOdds: 5.5, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  {
    hippodromeId: 'esp_zar', id: 'h_esp1', name: 'Noozhoh Canarias', age: 6, jockey: 'J.L. Martinez', trainer: 'E. Leon', weight: 58,
    preferredTrack: 'firm', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1506190500388-3e9ef256247c?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-06-15', position: 1, trackCondition: 'firm', trackType: 'Çim', distance: 1600 }],
    gallops: [{ date: '2023-06-01', distance: 1200, timeSeconds: 74.5, rating: 8 }],
    condition: { fitness: 91, stamina: 89, injuryRisk: 12, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 2.1, closingOdds: 2.0, volume: 'Orta', trend: 'Sabit' }
  },
  {
    hippodromeId: 'ksa_kaa', id: 'h_ksa1', name: 'Emblem Road', age: 4, jockey: 'C. Ospina', trainer: 'M. Al Mulawah', weight: 57,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1598974357801-cbca100e65d3?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-02-25', position: 1, trackCondition: 'firm', trackType: 'Kum', distance: 1800 }],
    gallops: [{ date: '2023-02-10', distance: 1000, timeSeconds: 61.2, rating: 9 }],
    condition: { fitness: 96, stamina: 92, injuryRisk: 7, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 10.0, closingOdds: 8.5, volume: 'Yüksek', trend: 'Düşüyor' }
  },
  {
    hippodromeId: 'qat_ray', id: 'h_qat1', name: 'Ebraz', age: 7, jockey: 'R. Thomas', trainer: 'J. Smart', weight: 58,
    preferredTrack: 'good', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1456926631375-92c8ce872def?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-02-18', position: 3, trackCondition: 'good', trackType: 'Çim', distance: 2400 }],
    gallops: [{ date: '2023-02-01', distance: 1200, timeSeconds: 75.0, rating: 8 }],
    condition: { fitness: 89, stamina: 97, injuryRisk: 9, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 3.5, closingOdds: 4.0, volume: 'Düşük', trend: 'Yükseliyor' }
  },
  {
    hippodromeId: 'irn_gon', id: 'h_irn1', name: 'Persian King (Local)', age: 5, jockey: 'A. Moradi', trainer: 'H. Rostami', weight: 56,
    preferredTrack: 'firm', preferredTrackType: 'Kum', imageUrl: 'https://images.unsplash.com/photo-1588610547000-845873919da0?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-05-10', position: 2, trackCondition: 'firm', trackType: 'Kum', distance: 1400 }],
    gallops: [{ date: '2023-04-25', distance: 800, timeSeconds: 50.1, rating: 7 }],
    condition: { fitness: 85, stamina: 82, injuryRisk: 14, muscleTone: 'Orta' },
    bettingHistory: { openingOdds: 5.0, closingOdds: 5.0, volume: 'Düşük', trend: 'Sabit' }
  },
  {
    hippodromeId: 'ind_mah', id: 'h_ind1', name: 'Quasar', age: 6, jockey: 'S. Zervan', trainer: 'M. Narredu', weight: 58,
    preferredTrack: 'good', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1490237014491-8aa29811ea61?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-01-15', position: 1, trackCondition: 'good', trackType: 'Çim', distance: 2400 }],
    gallops: [{ date: '2023-01-01', distance: 1000, timeSeconds: 63.5, rating: 8 }],
    condition: { fitness: 93, stamina: 94, injuryRisk: 6, muscleTone: 'İyi' },
    bettingHistory: { openingOdds: 1.8, closingOdds: 1.6, volume: 'Orta', trend: 'Düşüyor' }
  },
  {
    hippodromeId: 'chn_st', id: 'h_chn1', name: 'Beauty Generation', age: 7, jockey: 'Z. Purton', trainer: 'J. Moore', weight: 60,
    preferredTrack: 'firm', preferredTrackType: 'Çim', imageUrl: 'https://images.unsplash.com/photo-1598974357801-cbca100e65d3?auto=format&fit=crop&q=80&w=1000',
    history: [{ date: '2023-12-10', position: 1, trackCondition: 'firm', trackType: 'Çim', distance: 1600 }],
    gallops: [{ date: '2023-11-20', distance: 800, timeSeconds: 45.8, rating: 10 }],
    condition: { fitness: 97, stamina: 91, injuryRisk: 4, muscleTone: 'Mükemmel' },
    bettingHistory: { openingOdds: 1.4, closingOdds: 1.3, volume: 'Yüksek', trend: 'Düşüyor' }
  }
];

export const RACES: Race[] = [
  {
    id: 'r_tr_ist_1',
    hippodromeId: 'tr_ist',
    datetime: '2026-05-19T14:30:00Z',
    name: 'ŞARTLI 5',
    condition: '4 ve Yukarı Araplar',
    distance: 1400,
    trackType: 'Kum',
    prize: 240000,
    horseIds: ['h_tr1', 'h_tr1_2', 'h_tr1_3', 'h_tr1_4', 'h_tr1_5', 'h_tr1_6']
  },
  {
    id: 'r_tr_ist_2',
    hippodromeId: 'tr_ist',
    datetime: '2026-05-19T15:00:00Z',
    name: 'Maiden',
    condition: '3 Yaşlı İngilizler',
    distance: 1200,
    trackType: 'Çim',
    prize: 160000,
    horseIds: ['h_tr1', 'h_tr1_4', 'h_tr1_5']
  },
  {
    id: 'r_uk_ascot_1',
    hippodromeId: 'uk_ascot',
    datetime: '2026-05-20T16:00:00Z',
    name: 'Royal Ascot Stakes',
    condition: 'Group 1',
    distance: 2400,
    trackType: 'Çim',
    prize: 500000,
    horseIds: ['h_uk1', 'h_fr1', 'h_ger1', 'h_aus1']
  },
  {
    id: 'r_usa_chu_1',
    hippodromeId: 'usa_chu',
    datetime: '2026-05-21T18:30:00Z',
    name: 'Kentucky Prep',
    condition: 'G1 Stakes',
    distance: 2000,
    trackType: 'Kum',
    prize: 1000000,
    horseIds: ['h_us1', 'h_uae1', 'h_ksa1']
  }
];

/** Turkey-only slices for MVP (#9). Full international arrays kept for optional re-enable. */
export const TURKEY_HIPPODROMES = HIPPODROMES.filter((h) => h.country === 'Türkiye');
export const TURKEY_JOCKEYS = INTERNATIONAL_JOCKEYS.filter((j) => j.hippodromeId.startsWith('tr_'));
export const TURKEY_HORSES = INTERNATIONAL_HORSES.filter((h) => h.hippodromeId.startsWith('tr_'));
export const TURKEY_RACES = RACES.filter((r) => r.hippodromeId.startsWith('tr_'));
