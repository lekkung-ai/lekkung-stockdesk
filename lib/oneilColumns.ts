// คอลัมน์และสีของตาราง CAN SLIM ใน /scanner (ยกมาจากหน้า /oneil เดิม) · data/scans/oneil.json
import type { FirstDay } from './firstDay';

export interface OneilRow {
  Ticker: string;
  Price: number;
  '52W_High': number | null;
  '52W_Low': number | null;
  '%_From_52W_High': number | null;
  PE_Ratio: number | null;
  ROE: number | null;
  Profit_Growth_YoY: number | null;
  Market_Cap: number | null;
  days: number | null;
  first: FirstDay | null;
  sector: string | null;
}

export const nearHigh = (v: number | null) => v != null && v >= -15;
export const fromHighText = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);
export const oneilRoeGood = (v: number | null) => (v ?? 0) > 0.15;
export const oneilRoeText = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`);
export const profitGood = (v: number | null) => (v ?? 0) > 20;
export const profitText = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);
/** ไฟล์เก็บเป็นบาท → ล้านบาท */
export const oneilMcapText = (v: number | null) => (v ? (v / 1e6).toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—');
export const price2 = (v: number | null) => (v == null ? '—' : v.toFixed(2));
