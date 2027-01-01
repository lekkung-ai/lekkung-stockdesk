// /scan-desk กล่อง "ติดเพราะอะไร": เงื่อนไข + เกณฑ์ + ค่าจริงของหุ้นในแต่ละสูตร — ฟังก์ชันล้วน
// สูตร TradingView: เงื่อนไขและค่าจาก tv_scans.json (conditions) · ไฟล์แบบเก่าไม่มี → ใช้ TV_RULES เฉพาะเกณฑ์ ไม่มีค่า (ห้ามเดาเป็น ✗ หรือ 0)
// สูตรของเราเอง: ค่าจากไฟล์สแกนเจ้าของ + scan_values ใน tv_scans.json (ค่าที่ไฟล์สแกนไม่ได้เก็บ)
import { shownBox } from './breakoutBox';
import { BREAKOUT_BOX_WIDTH_MAX_DEFAULT } from './breakoutRules';
import { isObj, num, str } from './quantScannerInputs';

/** ชื่อเงื่อนไข · เกณฑ์ · ค่าจริง (null = ยังไม่มี) · ผ่านไหม (null = ยังไม่มีค่า) */
export type Cond = [name: string, rule: string, value: string | null, ok: boolean | null];
type Rule = [field: string, op: string, right: unknown];
type Obj = Record<string, unknown>;

/** สำเนาเกณฑ์จาก data_engine tools/scanner/scan_tv_sets.json (22 ธ.ค. 2026) ใช้เมื่อไฟล์ยังไม่มี conditions */
const TV_RULES: Record<string, Rule[]> = {
  th_efin_formula: [
    ['total_revenue_yoy_growth_fy', 'greater', 0], ['AvgValue.Traded_10d', 'greater', 5e6], ['return_on_equity_fy', 'greater', 15], ['close', 'greater', 'EMA10'],
    ['price_earnings_ttm', 'greater', 0], ['net_income_yoy_growth_fq', 'greater', 0], ['market_cap_basic', 'greater', 3e9], ['EMA50', 'greater', 'EMA200'], ['avgval5', 'greater', 5e6],
  ],
  th_quality_uptrend: [
    ['price_earnings_ttm', 'egreater', 0], ['net_income_yoy_growth_fq', 'greater', 0], ['market_cap_basic', 'in_range', [5e7, 1e11]], ['SMA200', 'less', 'close'],
    ['TechRating_1D', 'in_range', ['Buy', 'StrongBuy']], ['Value.Traded|1W', 'greater', 5e6], ['EMA50', 'egreater', 'EMA200'], ['total_revenue_yoy_growth_fy', 'greater', 0],
    ['close', 'egreater', 'EMA10'], ['volume', 'greater', 5e5], ['return_on_equity_fq', 'greater', 15],
  ],
  th_fin_and_volume: [
    ['price_earnings_ttm', 'egreater', 0], ['total_revenue_yoy_growth_fy', 'greater', 5], ['average_volume_10d_calc', 'in_range', [1e6, 5e7]], ['volume', 'greater', 1e6],
    ['net_income_yoy_growth_fq', 'greater', 0], ['SMA150', 'egreater', 'SMA200'], ['market_cap_basic', 'in_range', [1e8, 3e11]], ['SMA200', 'less', 'close'], ['Recommend.All', 'in_range', [0.1, 1]],
  ],
  th_top_gainer_daytrade: [['close', 'greater', 0.5], ['change', 'greater', 3.5], ['volume', 'greater', 1e6]],
  th_52w_high: [['price_52_week_high', 'eless', 'high']],
};

// ── รูปแบบตัวเลข ──
const n = (v: number, d = 2) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v: number) => `${n(v)}%`, mb = (v: number) => `${n(v / 1e6, 1)} ลบ.`, cap = (v: number) => `${n(v / 1e6, 0)} ลบ.`;
const shares = (v: number) => `${n(v / 1e6)} ล้านหุ้น`, one = (v: number) => n(v, 1), two = (v: number) => n(v);
const trim = (s: string) => s.replace(/\.0+(?=%|$| )/, '');

