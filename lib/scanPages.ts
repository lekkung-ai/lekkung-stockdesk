// ข้อมูลของ 2 หน้าที่หน้าตาเดียวกัน — ฟังก์ชันล้วน: ผลสแกน → หุ้นละ 1 แถวของแต่ละหน้า
//   scanner = /scanner (Quant Scanner): หุ้นที่ผ่าน ≥ 1 ใน 5 กลยุทธ์ (lib/strategyPage) · หุ้นสามัญราคา ≥ 2 บาท
//   desk    = /scan-desk (Lekkung Stock Scanner): หุ้นที่ติด ≥ 1 ใน 9 สูตร
// เลขของหน้าหนึ่งไม่ขึ้นกับอีกหน้า · แต่ละแถวบอกแค่ว่าอีกหน้าติดอะไรบ้าง (cross)
import type { SeenBySource, SeenInfo } from './firstSeen';
import { whyOf, type Cond, type WhyRaw } from './formulaWhy';
import type { OvLight } from './overviewData';
import type { FormulaData, TableId } from './formulaTable';
import { breakoutHiddenWhy, listableWhy } from './breakoutColumns';
import { breakoutChip, QS_MIN_PRICE, type QsInputs } from './quantScanner';
import { num, RC_KEY, rowsOf, str, type QsReportCard, type RcExtra, type RcKey } from './quantScannerInputs';
import type { LightTable } from './reportCardLight';
import { buildDesk, EFIN_ID, LEKKUNG_ID, relativeToSet, type DeskData, type DeskScan } from './scanDesk';
import { pendingOf, shownDays, shownStage, type StagePending } from './stageConfirm';
import { comparePlans, isVcpRow, PLAN_ABOUT, PLAN_LABEL, PLAN_ORDER, type PlanChip, type PlanKey } from './strategyPage';

export type PageId = 'scanner' | 'desk';
export const PAGE_PATH: Record<PageId, string> = { scanner: '/scanner', desk: '/scan-desk' };
export const PAGE_NAME: Record<PageId, string> = { scanner: 'Quant Scanner', desk: 'Lekkung Stock Scanner' };

/** full = ราคา 6 เดือน + EMA50 จาก tv_scans.json (ตรงกับ dates) · short = กราฟย่อจาก sparklines.json · none = ไม่มีราคา */
export type ChartKind = 'full' | 'short' | 'none';

export interface ScanStock {
  ticker: string;
  name: string;
  price: number | null;
  chg: number | null;
  stage: string | null;
  stageDays: number | null;
  pending: StagePending | null;
  rs: number | null;
  adtv: number | null;
  /** ผ่านเกณฑ์งบของ SEPA (Fundamental_Pass) · เฉพาะหน้า scanner */
  fp?: boolean;
  pe: number | null;
  high52: number | null;
  /** high52 มาจาก sepa_checklist (ราคาปรับปันผล) */
  high52Adj?: boolean;
  valueMb: number | null;
  subsector: string | null;
  /** ผลตอบแทนลบ SET ใน 3 เดือน (จุด %) */
  vsSet: number | null;
  efinDays: number | null;
  /** กลยุทธ์ / สูตรของหน้านี้ที่ติด · fresh = ที่เพิ่งติดวันนี้ */
  keys: string[];
  fresh: string[];
  /** ของอีกหน้า · crossListed = หุ้นนี้มีอยู่ในอีกหน้า */
  cross: string[];
  crossListed: boolean;
  /** ของอีกหน้าแบบเต็ม ให้ดูได้โดยไม่ต้องย้ายหน้า (crossListed เท่านั้น): แผนตามกลยุทธ์ (หน้า desk) · เงื่อนไขของสูตร (หน้า scanner) */
  crossChips?: PlanChip[];
  crossWhy?: Record<string, Cond[]>;
  /** เฉพาะหน้า scanner */
  chips: PlanChip[];
  /** เฉพาะหน้า desk */
  why: Record<string, Cond[]>;
  seen: Record<string, SeenInfo>;
  chart: ChartKind;
  /** ราคาปิดวันแรกของไม้ปัจจุบัน (lib/firstDay) ของกลยุทธ์ / สูตรที่ติด · ไม่มีข้อมูล = ไม่มี key */
  first: Record<string, number>;
  closes: (number | null)[];
  ema50: (number | null)[];
}

