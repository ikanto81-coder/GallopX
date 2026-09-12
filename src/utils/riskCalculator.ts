import { Horse, RiskAnalysis } from '../types';

// Helper 1: Bad recent results increase risk
function analyzeRecentResults(history: Horse['history'], t: any): { riskDelta: number, cons: string[] } {
  if (history.length === 0) return { riskDelta: 20, cons: [t('calcRule.noData')] };
  
  // Analiz için son 2 yarışı al (kötü performans riski artırır)
  const recentRaces = history.slice(0, 2);
  const badPerformances = recentRaces.filter(r => r.position > 3 || r.position === 0).length;
  
  if (badPerformances === 2) {
    return { riskDelta: 25, cons: [t('calcRule.badConsecutive'), t('calcRule.lowForm')] };
  } else if (badPerformances === 1) {
    return { riskDelta: 10, cons: [t('calcRule.unstableRecent')] };
  }
  
  return { riskDelta: 0, cons: [] };
}

// Helper 2: Strong jockey increases confidence
function analyzeJockey(jockey: string, t: any): { confidenceDelta: number, pros: string[] } {
  // En güçlü jokeylerin mock listesi (MVP için basit tutuldu)
  const topJockeys = ['J. Smith', 'L. Dettori', 'M. Johnson'];
  
  if (topJockeys.includes(jockey)) {
    return { confidenceDelta: 20, pros: [t('calcRule.strongJockey'), t('calcRule.reliableJockey')] };
  }
  return { confidenceDelta: 0, pros: [] };
}

// Helper 3: High consistency lowers risk
function analyzeConsistency(history: Horse['history'], t: any): { riskDelta: number, pros: string[], cons: string[] } {
  if (history.length < 3) return { riskDelta: 0, pros: [], cons: [t('calcRule.noConsistencyData')] };
  
  // Sadece bitirilen yarışları baz al
  const positions = history.map(h => h.position).filter(p => p > 0);
  if (positions.length === 0) return { riskDelta: 20, pros: [], cons: [t('calcRule.finishProblem')] };

  // Ortalama sıralamayı bul
  const averagePosition = positions.reduce((a, b) => a + b, 0) / positions.length;
  // Basit varyans hesabı (sonuçlar ortalamadan ne kadar sapıyor)
  const variance = positions.reduce((a, b) => a + Math.pow(b - averagePosition, 2), 0) / positions.length;
  
  if (variance < 1.5 && averagePosition <= 3) {
    // Sonuçları hep birbirine yakın ve iyi (Örn: 1, 2, 2)
    return { riskDelta: -20, pros: [t('calcRule.highConsistency'), t('calcRule.alwaysTop3')], cons: [] };
  } else if (variance > 10) {
    // Sonuçları çok dalgalı (Örn: 1, 8, 2, 9)
    return { riskDelta: 15, pros: [], cons: [t('calcRule.lowConsistency')] };
  }
  
  return { riskDelta: 0, pros: [], cons: [] };
}

