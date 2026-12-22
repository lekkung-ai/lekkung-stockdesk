// โต๊ะคัดหุ้น (/scan-desk) — ฟังก์ชันล้วน: ไฟล์ดิบ → ข้อมูลหน้า + ตัวช่วยวาดกราฟ
// tv_scans.json / tv_scans_history.json มาจาก data_engine tools/scanner/scan_tv_sets.py
// สูตรที่ 6 (Lekkung Daytrade) ใช้ lekkung_daytrade.json เดิม ไม่ได้สแกนใหม่ · ใช้เฉพาะเมื่อเป็นวันเดียวกับ tv_scans
import { isObj, num, rowsOf, str } from './quantScannerInputs';
import { scanDateOf } from './staleScan';
import { shownDays, shownStage } from './stageConfirm';

export const LEKKUNG_ID = 'lekkung_daytrade';
export const EFIN_ID = 'th_efin_formula';

/** ลำดับสูตรบนหน้า · ชื่อและคำอธิบายของสูตร TradingView มาจาก tv_scans.json (config ของสแกน scan_tv_sets.json) · สูตรใหม่ต่อท้าย */
const SCAN_ORDER = [EFIN_ID, 'th_quality_uptrend', 'th_fin_and_volume', LEKKUNG_ID, 'th_top_gainer_daytrade', 'th_52w_high'];
const LEKKUNG_INFO = { label: 'Lekkung Daytrade', rule: 'ราคาเหนือ EMA200, RSI7 เกิน 50, ADX เกิน 20' };

const DESK_SCANS: [string, string][] = [
  ['sepa', 'SEPA'], ['kell', 'Oliver Kell'], ['breakout', 'Breakout'], ['lekkung', 'Lekkung Growth'], ['oneil', 'CAN SLIM'],
];

export interface DeskScan { id: string; label: string; rule: string; ok: boolean }

export interface DeskStock {
  ticker: string;
  name: string;
  scans: string[];           // id ตามลำดับ DeskData.scans
  newIn: string[];           // สูตรที่เพิ่งติด (ไม่ติดในวันก่อนหน้าที่มีผลจากแหล่งเดียวกัน)
  close: number | null;
  chg: number | null;
  valueMb: number | null;
  adtvMb: number | null;
  pe: number | null;
  high52: number | null;
  rs: number | null;
  stage: string | null;
  stageDays: number | null;
  otherScans: string[];      // สแกนอื่นของ StockDesk ที่ติดอยู่
  closes: (number | null)[]; // ตรงกับ DeskData.dates
  ema50: (number | null)[];
  efinDays: number[];        // index ใน dates ที่ติดสูตร eFin
}

export interface DeskData {
  generatedAt: string | null;
  tradeDate: string;
  statsDate: string | null;  // วันของ RS / Stage (combined.json)
  scans: DeskScan[];
  dates: string[];
  setClose: (number | null)[];
  stocks: DeskStock[];
}

export interface DeskRaw {
  tv: unknown; history: unknown; lekkung: unknown; lekkungDiff: unknown; combined: unknown; marketStage: unknown;
}

const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** จัดความยาวให้เท่า dates เสมอ (ขาด = null) */
const series = (v: unknown, n: number): (number | null)[] => {
  const a = Array.isArray(v) ? v : [];
  return Array.from({ length: n }, (_, i) => num(a[i]));
};

/** หุ้นที่เพิ่งติดเทียบวันก่อนหน้าล่าสุดที่มาจาก TradingView เหมือนกัน (ไม่เทียบกับ src "efin") · ไม่มีวันให้เทียบ = ว่าง */
function newSincePrevious(days: unknown, today: string[], tradeDate: string): Set<string> {
  if (!isObj(days)) return new Set();
  const prev = Object.keys(days).filter(d => d < tradeDate && isObj(days[d]) && days[d].src === 'tv').sort().at(-1);
  const entry = prev ? days[prev] : null;
  if (!isObj(entry)) return new Set();
  const before = new Set(strs(entry.tickers));
  return new Set(today.filter(t => !before.has(t)));
}

