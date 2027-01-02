// ตัวชี้วัดเทคนิค ณ แท่งวันล่าสุด (ฟังก์ชันล้วน · ราคาจาก /api/chart ชุดเดียวกับกราฟหน้าหุ้น)
import { ema, rsi, type Bar } from '@/lib/backtest';

export interface Technicals {
  date: string; close: number;
  rsi: number; macd: number; macdSignal: number; macdHist: number; macdHistPrev: number;
  k: number; d: number; adx: number; plusDi: number; minusDi: number;
  bbUp: number; bbMid: number; bbLow: number; bbPos: number | null; bbWidth: number;
  atr: number; atrPct: number; relVol: number | null;
  ma: { label: string; value: number | null; dist: number | null }[];
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** ค่าเฉลี่ยแบบ Wilder: เริ่มจากค่าเฉลี่ย n ตัวแรก */
function wilder(v: number[], n: number): number[] {
  const out = [mean(v.slice(0, n))];
  for (let i = n; i < v.length; i++) out.push((out[out.length - 1] * (n - 1) + v[i]) / n);
  return out;
}

/** ต้องมีอย่างน้อย 60 แท่ง ไม่งั้น null */
export function technicals(bars: Bar[]): Technicals | null {
  if (bars.length < 60) return null;
  const c = bars.map(b => b.close), last = bars[bars.length - 1], close = last.close;
  const e12 = ema(c, 12), e26 = ema(c, 26);
  const macd = c.map((_, i) => (e26[i] == null ? null : e12[i]! - e26[i]!)).filter((x): x is number => x != null);
  const sig = ema(macd, 9), at = (k: number) => macd[macd.length - k] - sig[sig.length - k]!;

  const rawK = (i: number) => {
    const w = bars.slice(i - 13, i + 1), hi = Math.max(...w.map(b => b.high)), lo = Math.min(...w.map(b => b.low));
    return hi === lo ? 50 : ((bars[i].close - lo) / (hi - lo)) * 100;
  };
  const n = bars.length, kAt = (i: number) => mean([rawK(i), rawK(i - 1), rawK(i - 2)]);

  const tr: number[] = [], up: number[] = [], dn: number[] = [];
  for (let i = 1; i < n; i++) {
    const b = bars[i], p = bars[i - 1], u = b.high - p.high, w = p.low - b.low;
    tr.push(Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close)));
    up.push(u > w && u > 0 ? u : 0); dn.push(w > u && w > 0 ? w : 0);
  }
  const atrS = wilder(tr, 14), upS = wilder(up, 14), dnS = wilder(dn, 14);
  const pdi = atrS.map((a, i) => (a ? (100 * upS[i]) / a : 0)), mdi = atrS.map((a, i) => (a ? (100 * dnS[i]) / a : 0));
  const adx = wilder(pdi.map((p, i) => (p + mdi[i] ? (100 * Math.abs(p - mdi[i])) / (p + mdi[i]) : 0)), 14);

  const w20 = c.slice(-20), mid = mean(w20), sd = Math.sqrt(mean(w20.map(x => (x - mid) ** 2)));
  const vol = mean(bars.slice(-21, -1).map(b => b.volume)), atr = atrS[atrS.length - 1];
  const ma = (label: string, value: number | null) => ({ label, value, dist: value ? (close / value - 1) * 100 : null });
  const lastEma = (k: number) => ema(c, k)[n - 1];
  return {
    date: last.time, close, rsi: rsi(c)[n - 1]!, macd: macd[macd.length - 1], macdSignal: sig[sig.length - 1]!, macdHist: at(1), macdHistPrev: at(2),
    k: kAt(n - 1), d: mean([kAt(n - 1), kAt(n - 2), kAt(n - 3)]), adx: adx[adx.length - 1], plusDi: pdi[pdi.length - 1], minusDi: mdi[mdi.length - 1],
    bbUp: mid + 2 * sd, bbMid: mid, bbLow: mid - 2 * sd, bbPos: sd ? ((close - mid + 2 * sd) / (4 * sd)) * 100 : null, bbWidth: ((4 * sd) / mid) * 100,
    atr, atrPct: (atr / close) * 100, relVol: vol ? last.volume / vol : null,
    ma: [ma('EMA 10', lastEma(10)), ma('EMA 20', lastEma(20)), ma('EMA 50', lastEma(50)), ma('EMA 100', lastEma(100)), ma('EMA 200', lastEma(200))],
  };
}

export const readRsi = (v: number) => (v >= 70 ? 'ซื้อมากเกิน (≥70)' : v <= 30 ? 'ขายมากเกิน (≤30)' : v >= 50 ? 'ฝั่งซื้อนำ' : 'ฝั่งขายนำ');
export const readStoch = (k: number) => (k >= 80 ? 'โซนบน (≥80)' : k <= 20 ? 'โซนล่าง (≤20)' : 'กลางกรอบ');
export const readAdx = (t: Pick<Technicals, 'adx' | 'plusDi' | 'minusDi'>) => (t.adx < 20 ? 'ไม่มีเทรนด์ชัด' : `เทรนด์${t.plusDi >= t.minusDi ? 'ขึ้น' : 'ลง'}${t.adx >= 40 ? 'แรงมาก' : t.adx >= 25 ? 'ชัด' : 'เริ่มก่อตัว'}`);
export const readMacd = (t: Pick<Technicals, 'macdHist' | 'macdHistPrev'>) => {
  const side = t.macdHist >= 0 ? 'เหนือเส้นสัญญาณ' : 'ใต้เส้นสัญญาณ';
  if (t.macdHist >= 0 !== t.macdHistPrev >= 0) return t.macdHist >= 0 ? 'เพิ่งตัดขึ้น' : 'เพิ่งตัดลง';
  return `${side} · ${Math.abs(t.macdHist) >= Math.abs(t.macdHistPrev) ? 'กว้างขึ้น' : 'แคบลง'}`;
};
export const readBb = (p: number | null) => (p == null ? '—' : p > 100 ? 'ทะลุขอบบน' : p < 0 ? 'หลุดขอบล่าง' : p >= 50 ? 'ครึ่งบนของกรอบ' : 'ครึ่งล่างของกรอบ');
