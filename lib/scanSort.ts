// การเรียงของ /scanner และ /scan-desk — ฟังก์ชันล้วน ลำดับเดียวใช้ทุกมุมมอง
// ค่าเริ่มต้น (count มาก→น้อย) = ลำดับที่ server ส่งมา ไม่เรียงซ้ำ · ค่าว่างท้ายเสมอทั้ง 2 ทิศ · ค่าเท่ากันคงลำดับเริ่มต้น
import type { BoRow } from './breakoutColumns';
import { pctFromFirstDay } from './firstDay';
import { isTableId, type TableId } from './formulaTable';
import type { KellRow } from './kellColumns';
import type { OneilRow } from './oneilColumns';
import { scoreRank, type SepaRow } from './sepaColumns';
import { toNum } from './sepaTier';
import type { LkRow } from './lekkungColumns';
import { analystRatingRank, type DtRow } from './lekkungDaytradeColumns';
import { formulaFamilies, type PageId, type ScanStock } from './scanPages';

export const SORT_KEYS = ['count', 'np', 'rev', 'roe', 'pe', 'days', 'first', 'chg', 'rs', 'adtv', 'name', 'price', 'high52', 'ema10', 'mcap', 'vol', 'relvol', 'tech', 'rsi', 'adx', 'ema200', 'eps', 'epsg', 'div', 'analyst', 'tobreak', 'boxwidth', 'breakprice', 'sma150', 'passed', 'signal', 'emaval', 'dist', 'from52', 'sma50', 'sma200', 'vcp', 'topivot', 'score'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = 'asc' | 'desc';
export interface Sort { sort: SortKey; dir: SortDir }

const LABEL: Record<SortKey, string> = {
  count: 'จำนวนสูตร (eFin + Growth นับ 1)', np: 'กำไรโต', rev: 'รายได้โต', roe: 'ROE', pe: 'P/E', days: 'Days', first: '% จากวันแรก', chg: '% วันนี้', rs: 'RS', adtv: 'ซื้อขายเฉลี่ย', name: 'ชื่อหุ้น',
  price: 'ราคา', high52: 'สูงสุด 52 สัปดาห์', ema10: 'เทียบ EMA10', mcap: 'Market Cap',
  vol: 'Vol', relvol: 'Rel Vol', tech: 'Tech Rating', rsi: 'RSI(7)', adx: 'ADX', ema200: '% เหนือ EMA200', eps: 'EPS', epsg: 'EPS โต', div: 'Div Yield', analyst: 'Analyst Rating',
  tobreak: '% To Break', boxwidth: 'Box Width', breakprice: 'Break Price', sma150: 'SMA150 Chg',
  passed: 'ผ่านกี่กลยุทธ์', signal: 'Signal', emaval: 'EMA10', dist: 'ห่าง EMA10', from52: 'ห่างจาก 52W High',
  sma50: 'SMA50', sma200: 'SMA200', vcp: 'VCP (จำนวนหดตัว)', topivot: 'ถึง Pivot', score: 'Score',
};
export const sortLabel = (page: PageId, k: SortKey) => (k === 'count' && page === 'scanner' ? 'ค่าเริ่มต้น' : LABEL[k]);
/** ทิศตอนกดครั้งแรก: ค่าที่ "น้อย = ดี" เริ่มจากน้อย */
export const naturalDir = (k: SortKey): SortDir => (['name', 'tobreak', 'boxwidth', 'signal', 'dist', 'topivot'].includes(k) ? 'asc' : 'desc');
/** ลำดับเริ่มต้นของสูตรที่มีตารางของตัวเอง · อย่างอื่น = ลำดับที่ server ส่งมา */
const DEFAULT_KEY: Record<TableId, SortKey> = { lekkung: 'np', lekkung_daytrade: 'chg', breakout: 'tobreak', sepa: 'rs', kell: 'dist', oneil: 'rs' };
export const defaultSort = (sel: string): Sort => {
  const sort = isTableId(sel) ? DEFAULT_KEY[sel] : 'count';
  return { sort, dir: naturalDir(sort) };
};
export const isDefaultSort = (s: Sort & { sel: string }) => s.sort === defaultSort(s.sel).sort && s.dir === defaultSort(s.sel).dir;
export const isServerOrder = (s: Sort) => s.sort === 'count' && s.dir === 'desc';
/** กดตัวเดิมซ้ำ = สลับทิศ · กดตัวใหม่ = ทิศปกติของตัวนั้น */
export const nextSort = (s: Sort, k: SortKey): Sort => ({ sort: k, dir: s.sort === k ? (s.dir === 'asc' ? 'desc' : 'asc') : naturalDir(k) });

export const hasFirstDay = (rows: Pick<ScanStock, 'first'>[], sel: string) => rows.some(r => r.first?.[sel] != null);
/** คีย์ที่มีทุกปุ่ม · ที่เหลือมีเฉพาะสูตรที่มีตารางของตัวเอง · TABLE_ONLY = ไม่อยู่ในปุ่มเรียง กดจากหัวตาราง */
const COMMON: SortKey[] = ['count', 'chg', 'rs', 'adtv', 'name'];
const OWN: Record<TableId, SortKey[]> = {
  lekkung: ['np', 'rev', 'roe', 'pe', 'days', 'price', 'high52', 'ema10', 'mcap'],
  lekkung_daytrade: ['vol', 'relvol', 'tech', 'days', 'price', 'rsi', 'adx', 'ema200', 'mcap', 'pe', 'eps', 'epsg', 'div', 'analyst'],
  breakout: ['tobreak', 'boxwidth', 'days', 'price', 'breakprice', 'sma150'],
  sepa: ['from52', 'topivot', 'days', 'score', 'price', 'passed', 'high52', 'sma50', 'sma200', 'vcp'],
  kell: ['dist', 'signal', 'days', 'price', 'passed', 'emaval'],
  oneil: ['days', 'price', 'passed', 'high52', 'from52', 'pe', 'roe', 'np', 'mcap'],
};
const TABLE_ONLY: Record<TableId, SortKey[]> = { lekkung: ['high52', 'ema10', 'mcap'], lekkung_daytrade: ['rsi', 'adx', 'ema200', 'mcap', 'pe', 'eps', 'epsg', 'div', 'analyst'], breakout: ['breakprice', 'sma150'], sepa: ['high52', 'sma50', 'sma200', 'vcp'], kell: ['emaval'], oneil: ['high52'] };
export const canSort = (k: SortKey, rows: Pick<ScanStock, 'first'>[], sel: string) =>
  (k === 'first' ? hasFirstDay(rows, sel)
    // ตารางใน /scanner ไม่มี "ค่าเริ่มต้น (จำนวน)" — ค่าเริ่มต้นของมันคือคอลัมน์ของตัวเอง
    : k === 'count' ? sel !== 'sepa' && sel !== 'kell' && sel !== 'oneil'
      : COMMON.includes(k) || (isTableId(sel) && OWN[sel].includes(k)));
/** all = ปุ่มเรียงของตารางบนจอแคบ (หัวคอลัมน์ถูกซ่อน จึงต้องมีครบทุกตัว) */
export const sortOptions = (rows: Pick<ScanStock, 'first'>[], sel: string, current?: SortKey, all = false): SortKey[] =>
  SORT_KEYS.filter(k => canSort(k, rows, sel) && (all || k === current || !(isTableId(sel) && TABLE_ONLY[sel].includes(k))));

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

/** ค่าที่ใช้เรียงของหุ้น 1 ตัว · now = ราคาชุดที่แช่ไว้ตอนกดเรียง · row = แถวตารางของสูตรที่เลือก (ถ้ามี) · หน้า scanner: count = ลำดับเริ่มต้น */
export function sortValue(page: PageId, sel: string, k: SortKey, r: ScanStock, index: number, now: { price: number | null; chg: number | null }, row?: LkRow | DtRow | BoRow | KellRow | OneilRow | SepaRow): number | string | null {
  const lk = sel === 'lekkung' ? (row as LkRow | undefined) : undefined, dt = sel === 'lekkung_daytrade' ? (row as DtRow | undefined) : undefined, bo = sel === 'breakout' ? (row as BoRow | undefined) : undefined;
  const ke = sel === 'kell' ? (row as KellRow | undefined) : undefined, on = sel === 'oneil' ? (row as OneilRow | undefined) : undefined, se = sel === 'sepa' ? (row as SepaRow | undefined) : undefined;
  switch (k) {
    case 'count': return page === 'desk' ? formulaFamilies(r.keys) : -index;
    case 'chg': return now.chg;
    // SEPA: RS เท่ากัน → คะแนนรวมมากก่อน (ลำดับเดิมของหน้า SEPA)
    case 'rs': return se ? se.RS_Rating + se.score.total / 1000 : r.rs;
    case 'adtv': return lk ? lk.ADTV_MB ?? null : bo ? bo['ADTV(MB)'] : r.adtv;
    case 'first': return firstPctOf(r, sel, now.price);
    case 'name': return r.ticker;
    case 'np': return on ? on.Profit_Growth_YoY : lk?.NetProfit_Growth_QoQY ?? null;
    case 'rev': return lk?.Revenue_Growth_YoY ?? null;
    case 'roe': return (lk ?? on)?.ROE ?? null;
    case 'pe': return (lk ?? dt ?? on)?.PE_Ratio ?? null;
    case 'days': return (lk ?? dt ?? bo ?? ke ?? on ?? se)?.days ?? null;
    case 'price': return now.price;
    case 'high52': return (lk ?? on ?? se)?.['52W_High'] ?? null;
    case 'ema10': return lk?.EMA_10 != null && lk.Close != null ? lk.Close - lk.EMA_10 : null;
    case 'mcap': return (lk ?? dt ?? on)?.Market_Cap ?? null;
    case 'vol': return dt?.Volume ?? null;
    case 'relvol': return dt?.Rel_Volume ?? null;
    case 'tech': return dt?.Tech_Rating ?? null;
    case 'rsi': return dt?.RSI7 ?? null;
    case 'adx': return dt?.ADX ?? null;
    case 'ema200': return dt?.Pct_Above_EMA200 ?? null;
    case 'eps': return dt?.EPS_TTM ?? null;
    case 'epsg': return dt?.EPS_Growth_YoY ?? null;
    case 'div': return dt?.Div_Yield ?? null;
    case 'analyst': return dt ? analystRatingRank(dt.Analyst_Rating) : null;
    case 'tobreak': return bo?.box.away ?? null;
    case 'boxwidth': return bo?.Box_Width ?? null;
    case 'breakprice': return bo?.box.high ?? null;
    case 'sma150': return bo?.SMA150_Chg ?? null;
    case 'passed': return r.keys.length;
    case 'signal': return ke?.Signal ?? null;
    case 'emaval': return ke?.EMA10 ?? null;
    case 'dist': return ke?.['Dist_EMA10_%'] == null ? null : Math.abs(ke['Dist_EMA10_%']);
    case 'from52': return se ? se['%_From_High'] : on?.['%_From_52W_High'] ?? null;
    case 'sma50': return se?.SMA_50 ?? null;
    case 'sma200': return se?.SMA_200 ?? null;
    case 'vcp': return toNum(se?.VCP_T);
    case 'topivot': return toNum(se?.VCP_ToPivot);
    case 'score': return se ? scoreRank(se) : null;
  }
}
