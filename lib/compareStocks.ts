// /compare "เทียบหุ้น" — รวมตัวเลขต่อหุ้นจากไฟล์สแกนรอบล่าสุด (server ตอน build) + ผลตอบแทนเทียบกัน (client) · ฟังก์ชันล้วน
import type { AnalystRow } from './analystView';
import { shownDays, shownStage, type StageConfirmFields } from './stageConfirm';

export const MAX_STOCKS = 4;
export interface CompareStock {
  t: string; group: string | null; price: number | null; stage: string | null; stageDays: number | null; rs: number | null; fromHigh: number | null; sepa: number | null; scans: string[];
  pe: number | null; pbv: number | null; roe: number | null; yld: number | null; growth: number | null;
  adtv: number | null; nvdr5: number | null; brokers: [number, number, number] | null;
}
type Obj = Record<string, unknown>;
const rows = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x): x is Obj => !!x && typeof x === 'object') : []);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pos = (v: unknown): number | null => { const n = num(v); return n != null && n > 0 ? n : null; };
const round = (v: number | null, d = 2): number | null => (v == null ? null : Number(v.toFixed(d)));
const by = (v: unknown, k: string) => new Map(rows(v).map(r => [String(r[k]), r]));
const SCANS: [string, string][] = [['sepa', 'SEPA'], ['kell', 'Kell'], ['breakout', 'Breakout'], ['lekkung', 'Lekkung Growth'], ['oneil', 'CAN SLIM']];

export function buildCompare(src: { stage: unknown; combined: unknown; weinstein: unknown; checklist: unknown; nvdr5: unknown; analysts: AnalystRow[]; groupOf: (t: string) => string | null }): CompareStock[] {
  const c = by(src.combined, 'ticker'), w = by(src.weinstein, 'Ticker'), k = by(src.checklist, 'Ticker'), n = by(src.nvdr5, 'Symbol'), a = new Map(src.analysts.map(r => [r.ticker, r]));
  return rows(src.stage).filter(r => typeof r.Ticker === 'string').map(r => {
    const t = r.Ticker as string, x = c.get(t), price = pos(r.Price), high = pos(w.get(t)?.['52W_High']), net = num(n.get(t)?.Net), roe = num(r.ROE), b = a.get(t);
    return {
      t, group: src.groupOf(t), price, stage: shownStage(r as StageConfirmFields), stageDays: shownDays(r as StageConfirmFields), rs: num(x?.rs_score),
      fromHigh: price && high ? round((price / high - 1) * 100, 1) : null, sepa: num(k.get(t)?.Pass_Count), scans: SCANS.filter(([f]) => x?.[f] === true).map(([, l]) => l),
      pe: pos(r.PE_Ratio), pbv: pos(r.PBV), roe: roe == null ? null : round(roe * 100, 1), yld: num(r.Div_Yield), growth: round(num(x?.growth_yoy), 1),
      adtv: num(r['ADTV(MB)']), nvdr5: net == null ? null : round(net / 1e6, 1), brokers: b ? [b.buy, b.hold, b.sell] as [number, number, number] : null,
    };
  }).sort((p, q) => p.t.localeCompare(q.t));
}

/** ?t=CPALL,CBG → รายชื่อที่มีจริง ไม่ซ้ำ ไม่เกิน MAX_STOCKS */
export function parseTickers(raw: string | null, known: ReadonlySet<string>): string[] {
  return [...new Set((raw ?? '').split(',').map(x => x.trim().toUpperCase()).filter(x => known.has(x)))].slice(0, MAX_STOCKS);
}

/** ช่องที่ตัวเลขดีสุดของแถว · ต้องมีอย่างน้อย 2 ตัวที่มีค่า และไม่เท่ากันหมด */
export function bestOf(values: (number | null)[], dir: 'high' | 'low'): Set<number> {
  const v = values.filter((x): x is number => x != null);
  if (v.length < 2 || Math.max(...v) === Math.min(...v)) return new Set();
  const top = dir === 'high' ? Math.max(...v) : Math.min(...v);
  return new Set(values.flatMap((x, i) => (x === top ? [i] : [])));
}

export interface Close { time: string; close: number }
/** % เทียบราคาปิดวันเริ่ม · เริ่มวันแรกที่ทุกตัวมีราคา · วันที่ตัวใดไม่มีการซื้อขาย = ใช้ราคาก่อนหน้า */
export function relative(series: Close[][]): { dates: string[]; lines: number[][] } {
  if (!series.length || series.some(s => !s.length)) return { dates: [], lines: [] };
  const from = series.map(s => s[0].time).reduce((a, b) => (a > b ? a : b));
  const dates = [...new Set(series.flatMap(s => s.map(x => x.time)))].filter(d => d >= from).sort();
  const lines = series.map(s => {
    const m = new Map(s.map(x => [x.time, x.close]));
    let last = s.filter(x => x.time <= from).at(-1)!.close;
    const base = last;
    return dates.map(d => { last = m.get(d) ?? last; return (last / base - 1) * 100; });
  });
  return { dates, lines };
}
