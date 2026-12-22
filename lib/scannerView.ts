// สถานะของหน้า /scanner (แท็บ / ปุ่ม / ตัวกรอง) ↔ URL และการนับเลขบนปุ่ม — ฟังก์ชันล้วน
// กลยุทธ์ / ADTV / Stage / Subsector / need กรองด้วย filterRows ของ lib/quantScanner ชุดเดิม · สูตรคัดหุ้นกรองต่อจากนั้น
import { filterRows, QS_DEFAULT_STAGES, STRATEGY_ORDER, tabCounts, type QsTab, type StrategyKey } from './quantScanner';
import { DEFAULT_MIN_ADTV_MB, inMinAdtv } from './liquidity';
import { parseAdtv, parseNeed, parseStages } from './scannerQuery';
import type { ScannerStock } from './scannerStocks';

export type TabKey = QsTab | 'all';
export const TAB_KEYS: TabKey[] = ['today', 'near', 'watch', 'all'];
/** ปุ่ม "ทั้งหมด" ของแต่ละแถว = ติดอย่างน้อย 1 กลยุทธ์ / 1 สูตร · MULTI = ปุ่ม "ติด 2 สูตรขึ้นไป" */
export const ANY = 'any';
export const MULTI = 'multi';

export interface ScannerView {
  tab: TabKey;
  /** desk = ทีละตัว · table = ตาราง (มือถือ = รายชื่อเป็นการ์ด) · wall = กราฟรวม (มือถือแสดงทีละตัว) */
  view: 'desk' | 'table' | 'wall';
  /** ปุ่มแถวกลยุทธ์ที่เลือก (ได้ทีละปุ่ม): กลยุทธ์ / ANY */
  strategy: StrategyKey | typeof ANY | null;
  /** ต้องผ่านทุกตัว (มาจาก ?need= ของหน้าอื่น) */
  need: StrategyKey[];
  /** ปุ่มแถวสูตรที่เลือก (ได้ทีละปุ่ม): id ของสูตร / ANY / MULTI */
  formula: string | null;
  mine: boolean;
  minAdtv: number;
  /** ว่าง = ทุก Stage */
  stages: ReadonlySet<string>;
  subsector: string | null;
  ticker: string | null;
  /** แท็บ / Stage ก่อนกดปุ่มแรกของ 2 แถว — คืนค่าเมื่อเลิกเลือกครบทั้ง 2 แถว */
  before: { tab: TabKey; stages: ReadonlySet<string> } | null;
}

const NONE: ReadonlySet<never> = new Set();
const hasStrategy = (r: ScannerStock, k: NonNullable<ScannerView['strategy']>) => (k === ANY ? r.chips.length > 0 : r.chips.some(c => c.key === k));
const hasFormula = (r: ScannerStock, f: string) => (f === ANY ? r.scans.length > 0 : f === MULTI ? r.scans.length > 1 : r.scans.includes(f));

/** หุ้นที่ผ่านทุกตัวกรอง ยกเว้นแท็บ */
export function filterStocks(rows: ScannerStock[], v: ScannerView, saved: ReadonlySet<string>): ScannerStock[] {
  return filterRows(rows, { minAdtv: v.minAdtv, stages: v.stages, strategies: NONE, need: new Set(v.need), subsector: v.subsector })
    .filter(r => (v.strategy == null || hasStrategy(r, v.strategy)) && (v.formula == null || hasFormula(r, v.formula)) && (!v.mine || saved.has(r.ticker)));
}

export const inTab = (r: ScannerStock, tab: TabKey) => tab === 'all' || r.tab === tab;

/** จำนวนต่อแท็บ · หุ้นที่ติดเฉพาะสูตรนับเฉพาะ "ทั้งหมด" */
export function countTabs(rows: ScannerStock[]): Record<TabKey, number> {
  const listed = rows.filter((r): r is ScannerStock & { tab: QsTab } => r.tab != null);
  return { ...tabCounts(listed), all: rows.length };
}

/**
 * หุ้นที่เห็นเมื่อกดปุ่มกลยุทธ์นั้น (เลขบนปุ่ม = จำนวนนี้) · ปุ่มของทั้ง 2 แถวพาไปแท็บ "ทั้งหมด" + ทุก Stage จึงไม่นับตามแท็บ / Stage
 * ปุ่มอื่นในแถวเดียวกันที่กดอยู่ไม่นับรวม · อีกแถวต้องติดด้วย
 */
export function strategyStocks(rows: ScannerStock[], v: ScannerView, key: NonNullable<ScannerView['strategy']>, saved: ReadonlySet<string>): ScannerStock[] {
  return filterStocks(rows, { ...v, strategy: key, stages: NONE }, saved);
}

export function formulaCount(rows: ScannerStock[], v: ScannerView, id: string, saved: ReadonlySet<string>): number {
  return filterStocks(rows, { ...v, formula: id, stages: NONE }, saved).length;
}

const toggled = <T,>(s: ReadonlySet<T>, x: T): Set<T> => { const n = new Set(s); if (!n.delete(x)) n.add(x); return n; };
export const toggleStage = (v: ScannerView, s: string): ScannerView => ({ ...v, stages: toggled(v.stages, s) });

type Picked = Pick<ScannerView, 'strategy' | 'formula'>;

/**
 * กฎเดียวของปุ่ม 2 แถว: เลือกปุ่ม → ไปแท็บ "ทั้งหมด" + ทุก Stage · เลิกเลือกครบทั้ง 2 แถว → คืนแท็บ / Stage ก่อนกดปุ่มแรก
 * (สลับปุ่มกี่ครั้งก็คืนค่าก่อนปุ่มแรก · เปิดจากลิงก์ที่เลือกมาแล้ว = ไม่มีค่าก่อนหน้า → ทั้งหมด + Stage ขาขึ้น)
 */
