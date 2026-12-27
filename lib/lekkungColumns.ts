// คอลัมน์และรูปแบบตัวเลขของ Lekkung Growth — ใช้ร่วมกันระหว่าง /lekkung และ /scan-desk (เลือกสูตร lekkung) · ห้ามคัดลอกสูตรไปไว้ที่อื่น
import type { FirstDay } from './firstDay';
import type { LekkungEntry } from './strategyData/lekkung';

/** แถวของ lekkung.json + Days, วันแรกของไม้, กลุ่มธุรกิจ (server เติม) */
export interface LkRow extends LekkungEntry {
  days: number | null;
  first: FirstDay | null;
  sector: string | null;
}

export interface LkData {
  rows: Record<string, LkRow>;
  generatedAt: string | null;
  incomplete: { Ticker: string; Reason: string }[];
  /** จำนวนที่หลุดจากสแกนวันนี้ (lekkung_diff.json) */
  dropped: number;
}

export const GOOD = 'text-[#1D9E75]';
export const roeGood = (s: LekkungEntry) => (s.ROE ?? 0) > 0.15;
export const revGood = (s: LekkungEntry) => (s.Revenue_Growth_YoY ?? 0) > 20;
export const npGood = (s: LekkungEntry) => (s.NetProfit_Growth_QoQY ?? 0) > 20;
export const lowLiquidity = (s: LekkungEntry) => (s.ADTV_MB || 0) < 5;

export const roeText = (s: LekkungEntry) => (s.ROE ? (s.ROE * 100).toFixed(1) + '%' : '-');
export const revText = (s: LekkungEntry) => `${s.Revenue_Growth_YoY?.toFixed(1) || '-'}%`;
export const npText = (s: LekkungEntry) => (s.NetProfit_Growth_QoQY != null ? s.NetProfit_Growth_QoQY.toFixed(1) + '%' : '-');
export const mcapText = (s: LekkungEntry) => (s.Market_Cap ? (s.Market_Cap / 1e6).toLocaleString(undefined, { maximumFractionDigits: 0 }) : '-');
export const adtvText = (s: LekkungEntry) => s.ADTV_MB?.toFixed(0) || '-';
export const npPeriodTitle = (s: LekkungEntry) => `ไตรมาสที่ใช้คำนวณ (เทียบไตรมาสเดียวกันปีก่อน)${s.growth_source ? ' · แหล่ง ' + s.growth_source : ''}`;

/** ราคาปิดของสแกนเทียบ EMA10 (บาท และ %) */
export function ema10Diff(s: LekkungEntry): { up: boolean; baht: number; bahtText: string; pctText: string } | null {
  if (s.EMA_10 == null || s.Close == null) return null;
  const baht = s.Close - s.EMA_10, pct = (baht / s.EMA_10) * 100;
  return { up: s.Close >= s.EMA_10, baht, bahtText: (baht >= 0 ? '+' : '') + baht.toFixed(2), pctText: (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%' };
}
