// แท็บ "เพิ่งเปลี่ยน" ของ /market-stage (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// อ่าน data/scans/market_stage_transitions.json แล้วส่งให้ browser เฉพาะหุ้นที่เปลี่ยน Stage ใน RECENT_MAX_DAYS
// วันทำการล่าสุด + runs ช่วงท้าย (ไม่ส่งทั้งไฟล์ ~0.9 MB) · ป้ายกลยุทธ์จาก lib/quantScanner (ชุดเดียวกับ /scanner)
// ไฟล์ไม่มี / อ่านไม่ได้ → ว่าง แล้ว build ยังผ่าน · ห้ามแตะ data/history/
import fs from 'fs';
import path from 'path';
import { chipMap, type QsChip } from '@/lib/quantScanner';
import { inputsFromRaw, isObj } from '@/lib/quantScannerInputs';
import { isFundTicker, tickerToSector } from '@/lib/sectorData';
import { RECENT_DAY_OPTIONS, type StageRun } from '@/lib/stageTransitions';

export const RECENT_MAX_DAYS = Math.max(...RECENT_DAY_OPTIONS);

export interface MarketStageRecentData {
  /** วันทำการท้ายสุด RECENT_MAX_DAYS + 1 วัน (วันแรกไว้เป็น "ก่อนช่วง") */
  dates: string[];
  tickers: { ticker: string; runs: StageRun[] }[];
  chips: Record<string, QsChip[]>;
  rs: Record<string, number>;
}

const EMPTY: MarketStageRecentData = { dates: [], tickers: [], chips: {}, rs: {} };

// ทุกไฟล์เขียน path ตรง ๆ (ห้ามส่งชื่อไฟล์เป็นตัวแปร: Turbopack จะลากทั้งโฟลเดอร์ data/scans ~15 MB เข้า function)
function readFile(full: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as unknown;
  } catch {
    return null;
  }
}

/** ป้ายกลยุทธ์: แถวดิบ 8 ไฟล์เดียวกับ /scanner → lib/quantScannerInputs → lib/quantScanner */
function loadInputs() {
  const cwd = process.cwd();
  const rs7 = readFile(path.join(cwd, 'data', 'scans', 'rs7.json'));
  return inputsFromRaw({
    combined: readFile(path.join(cwd, 'data', 'scans', 'combined.json')),
    marketStage: readFile(path.join(cwd, 'data', 'scans', 'market_stage.json')),
    sepa: readFile(path.join(cwd, 'data', 'scans', 'sepa.json')),
    kell: readFile(path.join(cwd, 'data', 'scans', 'oliver_kell.json')),
    rs7Stocks: isObj(rs7) ? rs7.stocks : null,
    breakout: readFile(path.join(cwd, 'data', 'scans', 'breakout.json')),
    lekkung: readFile(path.join(cwd, 'data', 'scans', 'lekkung.json')),
    ppbp: readFile(path.join(cwd, 'data', 'scans', 'ppbp.json')),
  }, { isFund: isFundTicker, subsectorOf: t => tickerToSector[t]?.subsector || null });
}

export function loadMarketStageRecent(): MarketStageRecentData {
  const raw = readFile(path.join(process.cwd(), 'data', 'scans', 'market_stage_transitions.json'));
  if (!isObj(raw) || !Array.isArray(raw.dates) || !Array.isArray(raw.tickers)) return EMPTY;
  const allDates = raw.dates.filter((d): d is string => typeof d === 'string').sort();
  if (!allDates.length) return EMPTY;
  const dates = allDates.slice(-(RECENT_MAX_DAYS + 1));
  const windowFirst = allDates[Math.max(0, allDates.length - RECENT_MAX_DAYS)];

  const tickers: MarketStageRecentData['tickers'] = [];
  for (const t of raw.tickers) {
    if (!isObj(t) || typeof t.ticker !== 'string' || !Array.isArray(t.runs)) continue;
    const runs = t.runs.filter((r): r is StageRun =>
      Array.isArray(r) && r.length >= 3 && typeof r[0] === 'string' && typeof r[1] === 'string' && typeof r[2] === 'string')
      .map(r => [r[0], r[1], r[2]] as StageRun);
    // run แรกที่เริ่มในช่วง → เก็บตั้งแต่ run ก่อนหน้า (ไว้บอก "จาก")
    const first = runs.findIndex((r, i) => i > 0 && r[1] >= windowFirst);
    if (first < 0) continue;
    tickers.push({ ticker: t.ticker, runs: runs.slice(first - 1) });
  }

  const inputs = loadInputs();
  const all = chipMap(inputs);
  const chips: Record<string, QsChip[]> = {};
  const rs: Record<string, number> = {};
  const rsOf = new Map(inputs.base.map(b => [b.ticker, b.rs]));
  for (const { ticker } of tickers) {
    const c = all.get(ticker);
    if (c) chips[ticker] = c;
    const r = rsOf.get(ticker);
    if (r != null) rs[ticker] = r;
  }
  return { dates, tickers, chips, rs };
}
