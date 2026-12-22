// แบบกราฟ (แท่งเทียน / เส้น) และช่วงเวลาที่ผู้ใช้เลือกในหน้า /scanner และ /scan-desk
// จำข้ามหุ้นและข้ามการเปิดหน้าใหม่ (localStorage) · ใช้ localStorage ไม่ได้ = จำเฉพาะรอบที่เปิดอยู่
import type { Timeframe } from '@/components/StockChart';

export interface ChartPrefs { kind: 'candle' | 'line'; tf: Timeframe }
export const DEFAULT_PREFS: ChartPrefs = { kind: 'candle', tf: '6M' };
export const TIMEFRAMES: [Timeframe, string, number][] = [['1M', '1 เดือน', 21], ['3M', '3 เดือน', 63], ['6M', '6 เดือน', 126], ['1Y', '1 ปี', 252]];
export const PREFS_KEY = 'scan-chart';

/** ค่าผิดรูป = ค่าเริ่มต้นของช่องนั้น */
export function parsePrefs(raw: string | null): ChartPrefs {
  let o: unknown = null;
  try { o = raw ? JSON.parse(raw) : null; } catch { /* ผิดรูป = ค่าเริ่มต้น */ }
  const p = (typeof o === 'object' && o !== null ? o : {}) as Record<string, unknown>;
  return { kind: p.kind === 'line' ? 'line' : 'candle', tf: TIMEFRAMES.find(([k]) => k === p.tf)?.[0] ?? DEFAULT_PREFS.tf };
}

let current: ChartPrefs | null = null;
const listeners = new Set<() => void>();

export function readPrefs(): ChartPrefs {
  if (!current) {
    let raw: string | null = null;
    try { raw = window.localStorage.getItem(PREFS_KEY); } catch { /* ปิดการเก็บข้อมูล */ }
    current = parsePrefs(raw);
  }
  return current;
}
export function savePrefs(p: Partial<ChartPrefs>): void {
  current = { ...readPrefs(), ...p };
  try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(current)); } catch { /* จำเฉพาะรอบนี้ */ }
  listeners.forEach(f => f());
}
export function watchPrefs(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
