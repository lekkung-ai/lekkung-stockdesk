// server: 52W High/Low จาก weinstein.json เฉพาะ 2 ค่านั้น (0 = engine ไม่มีค่า ถือว่าไม่มี)
import raw from '../data/scans/weinstein.json';

export type Week52 = Record<string, [high: number, low: number]>;

export function loadWeek52(): Week52 {
  const out: Week52 = {};
  for (const w of raw as { Ticker: string; '52W_High': number | null; '52W_Low': number | null }[]) {
    const high = w['52W_High'];
    const low = w['52W_Low'];
    if (high != null && high > 0 && low != null && low > 0) out[w.Ticker] = [high, low];
  }
  return out;
}
