// สถานะของ /scanner และ /scan-desk (ปุ่มที่เลือก / สถานะ / ตัวกรอง) ↔ URL และการนับเลขบนปุ่ม — ฟังก์ชันล้วน ใช้กติกาเดียวกันทั้ง 2 หน้า
// เลขบนปุ่ม = จำนวนหุ้นที่จะเห็นเมื่อกดปุ่มนั้น · เลือกได้ทีละปุ่ม · กดซ้ำ = กลับไป "ทั้งหมด"
import type { QsTab } from './quantScanner';
import { HAS_OTHERS, isTableId } from './formulaTable';
import { DEFAULT_MIN_ADTV_MB, inMinAdtv, parseAdtv } from './liquidity';
import { formulaFamilies, type PageId, type ScanStock } from './scanPages';
import { ALL_STAGES, parseStages } from './scannerQuery';
import { canSort, defaultSort, isDefaultSort, naturalDir, SORT_KEYS, type SortDir, type SortKey } from './scanSort';
import { hasEntry, isPlanKey, planState } from './strategyPage';

export type StateKey = QsTab | 'all';
export const STATE_KEYS: StateKey[] = ['all', 'today', 'near', 'watch'];
/** ANY = ปุ่ม "ทั้งหมด" · MULTI = "ติด 2 สูตรขึ้นไป" (เฉพาะ /scan-desk) */
export const ANY = 'any';
export const MULTI = 'multi';

export interface ScanView {
  /** ปุ่มที่เลือก: กลยุทธ์ / สูตร / ANY / MULTI */
  sel: string;
  /** สถานะ (เฉพาะ /scanner) */
  state: StateKey;
  /** desk = ทีละตัว · table = ตาราง (มือถือ = รายชื่อเป็นการ์ด) · wall = กราฟรวม */
  view: 'desk' | 'table' | 'wall';
  /** ต้องติดทุกตัว (มาจาก ?need= ของหน้าอื่น) */
  need: string[];
  mine: boolean;
  minAdtv: number;
  /** ว่าง = ทุก Stage */
  stages: ReadonlySet<string>;
  subsector: string | null;
  ticker: string | null;
  sort: SortKey;
  dir: SortDir;
  /** เฉพาะหุ้นงบผ่าน (F+) · เฉพาะปุ่ม SEPA */
  fund: boolean;
  /** สูตรที่มีตารางของตัวเอง: เฉพาะเข้าใหม่ / หลุดวันนี้ / ย้อนหลัง · hist = หุ้นที่เปิดย้อนหลัง */
  lk: LkMode | null;
  hist: string | null;
}
const LK_MODES = ['new', 'dropped', 'history', 'others'] as const;
export type LkMode = (typeof LK_MODES)[number];

type Saved = ReadonlySet<string>;

/** หุ้นที่ผ่านตัวกรองทั่วไป (ไม่รวมปุ่มที่เลือกและสถานะ) */
export function poolOf(rows: ScanStock[], v: ScanView, saved: Saved): ScanStock[] {
  return rows.filter(r => inMinAdtv(r.adtv, v.minAdtv)
    && (v.stages.size === 0 || (r.stage != null && v.stages.has(r.stage)))
    && (v.subsector == null || r.subsector === v.subsector)
    && v.need.every(k => r.keys.includes(k) || r.cross.includes(k))
    && (!v.mine || saved.has(r.ticker)));
}

export const hasPick = (r: Pick<ScanStock, 'keys'>, sel: string) => (sel === ANY ? true : sel === MULTI ? formulaFamilies(r.keys) > 1 : r.keys.includes(sel));

/** สถานะของหุ้นตามกลยุทธ์ที่เลือก ("ทั้งหมด" = ดีที่สุดในทุกกลยุทธ์) */
export const stateOf = (r: Pick<ScanStock, 'chips'>, sel: string): QsTab => planState(sel === ANY ? r.chips : r.chips.filter(c => c.key === sel));

export function listOf(rows: ScanStock[], v: ScanView, saved: Saved): ScanStock[] {
  return poolOf(rows, v, saved).filter(r => hasPick(r, v.sel) && (v.state === 'all' || stateOf(r, v.sel) === v.state) && (v.lk !== 'new' || r.fresh.includes(v.sel)) && (!v.fund || !!r.fp));
}

export const pickCount = (pool: ScanStock[], sel: string) => pool.filter(r => hasPick(r, sel)).length;

export const choose = (v: ScanView, key: string): ScanView => ({ ...v, sel: v.sel === key ? ANY : key, state: 'all' });
export const toggleStage = (v: ScanView, s: string): ScanView => {
  const stages = new Set(v.stages);
  if (!stages.delete(s)) stages.add(s);
  return { ...v, stages };
};
/** ค่าที่ปุ่มที่เลือกไม่มี (การเรียง / โหมดของตารางสูตร) → กลับค่าเริ่มต้น */
export const fitSort = (v: ScanView, rows: ScanStock[]): ScanView => {
  const out = canSort(v.sort, rows, v.sel) ? v : { ...v, ...defaultSort(v.sel) };
  const ok = isTableId(out.sel) ? out.lk !== 'others' || HAS_OTHERS.has(out.sel) : !out.lk && !out.hist;
  const fit = ok ? out : { ...out, lk: null, hist: null };
  return fit.fund && fit.sel !== 'sepa' ? { ...fit, fund: false } : fit;
};
/** กดปุ่มเลือก: ถ้ากำลังเรียงแบบค่าเริ่มต้น → ใช้ค่าเริ่มต้นของปุ่มใหม่ */
export const repick = (v: ScanView, key: string, rows: ScanStock[]): ScanView => {
  const next = { ...choose(v, key), lk: null, hist: null, fund: false };
  return fitSort(isDefaultSort(v) ? { ...next, ...defaultSort(next.sel) } : next, rows);
};
/** มีสถานะให้เลือกไหม: กลยุทธ์ที่ยังไม่มีจุดเข้า (SEPA / Kell / CAN SLIM) ไม่มี */
export const hasStates = (page: PageId, sel: string) => page === 'scanner' && (!isPlanKey(sel) || hasEntry(sel));

