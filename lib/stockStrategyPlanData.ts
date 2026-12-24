// "แผนตามกลยุทธ์" ของหน้า /stock/[ticker] (server เท่านั้น)
// อ่าน data/generated/stock_strategy_inputs.json (scripts/stock-strategy-inputs.mjs) ใช้แค่แถวของหุ้นตัวนี้
// กฎชุดเดียวกับ /scanner (lib/strategyPage) และ /scan-desk (lib/scanPages formulaBook) · ไม่อ่านไฟล์สแกนเต็ม ๆ ตอน request
// ไฟล์ไม่มี / อ่านไม่ได้ → null (การ์ดขึ้น "ยังไม่มีข้อมูล") · อยู่ใน outputFileTracingIncludes ของ /stock/*
import fs from 'fs';
import path from 'path';
import { inputsFromRaw, isObj, str } from './quantScannerInputs';
import { readOverview } from './overviewData';
import { formulaBook, isListable, membershipDesk } from './scanPages';
import { scanDateOf } from './staleScan';
import { isFundTicker, tickerToSector } from './sectorData';
import { vcpBaseFromSepaRow, type StockPlan, type VcpBase } from './stockInsights';
import { planMap } from './strategyPage';

const FILE = path.join(process.cwd(), 'data', 'generated', 'stock_strategy_inputs.json');

let cache: { mtimeMs: number; data: Record<string, unknown> } | null = null;

function inputsFile(): Record<string, unknown> | null {
  try {
    const { mtimeMs } = fs.statSync(FILE);
    if (cache && cache.mtimeMs === mtimeMs) return cache.data;
    const data = JSON.parse(fs.readFileSync(FILE, 'utf-8')) as unknown;
    if (!isObj(data) || !isObj(data.tickers)) return null;
    cache = { mtimeMs, data };
    return data;
  } catch {
    return null;
  }
}

const rowOf = (data: Record<string, unknown>, ticker: string): Record<string, unknown> => {
  const row = (data.tickers as Record<string, unknown>)[ticker];
  return isObj(row) ? row : {};
};

/** ไฟล์สรุป + หุ้น 1 ตัว → กลยุทธ์ที่ผ่าน และสูตรคัดหุ้นที่ติด (ฟังก์ชันล้วน · ใช้ในเทสต์ได้) */
export function stockPlanFrom(data: Record<string, unknown>, ticker: string, nPass: number | null): StockPlan {
  const r = rowOf(data, ticker);
  const one = (k: string) => (isObj(r[k]) ? [r[k] as Record<string, unknown>] : []);
  const inputs = inputsFromRaw({
    combined: one('combined'), marketStage: one('marketStage'), sepa: one('sepa'), kell: one('kell'),
    rs7Stocks: one('rs7'), breakout: one('breakout'), lekkung: one('lekkung'), ppbp: one('ppbp'),
  }, { isFund: isFundTicker, subsectorOf: t => tickerToSector[t]?.subsector || null });
  const chips = planMap({ sepa: one('sepa'), oneil: one('oneil'), kell: inputs.kell, rs7: inputs.rs7 }, nPass).get(ticker) ?? [];
  const scanDate = scanDateOf(str(data.data_generated_at));
  const book = formulaBook(inputs, membershipDesk(data.tv, data.daytrade, scanDate));
  return {
    chips,
    formulas: book.formulasOf(ticker).map(key => ({ key, label: book.labelOf(key) })),
    scannerListed: chips.length > 0 && isListable(inputs.base.find(b => b.ticker === ticker)),
    scanDate,
    close: inputs.base.find(b => b.ticker === ticker)?.price ?? null,
  };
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

/** null = ไม่มีไฟล์สรุป · nPass = ไฟวันนี้ (overviewNPass()) — ผู้เรียกอ่านครั้งเดียวต่อ request แล้วส่งต่อ */
export function strategyPlanFor(ticker: string, nPass: number | null): StockPlan | null {
  const data = inputsFile();
  return data ? stockPlanFrom(data, ticker.toUpperCase(), nPass) : null;
}

/** ฐาน VCP ของหุ้นนี้ (แถว sepa ในไฟล์สรุปเดียวกัน) · ไม่มี → null */
export function vcpBaseFor(ticker: string): VcpBase | null {
  const data = inputsFile();
  if (!data) return null;
  const { sepa } = rowOf(data, ticker.toUpperCase());
  return isObj(sepa) ? vcpBaseFromSepaRow(sepa) : null;
}
