// การ์ด "ปัจจัยมหภาคที่เกี่ยวข้อง" ของ /stock — server ตัดเฉพาะรายการที่กระทบหุ้นนี้และฟิลด์ที่การ์ดใช้
import type { MacroCommodity } from '@/lib/macroData';

export interface MacroFactor {
  symbol: string;
  name_th: string;
  unit: string;
  impact: 'revenue' | 'cost' | 'margin';
  latest: { date: string; close: number };
  pct_1d: number | null;
  closes: number[];
}

export function toMacroFactors(items: readonly MacroCommodity[], ticker: string): MacroFactor[] {
  const t = ticker.toUpperCase();
  return items.map(c => ({
    symbol: c.symbol,
    name_th: c.name_th,
    unit: c.unit,
    impact: c.ticker_impacts?.[t] || 'revenue',
    latest: c.latest,
    pct_1d: c.pct_1d,
    closes: (c.series || []).map(s => s.close),
  }));
}