/** ป้าย NEW: เลือกปุ่มใดอยู่ = เพิ่งติดตัวนั้น · "ทั้งหมด" / "ติด 2 สูตรขึ้นไป" = เพิ่งติดตัวใดก็ได้ของหน้านี้ */
export const isNewFor = (r: Pick<ScanStock, 'fresh'>, sel: string) => (sel === ANY || sel === MULTI ? r.fresh.length > 0 : r.fresh.includes(sel));

type Params = { get(name: string): string | null };
/** ชื่อของปุ่มที่เลือกใน URL: /scanner?strategy= · /scan-desk?filter= (?filter=saved = หุ้นที่เก็บไว้ ทั้ง 2 หน้า) */
const SEL_PARAM: Record<PageId, string> = { scanner: 'strategy', desk: 'filter' };

/** keys = ปุ่มของหน้านี้ · allKeys = กลยุทธ์และสูตรของทั้ง 2 หน้า (ใช้กับ ?need=) */
export function viewFromUrl(page: PageId, sp: Params, rows: ScanStock[], keys: string[], allKeys: string[] = keys): ScanView {
  const list = (name: string) => (sp.get(name) ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const known = [...keys, ANY, ...(page === 'desk' ? [MULTI] : [])];
  const sel = list(SEL_PARAM[page]).find(k => known.includes(k)) ?? ANY;   // ลิงก์เก่าที่มีหลายปุ่ม = ใช้ตัวแรกที่รู้จัก
  const stage = sp.get('stage'), sub = sp.get('sub'), ticker = sp.get('ticker')?.toUpperCase() ?? null;
  const sortKey = SORT_KEYS.find(k => k === sp.get('sort')), dir = sp.get('dir');
  const v: ScanView = fitSort({
    ...(sortKey ? { sort: sortKey, dir: dir === 'asc' || dir === 'desc' ? dir : naturalDir(sortKey) } : defaultSort(sel)),
    fund: sp.get('fund') === '1',
    lk: LK_MODES.find(m => m === sp.get('lk')) ?? null, hist: sp.get('h')?.toUpperCase() ?? null,
    sel, state: hasStates(page, sel) ? STATE_KEYS.find(t => t === sp.get('tab')) ?? 'all' : 'all',
    view: (['table', 'wall'] as const).find(x => x === sp.get('view')) ?? 'desk',
    need: [...new Set(list('need').map(k => k.toLowerCase()))].filter(k => allKeys.includes(k)), mine: list('filter').includes('saved'),
    minAdtv: parseAdtv(sp.get('adtv'), DEFAULT_MIN_ADTV_MB), stages: stage == null ? new Set() : parseStages(stage),
    subsector: sub && rows.some(r => r.subsector === sub) ? sub : null, ticker,
  }, rows);
  // ลิงก์ที่ระบุหุ้น: โดนสภาพคล่องเริ่มต้นตัดออก → เปิดกว้างให้เห็น
  const target = ticker ? rows.find(r => r.ticker === ticker) : undefined;
  return target && sp.get('adtv') == null && !inMinAdtv(target.adtv, v.minAdtv) ? { ...v, minAdtv: 0 } : v;
}

/** ค่าเริ่มต้นทั้งหมด = '' (URL สะอาด) */
export function viewToQuery(page: PageId, v: ScanView): string {
  const q = new URLSearchParams();
  if (v.state !== 'all') q.set('tab', v.state);
  if (v.view !== 'desk') q.set('view', v.view);
  if (page === 'scanner' && v.sel !== ANY) q.set('strategy', v.sel);
  if (v.need.length) q.set('need', v.need.join(','));
  const filter = [...(page === 'desk' && v.sel !== ANY ? [v.sel] : []), ...(v.mine ? ['saved'] : [])];
  if (filter.length) q.set('filter', filter.join(','));
  if (v.minAdtv !== DEFAULT_MIN_ADTV_MB) q.set('adtv', String(v.minAdtv));
  if (v.stages.size) q.set('stage', ALL_STAGES.filter(s => v.stages.has(s)).join(','));
  if (v.subsector) q.set('sub', v.subsector);
  if (!isDefaultSort(v)) { q.set('sort', v.sort); if (v.dir !== naturalDir(v.sort)) q.set('dir', v.dir); }
  if (v.fund) q.set('fund', '1');
  if (v.lk) q.set('lk', v.lk);
  if (v.lk === 'history' && v.hist) q.set('h', v.hist);
  if (v.ticker) q.set('ticker', v.ticker);
  return q.toString().replace(/%2C/g, ',');
}

/**
 * URL เปลี่ยนเป็น query: หน้าเขียนเอง หรือมาจากการนำทาง · written = ค่าที่หน้าเขียนไปแล้วแต่ยังไม่ย้อนกลับมา (เก่า → ใหม่)
 * ค่าที่หน้าเขียนมาถึงช้าและอาจข้ามบางค่า → ตัดทิ้งถึงตัวที่มาถึง · ค่าอื่น = นำทาง ล้างทั้งหมด
 */
export function receiveQuery(written: string[], query: string): { navigated: boolean; written: string[] } {
  const i = written.lastIndexOf(query);
  return { navigated: i < 0, written: i < 0 ? [] : written.slice(i + 1) };
}
