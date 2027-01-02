// /backtest — ทดสอบกลยุทธ์ย้อนหลังกับราคารายวันของหุ้น 1 ตัว (ฟังก์ชันล้วน · ราคาจาก /api/chart)
// กติกา: สัญญาณจากราคาปิด → ซื้อ/ขายที่ราคาเปิดวันถัดไป · ซื้ออย่างเดียว เต็มพอร์ต ทีละไม้ · พอร์ตตีมูลค่าทุกวัน
//        (ขาดทุนระหว่างถือจึงอยู่ใน max drawdown ด้วย) · ไม่รวมปันผล
export interface Bar { time: string; open: number; high: number; low: number; close: number; volume: number }
export type StrategyId = 'ema' | 'breakout' | 'rsi' | 'dca';
export interface Params { a: number; b: number; stopPct: number; feePct: number }
export interface Trade { entryDate: string; entry: number; exitDate: string | null; exit: number; retPct: number; days: number; reason: 'signal' | 'stop' | 'open' }
export interface Point { time: string; value: number; hold: number }
export interface Result {
  from: string; to: string; totalPct: number; holdPct: number; cagrPct: number | null; maxDdPct: number; holdDdPct: number;
  closed: number; winPct: number | null; avgWinPct: number | null; avgLossPct: number | null; profitFactor: number | null; exposurePct: number;
  trades: Trade[]; curve: Point[];
}
export interface DcaResult { from: string; to: string; rounds: number; invested: number; value: number; profitPct: number; avgCost: number; worstPct: number; lumpPct: number; curve: Point[] }

export const STRATEGIES: Record<StrategyId, { label: string; rule: (p: Params) => string; a: string; b: string | null; defaults: [number, number]; ranges: [[number, number], [number, number]] }> = {
  ema: { label: 'EMA ตัดกัน', a: 'EMA สั้น', b: 'EMA ยาว', defaults: [10, 50], ranges: [[2, 100], [5, 250]], rule: p => `ซื้อเมื่อ EMA${p.a} ตัดขึ้นเหนือ EMA${p.b} · ขายเมื่อตัดลง` },
  breakout: { label: 'Breakout', a: 'ทะลุ high กี่วัน', b: 'หลุด low กี่วัน', defaults: [20, 10], ranges: [[5, 250], [3, 120]], rule: p => `ซื้อเมื่อปิดเหนือ high ${p.a} วันก่อนหน้า · ขายเมื่อปิดต่ำกว่า low ${p.b} วันก่อนหน้า` },
  rsi: { label: 'RSI', a: 'ซื้อเมื่อ RSI ต่ำกว่า', b: 'ขายเมื่อ RSI สูงกว่า', defaults: [30, 70], ranges: [[5, 60], [40, 95]], rule: p => `ซื้อเมื่อ RSI(14) ต่ำกว่า ${p.a} · ขายเมื่อสูงกว่า ${p.b}` },
  dca: { label: 'DCA รายเดือน', a: 'ซื้อเดือนละ (บาท)', b: null, defaults: [5000, 0], ranges: [[100, 1000000], [0, 0]], rule: p => `ซื้อ ${p.a.toLocaleString('en-US')} บาท ที่ราคาเปิดวันทำการแรกของทุกเดือน ไม่ขาย` },
};
/** ค่าคอมรวม VAT ต่อขา (%) */
export const DEFAULT_FEE = 0.17;
/** ไม้ปิดแล้วน้อยกว่านี้ = ยังสรุปไม่ได้ */
export const MIN_TRADES = 30;

