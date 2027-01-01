// แปลงแถวดิบจากไฟล์สแกน → QsInputs ของ lib/quantScanner (ฟังก์ชันล้วน ไม่มี I/O)
// ใช้ร่วมกัน 2 ที่ — อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์:
//   /scanner : lib/scanPagesData.ts ส่งไฟล์เต็มจาก data/scans/ (ตอน build)
//   /stock   : lib/stockStrategyPlanData.ts ส่งแถวของหุ้นตัวเดียวจาก data/generated/stock_strategy_inputs.json
import { shownBox } from './breakoutBox';
import { parseStock } from './rs7';
import { parseRs7Events } from './rcEvents';
import { measuredSpan } from './reportCardMeta';
import type { QsInputs, StrategyKey } from './quantScanner';
import { shownStage, shownStageMap } from './stageConfirm';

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
  marketStage: unknown;   // market_stage.json (Ticker, ADTV(MB), Stage_Confirmed)
  sepa: unknown;          // sepa.json
  kell: unknown;          // oliver_kell.json (Ticker, Signal, EMA10, Dist_EMA10_%)
  rs7Stocks: unknown;     // rs7.json stocks[]
  breakout: unknown;      // breakout.json
  lekkung: unknown;       // lekkung.json (Ticker)
  ppbp: unknown;          // ppbp.json (Ticker)
}

export function inputsFromRaw(
  raw: QsRawFiles,
  meta: { isFund: (ticker: string) => boolean; subsectorOf: (ticker: string) => string | null },
): QsInputs {
  // Stage ที่ /scanner กรอง / แสดง = ค่ายืนยัน (market_stage.json Stage_Confirmed · แบบ D) · ไม่มีฟิลด์ = combined.stage (ดิบ)
  const confirmed = shownStageMap(raw.marketStage, { confirmedOnly: true });
  const base = rowsOf(raw.combined).flatMap(r => {
    const ticker = str(r.ticker);
    if (!ticker) return [];
    return [{ ticker, price: num(r.price), stage: confirmed.get(ticker) ?? shownStage(r), rs: num(r.rs_score), isFund: r.Is_Fund === true || meta.isFund(ticker) }];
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
      Ticker, VCP_Pivot: r.VCP_Pivot, VCP_ToPivot: r.VCP_ToPivot, VCP_T: r.VCP_T, VCP_Contracting: r.VCP_Contracting, VCP_Stop: r.VCP_Stop,
      RS_Rating: r.RS_Rating, '%_From_High': r['%_From_High'],
    }] : [];
  });
  const rs7 = (Array.isArray(raw.rs7Stocks) ? raw.rs7Stocks : []).flatMap(x => {
    const s = parseStock(x);
    return s ? [{ ticker: s.ticker, patterns: s.patterns.map(p => ({ id: p.id, status: p.status })), pivot: s.pivot, to_pivot: s.to_pivot }] : [];
  });
  const breakout = rowsOf(raw.breakout).flatMap(r => {
    const Ticker = str(r.Ticker);
    const box = shownBox(r);
    return Ticker ? [{ Ticker, boxHigh: box.high, away: box.away, toBreak: num(r.To_Break), boxWidth: num(r.Box_Width) }] : [];
  });
  return {
    base, adtv, subsector, sepa, rs7, breakout,
    kell: rowsOf(raw.kell).flatMap(r => {
      const Ticker = str(r.Ticker);
      return Ticker ? [{ Ticker, Signal: r.Signal, EMA10: r.EMA10, Dist_EMA10_Pct: r['Dist_EMA10_%'] }] : [];
    }),
    lekkung: tickers(raw.lekkung),
    ppbp: tickers(raw.ppbp),
  };
}

// ── Report Card ต่อกลยุทธ์ (D+10) พร้อม "ช่วงที่วัด" + n — อ่านทีละฟิลด์ ไม่มีค่าตายตัว ──
/** from / to = วันแรก–วันสุดท้ายที่วัด (ISO) · kind: scan = นับจากวันแรกที่ติดสแกน · event = นับเฉพาะวัน ⭐ ของ RS-7 */
export interface QsReportCard {
  n: number; winPct: number | null; avgPct: number | null;
  from: string | null; to: string | null; kind: 'scan' | 'event';
}

