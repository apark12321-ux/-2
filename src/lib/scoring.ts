/**
 * Scoring logic for '상한가 예측기' (Sanghanga Predictor)
 * Based on 100-point criteria incorporating volume, chart, supply, catalyst, and market cap.
 */

export interface ScoringInputs {
  currentPrice: number;
  avgVolume5d: number;
  volume: number;
  tradingValue: number; // In Won
  ma5: number;
  ma10: number;
  ma20: number;
  ma60: number;
  marketCap: number; // In Won
  foreignBuy5d: number; // In Won
  institutionBuy5d: number; // In Won
  high60d: number;
  sanghangaCount30d: number;
  daysSinceLastSanghanga: number;
  askVolumeTotal?: number;
  bidVolumeTotal?: number;
}

export function calculateScore(inputs: ScoringInputs) {
  let score = 0;

  // 1. Volume Score (Max 25)
  let volScore = 0;
  const volRatio = inputs.avgVolume5d > 0 ? inputs.volume / inputs.avgVolume5d : 1;
  if (volRatio >= 5.0) volScore += 15;
  else if (volRatio >= 3.0) volScore += 12;
  else if (volRatio >= 2.0) volScore += 9;
  else if (volRatio >= 1.5) volScore += 5;
  else if (volRatio < 0.7) volScore -= 3;

  const tradingValueEok = inputs.tradingValue / 100000000;
  if (tradingValueEok >= 500) volScore += 10;
  else if (tradingValueEok >= 100) volScore += 7;
  else if (tradingValueEok >= 30) volScore += 4;
  else if (tradingValueEok < 5) volScore -= 5;
  score += Math.max(0, Math.min(25, volScore));

  // 2. Chart Score (Max 25)
  let chartScore = 0;
  if (inputs.ma5 >= inputs.ma10 && inputs.ma10 >= inputs.ma20 && inputs.ma20 >= inputs.ma60) chartScore += 12;
  else if (inputs.ma5 >= inputs.ma10 && inputs.ma10 >= inputs.ma20) chartScore += 8;
  else if (inputs.ma5 >= inputs.ma10) chartScore += 4;
  else chartScore -= 5;

  if (inputs.currentPrice > inputs.ma20) chartScore += 2;
  else chartScore -= 4;

  const priceToMa5Percent = inputs.ma5 > 0 ? ((inputs.currentPrice - inputs.ma5) / inputs.ma5) * 100 : 0;
  if (priceToMa5Percent >= -3 && priceToMa5Percent <= 5) chartScore += 6;
  else if (priceToMa5Percent > 15) chartScore -= 3;

  if (inputs.high60d > 0) {
    const gapToHighPercent = ((inputs.high60d - inputs.currentPrice) / inputs.high60d) * 100;
    if (gapToHighPercent > 0 && gapToHighPercent <= 3) chartScore += 4;
    else if (inputs.currentPrice >= inputs.high60d * 0.99) chartScore += 6;
  }
  score += Math.max(0, Math.min(25, chartScore));

  // 3. Supply Score (Max 20)
  let supplyScore = 0;
  const foreignEok = inputs.foreignBuy5d / 100000000;
  if (foreignEok >= 100) supplyScore += 8;
  else if (foreignEok >= 30) supplyScore += 5;
  else if (foreignEok >= 10) supplyScore += 3;
  else if (foreignEok < -30) supplyScore -= 5;

  const instEok = inputs.institutionBuy5d / 100000000;
  if (instEok >= 50) supplyScore += 6;
  else if (instEok >= 10) supplyScore += 3;
  else if (instEok < -20) supplyScore -= 3;

  if (foreignEok > 0 && instEok > 0) supplyScore += 4;

  if (inputs.askVolumeTotal && inputs.bidVolumeTotal) {
    const ratio = inputs.bidVolumeTotal > 0 ? inputs.askVolumeTotal / inputs.bidVolumeTotal : 0;
    if (ratio >= 1.3) supplyScore += 2; // Orderbook paradox
  }
  score += Math.max(0, Math.min(20, supplyScore));

  // 4. Catalyst / History Score (Max 15)
  let catScore = 0;
  if (inputs.sanghangaCount30d === 1) catScore += 8;
  else if (inputs.sanghangaCount30d === 2) catScore += 6;
  else if (inputs.sanghangaCount30d >= 3) catScore += 3;

  if (inputs.daysSinceLastSanghanga > 0 && inputs.daysSinceLastSanghanga <= 5) catScore += 5;
  else if (inputs.daysSinceLastSanghanga > 5 && inputs.daysSinceLastSanghanga <= 15) catScore += 3;
  else if (inputs.daysSinceLastSanghanga === 0) catScore -= 10; // Capped today - hard to double
  score += Math.max(0, Math.min(15, catScore));

  // 5. Market Cap Score (Max 15)
  let mcScore = 0;
  const capEok = inputs.marketCap / 100000000;
  if (capEok >= 1000 && capEok <= 10000) mcScore += 12;
  else if (capEok >= 500 && capEok < 1000) mcScore += 9;
  else if (capEok > 10000 && capEok <= 50000) mcScore += 6;
  else if (capEok < 100) mcScore -= 5;

  if (inputs.currentPrice <= 1000) mcScore -= 6; // Penny stock warning
  score += Math.max(0, Math.min(15, mcScore));

  return Math.min(100, Math.max(0, score));
}

export function getStrengthLabel(score: number): { label: string; color: string; stars: number; grade: string; confidence: number; expectedDays: string } {
  if (score >= 80) return { label: '강력 후보 (HOT)', color: 'text-rose-600', stars: 3, grade: "⭐⭐⭐ 강력 후보", confidence: Math.min(95, score + 5), expectedDays: "1-2일 내" };
  if (score >= 65) return { label: '상승 대기 (WAIT)', color: 'text-orange-500', stars: 2, grade: "⭐⭐ 후보", confidence: score, expectedDays: "2-3일 내" };
  if (score >= 50) return { label: '관찰 필요 (WATCH)', color: 'text-indigo-400', stars: 1, grade: "👀 관찰", confidence: score - 10, expectedDays: "3일+" };
  return { label: '제외 (WEAK)', color: 'text-slate-400', stars: 0, grade: "❌ 제외", confidence: Math.max(0, score - 20), expectedDays: "-" };
}