/** พารามิเตอร์ใช้ไม่ได้ → ข้อความ · ใช้ได้ → null */
export function paramError(id: StrategyId, p: Params): string | null {
  const s = STRATEGIES[id];
  for (const [v, label, [lo, hi]] of [[p.a, s.a, s.ranges[0]], ...(s.b ? [[p.b, s.b, s.ranges[1]]] : [])] as [number, string, [number, number]][]) {
    if (!Number.isFinite(v) || v < lo || v > hi) return `${label}: ใส่ ${lo.toLocaleString('en-US')}–${hi.toLocaleString('en-US')}`;
    if (id !== 'rsi' && !Number.isInteger(v)) return `${label}: ใส่จำนวนเต็ม`;
  }
  if (id === 'ema' && p.a >= p.b) return 'EMA สั้นต้องน้อยกว่า EMA ยาว';
  if (id === 'rsi' && p.a >= p.b) return 'RSI ฝั่งซื้อต้องต่ำกว่าฝั่งขาย';
  if (!Number.isFinite(p.stopPct) || p.stopPct < 0 || p.stopPct > 50) return 'ตัดขาดทุน: ใส่ 0–50';
  if (!Number.isFinite(p.feePct) || p.feePct < 0 || p.feePct > 2) return 'ค่าคอม: ใส่ 0–2';
  return null;
}

/** ตัดวันที่ไม่มีการซื้อขาย (หุ้นถูกพัก / ข้อมูลว่าง) และวันซ้ำ */
export function cleanBars(raw: unknown): Bar[] {
  if (!Array.isArray(raw)) return [];
  const m = new Map<string, Bar>();
  for (const b of raw as Partial<Bar>[]) {
    if (b && typeof b.time === 'string' && [b.open, b.high, b.low, b.close].every(v => typeof v === 'number' && Number.isFinite(v) && v > 0) && (b.volume ?? 0) > 0) m.set(b.time, b as Bar);
  }
  return [...m.values()].sort((x, y) => x.time.localeCompare(y.time));
}

/** EMA เริ่มจากค่าเฉลี่ย n วันแรก · ก่อนนั้น = null */
export function ema(v: number[], n: number): (number | null)[] {
  const out: (number | null)[] = [];
  let e = 0;
  v.forEach((x, i) => {
    if (i < n) e += x / n; else e += (x - e) * (2 / (n + 1));
    out.push(i < n - 1 ? null : e);
  });
  return out;
}
/** RSI แบบ Wilder */
export function rsi(v: number[], n = 14): (number | null)[] {
  const out: (number | null)[] = [null];
  let up = 0, dn = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0);
    if (i <= n) { up += u / n; dn += w / n; } else { up = (up * (n - 1) + u) / n; dn = (dn * (n - 1) + w) / n; }
    out.push(i < n ? null : up + dn === 0 ? 50 : (100 * up) / (up + dn));
  }
  return out;
}

/** สัญญาณต่อวัน: 1 = ซื้อ · -1 = ขาย · start = วันแรกที่ตัวชี้วัดครบ */
function signals(bars: Bar[], id: Exclude<StrategyId, 'dca'>, p: Params): { sig: number[]; start: number } {
  const c = bars.map(b => b.close);
  if (id === 'ema') {
    const f = ema(c, p.a), s = ema(c, p.b);
    return { start: p.b, sig: c.map((_, i) => {
      if (i < p.b) return 0;
      const now = f[i]! - s[i]!, was = f[i - 1]! - s[i - 1]!;
      return now > 0 && was <= 0 ? 1 : now < 0 && was >= 0 ? -1 : 0;
    }) };
  }
  if (id === 'rsi') {
    const r = rsi(c);
    return { start: 14, sig: r.map(x => (x == null ? 0 : x < p.a ? 1 : x > p.b ? -1 : 0)) };
  }
  const start = Math.max(p.a, p.b);
  return { start, sig: bars.map((b, i) => {
    if (i < start) return 0;
    if (b.close > Math.max(...bars.slice(i - p.a, i).map(x => x.high))) return 1;
    return b.close < Math.min(...bars.slice(i - p.b, i).map(x => x.low)) ? -1 : 0;
  }) };
}