const FIELD: Record<string, [string, (v: number) => string]> = {
  total_revenue_yoy_growth_fy: ['รายได้ปีล่าสุดเทียบปีก่อน', pct], net_income_yoy_growth_fq: ['กำไรสุทธิไตรมาสล่าสุดเทียบปีก่อน', pct],
  return_on_equity_fy: ['ROE ปีล่าสุด', pct], return_on_equity_fq: ['ROE ไตรมาสล่าสุด', pct], price_earnings_ttm: ['P/E 12 เดือนล่าสุด', one],
  market_cap_basic: ['มูลค่าบริษัท', cap], 'AvgValue.Traded_10d': ['มูลค่าซื้อขายเฉลี่ย 10 วัน', mb], 'Value.Traded|1W': ['มูลค่าซื้อขายสัปดาห์นี้', mb],
  avgval5: ['มูลค่าซื้อขายเฉลี่ย 5 วันก่อนหน้า', mb], volume: ['วอลุ่มวันนี้', shares], average_volume_10d_calc: ['วอลุ่มเฉลี่ย 10 วัน', shares],
  change: ['ราคาเปลี่ยนวันนี้', pct], close: ['ราคาปิด', two], high: ['ราคาสูงสุดวันนี้', two], price_52_week_high: ['สูงสุด 52 สัปดาห์', two],
  'Recommend.All': ['คะแนนเทคนิค TradingView', two], TechRating_1D: ['เรตติ้งเทคนิค TradingView', String],
};
const field = (k: string) => FIELD[k] ?? [k, two] as [string, (v: number) => string];
const RATING: Record<string, string> = { Buy: 'ซื้อ', StrongBuy: 'ซื้อแรง' };

const CMP: Record<string, [string, (a: number, b: number) => boolean]> = {
  greater: ['เกิน', (a, b) => a > b], egreater: ['ตั้งแต่', (a, b) => a >= b], less: ['ต่ำกว่า', (a, b) => a < b], eless: ['ไม่เกิน', (a, b) => a <= b],
};
/** สลับข้างให้อ่านง่าย: "SMA200 ต่ำกว่าราคาปิด" → "ราคาปิด สูงกว่า SMA200" */
const FLIP: Record<string, string> = { less: 'greater', eless: 'egreater' };

/** 1 เงื่อนไขของสูตร TradingView · value = ค่าของฟิลด์ (right เป็นชื่อฟิลด์ = [ซ้าย, ขวา]) */
export function tvCond([left, op, right]: Rule, value: unknown): Cond {
  if (typeof right === 'string') {
    const pair = Array.isArray(value) ? value : [], flip = op in FLIP;
    const [a, b] = flip ? [right, left] : [left, right], [x, y] = flip ? [num(pair[1]), num(pair[0])] : [num(pair[0]), num(pair[1])];
    const o = FLIP[op] ?? op;
    return [`${field(a)[0]} เทียบ ${field(b)[0]}`, o === 'egreater' ? 'เท่ากันหรือสูงกว่า' : 'สูงกว่า',
      x == null || y == null ? null : `${field(a)[1](x)} เทียบ ${field(b)[1](y)}`, x == null || y == null ? null : CMP[o]?.[1](x, y) ?? null];
  }
  const [name, f] = field(left);
  if (Array.isArray(right) && typeof right[0] === 'string') {
    const v = str(value);
    return [name, right.map(x => RATING[String(x)] ?? String(x)).join(' หรือ '), v && (RATING[v] ?? v), v == null ? null : right.includes(v)];
  }
  const v = num(value), show = v == null ? null : f(v);
  if (Array.isArray(right)) {
    const [lo, hi] = [num(right[0]) ?? 0, num(right[1]) ?? 0];
    const edge = (x: number) => (left === 'Recommend.All' ? String(x) : trim(f(x)));
    return [name, `${edge(lo)} ถึง ${edge(hi)}`, show, v == null ? null : v >= lo && v <= hi];
  }
  const r = num(right) ?? 0, c = CMP[op];
  return [name, `${c?.[0] ?? op} ${r === 0 ? '0' : trim(f(r))}`, show, v == null || !c ? null : c[1](v, r)];
}

export interface WhyRaw { tv: unknown; lekkung: Map<string, Obj>; daytrade: Map<string, Obj>; breakout: Map<string, Obj>; ppbp: Map<string, Obj> }

const at = (o: unknown, ...keys: string[]): unknown => keys.reduce<unknown>((x, k) => (isObj(x) ? x[k] : undefined), o);
const cond = (name: string, rule: string, raw: unknown, f: (v: number) => string, ok: (v: number) => boolean): Cond => {
  const v = num(raw);
  return [name, rule, v == null ? null : f(v), v == null ? null : ok(v)];
};
const above = (name: string, x: unknown, y: unknown, f: (v: number) => string = two): Cond => {
  const a = num(x), b = num(y);
  return [name, 'สูงกว่า', a == null || b == null ? null : `${f(a)} เทียบ ${f(b)}`, a == null || b == null ? null : a > b];
};

