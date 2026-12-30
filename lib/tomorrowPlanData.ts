// อ่านไฟล์ของหน้า "แผนพรุ่งนี้" (server ตอน build เท่านั้น) — ใช้ร่วมกันที่ /daily-report และหน้าแรก เลขจึงตรงกันเสมอ
// path เขียนตรงทีละไฟล์ (เหตุผลดู lib/quantScannerFiles.ts)
import path from 'path';
import type { DailyReport } from './dailyReport';
import { isObj } from './quantScannerInputs';
import { readJsonFile } from './quantScannerFiles';
import { isFundTicker, tickerToSector } from './sectorData';
import { buildPlan, type PlanInputs, type TomorrowPlan } from './tomorrowPlan';

const rowsOf = (x: unknown): Record<string, unknown>[] => {
  const list = Array.isArray(x) ? x : isObj(x) && Array.isArray(x.data) ? x.data : [];
  return list.filter(isObj);
};

/** ADTV(MB) ของทุกหุ้นใน market_stage.json */
export function loadAdtv(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rowsOf(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'market_stage.json')))) {
    if (typeof r.Ticker === 'string' && typeof r['ADTV(MB)'] === 'number') out[r.Ticker] = r['ADTV(MB)'];
  }
  return out;
}

const stageRows = () => Object.fromEntries(rowsOf(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'market_stage.json'))).flatMap(r => (typeof r.Ticker === 'string' ? [[r.Ticker, r]] : [])));

export function loadPlan(): TomorrowPlan {
  const raw = readJsonFile(path.join(process.cwd(), 'data', 'scans', 'daily_report.json'));
  return buildPlan({
    report: isObj(raw) ? (raw as unknown as DailyReport) : null,
    sepaScan: rowsOf(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'sepa.json'))) as PlanInputs['sepaScan'],
    adtv: loadAdtv(),
    stage: stageRows(),
    isStock: t => t in tickerToSector && !isFundTicker(t),
  });
}
