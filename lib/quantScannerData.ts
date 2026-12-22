// ตัวโหลดของ /scanner (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// ไม่ import JSON ตรง: ไฟล์ไหนไม่มี / อ่านไม่ได้ → ถือว่าว่าง แล้ว build ยังผ่าน · อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์
// ทุกไฟล์อ่านด้วย path literal (lib/quantScannerFiles.ts อธิบายเหตุผล) · อ่านเฉพาะ data/scans/ (ห้ามแตะ data/history/)
import path from 'path';
import { loadQsInputs, readJsonFile } from '@/lib/quantScannerFiles';
import { isObj, str, reportCardsFromRaw, type QsReportCard } from '@/lib/quantScannerInputs';
import { readOverview, type OvLight } from '@/lib/overviewData';
import { applyExperimental, buildRows, STRATEGY_ORDER, type StrategyKey } from '@/lib/quantScanner';
import { buildDesk, type DeskScan } from '@/lib/scanDesk';
import { newFromDiffs, strategyFiles, type StrategyFiles } from '@/lib/strategyCards';
import { buildSeen } from '@/lib/firstSeen';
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
  /** จำนวนในไฟล์สแกนของแต่ละกลยุทธ์ + เหตุที่บางตัวไม่ขึ้นรายชื่อ */
  files: StrategyFiles;
  /** กลยุทธ์ที่มีไฟล์เทียบวันก่อน (วันที่ตรงกับสแกน) */
  withDiff: StrategyKey[];
  /** ผลสูตรคัดหุ้น (tv_scans.json) · ไม่มีไฟล์ / ผิดรูป = null (กลยุทธ์ยังแสดงครบ) */
  formula: { tradeDate: string; scans: DeskScan[]; dates: string[]; setClose: (number | null)[] } | null;
}

export function loadQuantScanner(): QuantScannerData {
  const cwd = process.cwd();
  const inputs = loadQsInputs();
  const ov = readOverview(readJsonFile(path.join(cwd, 'data', 'scans', 'overview.json')));
  const combined = readJsonFile(path.join(cwd, 'data', 'scans', 'combined.json'));
  const sparklines = readJsonFile(path.join(cwd, 'data', 'scans', 'sparklines.json'));
  const reportCard = readJsonFile(path.join(cwd, 'data', 'scans', 'report_card.json'));
  const history = readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans_history.json'));
  const desk = buildDesk({
    tv: readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans.json')),
    history,
    lekkung: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade.json')),
    lekkungDiff: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade_diff.json')),
  });
  const rows = buildRows(inputs).map(r => ({ ...r, chips: applyExperimental(r.chips, ov.light?.nPass) }));
  const generatedAt = isObj(combined) ? str(combined.generated_at) : null;
  const scanDate = scanDateOf(generatedAt);
  const newBy = newFromDiffs({
    sepa: readJsonFile(path.join(cwd, 'data', 'scans', 'sepa_diff.json')),
    kell: readJsonFile(path.join(cwd, 'data', 'scans', 'oliver_kell_diff.json')),
    breakout: readJsonFile(path.join(cwd, 'data', 'scans', 'breakout_diff.json')),
    lekkung: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_diff.json')),
  }, scanDate);
  const seen = buildSeen({
    sepa: readJsonFile(path.join(cwd, 'data', 'scans', 'sepa_history.json')),
    kell: readJsonFile(path.join(cwd, 'data', 'scans', 'oliver_kell_history.json')),
    breakout: readJsonFile(path.join(cwd, 'data', 'scans', 'breakout_history.json')),
    lekkung: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_history.json')),
    oneil: readJsonFile(path.join(cwd, 'data', 'scans', 'oneil_history.json')),
    daytrade: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade_history.json')),
    formulas: history, reportCard,
  }, desk, scanDate);
  return {
    rows: mergeStocks(rows, inputs, desk, {
      combined, marketStage: readJsonFile(path.join(cwd, 'data', 'scans', 'market_stage.json')),
      sparklines: isObj(sparklines) && isObj(sparklines.data) ? sparklines.data : {},
      newBy, seen,
    }),
    light: ov.light,
    overviewAsOf: ov.asOf,
    generatedAt,
    scanDate,
    files: strategyFiles(inputs, rows),
    withDiff: STRATEGY_ORDER.filter(k => newBy[k]),
    reportCard: reportCardsFromRaw(
      reportCard,
      readJsonFile(path.join(cwd, 'data', 'scans', 'report_card_events.json')),
    ),
    formula: desk && { tradeDate: desk.tradeDate, scans: desk.scans, dates: desk.dates, setClose: desk.setClose },
  };
}