/** ปุ่ม 1 ปุ่มของหน้า (การ์ดกลยุทธ์ / ปุ่มสูตร) */
export interface PickInfo {
  key: string;
  label: string;
  about: string;
  ok: boolean;
  /** มีข้อมูลวันก่อนให้เทียบ "ใหม่วันนี้" */
  hasFresh: boolean;
  /** จำนวนในไฟล์สแกน · ที่ไม่ขึ้นหน้านี้เพราะราคา < 2 บาทหรือกองทุน */
  total: number;
  excluded: number;
  rc: QsReportCard | null;
  /** ช่วงที่เก็บผล / ผลวันถัดไปของสแกนเล่นสั้น */
  rcExtra?: RcExtra | null;
  /** ผลตามไฟตลาดของปุ่มนี้ (report_card.json by_light) · null = ไม่มี */
  byLight: LightTable | null;
}

export interface ScanPageData {
  page: PageId;
  rows: ScanStock[];
  picks: PickInfo[];
  /** ชื่อของทุกกลยุทธ์และสูตร (ทั้ง 2 หน้า) */
  labels: Record<string, string>;
  /** หุ้นที่มีในอีกหน้าแต่ไม่มีในหน้านี้ (ลิงก์เก่า ?ticker=) */
  elsewhere: string[];
  light: OvLight | null;
  overviewAsOf: string | null;
  generatedAt: string | null;
  scanDate: string | null;
  /** วันของผลสูตร TradingView (เฉพาะ desk) */
  tradeDate: string | null;
  dates: string[];
  set: [number, number] | null;
  /** ตารางของสูตร / กลยุทธ์ที่อยู่ในหน้านี้ (lib/formulaTable) */
  tables?: Partial<Record<TableId, FormulaData>>;
}

// ── 9 สูตรของ Lekkung Stock Scanner ──
export const FORMULA_ORDER = [EFIN_ID, 'th_quality_uptrend', 'th_fin_and_volume', 'lekkung', LEKKUNG_ID, 'breakout', 'ppbp', 'th_top_gainer_daytrade', 'th_52w_high'];
const OWN: Record<string, { label: string; about: string }> = {
  lekkung: { label: 'Lekkung Growth', about: 'รายได้และกำไรโต ROE เกิน 15% ราคาเหนือ EMA10' },
  [LEKKUNG_ID]: { label: 'Lekkung Daytrade', about: 'ราคาเหนือ EMA200 RSI 7 วันเกิน 50 ADX เกิน 20' },
  breakout: { label: 'Breakout', about: 'พักในกรอบไม่เกิน 20% และอยู่ใกล้ขอบบนกรอบ' },
  ppbp: { label: 'PPBP', about: 'วอลุ่มวันขึ้นชนะวันลง 10 วัน' },
};
/** ชื่อสำรองเมื่อไม่มี tv_scans.json */
const TV_NAME: Record<string, string> = { [EFIN_ID]: 'eFin', th_quality_uptrend: 'Runtrend', th_fin_and_volume: 'Fin&Vol', th_top_gainer_daytrade: 'Top gainer', th_52w_high: '52W high' };
/** สูตรที่ค่ามาจาก TradingView */
export const isTvFormula = (id: string) => !(id in OWN);
/** eFin กับ Lekkung Growth เกณฑ์เกือบเหมือนกัน → นับเป็น 1 สูตร */
export const formulaFamilies = (ids: string[]) => new Set(ids.map(k => (k === 'lekkung' ? EFIN_ID : k))).size;

/** ขึ้นหน้า /scanner ได้: หุ้นสามัญราคา ≥ 2 บาท */
export const isListable = (b: QsInputs['base'][number] | undefined) => !!b && !b.isFund && b.price != null && b.price >= QS_MIN_PRICE;

/** ผลสูตรคัดหุ้นสำหรับหน้าที่ต้องการแค่รายชื่อ (/stock, /market-stage) · ไม่มี tv_scans.json = เหลือ Lekkung Daytrade (แบบเดียวกับ /scan-desk) */
export const membershipDesk = (tv: unknown, daytrade: unknown, scanDate: string | null): DeskData | null =>
  buildDesk({ tv, history: null, lekkung: daytrade, lekkungDiff: null })
  ?? buildDesk({ tv: { trade_date: scanDate, scans: {}, stocks: {}, dates: [] }, history: null, lekkung: daytrade, lekkungDiff: null });

