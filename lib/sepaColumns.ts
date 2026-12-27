// คอลัมน์ สี และข้อความของตาราง SEPA ใน /scanner (ยกมาจากหน้า /sepa เดิม) · data/scans/sepa.json
import type { SepaScoreParts } from './compositeScore';
import type { FirstDay } from './firstDay';
import { tierOf, toNum, type SepaTierFields } from './sepaTier';

export interface SepaRow extends SepaTierFields {
  Ticker: string;
  Price: number;
  RS_Rating: number;
  SMA_50: number | null;
  SMA_200: number | null;
  '52W_High': number | null;
  '%_From_High': number | null;
  Fundamental_Pass?: boolean | null;
  days: number | null;
  first: FirstDay | null;
  sector: string | null;
  score: SepaScoreParts;
  /** ป้ายผู้นำตอนตลาดลง (rs7_bear_leaders.json) · days ใช้จัดอันดับตอนเรียงตาม Score */
  bear: { text: string; title: string; days: number } | null;
  [key: string]: unknown;
}

// Trend Template — 8 เงื่อนไขตาม Minervini (Trade Like a Stock Market Wizard, p.79) · ทุกข้อเป็นเงื่อนไขเข้าสแกน
export const TREND_TEMPLATE: [string, string][] = [
  ['T1_Price_Above_150_200', 'T1: ราคา > SMA150 และ SMA200'],
  ['T2_SMA50_Above_150_200', 'T2: SMA50 > SMA150 และ SMA200'],
  ['T3_SMA150_Above_SMA200', 'T3: SMA150 > SMA200'],
  ['T4_SMA200_Trending_Up', 'T4: SMA200 เทรนด์ขึ้น ≥ 1 เดือน'],
  ['T5_Price_Above_SMA50', 'T5: ราคา > SMA50'],
  ['T6_Above_52wLow_30pct', 'T6: ราคา ≥ 52w Low × 1.30'],
  ['T7_Within_52wHigh_25pct', 'T7: ราคา ≥ 52w High × 0.75'],
  ['T8_RS_At_Least_70', 'T8: RS Rating ≥ 70'],
];
export const trendPassed = (s: Record<string, unknown>) => TREND_TEMPLATE.filter(([k]) => s[k] === true).length;
export const trendFailed = (s: Record<string, unknown>) => TREND_TEMPLATE.filter(([k]) => s[k] !== true).map(([, label]) => label);

export const F_PLUS_TIP = 'ผ่าน Fundamental Filter: EPS YoY > 20%, Revenue YoY > 15%, EPS Accelerating';
export const HIGH52_TIP = 'สูงสุด 52 สัปดาห์ (ปรับปันผล)';
export const SCORE_TIP = 'RS 50% + Fundamental 20% + ใกล้ 52W High 30% (ไม่รวมสภาพคล่อง) · หุ้นที่ไม่มีข้อมูลงบใช้สูตรคนละน้ำหนัก (RS 62.5% / ใกล้ 52W High 37.5%) เทียบกับตัวที่มีงบตรงๆ ไม่ได้';

export const scoreColor = (total: number) => (total >= 80 ? '#1D9E75' : total >= 60 ? '#EF9F27' : 'rgba(255,255,255,0.5)');
export const scoreTitle = (sc: SepaScoreParts) => (sc.renormalized
  ? `ไม่มีข้อมูลงบ → ตัด Fundamental ออก · RS ${sc.rs.toFixed(0)} ×62.5% · ใกล้ 52W High ${sc.proximity.toFixed(0)} ×37.5% · เทียบกับตัวที่มีงบตรงๆ ไม่ได้`
  : `RS ${sc.rs.toFixed(0)} ×50% · Fundamental ${(sc.fundamental as number).toFixed(0)} ×20% · ใกล้ 52W High ${sc.proximity.toFixed(0)} ×30%`);
/** เรียงตาม Score: ผู้นำตอนตลาดลงขึ้นก่อน (จำนวนวันมาก→น้อย) แล้วตามคะแนน */
export const scoreRank = (s: SepaRow) => (s.bear ? 1e6 + s.bear.days * 1e3 : 0) + s.score.total;

export const fromHighCls = (v: number | null) => (v == null ? 'text-meta' : v >= -5 ? 'text-[#1D9E75]' : v >= -10 ? 'text-[#EF9F27]' : '');
export const maCls = (price: number, ma: unknown) => { const m = toNum(ma); return m == null ? 'text-meta' : price > m ? 'text-[#1D9E75]' : 'text-[#E24B4A]'; };

/** คอลัมน์ที่หน้าเว็บเติมเข้าแถว (ไม่ใช่คอลัมน์ของไฟล์) */
const ADDED = ['days', 'first', 'sector', 'score', 'bear', 'VCP_Footprint', 'VCP_ToPivot'];

/** CSV: คอลัมน์เดิมของไฟล์ แล้วต่อท้ายด้วย Tier, VCP_Footprint, VCP_ToPivot (null → ช่องว่าง) */
export function sepaCsv(row: unknown): Record<string, unknown> {
  const r = row as SepaRow;
  const file = Object.fromEntries(Object.entries(r).filter(([k]) => !ADDED.includes(k)).map(([k, x]) => [k, x ?? '']));
  return { ...file, Tier: tierOf(r), VCP_Footprint: r.VCP_Footprint ?? '', VCP_ToPivot: toNum(r.VCP_ToPivot) ?? '' };
}
