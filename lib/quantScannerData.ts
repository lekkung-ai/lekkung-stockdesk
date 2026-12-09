// ตัวโหลดของ /scanner (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// ไม่ import JSON ตรง: ไฟล์ไหนไม่มี / อ่านไม่ได้ → ถือว่าว่าง แล้ว build ยังผ่าน · อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์
// อ่านเฉพาะ data/scans/ (ห้ามแตะ data/history/)
import fs from 'fs';
import path from 'path';
import { inputsFromRaw, isObj, num, str, reportCardsFromRaw, type QsReportCard } from '@/lib/quantScannerInputs';
import { readOverview, type OvLight } from '@/lib/overviewData';
import { isFundTicker, tickerToSector } from '@/lib/sectorData';
import { buildRows, type QsInputs, type QsRow, type StrategyKey } from '@/lib/quantScanner';

const DIR = path.join(process.cwd(), 'data', 'scans');

function readJson(name: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(path.join(DIR, `${name}.json`), 'utf-8')) as unknown;
  } catch {
    return null;
  }
}

export type { QsReportCard };

export interface QuantScannerData {
  rows: (QsRow & { spark: number[] | null })[];
  light: OvLight | null;
  overviewAsOf: string | null;
  generatedAt: string | null;
  reportCard: Partial<Record<StrategyKey, QsReportCard>>;
}

function loadInputs(): QsInputs {
  const rs7 = readJson('rs7');
  return inputsFromRaw({
    combined: readJson('combined'), marketStage: readJson('market_stage'), sepa: readJson('sepa'),
    kell: readJson('oliver_kell'), rs7Stocks: isObj(rs7) ? rs7.stocks : null, breakout: readJson('breakout'),
    lekkung: readJson('lekkung'), ppbp: readJson('ppbp'),
  }, { isFund: isFundTicker, subsectorOf: t => tickerToSector[t]?.subsector || null });
}

export function loadQuantScanner(): QuantScannerData {
  const rows = buildRows(loadInputs());
  const sp = readJson('sparklines');
  const spData = isObj(sp) && isObj(sp.data) ? sp.data : {};
  const ov = readOverview(readJson('overview'));
  const combined = readJson('combined');
  return {
    rows: rows.map(r => {
      const s = spData[r.ticker];
      const arr = Array.isArray(s) ? s.map(num).filter((v): v is number => v != null) : null;
      return { ...r, spark: arr && arr.length > 1 ? arr : null };
    }),
    light: ov.light,
    overviewAsOf: ov.asOf,
    generatedAt: isObj(combined) ? str(combined.generated_at) : null,
    reportCard: reportCardsFromRaw(readJson('report_card'), readJson('report_card_events')),
  };
}
