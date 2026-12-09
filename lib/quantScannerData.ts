// ตัวโหลดของ /scanner (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// ไม่ import JSON ตรง: ไฟล์ไหนไม่มี / อ่านไม่ได้ → ถือว่าว่าง แล้ว build ยังผ่าน · อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์
// อ่านเฉพาะ data/scans/ (ห้ามแตะ data/history/)
import fs from 'fs';
import path from 'path';
import { inputsFromRaw, isObj, num, str } from '@/lib/quantScannerInputs';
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

export interface QsReportCard { n: number; winPct: number | null; avgPct: number | null; range: string | null }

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

const RC_KEY: Partial<Record<StrategyKey, string>> = { sepa: 'sepa', kell: 'kell', breakout: 'breakout', lekkung: 'lekkung_growth', ppbp: 'ppbp' };

/** Report Card D+10 ต่อกลยุทธ์ (report_card.json horizons["10"] · RS-7 = report_card_events.json rs7.buy.all.d10) */
function loadReportCard(): Partial<Record<StrategyKey, QsReportCard>> {
  const out: Partial<Record<StrategyKey, QsReportCard>> = {};
  const rc = readJson('report_card');
  const scans = isObj(rc) && isObj(rc.scans) ? rc.scans : {};
  for (const [k, key] of Object.entries(RC_KEY) as [StrategyKey, string][]) {
    const s = scans[key];
    const h = isObj(s) && isObj(s.horizons) && isObj(s.horizons['10']) ? s.horizons['10'] : null;
    const range = isObj(s) && isObj(s.scan_range) ? s.scan_range : null;
    const n = h ? num(h.n) : null;
    if (h && n != null && n > 0) {
      out[k] = { n, winPct: num(h.win_rate_pct), avgPct: num(h.avg_return_pct), range: range ? `${str(range.first_date) ?? '?'} → ${str(range.last_date) ?? '?'}` : null };
    }
  }
  const ev = readJson('report_card_events');
  const d10 = isObj(ev) && isObj(ev.rs7) && isObj(ev.rs7.buy) && isObj(ev.rs7.buy.all) && isObj(ev.rs7.buy.all.d10) ? ev.rs7.buy.all.d10 : null;
  const n = d10 ? num(d10.n) : null;
  if (d10 && n != null && n > 0) out.rs7 = { n, winPct: num(d10.win_pct), avgPct: num(d10.avg), range: 'วันที่ขึ้น ⭐' };
  return out;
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
    reportCard: loadReportCard(),
  };
}
