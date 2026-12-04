// กรอง / สรุป / แบ่งหน้า รายการจุดซื้อของ Report Card แบบเหตุการณ์ (ฟังก์ชันล้วน · ใช้ฝั่ง client)
import type { LukEvent, Rs7BuyEvent } from './rcEvents';

export const PAGE_SIZE = 30;

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (k: number, n: number): number | null => (n ? (k / n) * 100 : null);

export function paginate<T>(rows: T[], page: number, size = PAGE_SIZE): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const p = Math.min(Math.max(1, page), pages);
  return { rows: rows.slice((p - 1) * size, p * size), page: p, pages };
}

const byDateDesc = <T extends { date: string }>(a: T, b: T, ka: string, kb: string) => (a.date === b.date ? ka.localeCompare(kb) : a.date < b.date ? 1 : -1);

/** ใหม่ → เก่า (วันเดียวกันเรียงตามชื่อหุ้น) */
export const sortRs7 = (rows: Rs7BuyEvent[]): Rs7BuyEvent[] => [...rows].sort((a, b) => byDateDesc(a, b, a.ticker, b.ticker));
export const sortLuk = (rows: LukEvent[]): LukEvent[] => [...rows].sort((a, b) => byDateDesc(a, b, a.symbol, b.symbol));

const inRange = (d: string, from: string | null, to: string | null) => (!from || d >= from) && (!to || d <= to);

// ── RS-7 ───────────────────────────────────────────────────────────────────
export interface Rs7Filter { from: string | null; to: string | null; patterns: number[]; phases: string[] }
export const RS7_ALL: Rs7Filter = { from: null, to: null, patterns: [], phases: [] };

/** เลือกว่าง = ไม่กรองด้านนั้น */
export function filterRs7(rows: Rs7BuyEvent[], f: Rs7Filter): Rs7BuyEvent[] {
  return rows.filter(r => inRange(r.date, f.from, f.to)
    && (!f.patterns.length || f.patterns.includes(r.pattern))
    && (!f.phases.length || f.phases.includes(r.phase ?? 'neutral')));
}

export interface Rs7Sum { n: number; nDone: number; winPct: number | null; avg: number | null; setAvg: number | null; excess: number | null }
/** ผล 20 วัน ของแถวที่วัดครบ (r20 != null) · ชนะ = r20 > 0 · เทียบ SET = ค่าเฉลี่ยของ (r20 − set20) เฉพาะแถวที่มี set20 */
export function summarizeRs7(rows: Rs7BuyEvent[]): Rs7Sum {
  const done = rows.filter(r => r.r20 != null);
  const withSet = done.filter(r => r.set20 != null);
  return {
    n: rows.length, nDone: done.length,
    winPct: pct(done.filter(r => (r.r20 as number) > 0).length, done.length),
    avg: mean(done.map(r => r.r20 as number)),
    setAvg: mean(withSet.map(r => r.set20 as number)),
    excess: mean(withSet.map(r => (r.r20 as number) - (r.set20 as number))),
  };
}

// ── Luk ────────────────────────────────────────────────────────────────────
export type StopFilter = 'all' | 'hit' | 'miss';
export interface LukFilter { from: string | null; to: string | null; regimes: string[]; setups: string[]; stop: StopFilter }
export const LUK_ALL: LukFilter = { from: null, to: null, regimes: [], setups: [], stop: 'all' };

export function filterLuk(rows: LukEvent[], f: LukFilter): LukEvent[] {
  return rows.filter(r => inRange(r.date, f.from, f.to)
    && (!f.regimes.length || f.regimes.includes(r.regime ?? ''))
    && (!f.setups.length || f.setups.includes(r.setup))
    && (f.stop === 'all' || (f.stop === 'hit' ? r.stoppedEntryDay === true : r.stoppedEntryDay === false)));
}

export interface LukSum { n: number; nDone: number; winPct: number | null; avg: number | null; stopPct: number | null }
/** ผล 10 วัน ของแถวที่ครบ (r10 != null) · โดน stop วันเข้า = สัดส่วนของทุกแถวที่กรอง */
export function summarizeLuk(rows: LukEvent[]): LukSum {
  const done = rows.filter(r => r.r10 != null);
  const known = rows.filter(r => r.stoppedEntryDay != null);
  return {
    n: rows.length, nDone: done.length,
    winPct: pct(done.filter(r => (r.r10 as number) > 0).length, done.length),
    avg: mean(done.map(r => r.r10 as number)),
    stopPct: pct(known.filter(r => r.stoppedEntryDay).length, known.length),
  };
}

export const distinct = <T,>(xs: T[]): T[] => Array.from(new Set(xs));

// ── กราฟแท่ง (ความยาว = win%) ───────────────────────────────────────────────
export interface BarItem {
  key: string; label: string; sub?: string; win: number | null; avg: number | null; n: number; small: boolean;
  href?: string;          // ชื่อกดได้ → ไป Knowledge Base (เปิดแท็บเดิม)
  regimeCode?: string;    // ป้าย regime ของ Luk (ชื่อไทย + รหัสในวงเล็บ)
}

/** ดี → แย่ (win% มาก → น้อย · ไม่มีค่า = ท้ายสุด) */
export function sortBars(items: BarItem[]): BarItem[] {
  return [...items].sort((a, b) => (a.win == null ? 1 : 0) - (b.win == null ? 1 : 0) || (b.win ?? 0) - (a.win ?? 0));
}