/** สูตรคัดหุ้น: ใครติดสูตรไหน + ชื่อสูตร — ที่เดียว ใช้ทั้ง /scan-desk, /stock และ /market-stage */
export function formulaBook(inputs: Pick<QsInputs, 'base' | 'lekkung' | 'ppbp' | 'breakout'>, desk: DeskData | null) {
  const base = new Map(inputs.base.map(b => [b.ticker, b]));
  const tvScans = new Map<string, DeskScan>((desk?.scans ?? []).map(s => [s.id, s]));
  const ids = [...FORMULA_ORDER, ...[...tvScans.keys()].filter(id => !FORMULA_ORDER.includes(id))];
  const own: Record<string, string[]> = { lekkung: inputs.lekkung, ppbp: inputs.ppbp, breakout: inputs.breakout.filter(b => breakoutChip(b) && isListable(base.get(b.Ticker))).map(b => b.Ticker) };
  const hits = new Map(ids.map(id => [id, new Set(own[id] ?? desk?.stocks.filter(s => s.scans.includes(id)).map(s => s.ticker) ?? [])]));
  return {
    ids, hits, own, tvScans,
    formulasOf: (t: string) => ids.filter(id => hits.get(id)!.has(t)),
    labelOf: (id: string) => OWN[id]?.label ?? tvScans.get(id)?.label ?? TV_NAME[id] ?? id,
  };
}

export interface PagesRaw {
  inputs: QsInputs;
  plans: Map<string, PlanChip[]>;
  desk: DeskData | null;
  why: WhyRaw;
  sepa: Record<string, unknown>[];
  oneil: Record<string, unknown>[];
  /** ไฟล์ของสูตรที่อ่านไม่ได้รอบนี้ */
  missing: ReadonlySet<string>;
  combined: unknown;
  marketStage: unknown;
  checklist: unknown;
  sparklines: Record<string, unknown>;
  fresh: Record<string, ReadonlySet<string> | null | undefined>;
  seen: SeenBySource;
  reportCard: Partial<Record<RcKey, QsReportCard>>;
  rcExtra?: Partial<Record<RcKey, RcExtra>>;
  byLight?: Record<string, LightTable>;
  first?: Record<string, Map<string, number>>;
}

const known = (a: (number | null)[]) => a.filter(v => v != null).length;

