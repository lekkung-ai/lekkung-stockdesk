// การเรียงของ /scanner และ /scan-desk — ฟังก์ชันล้วน ลำดับเดียวใช้ทุกมุมมอง
// ค่าเริ่มต้น (count มาก→น้อย) = ลำดับที่ server ส่งมา ไม่เรียงซ้ำ · ค่าว่างท้ายเสมอทั้ง 2 ทิศ · ค่าเท่ากันคงลำดับเริ่มต้น
import { pctFromFirstDay } from './firstDay';
import type { LkRow } from './lekkungColumns';
import { formulaFamilies, type PageId, type ScanStock } from './scanPages';

export const SORT_KEYS = ['count', 'np', 'rev', 'roe', 'pe', 'days', 'first', 'chg', 'rs', 'adtv', 'name', 'price', 'high52', 'ema10', 'mcap'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = 'asc' | 'desc';
export interface Sort { sort: SortKey; dir: SortDir }

const LABEL: Record<SortKey, string> = {
  count: 'จำนวนสูตร', np: 'กำไรโต', rev: 'รายได้โต', roe: 'ROE', pe: 'P/E', days: 'Days', first: '% จากวันแรก', chg: '% วันนี้', rs: 'RS', adtv: 'ซื้อขายเฉลี่ย', name: 'ชื่อหุ้น',
  price: 'ราคา', high52: 'สูงสุด 52 สัปดาห์', ema10: 'เทียบ EMA10', mcap: 'Market Cap',
};
export const sortLabel = (page: PageId, k: SortKey) => (k === 'count' && page === 'scanner' ? 'ค่าเริ่มต้น' : LABEL[k]);
export const naturalDir = (k: SortKey): SortDir => (k === 'name' ? 'asc' : 'desc');
/** เลือกสูตร Lekkung Growth = กำไรโตมาก → น้อย · อย่างอื่น = ลำดับที่ server ส่งมา */
export const defaultSort = (sel: string): Sort => ({ sort: sel === 'lekkung' ? 'np' : 'count', dir: 'desc' });
export const isDefaultSort = (s: Sort & { sel: string }) => s.sort === defaultSort(s.sel).sort && s.dir === 'desc';
export const isServerOrder = (s: Sort) => s.sort === 'count' && s.dir === 'desc';
/** กดตัวเดิมซ้ำ = สลับทิศ · กดตัวใหม่ = ทิศปกติของตัวนั้น */
export const nextSort = (s: Sort, k: SortKey): Sort => ({ sort: k, dir: s.sort === k ? (s.dir === 'asc' ? 'desc' : 'asc') : naturalDir(k) });

export const hasFirstDay = (rows: Pick<ScanStock, 'first'>[], sel: string) => rows.some(r => r.first?.[sel] != null);
/** มีเฉพาะสูตร Lekkung Growth · MENU = ตัวที่อยู่ในปุ่มเรียง ที่เหลือกดจากหัวตาราง */
const LK_ONLY: SortKey[] = ['np', 'rev', 'roe', 'pe', 'days', 'price', 'high52', 'ema10', 'mcap'];
const TABLE_ONLY: SortKey[] = ['price', 'high52', 'ema10', 'mcap'];
export const canSort = (k: SortKey, rows: Pick<ScanStock, 'first'>[], sel: string) =>
  (k === 'first' ? hasFirstDay(rows, sel) : sel === 'lekkung' || !LK_ONLY.includes(k));
export const sortOptions = (rows: Pick<ScanStock, 'first'>[], sel: string, current?: SortKey): SortKey[] =>
  SORT_KEYS.filter(k => canSort(k, rows, sel) && (!TABLE_ONLY.includes(k) || k === current));

/** % จากราคาปิดวันแรกของไม้ (lib/firstDay) ด้วยราคาที่แสดงบนจอ */
export const firstPctOf = (r: Pick<ScanStock, 'first'>, sel: string, price: number | null): number | null => {
  const first = r.first?.[sel];
  return first == null ? null : pctFromFirstDay(price, { date: '', price: first });
};

export function sortRows<T>(list: T[], s: Sort, valueOf: (row: T, index: number) => number | string | null): T[] {
  if (isServerOrder(s)) return list;
  const sign = s.dir === 'asc' ? 1 : -1;
  return list.map((row, i) => ({ row, i, v: valueOf(row, i) })).sort((a, b) => {
    if (a.v == null || b.v == null) return a.v == null ? (b.v == null ? a.i - b.i : 1) : -1;
    const d = typeof a.v === 'string' ? a.v.localeCompare(b.v as string) : a.v - (b.v as number);
    return d * sign || a.i - b.i;
  }).map(x => x.row);
}

/** ค่าที่ใช้เรียงของหุ้น 1 ตัว · now = ราคาชุดที่แช่ไว้ตอนกดเรียง · lk = แถว Lekkung Growth (เมื่อเลือกสูตรนั้น) · หน้า scanner: count = ลำดับเริ่มต้น */
export function sortValue(page: PageId, sel: string, k: SortKey, r: ScanStock, index: number, now: { price: number | null; chg: number | null }, lk?: LkRow): number | string | null {
  switch (k) {
    case 'count': return page === 'desk' ? formulaFamilies(r.keys) : -index;
    case 'chg': return now.chg;
    case 'rs': return r.rs;
    case 'adtv': return lk ? lk.ADTV_MB ?? null : r.adtv;
    case 'first': return firstPctOf(r, sel, now.price);
    case 'name': return r.ticker;
    case 'np': return lk?.NetProfit_Growth_QoQY ?? null;
    case 'rev': return lk?.Revenue_Growth_YoY ?? null;
    case 'roe': return lk?.ROE ?? null;
    case 'pe': return lk?.PE_Ratio ?? null;
    case 'days': return lk?.days ?? null;
    case 'price': return now.price;
    case 'high52': return lk?.['52W_High'] ?? null;
    case 'ema10': return lk?.EMA_10 != null && lk.Close != null ? lk.Close - lk.EMA_10 : null;
    case 'mcap': return lk?.Market_Cap ?? null;
  }
}
