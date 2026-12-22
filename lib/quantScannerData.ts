// ตัวโหลดของ /scanner (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// ไม่ import JSON ตรง: ไฟล์ไหนไม่มี / อ่านไม่ได้ → ถือว่าว่าง แล้ว build ยังผ่าน · อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์
// ทุกไฟล์อ่านด้วย path literal (lib/quantScannerFiles.ts อธิบายเหตุผล) · อ่านเฉพาะ data/scans/ (ห้ามแตะ data/history/)
import path from 'path';
import { loadQsInputs, readJsonFile } from '@/lib/quantScannerFiles';
import { isObj, str, reportCardsFromRaw, type QsReportCard } from '@/lib/quantScannerInputs';
import { readOverview, type OvLight } from '@/lib/overviewData';
import { applyExperimental, buildRows, type StrategyKey } from '@/lib/quantScanner';
import { buildDesk, type DeskScan } from '@/lib/scanDesk';
import { mergeStocks, type ScannerStock } from '@/lib/scannerStocks';
import { scanDateOf } from '@/lib/staleScan';

export type { QsReportCard };

export interface QuantScannerData {
  rows: ScannerStock[];
  light: OvLight | null;
  overviewAsOf: string | null;
  generatedAt: string | null;
  /** วันของกลยุทธ์ / ราคา / RS (combined.json) */
  scanDate: string | null;
  reportCard: Partial<Record<StrategyKey, QsReportCard>>;
  /** ผลสูตรคัดหุ้น (tv_scans.json) · ไม่มีไฟล์ / ผิดรูป = null (กลยุทธ์ยังแสดงครบ) */
  formula: { tradeDate: string; scans: DeskScan[]; dates: string[]; setClose: (number | null)[] } | null;
}

export function loadQuantScanner(): QuantScannerData {
  const cwd = process.cwd();
  const inputs = loadQsInputs();
  const ov = readOverview(readJsonFile(path.join(cwd, 'data', 'scans', 'overview.json')));
  const combined = readJsonFile(path.join(cwd, 'data', 'scans', 'combined.json'));
  const sparklines = readJsonFile(path.join(cwd, 'data', 'scans', 'sparklines.json'));
  const desk = buildDesk({
    tv: readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans.json')),
    history: readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans_history.json')),
    lekkung: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade.json')),
    lekkungDiff: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade_diff.json')),
  });
  const rows = buildRows(inputs).map(r => ({ ...r, chips: applyExperimental(r.chips, ov.light?.nPass) }));
  const generatedAt = isObj(combined) ? str(combined.generated_at) : null;
  return {
    rows: mergeStocks(rows, inputs, desk, {
      combined, marketStage: readJsonFile(path.join(cwd, 'data', 'scans', 'market_stage.json')),
      sparklines: isObj(sparklines) && isObj(sparklines.data) ? sparklines.data : {},
    }),
    light: ov.light,
    overviewAsOf: ov.asOf,
    generatedAt,
    scanDate: scanDateOf(generatedAt),
    reportCard: reportCardsFromRaw(
      readJsonFile(path.join(cwd, 'data', 'scans', 'report_card.json')),
      readJsonFile(path.join(cwd, 'data', 'scans', 'report_card_events.json')),
    ),
    formula: desk && { tradeDate: desk.tradeDate, scans: desk.scans, dates: desk.dates, setClose: desk.setClose },
  };
}