// Helper 4: Distance and Track mismatch increases risk
function analyzeTrackAndDistance(history: Horse['history'], targetDistance: number | 'all', targetTrackType: string | 'all', t: any): { riskDelta: number, pros: string[], cons: string[] } {
  if (history.length === 0) return { riskDelta: 0, pros: [], cons: [] };
  if (targetDistance === 'all' && targetTrackType === 'all') return { riskDelta: 0, pros: [], cons: [] };

  let riskDelta = 0;
  const pros: string[] = [];
  const cons: string[] = [];

  // Hedef mesafe analizi
  if (targetDistance !== 'all') {
    const hasWonDistance = history.some(r => Math.abs(r.distance - targetDistance) <= 200 && r.position === 1);
    const hasRunDistance = history.some(r => Math.abs(r.distance - targetDistance) <= 200);
    if (hasWonDistance) {
      riskDelta -= 8;
      pros.push(t('calcRule.distPro').replace('{{dist}}', targetDistance.toString()));
    } else if (!hasRunDistance) {
      riskDelta += 8;
      cons.push(t('calcRule.distCon').replace('{{dist}}', targetDistance.toString()));
    }
  }

  // Hedef pist analizi
  if (targetTrackType !== 'all') {
    const hasWonTrack = history.some(r => r.trackType === targetTrackType && r.position === 1);
    const hasRunTrack = history.some(r => r.trackType === targetTrackType);
    if (hasWonTrack) {
      riskDelta -= 7;
      pros.push(t('calcRule.trackPro').replace('{{track}}', targetTrackType.toString()));
    } else if (!hasRunTrack) {
      riskDelta += 7;
      cons.push(t('calcRule.trackCon').replace('{{track}}', targetTrackType.toString()));
    }
  }

  // Hem mesafe hem pist seçiliyse ve ikisinde de kazanmışsa ekstra bonus
  if (targetDistance !== 'all' && targetTrackType !== 'all') {
    const hasWonTrackAndDistance = history.some(r => Math.abs(r.distance - targetDistance) <= 200 && r.trackType === targetTrackType && r.position === 1);
    if (hasWonTrackAndDistance) {
      riskDelta -= 5;
      pros.push(t('calcRule.combPro').replace('{{track}}', targetTrackType.toString()).replace('{{dist}}', targetDistance.toString()));
    }
  }
  
  return { riskDelta, pros, cons };
}

/**
 * Ana Risk Hesaplama Motoru
 * Her bir kuralı çalıştırır ve nihai Risk, Güven ve Potansiyel (Ödül) skorlarını üretir.
 */
export function calculateRisk(horse: Horse, targetDistance: number | 'all', targetTrackType: 'all' | 'Çim' | 'Kum' | 'Sentetik', t: any): RiskAnalysis {
  let riskScore = 50; // Başlangıç risk skoru (Orta Seviye)
  let confidenceScore = 50; // Başlangıç güven skoru (Elde edilen veriye göre artacak/azalacak)
  let rewardPotential = 50; // Başlangıç potansiyel (Risk/Ödül oranı)
  
  const pros: string[] = [];
  const cons: string[] = [];
  
  // 1. Kural: Yakın geçmiş analizi (Kötü sonuçlar riski artırır)
  const recentAnalysis = analyzeRecentResults(horse.history, t);
  riskScore += recentAnalysis.riskDelta;
  cons.push(...recentAnalysis.cons);

  // 2. Kural: Jokey analizi (Güçlü jokey güveni artırır)
  const jockeyAnalysis = analyzeJockey(horse.jockey, t);
  confidenceScore += jockeyAnalysis.confidenceDelta;
  pros.push(...jockeyAnalysis.pros);

  // 3. Kural: İstikrar analizi (Yüksek istikrar riski düşürür)
  const consistencyAnalysis = analyzeConsistency(horse.history, t);
  riskScore += consistencyAnalysis.riskDelta;
  pros.push(...consistencyAnalysis.pros);
  cons.push(...consistencyAnalysis.cons);

  // 4. Kural: Pist ve Mesafe uyumu analizi
  const distanceAnalysis = analyzeTrackAndDistance(horse.history, targetDistance, targetTrackType, t);
  riskScore += distanceAnalysis.riskDelta;
  pros.push(...distanceAnalysis.pros);
  cons.push(...distanceAnalysis.cons);

  // Skorları 0 ile 100 arasında sınırla (Clamp)
  riskScore = Math.max(0, Math.min(100, riskScore));
  confidenceScore = Math.max(0, Math.min(100, confidenceScore));
  
  // Özet metni (Summary) belirleme
  let summary = '';
  if (riskScore > 75) {
    summary = t('calcRule.highRiskSum');
    rewardPotential = 85; // Yüksek risk genelde yüksek potansiyel (sürpriz) getirir
  } else if (riskScore < 35) {
    summary = t('calcRule.lowRiskSum');
    rewardPotential = 35; // Favori atların genelde ödül potansiyeli daha düşüktür
  } else {
    summary = t('calcRule.midRiskSum');
    rewardPotential = 55;
  }

  return {
    horseId: horse.id,
    horseName: horse.name,
    riskScore,
    confidenceScore,
    rewardPotential,
    explanation: {
      summary,
      pros,
      cons
    }
  };
}