export function buildPages(raw: PagesRaw) {
  const { inputs, plans, desk } = raw;
  const index = (x: unknown, key: string) => new Map(rowsOf(x).map(r => [str(r[key]), r] as const));
  const combined = index(raw.combined, 'ticker'), stages = index(raw.marketStage, 'Ticker'), checklist = index(raw.checklist, 'Ticker');
  const base = new Map(inputs.base.map(b => [b.ticker, b]));
  const listable = (t: string) => isListable(base.get(t));

  // ── สูตร: id → หุ้นที่ติด
  const { ids, hits, own, tvScans, formulasOf, labelOf } = formulaBook(inputs, desk);
  const okOf = (id: string) => (own[id] ? !raw.missing.has(id) : tvScans.get(id)?.ok === true);

  const tickers: Record<PageId, string[]> = { scanner: [...plans.keys()].filter(listable), desk: [...new Set(ids.flatMap(id => [...hits.get(id)!]))] };
  const fundPass = new Set(raw.sepa.filter(r => r.Fundamental_Pass === true).map(r => str(r.Ticker)));
  const inPage = { scanner: new Set(tickers.scanner), desk: new Set(tickers.desk) };
  const deskBy = new Map((desk?.stocks ?? []).map(s => [s.ticker, s]));

  const row = (page: PageId, t: string): ScanStock => {
    const b = base.get(t), d = deskBy.get(t), m = stages.get(t), c = combined.get(t);
    const chips = plans.get(t) ?? [], planKeys = PLAN_ORDER.filter(k => chips.some(x => x.key === k)), formulas = formulasOf(t);
    const keys: string[] = page === 'scanner' ? planKeys : formulas;
    const whyAll = () => Object.fromEntries(formulas.map(k => [k, whyOf(k, t, raw.why)])), listed = inPage[page === 'scanner' ? 'desk' : 'scanner'].has(t);
    const sp = raw.sparklines[t], short = Array.isArray(sp) ? sp.map(num).filter((v): v is number => v != null) : [];
    // กราฟเต็มเมื่อ tv_scans.json มีราคามากกว่ากราฟย่อ (หุ้นเข้าใหม่มีไม่ครบ 6 เดือนก็ได้)
    const chart: ChartKind = d && known(d.closes) > Math.max(1, short.length) ? 'full' : short.length > 1 ? 'short' : 'none';
    const price = b?.price ?? num(c?.price) ?? d?.close ?? null, last = short.at(-1), prev = short.at(-2);
    return {
      ticker: t, name: d?.name ?? '', price,
      chg: d?.chg ?? (last != null && prev && price != null && Math.abs(last - price) < 0.011 ? (last / prev - 1) * 100 : null),
      stage: b?.stage ?? shownStage(m) ?? shownStage(c), stageDays: shownDays(m), pending: pendingOf(m), rs: b?.rs ?? num(c?.rs_score),
      adtv: num(m?.['ADTV(MB)']), pe: num(m?.PE_Ratio), high52: d?.high52 ?? num(checklist.get(t)?.['52W_High']), high52Adj: d?.high52 == null && num(checklist.get(t)?.['52W_High']) != null, valueMb: d?.valueMb ?? null,
      subsector: inputs.subsector[t] ?? null, vsSet: chart === 'full' && desk ? relativeToSet(d!, desk.setClose) : null, efinDays: desk ? d?.efinDays.length ?? 0 : null,
      keys, fresh: keys.filter(k => raw.fresh[k]?.has(t)),
      cross: page === 'scanner' ? formulas : planKeys, crossListed: listed,
      ...(listed && page === 'desk' && chips.length ? { crossChips: chips } : {}), ...(listed && page === 'scanner' && formulas.length ? { crossWhy: whyAll() } : {}),
      ...(page === 'scanner' && fundPass.has(t) ? { fp: true } : {}),
      chips: page === 'scanner' ? chips : [], why: page === 'desk' ? whyAll() : {},
      seen: Object.fromEntries(keys.flatMap(k => { const s = raw.seen[k]?.get(t); return s ? [[k, s]] : []; })),
      first: Object.fromEntries(keys.flatMap(k => { const p = raw.first?.[k]?.get(t); return p != null ? [[k, p]] : []; })),
      chart, closes: chart === 'full' ? d!.closes : chart === 'short' ? short : [], ema50: chart === 'full' ? d!.ema50 : [],
    };
  };

  const files: Record<PlanKey, unknown[]> = {
    sepa: raw.sepa.map(r => r.Ticker), vcp: raw.sepa.filter(isVcpRow).map(r => r.Ticker), kell: inputs.kell.map(r => r.Ticker),
    rs7: inputs.rs7.map(r => r.ticker), oneil: raw.oneil.map(r => r.Ticker),
  };
  const pick = (key: string, label: string, about: string, list: unknown[], ok = true): PickInfo => {
    const all = [...new Set(list)].filter((t): t is string => typeof t === 'string');
    return { key, label, about, ok, hasFresh: raw.fresh[key] != null, total: all.length, excluded: PLAN_ORDER.some(k => k === key) ? all.filter(t => !listable(t)).length : 0, rc: raw.reportCard[key as RcKey] ?? null, rcExtra: raw.rcExtra?.[key as RcKey] ?? null, byLight: raw.byLight?.[RC_KEY[key as RcKey] ?? ''] ?? null };
  };
  // แถวของตาราง "อีก N ตัว": หุ้นในไฟล์ที่ไม่ขึ้นปุ่ม · ไม่ต้องมีกราฟ
  const other = (page: PageId, key: string, t: string, why: string) => {
    const s = row(page, t), first = raw.first?.[key]?.get(t);
    return {
      stock: { ...s, chart: 'none' as const, closes: [], ema50: [], fresh: raw.fresh[key]?.has(t) && !s.fresh.includes(key) ? [...s.fresh, key] : s.fresh, first: first != null ? { ...s.first, [key]: first } : s.first },
      why,
    };
  };
  const unlisted = (key: 'sepa' | 'kell' | 'oneil') => [...new Set(files[key].filter((t): t is string => typeof t === 'string'))]
    .filter(t => !listable(t)).map(t => other('scanner', key, t, listableWhy(base.get(t))));
  return {
    labels: { ...PLAN_LABEL, ...Object.fromEntries(ids.map(id => [id, labelOf(id)])) } as Record<string, string>,
    scanner: {
      rows: tickers.scanner.map(t => row('scanner', t)).sort(comparePlans),
      picks: PLAN_ORDER.map(k => pick(k, PLAN_LABEL[k], PLAN_ABOUT[k], files[k])),
      elsewhere: tickers.desk.filter(t => !inPage.scanner.has(t)),
    },
    desk: {
      rows: tickers.desk.map(t => row('desk', t)).sort((a, b) => formulaFamilies(b.keys) - formulaFamilies(a.keys) || (b.adtv ?? 0) - (a.adtv ?? 0) || a.ticker.localeCompare(b.ticker)),
      picks: ids.map(id => pick(id, labelOf(id), OWN[id]?.about ?? tvScans.get(id)?.rule ?? '', [...hits.get(id)!], okOf(id))),
      elsewhere: tickers.scanner.filter(t => !inPage.desk.has(t)),
    },
    others: {
      breakout: inputs.breakout.filter(b => !hits.get('breakout')!.has(b.Ticker)).map(b => other('desk', 'breakout', b.Ticker, breakoutHiddenWhy(b.toBreak, b.boxWidth, base.get(b.Ticker)))),
      sepa: unlisted('sepa'),
      kell: unlisted('kell'),
      oneil: unlisted('oneil'),
    },
  };
}
