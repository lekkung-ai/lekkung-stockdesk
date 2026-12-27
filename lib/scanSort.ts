// การเรียงของ /scanner และ /scan-desk — ฟังก์ชันล้วน ลำดับเดียวใช้ทุกมุมมอง
// ค่าเริ่มต้น (count มาก→น้อย) = ลำดับที่ server ส่งมา ไม่เรียงซ้ำ · ค่าว่างท้ายเสมอทั้ง 2 ทิศ · ค่าเท่ากันคงลำดับเริ่มต้น
import { pctFromFirstDay } from './firstDay';
import { formulaFamilies, type PageId, type ScanStock } from './scanPages';

export const SORT_KEYS = ['count', 'chg', 'rs', 'adtv', 'first', 'name'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = 'asc' | 'desc';
export interface Sort { sort: SortKey; dir: SortDir }

const LABEL: Record<SortKey, string> = { count: 'จำนวนสูตร', chg: '% วันนี้', rs: 'RS', adtv: 'ซื้อขายเฉลี่ย', first: '% จากวันแรก', name: 'ชื่อหุ้น' };
export const sortLabel = (page: PageId, k: SortKey) => (k === 'count' && page === 'scanner' ? 'ค่าเริ่มต้น' : LABEL[k]);
export const naturalDir = (k: SortKey): SortDir => (k === 'name' ? 'asc' : 'desc');
export const DEFAULT_SORT: Sort = { sort: 'count', dir: 'desc' };
export const isDefaultSort = (s: Sort) => s.sort === 'count' && s.dir === 'desc';
/** กดตัวเดิมซ้ำ = สลับทิศ · กดตัวใหม่ = ทิศปกติของตัวนั้น */
export const nextSort = (s: Sort, k: SortKey): Sort => ({ sort: k, dir: s.sort === k ? (s.dir === 'asc' ? 'desc' : 'asc') : naturalDir(k) });

export const hasFirstDay = (rows: Pick<ScanStock, 'first'>[], sel: string) => rows.some(r => r.first?.[sel] != null);
export const sortOptions = (rows: Pick<ScanStock, 'first'>[], sel: string): SortKey[] => SORT_KEYS.filter(k => k !== 'first' || hasFirstDay(rows, sel));

/** % จากราคาปิดวันแรกของไม้ (lib/firstDay) ด้วยราคาที่แสดงบนจอ */
export const firstPctOf = (r: Pick<ScanStock, 'first'>, sel: string, price: number | null): number | null => {
  const first = r.first?.[sel];
  return first == null ? null : pctFromFirstDay(price, { date: '', price: first });
};

export function sortRows<T>(list: T[], s: Sort, valueOf: (row: T, index: number) => number | string | null): T[] {
  if (isDefaultSort(s)) return list;
  const sign = s.dir === 'asc' ? 1 : -1;
  return list.map((row, i) => ({ row, i, v: valueOf(row, i) })).sort((a, b) => {
    if (a.v == null || b.v == null) return a.v == null ? (b.v == null ? a.i - b.i : 1) : -1;
    const d = typeof a.v === 'string' ? a.v.localeCompare(b.v as string) : a.v - (b.v as number);
    return d * sign || a.i - b.i;
  }).map(x => x.row);
}

/** ค่าที่ใช้เรียงของหุ้น 1 ตัว · now = ราคาชุดที่แช่ไว้ตอนกดเรียง · หน้า scanner: count = ลำดับเริ่มต้น */
export function sortValue(page: PageId, sel: string, k: SortKey, r: ScanStock, index: number, now: { price: number | null; chg: number | null }): number | string | null {
  switch (k) {
    case 'count': return page === 'desk' ? formulaFamilies(r.keys) : -index;
    case 'chg': return now.chg;
    case 'rs': return r.rs;
    case 'adtv': return r.adtv;
    case 'first': return firstPctOf(r, sel, now.price);
    case 'name': return r.ticker;
  }
}
