// server: ค่าจากสแกนของกองทุน / REIT เท่านั้น (ที่เหลือหน้า /funds ดึงสดจาก TradingView)
import { scanData } from './scanData';
import { fundTickers } from './sectorData';
import { shownStage } from './stageConfirm';
import { stageData } from './strategyData/stage';
import { weinsteinData } from './strategyData/weinstein';

export interface FundScan { price: number | null; stage: string | null; adtv: number | null; high52: number | null }

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function loadFundScans(): Record<string, FundScan> {
  const adtv = new Map(stageData.map(s => [s.Ticker, s['ADTV(MB)']]));
  const high = new Map(weinsteinData.map(w => [w.Ticker, w['52W_High']]));
  const scan = new Map(scanData.map(s => [s.ticker, s]));
  return Object.fromEntries(fundTickers('SET').map(t => [t, {
    price: num(scan.get(t)?.price),
    stage: shownStage(scan.get(t)),
    adtv: num(adtv.get(t)),
    high52: num(high.get(t)),
  }]));
}