export function whyOf(id: string, t: string, raw: WhyRaw): Cond[] {
  const own = (k: string) => { const v = at(raw.tv, 'scan_values', id, t); return isObj(v) ? v[k] : undefined; };
  if (id === 'lekkung') {
    const r = raw.lekkung.get(t) ?? {}, roe = num(r.ROE), q = /^(\d{4})Q(\d)$/.exec(str(r.Growth_Quarter) ?? '');
    return [
      cond('มูลค่าซื้อขายเฉลี่ย 5 วัน', 'เกิน 5 ลบ.', own('avgval5'), mb, v => v > 5e6), above('ราคาปิด เทียบ EMA10', r.Close, r.EMA_10), above('EMA50 เทียบ EMA200', own('ema50'), own('ema200')),
      cond('ROE', 'เกิน 15%', roe == null ? null : roe * 100, pct, v => v > 15), cond('P/E', 'เกิน 0', r.PE_Ratio, one, v => v > 0),
      cond('รายได้ปีล่าสุดเทียบปีก่อน', 'เกิน 0', r.Revenue_Growth_YoY, pct, v => v > 0),
      cond(`กำไรสุทธิไตรมาสล่าสุดเทียบปีก่อน${q ? ` (Q${q[2]}/${q[1]})` : ''}`, 'เกิน 0', r.NetProfit_Growth_QoQY, pct, v => v > 0),
      cond('มูลค่าบริษัท', 'เกิน 3,000 ลบ.', r.Market_Cap, cap, v => v > 3e9),
    ];
  }
  if (id === 'lekkung_daytrade') {
    const r = raw.daytrade.get(t) ?? {};
    return [
      cond('ราคาปิด', 'เกิน 1 บาท', r.Close, two, v => v > 1), above('ราคาปิด เทียบ EMA200', r.Close, r.EMA200), cond('ราคาเปลี่ยนวันนี้', 'เกิน 0', r.Change_Pct, pct, v => v > 0),
      cond('วอลุ่มวันนี้', 'เกิน 1 ล้านหุ้น', r.Volume, shares, v => v > 1e6), cond('RSI 7 วัน', 'เกิน 50', r.RSI7, one, v => v > 50),
      cond('วอลุ่มเฉลี่ย 10 วัน', '1 ถึง 50 ล้านหุ้น', r.Avg_Volume_10D, shares, v => v >= 1e6 && v <= 5e7), cond('ADX', 'เกิน 20', r.ADX, one, v => v > 20),
      cond('คะแนนเทคนิค TradingView', 'ตั้งแต่ 0.1', r.Tech_Rating, two, v => v >= 0.1),
    ];
  }
  if (id === 'breakout') {
    const r = raw.breakout.get(t) ?? {}, box = shownBox(r);
    return [
      cond('ความกว้างกรอบราคา 150 วัน', `ไม่เกิน ${BREAKOUT_BOX_WIDTH_MAX_DEFAULT}%`, r.Box_Width, pct, v => v <= BREAKOUT_BOX_WIDTH_MAX_DEFAULT),
      cond('ความชันของ SMA150 ใน 20 วัน', '−2.5% ถึง 2.5%', own('slope_pct'), pct, v => Math.abs(v) <= 2.5),
      cond('ราคาอยู่ใต้ขอบบนกรอบ', '0% ถึง 5%', r.To_Break, v => `${pct(v)}${box.high == null ? '' : box.approx ? ` (ขอบบน ≈ ${two(box.high)} ดูกราฟ)` : box.away === v ? ` (ขอบบน ${two(box.high)})` : ` ตามราคาปรับปันผล (บนกราฟ ขอบบน ${two(box.high)})`}`, v => v >= 0 && v <= 5),
      above('ราคาปิด เทียบ SMA150', own('close') ?? null, own('sma150')),
      cond('มูลค่าซื้อขายเฉลี่ย 50 วัน', 'ตั้งแต่ 10 ลบ.', r['ADTV(MB)'], v => `${one(v)} ลบ.`, v => v >= 10), cond('ราคา', 'ตั้งแต่ 2 บาท', r.Price, two, v => v >= 2),
    ];
  }
  if (id === 'ppbp') {
    const r = raw.ppbp.get(t) ?? {}, vol = num(r.Volume), down = num(r.MaxDownVol10D);
    return [
      above('ราคาปิด เทียบราคาเปิดวันนี้', own('close'), own('open')),
      down === 0 && vol != null ? ['วอลุ่มวันนี้ เทียบวันลงที่วอลุ่มมากสุดใน 10 วันก่อน', 'สูงกว่า', `${shares(vol)} เทียบ ไม่มีวันลง`, true]
        : above('วอลุ่มวันนี้ เทียบวันลงที่วอลุ่มมากสุดใน 10 วันก่อน', vol, down, shares),
      above('วอลุ่มวันนี้ เทียบเฉลี่ย 50 วัน', vol, r.Avg50Vol, shares),
    ];
  }
  const given = at(raw.tv, 'conditions', id, 'rules');
  const rules = Array.isArray(given) ? given.filter((x): x is Rule => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') : TV_RULES[id] ?? [];
  const values = at(raw.tv, 'conditions', id, 'values', t), list = Array.isArray(given) && Array.isArray(values) && values.length === rules.length ? values : [];
  // avgval5 ของ eFin อยู่ในไฟล์แบบเก่าด้วย
  return rules.map((r, i) => tvCond(r, list[i] ?? (r[0] === 'avgval5' ? at(raw.tv, 'scans', id, 'avgval5', t) : null)));
}