function choose(v: ScannerView, next: Partial<Picked>): ScannerView {
  const n = { ...v, ...next }, had = v.strategy != null || v.formula != null;
  if (n.strategy == null && n.formula == null) return had ? { ...n, before: null, ...(v.before ?? { tab: 'all', stages: new Set(QS_DEFAULT_STAGES) }) } : n;
  const before = had ? v.before : { tab: v.tab, stages: v.stages };
  const picking = next.strategy != null || next.formula != null;
  return picking ? { ...n, before, tab: 'all', stages: NONE } : { ...n, before };
}

/** กดปุ่ม = เลือกปุ่มนั้นปุ่มเดียวในแถว · กดปุ่มเดิมซ้ำ = เลิกเลือก */
export const toggleStrategy = (v: ScannerView, k: NonNullable<ScannerView['strategy']>): ScannerView => choose(v, { strategy: v.strategy === k ? null : k });
export const toggleFormula = (v: ScannerView, id: string): ScannerView => choose(v, { formula: v.formula === id ? null : id });
export const clearButtons = (v: ScannerView): ScannerView => ({ ...choose(v, { strategy: null, formula: null }), mine: false });

/** แท็บแรกที่มีหุ้น (เข้าวันนี้ → ใกล้ → เฝ้าดู → ทั้งหมด) */
export function firstTab(rows: ScannerStock[]): TabKey {
  const c = countTabs(rows);
  return TAB_KEYS.find(t => c[t] > 0) ?? 'today';
}

type Params = { get(name: string): string | null };

export function viewFromUrl(sp: Params, rows: ScannerStock[], formulaIds: string[], saved: ReadonlySet<string>): ScannerView {
  const list = (name: string) => (sp.get(name) ?? '').split(',');
  const filter = list('filter');   // ?filter= ใช้ชื่อเดียวกับ /scan-desk เดิม: id สูตร · any · multi · saved
  const known = [...formulaIds, ANY, MULTI];
  const formula = filter.find(f => known.includes(f)) ?? null;   // ลิงก์เก่าที่มีหลายสูตร = ใช้ตัวแรก
  const strategy = list('strategy').map(k => (k === ANY ? ANY : STRATEGY_ORDER.find(s => s === k))).find(k => k != null) ?? null;
  const stageRaw = sp.get('stage'), tabRaw = TAB_KEYS.find(t => t === sp.get('tab'));
  const ticker = sp.get('ticker')?.toUpperCase() ?? null;
  const sub = sp.get('sub');
  const v: ScannerView = {
    tab: tabRaw ?? 'all', view: (['table', 'wall'] as const).find(x => x === sp.get('view')) ?? 'desk',
    strategy, need: parseNeed(sp.get('need')),
    formula, mine: filter.includes('saved'),
    minAdtv: parseAdtv(sp.get('adtv'), DEFAULT_MIN_ADTV_MB),
    stages: stageRaw == null && (strategy || formula) ? NONE : parseStages(stageRaw),
    subsector: sub && rows.some(r => r.subsector === sub) ? sub : null, ticker, before: null,
  };
  if (tabRaw) return v;
  const shown = filterStocks(rows, v, saved);
  // ลิงก์ที่ระบุหุ้น: เปิดแท็บที่มีหุ้นตัวนั้น · โดนตัวกรองเริ่มต้นตัดออก → เปิดกว้างให้เห็น
  const target = ticker ? rows.find(r => r.ticker === ticker) : undefined;
  if (target && !shown.includes(target)) {
    const wide: ScannerView = { ...v, stages: stageRaw == null ? NONE : v.stages, minAdtv: sp.get('adtv') == null && !inMinAdtv(target.adtv, v.minAdtv) ? 0 : v.minAdtv };
    if (filterStocks(rows, wide, saved).includes(target)) return wide;
  }
  if (strategy || formula) return v;
  return { ...v, tab: target && shown.includes(target) ? target.tab ?? 'all' : firstTab(shown) };
}

export function viewToQuery(v: ScannerView): string {
  const q = new URLSearchParams();
  q.set('tab', v.tab);
  if (v.view !== 'desk') q.set('view', v.view);
  if (v.strategy) q.set('strategy', v.strategy);
  if (v.need.length) q.set('need', v.need.join(','));
  const filter = [...(v.formula ? [v.formula] : []), ...(v.mine ? ['saved'] : [])];
  if (filter.length) q.set('filter', filter.join(','));
  if (v.minAdtv !== DEFAULT_MIN_ADTV_MB) q.set('adtv', String(v.minAdtv));
  const isDefault = v.stages.size === QS_DEFAULT_STAGES.length && QS_DEFAULT_STAGES.every(s => v.stages.has(s));
  if (!isDefault) q.set('stage', v.stages.size ? [...v.stages].join(',') : 'all');
  if (v.subsector) q.set('sub', v.subsector);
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

/** ป้าย NEW ของแถว: เลือกสูตร (หรือกลยุทธ์) ใดอยู่ = ดูเฉพาะตัวนั้น · นอกนั้น = เพิ่งติดสูตรคัดหุ้นใดก็ได้ */
export function isNewFor(r: Pick<ScannerStock, 'newIn' | 'newStrategies'>, v: Picked): boolean {
  if (v.formula && v.formula !== ANY && v.formula !== MULTI) return r.newIn.includes(v.formula);
  if (!v.formula && v.strategy && v.strategy !== ANY) return r.newStrategies.includes(v.strategy);
  return r.newIn.length > 0;
}