/** Lekkung Daytrade มีผลเทียบวันก่อนอยู่แล้วใน lekkung_daytrade_diff.json */
function newFromDiff(diff: unknown, tradeDate: string): Set<string> {
  return new Set(isObj(diff) && diff.currentDate === tradeDate && str(diff.previousDate) ? strs(diff.newTickers) : []);
}

export function buildDesk(raw: DeskRaw): DeskData | null {
  const tv = raw.tv;
  if (!isObj(tv) || !isObj(tv.scans) || !isObj(tv.stocks)) return null;
  const tradeDate = str(tv.trade_date);
  if (!tradeDate) return null;

  const found = new Map<string, { label: string; rule: string; ok: boolean; tickers: string[] }>();
  for (const [id, s] of Object.entries(tv.scans)) {
    if (isObj(s)) found.set(id, { label: str(s.label) ?? id, rule: str(s.desc) ?? '', ok: s.ok === true, tickers: s.ok === true ? strs(s.tickers) : [] });
  }
  const lek = raw.lekkung;
  const lekOk = isObj(lek) && Array.isArray(lek.data) && scanDateOf(str(lek.generated_at)) === tradeDate;
  found.set(LEKKUNG_ID, {
    ...LEKKUNG_INFO, ok: lekOk,
    tickers: lekOk ? rowsOf(lek).map(r => str(r.Ticker)).filter((t): t is string => t != null) : [],
  });

  const ids = [...SCAN_ORDER.filter(id => found.has(id)), ...[...found.keys()].filter(id => !SCAN_ORDER.includes(id))];
  const scans: DeskScan[] = ids.map(id => ({ id, label: found.get(id)!.label, rule: found.get(id)!.rule, ok: found.get(id)!.ok }));

  const history = isObj(raw.history) && isObj(raw.history.scans) ? raw.history.scans : {};
  const fresh = new Map(ids.map(id => [id, id === LEKKUNG_ID
    ? newFromDiff(raw.lekkungDiff, tradeDate)
    : newSincePrevious(history[id], found.get(id)!.tickers, tradeDate)]));

  const byTicker = (x: unknown, key: string) => new Map(rowsOf(x).map(r => [str(r[key]), r] as const));
  const combined = byTicker(raw.combined, 'ticker');
  const stages = byTicker(raw.marketStage, 'Ticker');

  const dates = strs(tv.dates);
  const efin = new Map<string, number[]>();
  const hist = history[EFIN_ID];
  dates.forEach((d, i) => {
    const day = isObj(hist) ? hist[d] : null;
    const today = d === tradeDate ? found.get(EFIN_ID)?.tickers ?? [] : [];
    for (const t of new Set([...(isObj(day) ? strs(day.tickers) : []), ...today])) efin.set(t, [...(efin.get(t) ?? []), i]);
  });

  const tvStocks = tv.stocks;
  const stocks = [...new Set(scans.flatMap(s => found.get(s.id)!.tickers))].map((ticker): DeskStock => {
    const s = isObj(tvStocks[ticker]) ? tvStocks[ticker] : {};
    const c = combined.get(ticker), m = stages.get(ticker);
    return {
      ticker,
      name: (str(s.name) ?? '').replace(/\s*(Public Company Limited|(Public|Pub\.?)?\s*(Co\.?|Company)\s*,?\s*(Ltd\.?|Limited)|PCL\.?)\s*$/i, ''),
      scans: scans.filter(x => found.get(x.id)!.tickers.includes(ticker)).map(x => x.id),
      newIn: ids.filter(id => found.get(id)!.tickers.includes(ticker) && fresh.get(id)!.has(ticker)),
      close: num(s.close), chg: num(s.chg), valueMb: num(s.value_mb), adtvMb: num(m?.['ADTV(MB)']),
      pe: num(s.pe), high52: num(s.high52), rs: num(c?.rs_score),
      stage: shownStage(m) ?? shownStage(c), stageDays: shownDays(m),
      otherScans: DESK_SCANS.filter(([k]) => c?.[k] === true).map(([, label]) => label),
      closes: series(s.closes, dates.length), ema50: series(s.ema50, dates.length),
      efinDays: efin.get(ticker) ?? [],
    };
  }).sort((a, b) => b.scans.length - a.scans.length || (b.valueMb ?? 0) - (a.valueMb ?? 0) || a.ticker.localeCompare(b.ticker));

  return {
    generatedAt: str(tv.generated_at), tradeDate,
    statsDate: isObj(raw.combined) ? scanDateOf(str(raw.combined.generated_at)) : null,
    scans, dates, setClose: series(tv.set_close, dates.length), stocks,
  };
}

