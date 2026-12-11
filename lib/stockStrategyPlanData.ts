// "แผนตามกลยุทธ์" ของหน้า /stock/[ticker] (server เท่านั้น)
// อ่าน data/generated/stock_strategy_inputs.json (scripts/build-history-summary.mjs · ~0.15 MB) แค่แถวของหุ้นตัวนี้
// แล้วใช้กฎชุดเดียวกับ /scanner (lib/quantScannerInputs + lib/quantScanner) · ไม่อ่านไฟล์สแกนเต็ม ๆ ตอน request
// ไฟล์ไม่มี / อ่านไม่ได้ → null (การ์ดขึ้น "ยังไม่มีข้อมูล") · อยู่ใน outputFileTracingIncludes ของ /stock/*
import fs from 'fs';
import path from 'path';
import { inputsFromRaw, isObj } from './quantScannerInputs';
import { applyExperimental, strategyChips, type QsChip } from './quantScanner';
import { readOverview } from './overviewData';
import { isFundTicker, tickerToSector } from './sectorData';
import { vcpBaseFromSepaRow, type VcpBase } from './stockInsights';

const FILE = path.join(process.cwd(), 'data', 'generated', 'stock_strategy_inputs.json');

let cache: { mtimeMs: number; tickers: Record<string, unknown> } | null = null;

function tickersFile(): Record<string, unknown> | null {
  try {
    const { mtimeMs } = fs.statSync(FILE);
    if (cache && cache.mtimeMs === mtimeMs) return cache.tickers;
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf-8')) as unknown;
    const tickers = isObj(raw) && isObj(raw.tickers) ? raw.tickers : null;
    if (!tickers) return null;
    cache = { mtimeMs, tickers };
    return tickers;
  } catch {
    return null;
  }
}

/** แถวของหุ้นตัวเดียว → ป้ายต่อกลยุทธ์ (ฟังก์ชันล้วน · ใช้ในเทสต์ได้) · ไม่ติดกลยุทธ์ไหน = [] */
export function chipsFromTickerRow(ticker: string, row: unknown): QsChip[] {
  const r = isObj(row) ? row : {};
  const one = (k: string) => (isObj(r[k]) ? [r[k]] : []);
  const rs7 = one('rs7');
  const inputs = inputsFromRaw({
    combined: one('combined'), marketStage: one('marketStage'), sepa: one('sepa'), kell: one('kell'),
    rs7Stocks: rs7, breakout: one('breakout'), lekkung: one('lekkung'), ppbp: one('ppbp'),
  }, { isFund: isFundTicker, subsectorOf: t => tickerToSector[t]?.subsector || null });
  return strategyChips(inputs, ticker);
}

/** ไฟวันนี้ (n_pass) จาก overview.json · ไฟล์ไม่มี / อ่านไม่ได้ = null (ไม่ต่อท้าย "ไม้ทดลอง")
 *  ไฟล์อยู่ใน outputFileTracingIncludes ของ /stock/* (next.config.ts) · เรียกครั้งเดียวต่อ request (stockInsightsFor) */
export function overviewNPass(): number | null {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'scans', 'overview.json'), 'utf-8')) as unknown;
    return readOverview(raw).light?.nPass ?? null;
  } catch {
    return null;
  }
}

/** null = ไม่มีไฟล์สรุป · [] = มีข้อมูลแต่ยังไม่ผ่านกลยุทธ์ใด
 *  nPass = ไฟวันนี้ (overviewNPass()) — ผู้เรียกอ่านครั้งเดียวต่อ request แล้วส่งต่อ ไม่อ่านซ้ำที่นี่ */
export function strategyPlanFor(ticker: string, nPass: number | null): QsChip[] | null {
  const tickers = tickersFile();
  if (!tickers) return null;
  const t = ticker.toUpperCase();
  return applyExperimental(chipsFromTickerRow(t, tickers[t]), nPass);
}

/** ฐาน VCP ของหุ้นนี้ (แถว sepa ในไฟล์สรุปเดียวกัน) · ไม่มี → null */
export function vcpBaseFor(ticker: string): VcpBase | null {
  const row = tickersFile()?.[ticker.toUpperCase()];
  return isObj(row) && isObj(row.sepa) ? vcpBaseFromSepaRow(row.sepa) : null;
}
