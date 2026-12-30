// คอลัมน์และรูปแบบตัวเลขของ Lekkung Daytrade (ยกมาจากหน้า /lekkung-daytrade เดิม) · data/scans/lekkung_daytrade.json
// เขียนโดย data_engine tools/scanner/scan_lekkung_daytrade.py (TradingView Screener) · ทุก field ตัวเลข/ข้อความเป็น nullable
import { TRIGGER_LABEL, type DtRow as ReportDtRow } from './dailyReport';

export interface LekkungDaytradeEntry {
  Ticker: string;
  Name: string | null;
  Close: number | null;
  Change_Pct: number | null;       // %
  Volume: number | null;           // หุ้น
  Rel_Volume: number | null;       // Volume ÷ ค่าเฉลี่ย 10 วัน (เท่า)
  Market_Cap: number | null;       // บาท
  PE_Ratio: number | null;         // TTM
  EPS_TTM: number | null;          // บาท/หุ้น (diluted)
  EPS_Growth_YoY: number | null;   // % (TTM เทียบปีก่อน)
  Div_Yield: number | null;        // % (current)
  RSI7: number | null;
  ADX: number | null;              // ADX 14
  EMA200: number | null;
  Pct_Above_EMA200: number | null; // % = (Close / EMA200 − 1) × 100
  Tech_Rating: number | null;      // TradingView Recommend.All: −1..1 · ≥ 0.1 Buy · > 0.5 Strong Buy
  Analyst_Rating: string | null;   // ความเห็นนักวิเคราะห์ (StrongBuy | Buy | Neutral | Sell | StrongSell | NoRating)
  Avg_Volume_10D: number | null;
}

/** แถวของตาราง = แถวในไฟล์ + Days, กลุ่มธุรกิจ (server เติม) */
export interface DtRow extends LekkungDaytradeEntry {
  days: number | null;
  sector: string | null;
  /** จุดเข้า / ออกของวันถัดไป (daily_report.json วันเดียวกับสแกน) */
  plan?: DtPlan | null;
}

export interface DtPlan { entry: number; entryKind: string | null; stop: number | null; stopKind: string | null; /** ล้านหุ้นที่ควรได้ถึง 10:30 */ vol1030: number | null }

/** ราคาค้าง / ไม่มีจุดที่สูงกว่าราคาปิด (ปิดสูงสุดใน 30 วัน) = null */
export function dtPlanOf(r: ReportDtRow): DtPlan | null {
  if (r.price_stale || r.trigger == null || r.close == null || r.trigger <= r.close) return null;
  return {
    entry: r.trigger, entryKind: r.trigger_kind ? TRIGGER_LABEL[r.trigger_kind] : null,
    stop: r.stop, stopKind: r.stop == null || !r.stop_kind ? null : r.stop_kind === 'low' ? 'Low วัน' : 'ปิดวันก่อน',
    vol1030: r.min_vol_1030 != null ? r.min_vol_1030 / 1e6 : null,
  };
}

export const fmt = (v: number | null, nd = 2) =>
  v == null ? '—' : v.toLocaleString(undefined, { minimumFractionDigits: nd, maximumFractionDigits: nd });
