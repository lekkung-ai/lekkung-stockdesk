// คอลัมน์และสีของตาราง Oliver Kell ใน /scanner (ยกมาจากหน้า /kell เดิม) · data/scans/oliver_kell.json
import type { FirstDay } from './firstDay';

export interface KellRow {
  Ticker: string;
  Signal: string;
  Price: number;
  EMA10: number | null;
  'Dist_EMA10_%': number | null;
  /** ค่าเฉลี่ย 5 วันจากสแกน — ใช้ใน CSV เท่านั้น · บนจอใช้ค่าเฉลี่ย 50 วันจาก market_stage */
  'ADTV(MB)': number | null;
  days: number | null;
  first: FirstDay | null;
  sector: string | null;
}

export const KELL_DIST_TIP = 'ระยะจาก EMA10 · เรียงตามระยะห่างโดยไม่สนเครื่องหมาย (ใกล้ → ไกล)';
export const kellDistColor = (dist: number) => (dist <= 2 ? '#1D9E75' : dist <= 5 ? '#EF9F27' : '#E24B4A');
export const kellDistText = (dist: number | null) => (dist == null ? '—' : `${dist.toFixed(1)}%`);
export const ema10Text = (v: number | null) => (v == null ? '—' : v.toFixed(2));
/** ชื่อคอลัมน์ใน CSV: บอกให้ชัดว่า ADTV ของไฟล์ Kell เป็นค่าเฉลี่ย 5 วัน */
export const KELL_CSV_NAMES: Record<string, string> = { 'ADTV(MB)': 'ADTV_5d(MB)' };
