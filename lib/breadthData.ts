import rawBreadth from '@/data/scans/breadth.json';

export interface SetIndexBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  marker: 'FTD' | 'DD' | null;
}

export interface BreadthRow {
  date: string;
  pct_above_ma10: number | null;
  pct_above_ma20: number | null;
  pct_above_ma50: number | null;
  pct_above_ma200: number | null;
  denom_ma50?: number | null; // จำนวนหุ้นที่ใช้คิด % ของวันนั้น
  pct_new_52wh: number | null;
  pct_new_52wl: number | null;
  denom_52w?: number | null;
}

export interface UpDown { up: number; down: number; flat: number | null }

/** หุ้นซื้อขายได้จริงรายวัน (สภาพคล่องวัด ณ วันนั้น ไม่รวมกองทุน) · วันที่ตรงกับ breadth ทุกแถว ค่าที่ไม่มี = null */
export interface TradableRow {
  date: string;
  n: number | null;
  pct_above_ma10: number | null;
  pct_above_ma20: number | null;
  pct_above_ma50: number | null;
  pct_above_ma200: number | null;
  liquid: UpDown | null; // หุ้นขึ้น / ลง ชุดซื้อขายได้จริง
  all: UpDown | null; // ทุกหุ้น
}
export interface TradableHistory { minMb: number; rows: TradableRow[] }

export interface MarketStage {
  stage: string;
  dd_count_25d: number;
  pct_above_ma50_today: number | null;
  rule: string;
}

interface BreadthJson {
  generated_at: string;
  universe: { count: number; min_history_days: number; note: string };
  config: {
    ma_periods: number[];
    new_high_low_window: number;
    dd_min_decline_pct: number;
    ftd_min_gain_pct: number;
    ftd_window_start_day: number;
    ftd_window_end_day: number;
  };
  ftd_dd_rule: string;
  market_stage: MarketStage;
  set_index: SetIndexBar[];
  breadth: BreadthRow[];
  breadth_tradable?: unknown;
}

const b = (rawBreadth as any)?.default ?? rawBreadth ?? {};
const breadth = b as unknown as BreadthJson;

export const breadthGeneratedAt: string | null = breadth.generated_at || null; // null = ไม่ทราบเวลาข้อมูล
export const breadthConfig = breadth.config || { ma_periods: [], new_high_low_window: 252, dd_min_decline_pct: 0.2, ftd_min_gain_pct: 1.5, ftd_window_start_day: 4, ftd_window_end_day: 10 };
export const marketStage: MarketStage | null = breadth.market_stage || null; // ไม่มี = ไม่แสดงป้าย (ไม่เดาว่า Uptrend)
export const setIndexBars: SetIndexBar[] = breadth.set_index || [];
export const breadthRows: BreadthRow[] = breadth.breadth || [];

/** อ่าน breadth_tradable ทีละฟิลด์ · ไม่มี / รูปแบบผิด / ไม่มีวันที่ตรงกับ breadth เลย = null (หน้าไม่แสดงกราฟชุดนี้) */
export function readTradable(raw: unknown, dates: string[]): TradableHistory | null {
  const obj = (x: unknown): Record<string, unknown> | null => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
  const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const top = obj(raw), minMb = num(top?.min_adtv_mb);
  if (!top || minMb == null || !Array.isArray(top.rows)) return null;
  const byDate = new Map<string, Record<string, unknown>>();
  for (const x of top.rows) { const r = obj(x); if (r && typeof r.date === 'string') byDate.set(r.date, r); }
  if (!dates.some(d => byDate.has(d))) return null;
  const upDown = (r: Record<string, unknown> | undefined, pre: string): UpDown | null => {
    const up = num(r?.[`${pre}advances`]), down = num(r?.[`${pre}declines`]);
    return up == null || down == null ? null : { up, down, flat: num(r?.[`${pre}unchanged`]) };
  };
  return {
    minMb,
    rows: dates.map(date => {
      const r = byDate.get(date);
      return {
        date, n: num(r?.n),
        pct_above_ma10: num(r?.pct_above_ma10), pct_above_ma20: num(r?.pct_above_ma20),
        pct_above_ma50: num(r?.pct_above_ma50), pct_above_ma200: num(r?.pct_above_ma200),
        liquid: upDown(r, ''), all: upDown(r, 'all_'),
      };
    }),
  };
}
export const tradableHistory: TradableHistory | null = readTradable(breadth.breadth_tradable, breadthRows.map(r => r.date));
