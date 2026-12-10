// ตัวโหลดของ /scanner (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// ไม่ import JSON ตรง: ไฟล์ไหนไม่มี / อ่านไม่ได้ → ถือว่าว่าง แล้ว build ยังผ่าน · อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์
// ทุกไฟล์อ่านด้วย path literal (lib/quantScannerFiles.ts อธิบายเหตุผล) · อ่านเฉพาะ data/scans/ (ห้ามแตะ data/history/)
import path from 'path';
import { loadQsInputs, readJsonFile } from '@/lib/quantScannerFiles';
import { isObj, num, str, reportCardsFromRaw, type QsReportCard } from '@/lib/quantScannerInputs';
import { readOverview, type OvLight } from '@/lib/overviewData';
import { applyExperimental, buildRows, type QsRow, type StrategyKey } from '@/lib/quantScanner';

export type { QsReportCard };

export interface QuantScannerData {
  rows: (QsRow & { spark: number[] | null })[];
  light: OvLight | null;
  overviewAsOf: string | null;
  generatedAt: string | null;
  reportCard: Partial<Record<StrategyKey, QsReportCard>>;
}

export function loadQuantScanner(): QuantScannerData {
  const cwd = process.cwd();
  const rows = buildRows(loadQsInputs());
  const sp = readJsonFile(path.join(cwd, 'data', 'scans', 'sparklines.json'));
  const spData = isObj(sp) && isObj(sp.data) ? sp.data : {};
  const ov = readOverview(readJsonFile(path.join(cwd, 'data', 'scans', 'overview.json')));
  const combined = readJsonFile(path.join(cwd, 'data', 'scans', 'combined.json'));
  return {
    rows: rows.map(r => {
      const s = spData[r.ticker];
      const arr = Array.isArray(s) ? s.map(num).filter((v): v is number => v != null) : null;
      return { ...r, chips: applyExperimental(r.chips, ov.light?.nPass), spark: arr && arr.length > 1 ? arr : null };
    }),
    light: ov.light,
    overviewAsOf: ov.asOf,
    generatedAt: isObj(combined) ? str(combined.generated_at) : null,
    reportCard: reportCardsFromRaw(
      readJsonFile(path.join(cwd, 'data', 'scans', 'report_card.json')),
      readJsonFile(path.join(cwd, 'data', 'scans', 'report_card_events.json')),
    ),
  };
}
