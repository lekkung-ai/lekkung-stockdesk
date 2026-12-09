// แปลงแถวดิบจากไฟล์สแกน → QsInputs ของ lib/quantScanner (ฟังก์ชันล้วน ไม่มี I/O)
// ใช้ร่วมกัน 2 ที่ — อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์:
//   /scanner : lib/quantScannerData.ts ส่งไฟล์เต็มจาก data/scans/ (ตอน build)
//   /stock   : lib/stockStrategyPlanData.ts ส่งแถวของหุ้นตัวเดียวจาก data/generated/stock_strategy_inputs.json
import { parseStock } from './rs7';
import type { QsInputs } from './quantScanner';

type Obj = Record<string, unknown>;
export const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
/** list ตรง ๆ หรือ { data: [...] } → แถวที่เป็น object */
export const rowsOf = (x: unknown): Obj[] => {
  const arr = Array.isArray(x) ? x : isObj(x) && Array.isArray(x.data) ? x.data : [];
  return arr.filter(isObj);
};
export const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const n = Number(v.trim().replace(/%$/, ''));
    return v.trim() !== '' && Number.isFinite(n) ? n : null;
  }
  return null;
};
export const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const tickers = (x: unknown): string[] => rowsOf(x).map(r => str(r.Ticker)).filter((t): t is string => t != null);

/** แถวดิบของแต่ละไฟล์ (ชื่อฟิลด์เหมือนในไฟล์สแกน) */
export interface QsRawFiles {
  combined: unknown;      // combined.json  (ticker, price, stage, rs_score, Is_Fund)
  marketStage: unknown;   // market_stage.json (Ticker, ADTV(MB))
  sepa: unknown;          // sepa.json
  kell: unknown;          // oliver_kell.json (Ticker)
  rs7Stocks: unknown;     // rs7.json stocks[]
  breakout: unknown;      // breakout.json
  lekkung: unknown;       // lekkung.json (Ticker)
  ppbp: unknown;          // ppbp.json (Ticker)
}

export function inputsFromRaw(
  raw: QsRawFiles,
  meta: { isFund: (ticker: string) => boolean; subsectorOf: (ticker: string) => string | null },
): QsInputs {
  const base = rowsOf(raw.combined).flatMap(r => {
    const ticker = str(r.ticker);
    if (!ticker) return [];
    return [{ ticker, price: num(r.price), stage: str(r.stage), rs: num(r.rs_score), isFund: r.Is_Fund === true || meta.isFund(ticker) }];
  });
  const adtv: Record<string, number> = {};
  for (const r of rowsOf(raw.marketStage)) {
    const t = str(r.Ticker);
    const v = num(r['ADTV(MB)']);
    if (t && v != null) adtv[t] = v;
  }
  const subsector: Record<string, string> = {};
  for (const b of base) {
    const s = meta.subsectorOf(b.ticker);
    if (s) subsector[b.ticker] = s;
  }
  const sepa = rowsOf(raw.sepa).flatMap(r => {
    const Ticker = str(r.Ticker);
    return Ticker ? [{
      Ticker, VCP_Pivot: r.VCP_Pivot, VCP_ToPivot: r.VCP_ToPivot, VCP_T: r.VCP_T, VCP_Contracting: r.VCP_Contracting,
      RS_Rating: r.RS_Rating, '%_From_High': r['%_From_High'],
    }] : [];
  });
  const rs7 = (Array.isArray(raw.rs7Stocks) ? raw.rs7Stocks : []).flatMap(x => {
    const s = parseStock(x);
    return s ? [{ ticker: s.ticker, patterns: s.patterns.map(p => ({ id: p.id, status: p.status })), pivot: s.pivot, to_pivot: s.to_pivot }] : [];
  });
  const breakout = rowsOf(raw.breakout).flatMap(r => {
    const Ticker = str(r.Ticker);
    return Ticker ? [{ Ticker, boxHigh: num(r['Box_High(Break)']), toBreak: num(r.To_Break), boxWidth: num(r.Box_Width) }] : [];
  });
  return {
    base, adtv, subsector, sepa, rs7, breakout,
    kell: tickers(raw.kell).map(Ticker => ({ Ticker })),
    lekkung: tickers(raw.lekkung),
    ppbp: tickers(raw.ppbp),
  };
}