// ── ตัวกรอง ──
export type DeskFilter = 'all' | 'multi' | 'saved' | (string & {});

export function inFilter(s: DeskStock, f: DeskFilter, saved: ReadonlySet<string>): boolean {
  if (f === 'all') return true;
  if (f === 'multi') return s.scans.length > 1;
  if (f === 'saved') return saved.has(s.ticker);
  return s.scans.includes(f);
}

/** ป้าย NEW ของแถว: กรองสูตรเดียวอยู่ = ดูเฉพาะสูตรนั้น · นอกนั้น = เพิ่งติดสูตรใดก็ได้ */
export function isNewFor(s: DeskStock, f: DeskFilter): boolean {
  return s.newIn.length > 0 && (s.scans.includes(f) ? s.newIn.includes(f) : true);
}

/** ผลตอบแทนหุ้นลบ SET ในรอบ `back` วันทำการ (จุด %) · ข้อมูลไม่ครบ = null */
export function relativeToSet(s: DeskStock, setClose: (number | null)[], back = 63): number | null {
  const n = s.closes.length - 1;
  const [p1, p0, i1, i0] = [s.closes[n], s.closes[n - back], setClose[n], setClose[n - back]];
  return p1 && p0 && i1 && i0 ? (p1 / p0 - i1 / i0) * 100 : null;
}

// ── กราฟ ──
/** path ของเส้น · ข้ามวันที่ไม่มีข้อมูล · ไม่มีจุดเลย = '' */
export function linePath(vals: (number | null)[], x: (i: number) => number, y: (v: number) => number): string {
  let d = '';
  vals.forEach((v, i) => { if (v != null) d += `${d ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; });
  return d;
}

export function extent(...lists: (number | null)[][]): [number, number] | null {
  const v = lists.flat().filter((n): n is number => n != null);
  return v.length ? [Math.min(...v), Math.max(...v)] : null;
}

/** เส้นราคา + EMA50 แบบย่อ (การ์ดกราฟรวม / มือถือ) */
export function miniChart(s: DeskStock, days: number, w: number, h: number): { price: string; ema: string } | null {
  const p = s.closes.slice(-days), e = s.ema50.slice(-days);
  const r = extent(p, e);
  if (!r) return null;
  const x = (i: number) => 2 + (i * (w - 4)) / Math.max(1, p.length - 1);
  const y = (v: number) => h - 4 - ((v - r[0]) / (r[1] - r[0] || 1)) * (h - 8);
  return { price: linePath(p, x, y), ema: linePath(e, x, y) };
}

/** ขีดแกน y แบบเลขกลม ~5 ขีด */
export function yTicks(lo: number, hi: number): { values: number[]; digits: number } {
  const raw = (hi - lo) / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw * 0.999) ?? raw;
  const values: number[] = [];
  for (let k = Math.ceil(lo / step); k * step <= hi; k++) values.push(k * step);
  return { values, digits: step < 0.1 ? 3 : step < 1 ? 2 : step % 1 ? 1 : 0 };
}

/** ป้ายเดือนใต้กราฟ: วันแรกของแต่ละเดือน เว้นระยะไม่ให้ชนกัน */
export function monthMarks(dates: string[]): { i: number; month: number }[] {
  const out: { i: number; month: number }[] = [];
  dates.forEach((d, i) => {
    if ((i > 0 && d.slice(0, 7) === dates[i - 1].slice(0, 7)) || i >= dates.length * 0.95) return;
    if (out.length && i - out[out.length - 1].i < dates.length * 0.08) out.pop();
    out.push({ i, month: Number(d.slice(5, 7)) });
  });
  return out;
}

// ── ข้อความ ──
export function fmt(v: number | null | undefined, digits = 2): string {
  return v == null ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function signed(v: number | null | undefined, digits = 2): string {
  if (v == null) return '—';
  const t = fmt(Math.abs(v), digits);
  return `${Number(t.replace(/,/g, '')) === 0 ? '' : v > 0 ? '+' : '−'}${t}%`;
}