const worstDrop = (v: number[]) => { let top = -Infinity, dd = 0; for (const x of v) { top = Math.max(top, x); dd = Math.min(dd, x / top - 1); } return dd * 100; };
const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const dayGap = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function runBacktest(bars: Bar[], id: Exclude<StrategyId, 'dca'>, p: Params): Result | null {
  const { sig, start } = signals(bars, id, p);
  if (bars.length < start + 20) return null;
  const fee = p.feePct / 100;
  // เทียบกับถือเฉย ๆ: ซื้อที่ราคาเปิดวันเดียวกับวันแรกที่กลยุทธ์ซื้อได้
  const first = start + 1, holdShares = (1 - fee) / bars[first].open;
  let cash = 1, shares = 0, entry = 0, entryDate = '', stop = 0, cost = 0, held = 0;
  const trades: Trade[] = [], curve: Point[] = [];
  const sell = (price: number, date: string, reason: Trade['reason']) => {
    cash = shares * price * (1 - fee);
    trades.push({ entryDate, entry, exitDate: date, exit: price, retPct: (cash / cost - 1) * 100, days: dayGap(entryDate, date), reason });
    shares = 0;
  };
  for (let i = first; i < bars.length; i++) {
    const b = bars[i], s = sig[i - 1];
    if (shares > 0 && s === -1) sell(b.open, b.time, 'signal');
    else if (shares === 0 && s === 1) {
      cost = cash; shares = (cash * (1 - fee)) / b.open; cash = 0; entry = b.open; entryDate = b.time;
      stop = p.stopPct > 0 ? b.open * (1 - p.stopPct / 100) : 0;
    }
    if (shares > 0) held++;
    // เปิดต่ำกว่าจุดตัด = ขายได้แค่ราคาเปิด
    if (shares > 0 && stop > 0 && b.low <= stop) sell(Math.min(b.open, stop), b.time, 'stop');
    curve.push({ time: b.time, value: shares > 0 ? shares * b.close : cash, hold: holdShares * b.close });
  }
  const last = bars[bars.length - 1];
  const done = trades.slice();
  if (shares > 0) trades.push({ entryDate, entry, exitDate: null, exit: last.close, retPct: ((shares * last.close) / cost - 1) * 100, days: dayGap(entryDate, last.time), reason: 'open' });
  const win = done.filter(t => t.retPct > 0).map(t => t.retPct), loss = done.filter(t => t.retPct <= 0).map(t => t.retPct);
  const end = curve[curve.length - 1], years = dayGap(curve[0].time, end.time) / 365.25, lossSum = -loss.reduce((a, b) => a + b, 0);
  return {
    from: curve[0].time, to: end.time, totalPct: (end.value - 1) * 100, holdPct: (end.hold - 1) * 100,
    cagrPct: years >= 1 ? (end.value ** (1 / years) - 1) * 100 : null,
    maxDdPct: worstDrop([1, ...curve.map(x => x.value)]), holdDdPct: worstDrop([1, ...curve.map(x => x.hold)]),
    closed: done.length, winPct: done.length ? (win.length / done.length) * 100 : null, avgWinPct: avg(win), avgLossPct: avg(loss),
    profitFactor: lossSum > 0 ? win.reduce((a, b) => a + b, 0) / lossSum : null, exposurePct: (held / curve.length) * 100, trades, curve,
  };
}

export function runDca(bars: Bar[], p: Params): DcaResult | null {
  // เดือนแรกอาจเริ่มกลางเดือน → เริ่มเดือนถัดไป
  const startAt = bars.findIndex((b, i) => i > 0 && b.time.slice(0, 7) !== bars[i - 1].time.slice(0, 7));
  if (startAt < 0) return null;
  const fee = p.feePct / 100;
  let shares = 0, invested = 0, rounds = 0, worst = 0;
  const curve: Point[] = [];
  for (let i = startAt; i < bars.length; i++) {
    const b = bars[i];
    if (b.time.slice(0, 7) !== bars[i - 1].time.slice(0, 7)) { shares += (p.a * (1 - fee)) / b.open; invested += p.a; rounds++; }
    const value = shares * b.close;
    worst = Math.min(worst, value / invested - 1);
    curve.push({ time: b.time, value, hold: invested });
  }
  const end = curve[curve.length - 1];
  return { from: curve[0].time, to: end.time, rounds, invested, value: end.value, profitPct: (end.value / invested - 1) * 100, avgCost: invested / shares, worstPct: worst * 100, lumpPct: ((bars[bars.length - 1].close * (1 - fee)) / bars[startAt].open - 1) * 100, curve };
}
