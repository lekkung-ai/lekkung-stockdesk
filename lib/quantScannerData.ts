// ตัวโหลดของ /scanner (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// ไม่ import JSON ตรง: ไฟล์ไหนไม่มี / อ่านไม่ได้ → ถือว่าว่าง แล้ว build ยังผ่าน · อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์
// อ่านเฉพาะ data/scans/ (ห้ามแตะ data/history/)
import fs from 'fs';
import path from 'path';
import { parseRs7 } from '@/lib/rs7';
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

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const rowsOf = (x: unknown): Obj[] => {
  const arr = Array.isArray(x) ? x : isObj(x) && Array.isArray(x.data) ? x.data : [];
  return arr.filter(isObj);
};
const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const n = Number(v.trim().replace(/%$/, ''));
    return v.trim() !== '' && Number.isFinite(n) ? n : null;
  }
  return null;
};
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const tickers = (x: unknown, key = 'Ticker'): string[] => rowsOf(x).map(r => str(r[key])).filter((t): t is string => t != null);

export interface QsReportCard { n: number; winPct: number | null; avgPct: number | null; range: string | null }

export interface QuantScannerData {
  rows: (QsRow & { spark: number[] | null })[];
  light: OvLight | null;
  overviewAsOf: string | null;
  generatedAt: string | null;
  reportCard: Partial<Record<StrategyKey, QsReportCard>>;
}

function loadInputs(): QsInputs {
  const combined = rowsOf(readJson('combined'));
  const base = combined.flatMap(r => {
    const ticker = str(r.ticker);
    if (!ticker) return [];
    return [{ ticker, price: num(r.price), stage: str(r.stage), rs: num(r.rs_score), isFund: r.Is_Fund === true || isFundTicker(ticker) }];
  });
  const adtv: Record<string, number> = {};
  for (const r of rowsOf(readJson('market_stage'))) {
    const t = str(r.Ticker);
    const v = num(r['ADTV(MB)']);
    if (t && v != null) adtv[t] = v;
  }
  const subsector: Record<string, string> = {};
  for (const b of base) {
    const s = tickerToSector[b.ticker]?.subsector;
    if (s) subsector[b.ticker] = s;
  }
  const sepa = rowsOf(readJson('sepa')).flatMap(r => {
    const Ticker = str(r.Ticker);
    return Ticker ? [{
      Ticker, VCP_Pivot: r.VCP_Pivot, VCP_ToPivot: r.VCP_ToPivot, VCP_T: r.VCP_T, VCP_Contracting: r.VCP_Contracting,
      RS_Rating: r.RS_Rating, '%_From_High': r['%_From_High'],
    }] : [];
  });
  const rs7 = parseRs7(readJson('rs7'))?.stocks.map(s => ({
    ticker: s.ticker, patterns: s.patterns.map(p => ({ id: p.id, status: p.status })), pivot: s.pivot, to_pivot: s.to_pivot,
  })) ?? [];
  const breakout = rowsOf(readJson('breakout')).flatMap(r => {
    const Ticker = str(r.Ticker);
    return Ticker ? [{ Ticker, boxHigh: num(r['Box_High(Break)']), toBreak: num(r.To_Break), boxWidth: num(r.Box_Width) }] : [];
  });
  return {
    base, adtv, subsector, sepa, rs7, breakout,
    kell: tickers(readJson('oliver_kell')).map(Ticker => ({ Ticker })),
    lekkung: tickers(readJson('lekkung')),
    ppbp: tickers(readJson('ppbp')),
  };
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
