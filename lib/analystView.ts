// /analysts "มุมมองโบรก" — รวมเรตติ้งล่าสุดของแต่ละโบรกต่อหุ้น จาก data/scans/research_iaa.json (SETTrade IAA) · ฟังก์ชันล้วน
// ไม่มีราคาเป้าหมายในข้อมูลต้นทาง (SETTRADE ห้ามคัดลอก IAA Consensus ไปเผยแพร่) → หน้าลิงก์ไปดูที่ SETTRADE แทน
export type Side = 'buy' | 'hold' | 'sell';
export const SIDE_LABEL: Record<Side, string> = { buy: 'ซื้อ', hold: 'ถือ', sell: 'ขาย' };
/** นับเรตติ้งที่ออกภายในกี่วัน · ช่วงที่ถือว่า "เพิ่งปรับ" */
export const WINDOW_DAYS = 90;
export const CHANGE_DAYS = 30;

export interface BrokerView { broker: string; side: Side; rating: string; date: string; link: string | null; change: 'up' | 'down' | null }
export interface AnalystRow { ticker: string; price: number | null; stage: string | null; buy: number; hold: number; sell: number; latest: string; brokers: BrokerView[] }
export interface AnalystData { asOf: string | null; rows: AnalystRow[]; ups: AnalystChange[]; downs: AnalystChange[] }
/** from = คำแนะนำก่อนหน้าของโบรกเดียวกัน · null = ไม่มีในข้อมูล */
export interface AnalystChange { ticker: string; broker: string; from: string | null; to: string; date: string; link: string | null }

/** ดูเฉพาะคำหน้าวงเล็บ: "HOLD (from BUY)" = ถือ · เครดิตเรตติ้ง / Not rated / ชื่อรายงาน = null */
export function sideOf(rating: string): Side | null {
  const r = rating.split('(')[0].trim().toLowerCase();
  if (/reduce|sell|underperform|underweight|ขาย/.test(r)) return 'sell';
  if (/buy|outperform|overweight|accumulate|^add$|top pick|ซื้อ/.test(r)) return 'buy';
  if (/^(hold|neutral|trading|ถือ)$/.test(r)) return 'hold';
  return null;
}
/** หน้า IAA Consensus ของหุ้น (ราคาเป้าสูงสุด / เฉลี่ย / ต่ำสุด) */
export const consensusUrl = (ticker: string) => `https://www.settrade.com/th/equities/quote/${encodeURIComponent(ticker)}/analyst-consensus`;
const RANK: Record<Side, number> = { sell: 0, hold: 1, buy: 2 };
/** โบรกเขียนเองว่า upgrade / downgrade มาก่อน · ไม่เขียน → เทียบกับเรตติ้งก่อนหน้าของโบรกเดียวกัน */
function changeOf(rating: string, side: Side, prev: Side | null): 'up' | 'down' | null {
  if (/downgrad/i.test(rating)) return 'down';
  if (/upgrad/i.test(rating)) return 'up';
  if (/maintain/i.test(rating)) return null; // โบรกบอกเองว่าคงเดิม
  return prev && prev !== side ? (RANK[side] > RANK[prev] ? 'up' : 'down') : null;
}

/** "Buy (Upgrade from gradual buying)" → "Buy" */
const head = (rating: string) => rating.split('(')[0].trim();
/** คำแนะนำเดิม: โบรกเขียนไว้เอง (from X) มาก่อน · ไม่มี → รายงานก่อนหน้า ถ้าไม่ใช่คำเดียวกับตอนนี้ */
function fromOf(rating: string, prev: string | null): string | null {
  const said = rating.match(/\bfrom\s+([^)]+)\)/i)?.[1].trim();
  const before = said || (prev ? head(prev) : null);
  return before && before.toLowerCase() !== head(rating).toLowerCase() ? before : null;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const minus = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

export function buildAnalystData(raw: unknown, facts: Map<string, { price: number | null; stage: string | null }>): AnalystData {
  const o = raw && typeof raw === 'object' ? (raw as { generated_at?: unknown; items?: unknown }) : {};
  const asOf = str(o.generated_at)?.slice(0, 10) ?? null;
  if (!asOf || !Array.isArray(o.items)) return { asOf, rows: [], ups: [], downs: [] };
  const from = minus(asOf, WINDOW_DAYS), fresh = minus(asOf, CHANGE_DAYS);

  const by = new Map<string, Map<string, { side: Side; rating: string; date: string; ts: number; link: string | null }[]>>();
  for (const x of o.items as unknown[]) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const broker = str(r.broker), rating = str(r.rating), date = str(r.date)?.slice(0, 10), t = Array.isArray(r.tickers) && r.tickers.length === 1 ? str(r.tickers[0]) : null;
    const side = rating && sideOf(rating);
    if (!broker || !rating || !date || !t || !side) continue;
    const url = str(r.url), m = by.get(t) ?? new Map();
    const list = m.get(broker) ?? [];
    list.push({ side, rating, date, ts: typeof r.ts === 'number' ? r.ts : Date.parse(date), link: url?.startsWith('https://') ? url : null });
    m.set(broker, list);
    by.set(t, m);
  }

  const rows: AnalystRow[] = [], ups: AnalystChange[] = [], downs: AnalystChange[] = [];
  for (const [ticker, m] of by) {
    const brokers: BrokerView[] = [];
    for (const [broker, list] of m) {
      list.sort((a, b) => b.ts - a.ts);
      const now = list[0];
      if (now.date < from) continue;
      // ฉบับไทย + อังกฤษของวันเดียวกัน = รายงานเดียว → เทียบกับวันก่อนหน้า
      const prev = list.find(x => x.date < now.date) ?? null;
      const change = changeOf(now.rating, now.side, prev?.side ?? null);
      brokers.push({ broker, side: now.side, rating: now.rating, date: now.date, link: now.link, change });
      if (change && now.date >= fresh) (change === 'up' ? ups : downs).push({ ticker, broker, from: fromOf(now.rating, prev?.rating ?? null), to: head(now.rating), date: now.date, link: now.link });
    }
    if (!brokers.length) continue;
    brokers.sort((a, b) => b.date.localeCompare(a.date) || a.broker.localeCompare(b.broker));
    const n = (s: Side) => brokers.filter(b => b.side === s).length, f = facts.get(ticker);
    rows.push({ ticker, price: f?.price ?? null, stage: f?.stage ?? null, buy: n('buy'), hold: n('hold'), sell: n('sell'), latest: brokers[0].date, brokers });
  }
  rows.sort((a, b) => b.brokers.length - a.brokers.length || b.buy - a.buy || a.ticker.localeCompare(b.ticker));
  const recent = (a: AnalystChange, b: AnalystChange) => b.date.localeCompare(a.date) || a.ticker.localeCompare(b.ticker);
  return { asOf, rows, ups: ups.sort(recent), downs: downs.sort(recent) };
}
