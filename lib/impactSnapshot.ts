// ค่าหลังปิดตลาดจาก data/scans/index_impact.json (scripts/save-index-impact.mjs · schema format 1)
// หน้าแรกใช้เมื่อดึงข้อมูลสดไม่ได้เท่านั้น · จัดรูปอย่างเดียว ไม่คิดสูตรซ้ำ (สูตรอยู่ที่ lib/indexImpact.ts)
import type { SectorImpact, StockImpact } from '@/app/api/index-impact/route';
import type { InvestorGroup } from '@/app/api/investor-type/route';
import type { SETIndexData } from './indexImpact';
import { INVESTOR_LABEL_TH, INVESTOR_TYPES } from './investorType';

export interface ImpactSnapshot { date: string; setIndex: SETIndexData; netImpact: number; gainers: StockImpact[]; losers: StockImpact[]; sectorImpacts: SectorImpact[] }
/** total = มูลค่าซื้อขายทั้งตลาด SET (ล้านบาท) = ผลรวมฝั่งซื้อของทุกกลุ่ม · ฝั่งซื้อกับขายไม่เท่ากัน = null */
export interface InvestorSnapshot { date: string; data: InvestorGroup[]; total: number | null }

const TOP = 10; // เท่ากับ /api/index-impact
const obj = (x: unknown): Record<string, unknown> | null => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const nums = (r: Record<string, unknown>, ...keys: string[]) => keys.every(k => typeof r[k] === 'number' && Number.isFinite(r[k]));
const day = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);

export function impactSnapshot(file: unknown): ImpactSnapshot | null {
  const m = obj(obj(file)?.impact);
  if (!m || !day(m.date) || !Array.isArray(m.stocks) || !Array.isArray(m.sectors) || !nums(m, 'set_close', 'set_prev_close', 'set_chg_pts', 'set_chg_pct', 'net_impact_set100', 'net_impact_supplemental')) return null;
  const rows = m.stocks.flatMap((x): StockImpact[] => {
    const r = obj(x);
    return r && typeof r.ticker === 'string' && nums(r, 'close', 'chg', 'pct', 'impact_pts')
      ? [{ ticker: r.ticker, company: r.ticker, price: r.close as number, priceChange: r.chg as number, pctChange: r.pct as number, impact: r.impact_pts as number }] : [];
  }).sort((a, b) => b.impact - a.impact);
  if (!rows.length) return null;
  const sectorImpacts = m.sectors.flatMap((x): SectorImpact[] => {
    const r = obj(x);
    return r && typeof r.sector === 'string' && nums(r, 'impact_pts', 'n') ? [{ sector: r.sector, impact: r.impact_pts as number, stockCount: r.n as number }] : [];
  }).sort((a, b) => b.impact - a.impact);
  return {
    date: m.date,
    setIndex: { current: m.set_close as number, prevClose: m.set_prev_close as number, change: m.set_chg_pts as number, changePercent: m.set_chg_pct as number },
    netImpact: (m.net_impact_set100 as number) + (m.net_impact_supplemental as number),
    gainers: rows.filter(r => r.impact > 0).slice(0, TOP), losers: rows.filter(r => r.impact < 0).reverse().slice(0, TOP), sectorImpacts,
  };
}

/** ต้องครบ 4 กลุ่ม เหมือนข้อมูลสด */
export function investorSnapshot(file: unknown): InvestorSnapshot | null {
  const v = obj(obj(file)?.investor_type);
  if (!v || !day(v.date) || v.unit !== 'million_thb' || !Array.isArray(v.groups)) return null;
  const groups = v.groups;
  const data = INVESTOR_TYPES.flatMap((type): InvestorGroup[] => {
    const r = groups.map(obj).find(g => g?.type === type);
    return r && nums(r, 'buy', 'sell', 'net') ? [{ type: INVESTOR_LABEL_TH[type], buy: r.buy as number, sell: r.sell as number, net: r.net as number }] : [];
  });
  if (data.length !== INVESTOR_TYPES.length) return null;
  const buy = data.reduce((s, r) => s + r.buy, 0), sell = data.reduce((s, r) => s + r.sell, 0);
  return { date: v.date, data, total: buy > 0 && Math.abs(buy - sell) <= 1 ? buy : null };
}
