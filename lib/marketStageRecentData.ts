// แท็บ "เพิ่งเปลี่ยน" ของ /market-stage (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// อ่าน data/scans/market_stage_transitions.json แล้วส่งให้ browser เฉพาะหุ้นที่เปลี่ยน Stage ใน RECENT_MAX_DAYS
// วันทำการล่าสุด + runs ช่วงท้าย (ไม่ส่งทั้งไฟล์ ~0.9 MB) · ป้ายกลยุทธ์ (lib/strategyPage) และสูตรคัดหุ้น (lib/scanPages) ชุดเดียวกับ /scanner, /scan-desk
// ไฟล์ไม่มี / อ่านไม่ได้ → ว่าง แล้ว build ยังผ่าน · ห้ามแตะ data/history/
import path from 'path';
import { loadQsInputs, readJsonFile } from '@/lib/quantScannerFiles';
import { isObj, rowsOf, str } from '@/lib/quantScannerInputs';
import { readOverview } from '@/lib/overviewData';
import { formulaBook, membershipDesk } from '@/lib/scanPages';
import { scanDateOf } from '@/lib/staleScan';
import { planMap, type PlanChip } from '@/lib/strategyPage';
import { RECENT_DAY_OPTIONS, type StageRun } from '@/lib/stageTransitions';
import { shownRuns } from '@/lib/stageConfirm';

export const RECENT_MAX_DAYS = Math.max(...RECENT_DAY_OPTIONS);

export interface MarketStageRecentData {
  /** วันทำการท้ายสุด RECENT_MAX_DAYS + 1 วัน (วันแรกไว้เป็น "ก่อนช่วง") */
  dates: string[];
  /** confirmed = runs มาจาก confirmedRuns (ไม่ใช่ fallback ค่าดิบ) → ใช้นับ "สลับบ่อย" ได้ */
  tickers: { ticker: string; runs: StageRun[]; confirmed: boolean }[];
  /** มี confirmedRuns ในไฟล์อย่างน้อย 1 ตัว · false = ไม่แสดงป้าย / ตัวเลือก "สลับบ่อย" */
  hasConfirmed: boolean;
  chips: Record<string, PlanChip[]>;
  formulas: Record<string, { key: string; label: string }[]>;
  rs: Record<string, number>;
}

const EMPTY: MarketStageRecentData = { dates: [], tickers: [], hasConfirmed: false, chips: {}, formulas: {}, rs: {} };

export function loadMarketStageRecent(): MarketStageRecentData {
  const raw = readJsonFile(path.join(process.cwd(), 'data', 'scans', 'market_stage_transitions.json'));
  if (!isObj(raw) || !Array.isArray(raw.dates) || !Array.isArray(raw.tickers)) return EMPTY;
  const allDates = raw.dates.filter((d): d is string => typeof d === 'string').sort();
  if (!allDates.length) return EMPTY;
  const dates = allDates.slice(-(RECENT_MAX_DAYS + 1));
  const windowFirst = allDates[Math.max(0, allDates.length - RECENT_MAX_DAYS)];

  const tickers: MarketStageRecentData['tickers'] = [];
  for (const t of raw.tickers) {
    if (!isObj(t) || typeof t.ticker !== 'string' || !Array.isArray(t.runs)) continue;
    // Stage ยืนยัน (confirmedRuns · แบบ D) ถ้ามี · ไฟล์เก่าที่ยังไม่มี = runs ดิบ
    const src = shownRuns(t as { runs?: unknown[]; confirmedRuns?: unknown });
    const runs = (Array.isArray(src) ? src : t.runs).filter((r): r is StageRun =>
      Array.isArray(r) && r.length >= 3 && typeof r[0] === 'string' && typeof r[1] === 'string' && typeof r[2] === 'string')
      .map(r => [r[0], r[1], r[2]] as StageRun);
    // run แรกที่เริ่มในช่วง → เก็บตั้งแต่ run ก่อนหน้า (ไว้บอก "จาก")
    const first = runs.findIndex((r, i) => i > 0 && r[1] >= windowFirst);
    if (first < 0) continue;
    tickers.push({ ticker: t.ticker, runs: runs.slice(first - 1), confirmed: Array.isArray(t.confirmedRuns) && t.confirmedRuns.length > 0 });
  }

  const cwd = process.cwd();
  const inputs = loadQsInputs();
  const plans = planMap({
    sepa: rowsOf(readJsonFile(path.join(cwd, 'data', 'scans', 'sepa.json'))),
    oneil: rowsOf(readJsonFile(path.join(cwd, 'data', 'scans', 'oneil.json'))),
    kell: inputs.kell, rs7: inputs.rs7,
  }, readOverview(readJsonFile(path.join(cwd, 'data', 'scans', 'overview.json'))).light?.nPass);
  const combined = readJsonFile(path.join(cwd, 'data', 'scans', 'combined.json'));
  const book = formulaBook(inputs, membershipDesk(
    readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans.json')),
    readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade.json')),
    scanDateOf(isObj(combined) ? str(combined.generated_at) : null),
  ));
  const chips: MarketStageRecentData['chips'] = {};
  const formulas: MarketStageRecentData['formulas'] = {};
  const rs: Record<string, number> = {};
  const rsOf = new Map(inputs.base.map(b => [b.ticker, b.rs]));
  for (const { ticker } of tickers) {
    const c = plans.get(ticker);
    if (c) chips[ticker] = c;
    const f = book.formulasOf(ticker);
    if (f.length) formulas[ticker] = f.map(key => ({ key, label: book.labelOf(key) }));
    const r = rsOf.get(ticker);
    if (r != null) rs[ticker] = r;
  }
  return { dates, tickers, hasConfirmed: tickers.some(t => t.confirmed), chips, formulas, rs };
}
