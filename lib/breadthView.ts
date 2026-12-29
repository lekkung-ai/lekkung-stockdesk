// หน้า Market Breadth — ฟังก์ชันล้วน (ประโยคสรุป, จำนวนตัว, เทียบ 5 วัน, หุ้นที่ซื้อขายได้จริง) · ไม่มี I/O
import type { BreadthRow, TradableRow } from './breadthData';

export type MaKey = 'pct_above_ma10' | 'pct_above_ma20' | 'pct_above_ma50' | 'pct_above_ma200';
export const HALF = 50;
export const CHANGE_DAYS = 5;
export const RANGES = [30, 60, 120] as const;

/** ≥ 50 = เกินครึ่ง (กติกาเดียวทั้งหน้า) */
export const overHalf = (v: number): boolean => v >= HALF;

/** ปัดเต็ม · 49.6 ปัดแล้วเป็น 50 ทั้งที่ยังไม่ถึงครึ่ง → แสดงทศนิยม 1 ตำแหน่ง ไม่ให้ขัดกับข้อความ */
export function pctText(v: number): string {
  return !overHalf(v) && Math.round(v) >= HALF ? `${(Math.floor(v * 10) / 10).toFixed(1)}%` : `${Math.round(v)}%`;
}

/** ประโยคสรุปจากกติกา: สั้น = MA10 + MA20 · กลาง = MA50 · ยาว = MA200 · ไม่มีคำแนะนำซื้อขาย · ค่าไม่ครบ = null */
export function breadthSentence(row: Pick<BreadthRow, MaKey> | null): string | null {
  if (!row) return null;
  const { pct_above_ma10: a, pct_above_ma20: b, pct_above_ma50: m, pct_above_ma200: l } = row;
  if (a == null || b == null || m == null || l == null) return null;
  const short = overHalf(a) === overHalf(b) ? overHalf(a) : null; // null = ก้ำกึ่ง
  const nums = `(${pctText(a)} / ${pctText(b)})`;
  const head = short == null ? `ระยะสั้นก้ำกึ่ง ${nums}`
    : short ? `ระยะสั้นหุ้นเกินครึ่งยืนเหนือเส้น ${nums}` : `ระยะสั้นหุ้นยืนเหนือเส้นไม่ถึงครึ่ง ${nums}`;
  const word = (up: boolean) => (up ? 'เกินครึ่ง' : 'ไม่ถึงครึ่ง');
  if (overHalf(m) !== overHalf(l)) return `${head} · ระยะกลาง${word(overHalf(m))} (${pctText(m)}) แต่ระยะยาว${word(overHalf(l))} (${pctText(l)})`;
  const both = overHalf(m), tail = `(${pctText(m)} / ${pctText(l)})`;
  if (short == null) return `${head} · ระยะกลางและยาว${word(both)} ${tail}`;
  if (short === both) return `${head} และระยะกลางและยาวก็${word(both)}เช่นกัน ${tail}`;
  return `${head} แต่ระยะกลางและยาว${both ? 'เกินครึ่ง' : 'ยังไม่ถึงครึ่ง'} ${tail}`;
}

/** เปลี่ยนเป็นจุด % เทียบ n วันทำการก่อน · ข้อมูลไม่พอ = null */
export function changeOver(rows: BreadthRow[], key: MaKey, n = CHANGE_DAYS): { diff: number; from: string } | null {
  const last = rows.at(-1)?.[key], prev = rows.at(-1 - n);
  const p = rows.length > n ? prev?.[key] : null;
  return last == null || p == null || !prev ? null : { diff: last - p, from: prev.date };
}

/** % × จำนวนตัว → ปัดเต็ม */
export function countOf(pct: number | null | undefined, denom: number | null | undefined): number | null {
  return pct == null || denom == null ? null : Math.round((pct * denom) / 100);
}

/** แท่งสุทธิต่อวัน · null = วันนั้นไม่มีข้อมูล (ยังกินช่องวันที่ ให้ตรงกับกราฟอื่น) */
export interface NetRow { date: string; up: number | null; down: number | null; flat?: number | null }

/** High / Low รายวัน (จำนวนตัว) */
export function netHighLow(rows: BreadthRow[]): NetRow[] {
  return rows.flatMap(r => {
    const high = countOf(r.pct_new_52wh, r.denom_52w), low = countOf(r.pct_new_52wl, r.denom_52w);
    return high == null || low == null ? [] : [{ date: r.date, up: high, down: low }];
  });
}

/** หุ้นขึ้น / ลงรายวันของชุดที่เลือก */
export function upDownRows(rows: TradableRow[], set: 'liquid' | 'all'): NetRow[] {
  return rows.map(r => ({ date: r.date, up: r[set]?.up ?? null, down: r[set]?.down ?? null, flat: r[set]?.flat ?? null }));
}

/** ปุ่มช่วงที่มีข้อมูลครบจริง · สั้นกว่าทุกปุ่ม = ไม่มีปุ่ม (แสดงทั้งหมด) */
export const rangeOptions = (days: number): number[] => RANGES.filter(d => d <= days);

// ─── EMA จาก Market Stage: ทุกหุ้น เทียบหุ้นที่ซื้อขายได้จริง ─────────────────────

export interface Share { above: number; total: number }
export interface TradableView { minMb: number; ema50: { all: Share; liquid: Share }; ema200: { all: Share; liquid: Share } }

export const sharePct = (s: Share): number | null => (s.total > 0 ? (s.above / s.total) * 100 : null);

export function tradableView(rows: Record<string, unknown>[], minMb: number, isFund: (t: string) => boolean): TradableView | null {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const stocks = rows.filter(r => typeof r.Ticker === 'string' && !isFund(r.Ticker));
  const share = (list: typeof stocks, key: string): Share => {
    const has = list.filter(r => n(r.Price) != null && n(r[key]) != null);
    return { above: has.filter(r => n(r.Price)! > n(r[key])!).length, total: has.length };
  };
  if (stocks.length === 0) return null;
  const liquid = stocks.filter(r => (n(r['ADTV(MB)']) ?? -1) >= minMb);
  const both = (key: string) => ({ all: share(stocks, key), liquid: share(liquid, key) });
  return { minMb, ema50: both('EMA50'), ema200: both('EMA200') };
}

// ─── เกณฑ์ป้าย Uptrend / Under Pressure / Correction อ่านจากข้อความ rule ในไฟล์ ──────

export interface StageRule { correctionDd: number; pressureDd: number; pressureMa50: number }
export function parseStageRule(rule: string | null | undefined): StageRule | null {
  const c = /'Correction' ถ้า dd_count_25d >= (\d+)/.exec(rule ?? '');
  const p = /'Under Pressure' ถ้า dd_count_25d >= (\d+) หรือ pct_above_ma50[^<;]*< ([\d.]+)%/.exec(rule ?? '');
  return c && p ? { correctionDd: +c[1], pressureDd: +p[1], pressureMa50: +p[2] } : null;
}