export const fmtInt = (v: number | null) => (v == null ? '—' : v.toLocaleString(undefined, { maximumFractionDigits: 0 }));
export const fmtSigned = (v: number | null, nd = 2, suffix = '%') =>
  v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(nd)}${suffix}`;

export const volText = (r: DtRow) => fmtInt(r.Volume);
export const relVolText = (r: DtRow) => (r.Rel_Volume != null ? `${r.Rel_Volume.toFixed(2)}x` : '—');
export const relVolHot = (r: DtRow) => r.Rel_Volume != null && r.Rel_Volume >= 2;
export const mcapMbText = (r: DtRow) => (r.Market_Cap != null ? fmtInt(r.Market_Cap / 1e6) : '—');
export const divText = (r: DtRow) => (r.Div_Yield != null ? `${r.Div_Yield.toFixed(2)}%` : '—');

export const techCls = (v: number | null) => (v != null && v > 0.5 ? 'text-[#1D9E75] font-semibold' : '');
export const analystCls = (v: string | null) => (v === 'StrongBuy' ? 'text-[#1D9E75] font-semibold' : v === 'Buy' ? 'text-[#1D9E75]' : '');
export const epsGrowthCls = (v: number | null) => (v != null && v > 20 ? 'text-[#1D9E75]' : v != null && v < 0 ? 'text-[#E24B4A]' : '');

// Tech Rating (Recommend.All) → ป้ายเดียวกับ TradingView: > 0.5 Strong Buy · 0.1–0.5 Buy · −0.1–0.1 Neutral · ...
export function techRatingLabel(v: number | null): string | null {
  if (v == null) return null;
  if (v > 0.5) return 'Strong Buy';
  if (v >= 0.1) return 'Buy';
  if (v > -0.1) return 'Neutral';
  if (v >= -0.5) return 'Sell';
  return 'Strong Sell';
}

const ANALYST_LABEL: Record<string, string> = {
  StrongBuy: 'Strong Buy', Buy: 'Buy', Neutral: 'Neutral', Sell: 'Sell', StrongSell: 'Strong Sell',
};
// อันดับสำหรับ sort — NoRating / ไม่รู้จัก = null (ไปท้ายทั้ง asc/desc)
const ANALYST_RANK: Record<string, number> = { StrongBuy: 5, Buy: 4, Neutral: 3, Sell: 2, StrongSell: 1 };

export function analystRatingLabel(v: string | null): string | null {
  return v != null ? (ANALYST_LABEL[v] ?? null) : null;
}

export function analystRatingRank(v: string | null): number | null {
  return v != null ? (ANALYST_RANK[v] ?? null) : null;
}

/** เกณฑ์และคำอธิบายคอลัมน์เดิมของหน้า (แสดงใน "วิธีอ่าน") */
export const criteriaText = (universe: number | null) =>
  `เกณฑ์ Lekkung Daytrade: หุ้นสามัญ (Common stock) ตลาดหลัก · ราคา > 1 บาท · ปิดเหนือ EMA200 · Chg% > 0 · Volume วันนี้ > 1,000,000 หุ้น · RSI(7) > 50 · Avg Volume 10 วัน 1–50 ล้านหุ้น · ADX(14) > 20 · Tech Rating ≥ Buy (Recommend.All ≥ 0.1)${universe != null ? ` · จากหุ้นทั้งหมด ${universe.toLocaleString('en-US')} ตัว` : ''}`;
export const DT_TIPS = {
  vol: 'ปริมาณซื้อขายวันนี้ (หุ้น)', relvol: 'Volume ÷ ค่าเฉลี่ย 10 วัน (เท่า)', tech: 'สัญญาณเทคนิคของ TradingView (Recommend.All) · Strong Buy เมื่อ > 0.5 · คนละตัวกับ Analyst Rating',
  rsi: 'RSI 7 วัน', adx: 'ADX 14 วัน', ema200: '(ราคา ÷ EMA200 − 1) × 100', mcap: 'มูลค่าตลาด (ล้านบาท)', pe: 'P/E (TTM)', eps: 'กำไรต่อหุ้น TTM (บาท/หุ้น, pro-forma diluted)',
  epsg: 'การเติบโตของ EPS TTM เทียบปีก่อน (%)', div: 'อัตราปันผลล่าสุด (%)', analyst: 'ความเห็นนักวิเคราะห์ · คนละตัวกับ Tech Rating',
} as const;
export const DT_SOURCE = 'ตัวเลขในตาราง Daytrade มาจาก TradingView ณ เวลาที่ pipeline รัน · ราคาและ % วันนี้ใช้ราคาสดเมื่อดึงได้';