// Report Card SEPA ยังวัดจากวันแรกที่ติดสแกน (ไม่ใช่จุดซื้อที่ pivot · มัธยฐานต่ำกว่า pivot 4.6%) → รอ refactor: วัด SEPA จากวันทะลุ pivot
/** กลยุทธ์ / สูตรที่มี Report Card · oneil = CAN SLIM */
export type RcKey = StrategyKey | 'lekkung' | 'ppbp' | 'oneil' | 'lekkung_daytrade' | 'th_efin_formula' | 'th_quality_uptrend' | 'th_fin_and_volume' | 'th_top_gainer_daytrade' | 'th_52w_high';
export const RC_KEY: Partial<Record<RcKey, string>> = { sepa: 'sepa', kell: 'kell', oneil: 'oneil', breakout: 'breakout', lekkung: 'lekkung_growth', ppbp: 'ppbp',
  lekkung_daytrade: 'lekkung_daytrade', th_efin_formula: 'efin', th_quality_uptrend: 'runtrend', th_fin_and_volume: 'fin_vol', th_top_gainer_daytrade: 'top_gainer', th_52w_high: 'high52' };

/** เพิ่มเติมของสแกนใหม่: เริ่มเก็บเมื่อไร กี่วัน · ผลวันถัดไป (สแกนเล่นสั้น) */
export interface RcExtra { since: { from: string; days: number } | null; nextDay: { n: number; nDays: number | null; winPct: number | null; avgPct: number | null } | null }
export function rcExtrasFromRaw(rc: unknown): Partial<Record<RcKey, RcExtra>> {
  const scans = isObj(rc) && isObj(rc.scans) ? rc.scans : {}, out: Partial<Record<RcKey, RcExtra>> = {};
  for (const [k, key] of Object.entries(RC_KEY) as [RcKey, string][]) {
    const s = scans[key];
    if (!isObj(s)) continue;
    const range = isObj(s.scan_range) ? s.scan_range : null, from = range ? str(range.first_date) : null;
    const nd = isObj(s.next_day) ? s.next_day : null, n = nd ? num(nd.n) : null;
    out[k] = {
      since: from ? { from, days: num(range!.n_days) ?? 0 } : null,
      nextDay: nd && n ? { n, nDays: num(nd.n_days), winPct: num(nd.win_rate_pct), avgPct: num(nd.avg_return_pct) } : null,
    };
  }
  return out;
}

/**
 * report_card.json scans[k].horizons["10"] + scan_range (SEPA / Kell / Breakout / Lekkung / PPBP)
 * report_card_events.json rs7.buy.all.d10 + rs7.buy.events (วันของจุดซื้อ ⭐ ที่มีผล D+10; RS-7 วัดเฉพาะวัน ⭐)
 * ไม่มีไฟล์ / ฟิลด์ → ไม่ใส่กลยุทธ์นั้น (หน้าแสดง "—")
 */
export function reportCardsFromRaw(rc: unknown, ev: unknown): Partial<Record<RcKey, QsReportCard>> {
  const out: Partial<Record<RcKey, QsReportCard>> = {};
  const scans = isObj(rc) && isObj(rc.scans) ? rc.scans : {};
  for (const [k, key] of Object.entries(RC_KEY) as [RcKey, string][]) {
    const s = scans[key];
    const h = isObj(s) && isObj(s.horizons) && isObj(s.horizons['10']) ? s.horizons['10'] : null;
    const range = isObj(s) && isObj(s.scan_range) ? s.scan_range : null;
    const n = h ? num(h.n) : null;
    if (h && n != null && n > 0) {
      out[k] = { n, winPct: num(h.win_rate_pct), avgPct: num(h.avg_return_pct), from: range ? str(range.first_date) : null, to: range ? str(range.last_date) : null, kind: 'scan' };
    }
  }
  const rs7 = isObj(ev) && isObj(ev.rs7) ? ev.rs7 : null;
  const d10 = rs7 && isObj(rs7.buy) && isObj(rs7.buy.all) && isObj(rs7.buy.all.d10) ? rs7.buy.all.d10 : null;
  const n = d10 ? num(d10.n) : null;
  if (d10 && n != null && n > 0) {
    // ช่วง = วันแรก–วันสุดท้ายของจุดซื้อ ⭐ ที่นับใน n (events ที่มีผล D+10) · ไม่ตรงกับ n → null
    const span = measuredSpan(parseRs7Events(isObj(rs7) && isObj(rs7.buy) ? rs7.buy.events : undefined), e => e.r10 != null, n);
    out.rs7 = { n, winPct: num(d10.win_pct), avgPct: num(d10.avg), from: span?.from ?? null, to: span?.to ?? null, kind: 'event' };
  }
  return out;
}
