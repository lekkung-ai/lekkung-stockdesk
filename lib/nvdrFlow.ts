// หน้า Fund Flow (NVDR) — ฟังก์ชันล้วน · ไฟล์ nvdr.json เก็บมูลค่าเป็น "บาท" (SET buyValue / sellValue / netValue) ไม่ใช่จำนวนหุ้น

export type FlowDays = 1 | 5;
export interface Flow { buy: number; sell: number; net: number }
/** หุ้น 1 ตัว · d1 / d5 = null เมื่อไฟล์ช่วงนั้นไม่มีหุ้นนี้ */
export interface NvdrStock { symbol: string; d1: Flow | null; d5: Flow | null }
export interface NvdrGroup { name: string; d1: Flow; d5: Flow }
export interface NvdrView { date: string | null; stocks: NvdrStock[]; groups: NvdrGroup[]; totals: { d1: Flow | null; d5: Flow | null } }

export const TOP_N = 20;
export const NO_GROUP = 'อื่นๆ / ไม่ระบุกลุ่ม';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** ?d=5 → 5 วัน · อย่างอื่น → 1 วัน */
export const parseDays = (raw: string | null | undefined): FlowDays => (raw === '5' ? 5 : 1);
export const flowOf = <T extends { d1: Flow | null; d5: Flow | null }>(r: T, days: FlowDays): T['d1'] | T['d5'] => (days === 5 ? r.d5 : r.d1);

/** บาท → ลบ. ทศนิยม 1 ตำแหน่ง มีจุลภาค · signed = ใส่ + / − (ปัดแล้วเป็น 0.0 ไม่ใส่) · null = "—" */
export function fmtMb(baht: number | null | undefined, signed = false): string {
  if (baht == null || !Number.isFinite(baht)) return '—';
  const s = (Math.abs(baht) / 1e6).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (s === '0.0') return s;
  return `${baht < 0 ? '−' : signed ? '+' : ''}${s}`;
}

function readRows(list: unknown): Map<string, Flow> {
  const out = new Map<string, Flow>();
  if (!Array.isArray(list)) return out;
  for (const r of list as Record<string, unknown>[]) {
    const buy = num(r?.Buy), sell = num(r?.Sell), net = num(r?.Net);
    if (typeof r?.Symbol === 'string' && buy != null && sell != null && net != null) out.set(r.Symbol, { buy, sell, net });
  }
  return out;
}

function sum(flows: Iterable<Flow>): Flow | null {
  let any = false;
  const t = { buy: 0, sell: 0, net: 0 };
  for (const f of flows) { any = true; t.buy += f.buy; t.sell += f.sell; t.net += f.net; }
  return any ? t : null;
}

export function buildNvdrView(raw: { latest_date?: unknown; today?: unknown; '5d'?: unknown } | null | undefined, groupOf: (symbol: string) => string | null): NvdrView {
  const d1 = readRows(raw?.today), d5 = readRows(raw?.['5d']);
  const stocks = [...new Set([...d1.keys(), ...d5.keys()])].sort()
    .map(symbol => ({ symbol, d1: d1.get(symbol) ?? null, d5: d5.get(symbol) ?? null }));
  const byGroup = new Map<string, NvdrStock[]>();
  for (const s of stocks) {
    const g = groupOf(s.symbol) ?? NO_GROUP;
    byGroup.set(g, [...(byGroup.get(g) ?? []), s]);
  }
  const zero = { buy: 0, sell: 0, net: 0 };
  const pick = (list: NvdrStock[], k: 'd1' | 'd5') => sum(list.flatMap(s => s[k] ?? []));
  return {
    date: typeof raw?.latest_date === 'string' && raw.latest_date ? raw.latest_date : null,
    stocks,
    groups: [...byGroup].map(([name, list]) => ({ name, d1: pick(list, 'd1') ?? zero, d5: pick(list, 'd5') ?? zero })),
    totals: { d1: sum(d1.values()), d5: sum(d5.values()) },
  };
}

/** 20 อันดับ · ฝั่งซื้อเฉพาะ Net > 0 · ฝั่งขายเฉพาะ Net < 0 */
export function topFlows(stocks: NvdrStock[], days: FlowDays, side: 'buy' | 'sell'): (Flow & { symbol: string })[] {
  const sign = side === 'buy' ? 1 : -1;
  return stocks
    .flatMap(s => { const f = flowOf(s, days); return f && f.net * sign > 0 ? [{ symbol: s.symbol, ...f }] : []; })
    .sort((a, b) => (b.net - a.net) * sign || a.symbol.localeCompare(b.symbol))
    .slice(0, TOP_N);
}

export function sortedGroups(groups: NvdrGroup[], days: FlowDays): (Flow & { name: string })[] {
  return groups.map(g => ({ name: g.name, ...(flowOf(g, days) as Flow) })).sort((a, b) => b.net - a.net);
}

/** ค้นหา: หุ้นละ 1 แถว · ชื่อตรงก่อน แล้วขึ้นต้นด้วยคำค้น แล้วมีคำค้น */
export function searchStocks(stocks: NvdrStock[], query: string): NvdrStock[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  const rank = (s: string) => (s === q ? 0 : s.startsWith(q) ? 1 : 2);
  return stocks.filter(s => s.symbol.toUpperCase().includes(q))
    .sort((a, b) => rank(a.symbol.toUpperCase()) - rank(b.symbol.toUpperCase()) || a.symbol.localeCompare(b.symbol));
}
