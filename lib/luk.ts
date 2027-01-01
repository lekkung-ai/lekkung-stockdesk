// /luk — หน้าเฝ้าหุ้นตามกลยุทธ์ Martin Luk: types + สูตรล้วน (ไม่มี I/O)
// ข้อมูล = data/scans/luk.json · key `strategy` (data-engine scan_luk.build_strategy) + funnel / regime / candidates / weak เดิม
// เกณฑ์ทุกตัวอ่านจาก strategy.config (หน้านี้) และ config (เกณฑ์คัดหุ้น) ในไฟล์ — ไม่พิมพ์เลขซ้ำในโค้ด
// ตัวโหลดไฟล์ (fs) อยู่ที่ lib/lukData.ts

export type LukBucket = 'leading' | 'mediocre' | 'lagging';
export type LukMarket = 'strong' | 'mixed' | 'weak' | 'unknown';
export type TickTable = [number | null, number][];

export interface LukStrategyConfig {
  ema_long: number; risk_pct: number; max_position_pct: number; max_stop_adr: number; max_stop_pct: number; min_stop_ticks: number;
  /** ต้นทุน (สมมติฐาน): ค่าคอมไปกลับ % ของราคาเข้า · เสียเปรียบฝั่งละกี่ช่อง */
  fee_pct: number; slip_ticks: number; ema_rising_bars: number;
  squeeze_max_adr: number; extended_max_adr: number; trap_run: number; trap_drawdown_pct: number; trap_win: number;
  market_min_counted: number; strong_min_leading_pct: number; flow_offsets: number[]; chart_bars: number; cluster_min: number;
  tick_table: TickTable;
}
export interface LukFlow { offset: number; date: string; counted: number; leading: number; mediocre: number; lagging: number }
export interface LukBar {
  date: string; open: number | null; high: number | null; low: number | null; close: number | null;
  ema9: number | null; ema21: number | null; ema50: number | null;
}
export interface LukStock {
  symbol: string; sector: string | null; subsector: string | null; rs_rating: number | null; bucket: LukBucket | null;
  bars: number | null; close: number | null; low: number | null; adr_pct: number | null; perf_1m: number | null;
  ema9: number | null; ema21: number | null; ema50: number | null; ema150: number | null;
  squeeze_adr: number | null; ext_adr: number | null; run: number | null; drawdown_pct: number | null; trap: boolean | null;
  group_excess_1m: number | null; chart: LukBar[];
}
export interface LukStrategy { asOf: string; config: LukStrategyConfig; market: LukMarket; flow: LukFlow[]; stocks: LukStock[] }

export interface LukSignal { symbol: string; setup: string; note: string }
export interface LukFunnel { universe: number; price: number; value20: number; adr: number }
/** เกณฑ์คัดหุ้นจาก config เดิมของสแกน */
export interface LukScreen { minPrice: number | null; minValueMb: number | null; minAdr: number | null }
export interface LukData {
  asOf: string | null;
  strategy: LukStrategy | null; // null = รอบสแกนนี้ไม่มี / คำนวณไม่ได้ (ดู warnings)
  regime: { mode: string; setClose: number | null; setAboveEma21: boolean | null } | null;
  funnel: LukFunnel | null;
  screen: LukScreen;
  gappers: LukSignal[];
  weakBounce: LukSignal[];
  parabolic: LukSignal[];
  warnings: string[];
}
export interface LukEarnings { date: string; predicted: boolean; days: number }

// ── parse (ข้อมูลเสียรูป → ทิ้งส่วนนั้น ไม่ throw) ──────────────────────────
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown): string | null => (typeof x === 'string' && x ? x : null);
const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
const list = <T,>(x: unknown, f: (r: unknown) => T | null): T[] => (Array.isArray(x) ? x.map(f).filter((r): r is T => r !== null) : []);

const CONFIG_NUMBERS = [
  'ema_long', 'risk_pct', 'max_position_pct', 'max_stop_adr', 'max_stop_pct', 'min_stop_ticks', 'fee_pct', 'slip_ticks', 'ema_rising_bars', 'squeeze_max_adr', 'extended_max_adr', 'trap_run',
  'trap_drawdown_pct', 'trap_win', 'market_min_counted', 'strong_min_leading_pct', 'chart_bars', 'cluster_min',
] as const;

function parseTickTable(x: unknown): TickTable | null {
  if (!Array.isArray(x) || !x.length) return null;
  const rows: TickTable = [];
  for (const r of x) {
    if (!Array.isArray(r) || r.length !== 2) return null;
    const size = num(r[1]);
    const limit = r[0] === null ? null : num(r[0]);
    if (size == null || size <= 0 || (r[0] !== null && limit == null)) return null;
    const prev = rows.at(-1);
    if (prev && (prev[0] == null || (limit != null && limit <= prev[0]))) return null;
    rows.push([limit, size]);
  }
  return rows.at(-1)![0] === null ? rows : null; // แถวสุดท้ายต้องครอบทุกราคา
}

/** ค่าชุดเดียวกับ LUK_STRATEGY ใน data_engine (9417a67) · ใช้เฉพาะ luk.json รุ่นก่อน 4 ม.ค. 2570 ที่ยังไม่มีทั้ง 4 key
 *  มีแล้วใช้ค่าจากไฟล์เสมอ · มีไม่ครบหรือเสีย → null ไม่เดา */
const BEFORE_JAN_2027 = { max_stop_pct: 3, fee_pct: 0.34, slip_ticks: 1, ema_rising_bars: 5 };

function parseConfig(raw: unknown): LukStrategyConfig | null {
  const c = isObj(raw) && Object.keys(BEFORE_JAN_2027).every(k => !(k in raw)) ? { ...raw, ...BEFORE_JAN_2027 } : raw;
  if (!isObj(c) || CONFIG_NUMBERS.some(k => num(c[k]) == null)) return null;
  const tick_table = parseTickTable(c.tick_table);
  const flow_offsets = list(c.flow_offsets, num);
  if (!tick_table || !flow_offsets.length) return null;
  return { ...(Object.fromEntries(CONFIG_NUMBERS.map(k => [k, c[k]])) as Record<(typeof CONFIG_NUMBERS)[number], number>), flow_offsets, tick_table };
}

function parseFlow(r: unknown): LukFlow | null {
  if (!isObj(r) || !isDay(r.date)) return null;
  const [offset, counted, leading, mediocre, lagging] = [r.offset, r.counted, r.leading, r.mediocre, r.lagging].map(num);
  if (offset == null || counted == null || leading == null || mediocre == null || lagging == null) return null;
  return { offset, date: r.date, counted, leading, mediocre, lagging };
}

function parseBar(r: unknown): LukBar | null {
  if (!isObj(r) || !isDay(r.date)) return null;
  return {
    date: r.date, open: num(r.open), high: num(r.high), low: num(r.low), close: num(r.close),
    ema9: num(r.ema9), ema21: num(r.ema21), ema50: num(r.ema50),
  };
}

const BUCKETS: LukBucket[] = ['leading', 'mediocre', 'lagging'];
const MARKETS: LukMarket[] = ['strong', 'mixed', 'weak', 'unknown'];

function parseStock(r: unknown): LukStock | null {
  if (!isObj(r) || !str(r.symbol)) return null;
  return {
    symbol: r.symbol as string, sector: str(r.sector), subsector: str(r.subsector), rs_rating: num(r.rs_rating),
    bucket: BUCKETS.includes(r.bucket as LukBucket) ? (r.bucket as LukBucket) : null,
    bars: num(r.bars), close: num(r.close), low: num(r.low), adr_pct: num(r.adr_pct), perf_1m: num(r.perf_1m),
    ema9: num(r.ema9), ema21: num(r.ema21), ema50: num(r.ema50), ema150: num(r.ema150),
    squeeze_adr: num(r.squeeze_adr), ext_adr: num(r.ext_adr), run: num(r.run), drawdown_pct: num(r.drawdown_pct),
    trap: typeof r.trap === 'boolean' ? r.trap : null, group_excess_1m: num(r.group_excess_1m), chart: list(r.chart, parseBar),
  };
}

/** key `strategy` → LukStrategy · ไม่มี / null / เสียรูป → null (หน้าขึ้น "รอข้อมูลรอบสแกนถัดไป" ไม่เดาจาก key เก่า) */
export function parseStrategy(s: unknown): LukStrategy | null {
  if (!isObj(s) || !isDay(s.as_of) || !MARKETS.includes(s.market as LukMarket) || !Array.isArray(s.flow) || !Array.isArray(s.stocks)) return null;
  const config = parseConfig(s.config);
  if (!config) return null;
  return { asOf: s.as_of, config, market: s.market as LukMarket, flow: list(s.flow, parseFlow), stocks: list(s.stocks, parseStock) };
}

const signals = (x: unknown, setup: string): LukSignal[] =>
  list(x, r => (isObj(r) && str(r.symbol) && r.setup === setup ? { symbol: r.symbol as string, setup, note: str(r.note) ?? '' } : null));

/** raw luk.json → ข้อมูลของหน้า · ไม่ใช่ไฟล์ luk → null */
export function parseLuk(raw: unknown): LukData | null {
  if (!isObj(raw)) return null;
  const f = isObj(raw.funnel) ? raw.funnel : {};
  const [universe, price, value20, adr] = [f.universe, f.price, f.value20, f.adr].map(num);
  const c = isObj(raw.config) ? raw.config : {};
  const r = isObj(raw.regime) && str(raw.regime.mode) ? raw.regime : null;
  const set = r && isObj(r.set) ? r.set : {};
  return {
    asOf: isDay(raw.as_of) ? raw.as_of : null,
    strategy: parseStrategy(raw.strategy),
    regime: r ? { mode: r.mode as string, setClose: num(set.close), setAboveEma21: typeof set.above_ema21 === 'boolean' ? set.above_ema21 : null } : null,
    funnel: universe != null && price != null && value20 != null && adr != null ? { universe, price, value20, adr } : null,
    screen: { minPrice: num(c.min_price), minValueMb: num(c.min_value20_mb), minAdr: num(c.min_adr_pct) },
    gappers: signals(raw.candidates, 'EPISODIC_PIVOT'),
    weakBounce: signals(raw.weak, 'SHORT_WEAK_BOUNCE'),
    parabolic: signals(raw.weak, 'PARABOLIC_SHORT'),
    warnings: list(raw.warnings, str),
  };
}

// ── รูปแบบตัวเลข (ไม่มีข้อมูล = —) ─────────────────────────────────────────
export const NONE = '—';
const grouped = (x: number, d: number) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtNum = (x: number | null, d = 2): string => (x == null ? NONE : grouped(x, d));
export const fmtInt = (x: number): string => grouped(x, 0);
/** มีเครื่องหมายเสมอ: +6.38 / −0.91 / 0.00 (ปัดแล้วเป็นศูนย์ = ไม่มีเครื่องหมาย) */
export function fmtSigned(x: number | null, d = 1): string {
  if (x == null) return NONE;
  const s = grouped(Math.abs(x), d);
  return Number(s.replace(/,/g, '')) === 0 ? s : `${x > 0 ? '+' : '−'}${s}`;
}

// ── ชื่อกลุ่มไทย (ทุก subsector ใน sector_flow.json · ไม่รู้จัก → ชื่ออังกฤษเดิม) ─────
export const SUBSECTOR_TH: Record<string, string> = {
  Agribusiness: 'ธุรกิจการเกษตร',
  'Food & Beverage': 'อาหารและเครื่องดื่ม',
  Fashion: 'แฟชั่น',
  'Home & Office Products': 'ของใช้ในบ้านและสำนักงาน',
  'Personal Products & Pharmaceuticals': 'ของใช้ส่วนตัวและเวชภัณฑ์',
  Banking: 'ธนาคาร',
  'Finance & Securities': 'เงินทุนและหลักทรัพย์',
  Insurance: 'ประกันภัยและประกันชีวิต',
  Automotive: 'ยานยนต์',
  'Industrial Materials & Machinery': 'วัสดุอุตสาหกรรมและเครื่องจักร',
  Packaging: 'บรรจุภัณฑ์',
  'Paper & Printing Materials': 'กระดาษและวัสดุการพิมพ์',
  'Petrochemicals & Chemicals': 'ปิโตรเคมี',
  Steel: 'เหล็ก',
  'Construction Materials': 'วัสดุก่อสร้าง',
  'Construction Services': 'รับเหมาก่อสร้าง',
  'Property Development': 'อสังหาริมทรัพย์',
  'Property Fund & REITs': 'กองทุนอสังหาริมทรัพย์และ REIT',
  'Energy & Utilities': 'พลังงาน',
  Commerce: 'พาณิชย์',
  'Health Care Services': 'การแพทย์',
  'Media & Publishing': 'สื่อ',
  'Professional Services': 'บริการเฉพาะกิจ',
  'Tourism & Leisure': 'ท่องเที่ยวและสันทนาการ',
  'Transportation & Logistics': 'ขนส่งและโลจิสติกส์',
  'Electronic Components': 'ชิ้นส่วนอิเล็กทรอนิกส์',
  'Information & Communication Technology': 'เทคโนโลยีสารสนเทศและการสื่อสาร',
};
export const NO_GROUP = 'ไม่มีข้อมูลกลุ่ม';
export const groupTh = (subsector: string | null): string => (subsector ? (SUBSECTOR_TH[subsector] ?? subsector) : NO_GROUP);

// ── 1. ตลาดวันนี้ ───────────────────────────────────────────────────────────
export const MARKET_TEXT: Record<LukMarket, { title: string; action: string | null }> = {
  weak: { title: 'ยังไม่ใช่เวลาบุก', action: 'เฝ้าให้น้อยลง ไม่เร่งเปิดหลายไม้' },
  mixed: { title: 'เลือกเฉพาะตัวที่เข้าเกณฑ์', action: 'ขนาดไม้เท่าเดิม เปิดทีละไม้ รอให้ได้ผลก่อนเปิดไม้ถัดไป' },
  strong: { title: 'ตลาดเอื้อ', action: 'เปิดไม้ใหม่เพิ่มได้เมื่อมีไม้ที่ได้ผลแล้ว 1–2 ไม้ รวมไม่เกิน 5 ตัว' },
  unknown: { title: 'หุ้นน้อยเกินไป อ่านตลาดจากหน้านี้ไม่ได้', action: null },
};
export const STOP_STREAK = 'วันไหนโดน stop ครบ 5 ไม้ ให้หยุดเปิดไม้ใหม่ทั้งวัน · โดน stop ติดกัน 15 ไม้ หรือพอร์ตถอย 5% ให้ลดความเสี่ยงเหลือครึ่ง';

const share = (f: LukFlow): string => `${f.leading} จาก ${f.counted} ตัว (${Math.round((f.leading / f.counted) * 100)}%)`;

/** จำนวนหุ้นแข็งวันนี้เทียบจุดก่อนหน้าที่ใกล้สุด (5 วันทำการ) — ทิศทางตัดสินจากสัดส่วนที่ยังไม่ปัด ไม่ใช่จำนวนตัว */
export function leadingSentence(flow: LukFlow[], offsets: number[]): string | null {
  const now = flow.find(f => f.offset === 0);
  if (!now || now.counted <= 0) return null;
  const back = Math.min(...offsets.filter(o => o > 0));
  const prev = flow.find(f => f.offset === back);
  const head = `หุ้นแข็ง ${share(now)}`;
  if (!prev || prev.counted <= 0) return head;
  const d = now.leading * prev.counted - prev.leading * now.counted;
  return `${head} ${d > 0 ? 'เพิ่มขึ้นจาก' : d < 0 ? 'ลดลงจาก' : 'เท่ากับ'} ${share(prev)} เมื่อ ${back} วันทำการก่อน`;
}

export function setSentence(r: LukData['regime']): string | null {
  if (!r || r.setClose == null || r.setAboveEma21 == null) return null;
  return `SET ${fmtNum(r.setClose)} อยู่${r.setAboveEma21 ? 'เหนือ' : 'ใต้'} EMA21`;
}

// ── 2. กลุ่มไหนแข็ง ─────────────────────────────────────────────────────────
export interface LukGroup { key: string; name: string; excess: number | null; symbols: string[] }

/** กลุ่มที่มีหุ้นในหน้านี้ · excess มาก→น้อย · ไม่มีค่าไว้ท้าย · หุ้นไม่มี subsector เป็นแถวสุดท้ายแถวเดียว */
export function groupRows(stocks: LukStock[]): LukGroup[] {
  const m = new Map<string, LukGroup>();
  for (const s of stocks) {
    const key = s.subsector ?? '';
    const g = m.get(key) ?? { key, name: groupTh(s.subsector), excess: null, symbols: [] };
    if (key) g.excess ??= s.group_excess_1m;
    g.symbols.push(s.symbol);
    m.set(key, g);
  }
  return [...m.values()].sort((a, b) =>
    Number(a.key === '') - Number(b.key === '') || Number(a.excess == null) - Number(b.excess == null) || (b.excess ?? 0) - (a.excess ?? 0));
}

// ── 3. หุ้นอยู่ถังไหน ────────────────────────────────────────────────────────
export function funnelText(f: LukFunnel, c: LukScreen): string {
  const min = (x: number | null) => (x == null ? NONE : String(x));
  return `สแกน ${fmtInt(f.universe)} ตัว → ราคา ${min(c.minPrice)} บาทขึ้นไป ${fmtInt(f.price)} → ซื้อขาย ${min(c.minValueMb)} ล้านบาทขึ้นไป ${fmtInt(f.value20)} → ADR ${min(c.minAdr)}% ขึ้นไป ${fmtInt(f.adr)} ตัว`;
}

/** หุ้นของถังนั้น เรียงผลตอบแทน 1 เดือนมาก→น้อย (ไม่มีค่าไว้ท้าย) · null = ประวัติราคาไม่พอ */
export function bucketStocks(stocks: LukStock[], bucket: LukBucket | null): LukStock[] {
  return stocks.filter(s => s.bucket === bucket)
    .sort((a, b) => (b.perf_1m ?? -Infinity) - (a.perf_1m ?? -Infinity) || a.symbol.localeCompare(b.symbol));
}

const aboveEma50 = (s: LukStock): boolean => s.close != null && s.ema50 != null && s.close > s.ema50;

export const midHeading = (mediocre: LukStock[]): string =>
  `เหนือเส้นเดียว · รอกลับเหนือ${mediocre.some(aboveEma50) ? 'อีกเส้น' : ' EMA50'}`;

const isExtended = (s: LukStock, c: LukStrategyConfig): boolean => s.ext_adr != null && s.ext_adr > c.extended_max_adr;

/** ตัวที่เลือกตอนเปิดหน้า: ถังแข็งที่ไม่ยืด → ถังแข็งที่ยืดน้อยสุด → กลาง → อ่อน → ประวัติไม่พอ */
export function defaultPick(stocks: LukStock[], c: LukStrategyConfig): string | null {
  const lead = bucketStocks(stocks, 'leading');
  const first = lead.find(s => s.ext_adr != null && !isExtended(s, c))
    ?? [...lead].sort((a, b) => (a.ext_adr ?? 1e9) - (b.ext_adr ?? 1e9))[0] ?? bucketStocks(stocks, 'mediocre')[0] ?? bucketStocks(stocks, 'lagging')[0] ?? bucketStocks(stocks, null)[0];
  return first?.symbol ?? null;
}

// ── 4. แผนรายตัว ────────────────────────────────────────────────────────────
export type CheckStatus = 'pass' | 'fail' | 'warn' | 'none' | 'manual';
export interface LukCheck { key: 'bucket' | 'group' | 'squeeze' | 'rising' | 'order' | 'extended' | 'trap' | 'reclaim'; label: string; detail: string; status: CheckStatus }
export const CHECK_TEXT: Record<CheckStatus, string> = { pass: '✓ ผ่าน', fail: '✗ ไม่ผ่าน', warn: 'ระวัง', none: 'ไม่มีข้อมูล', manual: 'ดูเอง' };

const trapText = (s: LukStock, c: LukStrategyConfig): string =>
  `ขึ้นเป็นราว ${fmtNum(s.run, 1)} เท่าใน ${c.trap_win} วันทำการ แล้วร่วง ${s.drawdown_pct == null ? NONE : fmtNum(Math.abs(s.drawdown_pct), 0)}% จากยอด`;

/** EMA9 > EMA21 > EMA50 (เท่ากัน = ยังไม่เรียง) · ขาดเส้นไหน → null */
export const isOrdered = (s: LukStock): boolean | null =>
  s.ema9 == null || s.ema21 == null || s.ema50 == null ? null : s.ema9 > s.ema21 && s.ema21 > s.ema50;
/** ลำดับจริงจากบนลงล่าง เช่น "ตอนนี้ EMA50 > EMA9 > EMA21" */
export function orderText(s: LukStock): string {
  if (s.ema9 == null || s.ema21 == null || s.ema50 == null) return 'ขาดค่า EMA';
  const lines = ([['EMA9', s.ema9], ['EMA21', s.ema21], ['EMA50', s.ema50]] as [string, number][]).sort((a, b) => b[1] - a[1]);
  return `ตอนนี้ ${lines.map(([n, v], i) => (i ? `${v === lines[i - 1][1] ? '=' : '>'} ${n}` : n)).join(' ')}`;
}

/** EMA21 แท่งล่าสุดเทียบ ema_rising_bars แท่งก่อน (จาก chart) · แท่งไม่พอหรือไม่มีค่า → ไม่มีข้อมูล */
function risingCheck(s: LukStock, bars: number): LukCheck {
  const now = s.chart.at(-1)?.ema21 ?? null, then = s.chart.at(-1 - bars)?.ema21 ?? null;
  const base = { key: 'rising', label: 'เส้นชี้ขึ้น' } as const;
  if (now == null || then == null) return { ...base, detail: `ต้องมี EMA21 ย้อนหลัง ${bars} วันทำการ`, status: 'none' };
  return { ...base, detail: `EMA21 ${fmtNum(now)} เทียบกับ ${fmtNum(then)} เมื่อ ${bars} วันทำการก่อน`, status: now > then ? 'pass' : 'fail' };
}

/** เกณฑ์ตัดสินจากค่าในไฟล์ (ไม่ใช่ค่าที่ปัดแล้ว) */
export function buildChecks(s: LukStock, c: LukStrategyConfig): LukCheck[] {
  const st = (x: number | null, ok: (v: number) => boolean): CheckStatus => (x == null ? 'none' : ok(x) ? 'pass' : 'fail');
  const ordered = isOrdered(s);
  return [
    { key: 'bucket', label: 'อยู่ถังแข็ง', detail: `เหนือ EMA50 และ EMA${c.ema_long}`, status: s.bucket == null ? 'none' : s.bucket === 'leading' ? 'pass' : 'fail' },
    {
      key: 'group', label: 'กลุ่มแข็งกว่า SET', status: st(s.group_excess_1m, v => v > 0),
      detail: s.group_excess_1m == null ? 'ไม่มีผลตอบแทนของกลุ่มเทียบ SET' : `กลุ่ม ${fmtSigned(s.group_excess_1m, 2)}% เทียบกับ SET ใน 1 เดือน`,
    },
    { key: 'squeeze', label: 'EMA 9/21/50 บีบตัว', detail: `ห่างกัน ${fmtNum(s.squeeze_adr)} ADR (เกณฑ์ไม่เกิน ${c.squeeze_max_adr})`, status: st(s.squeeze_adr, v => v <= c.squeeze_max_adr) },
    risingCheck(s, c.ema_rising_bars),
    { key: 'order', label: 'เส้นเรียง 9 > 21 > 50', detail: orderText(s), status: ordered == null ? 'none' : ordered ? 'pass' : 'warn' },
    { key: 'extended', label: 'ราคาไม่ยืด', detail: `ห่าง EMA21 ${fmtSigned(s.ext_adr, 2)} ADR (เกณฑ์ไม่เกิน ${c.extended_max_adr})`, status: st(s.ext_adr, v => v <= c.extended_max_adr) },
    {
      key: 'trap', label: 'ไม่ใช่ฐานหลังพุ่งแรง', status: s.trap == null ? 'none' : s.trap ? 'warn' : 'pass',
      detail: s.trap == null ? 'ประวัติราคาไม่พอ' : s.trap ? trapText(s, c) : 'ไม่เข้าเงื่อนไขเตือน',
    },
    { key: 'reclaim', label: 'หลุดแล้วดึงกลับ', detail: 'เปิดกราฟ 5 นาทีดูเอง', status: 'manual' },
  ];
}

export type VerdictKey = 'no_history' | 'lagging' | 'below_ema50' | 'below_ema_long' | 'extended' | 'trap' | 'incomplete' | 'unordered' | 'watch';
export interface LukVerdict { key: VerdictKey; text: string; short: string; reason: string }

/** คำตัดสินที่หุ้นยังไม่ถึงเวลาดูขนาดไม้ → ตัวเลขในช่องคำนวณเป็นแค่ตัวอย่าง */
const NOT_READY: readonly VerdictKey[] = ['no_history', 'lagging', 'below_ema50', 'below_ema_long', 'extended', 'incomplete'];
/** ช่องคำนวณไม้: จาง + ข้อความ เมื่อหุ้นยังไม่เข้าเกณฑ์ (แม้ stop ผ่าน) หรือ stop ไม่ผ่าน · null = แสดงปกติ */
export function sampleNote(v: VerdictKey, r: SizeResult): string | null {
  if (r.calc == null) return null;
  return NOT_READY.includes(v) ? 'ตัวเลขตัวอย่าง หุ้นยังไม่เข้าเกณฑ์' : r.ok ? null : 'ตัวเลขตัวอย่าง ยังไม่ผ่านเกณฑ์';
}

/** คำตัดสิน: เช็คตามลำดับ แถวแรกที่ตรงคือคำตอบ */
export function verdict(s: LukStock, c: LukStrategyConfig): LukVerdict {
  const long = `EMA${c.ema_long}`;
  const [close, e50, eLong] = [fmtNum(s.close), fmtNum(s.ema50), fmtNum(s.ema150)];
  if (s.bucket == null) {
    const short = s.bars != null && s.bars < c.ema_long;
    return {
      key: 'no_history', text: 'ประวัติราคาไม่พอ', short: 'ประวัติราคาไม่พอ',
      reason: short ? `มีราคา ${s.bars} แท่ง ต้องมีอย่างน้อย ${c.ema_long} แท่งจึงคิด ${long} และจัดถังได้` : `ขาดข้อมูลราคาปิด EMA50 หรือ ${long} จึงจัดถังไม่ได้`,
    };
  }
  if (s.bucket === 'lagging') {
    return { key: 'lagging', text: 'ยังไม่ดูตัวนี้', short: 'ยังไม่ดู', reason: `ราคาปิด ${close} ไม่เหนือทั้ง EMA50 ที่ ${e50} และ ${long} ที่ ${eLong}` };
  }
  if (s.bucket === 'mediocre') {
    return aboveEma50(s)
      ? { key: 'below_ema_long', text: `รอให้กลับขึ้นเหนือ ${long} ก่อน`, short: `รอกลับเหนือ ${long}`, reason: `ราคาปิด ${close} เหนือ EMA50 ที่ ${e50} แต่ยังไม่เหนือ ${long} ที่ ${eLong}` }
      : { key: 'below_ema50', text: 'รอให้กลับขึ้นเหนือ EMA50 ก่อน', short: 'รอกลับเหนือ EMA50', reason: `ราคาปิด ${close} ไม่เหนือ EMA50 ที่ ${e50} แต่ยังเหนือ ${long} ที่ ${eLong}` };
  }
  if (isExtended(s, c)) {
    return {
      key: 'extended', text: 'อย่าไล่ รอย่อเข้าหาเส้น', short: 'ยืดไปแล้ว รอย่อ',
      reason: `ราคาอยู่เหนือ EMA21 ไป ${fmtNum(s.ext_adr)} เท่าของ ADR (เกณฑ์ไม่เกิน ${c.extended_max_adr}) Luk มักรอราว 2–3 สัปดาห์ให้ย่อเข้า EMA`,
    };
  }
  if (s.trap === true) {
    return { key: 'trap', text: 'เฝ้าได้ แต่ยังไม่รีบเข้า', short: 'เฝ้าได้ ระวังเบรกหลอก', reason: `${trapText(s, c)} ฐานแบบนี้ Luk เตือนว่าเบรกหลอกบ่อย` };
  }
  const checks = buildChecks(s, c);
  const failed = checks.filter(x => x.status === 'fail');
  const missing = checks.filter(x => x.status === 'none');
  if (failed.length || missing.length) {
    return {
      key: 'incomplete', text: 'เฝ้าได้ ยังไม่ครบเกณฑ์', short: 'เฝ้าได้ ยังไม่ครบเกณฑ์',
      reason: [
        failed.length ? `ยังไม่ผ่าน: ${failed.map(x => `${x.label} (${x.detail})`).join(', ')}` : '',
        missing.length ? `ขาดข้อมูล: ${missing.map(x => x.label).join(', ')}` : '',
      ].filter(Boolean).join(' · '),
    };
  }
  if (isOrdered(s) === false) {
    return { key: 'unordered', text: 'เฝ้าได้ แต่เส้นยังไม่เรียงตัว', short: 'เฝ้าได้ เส้นยังไม่เรียง', reason: `${orderText(s)} · Luk ชอบให้ EMA9 > EMA21 > EMA50` };
  }
  return {
    key: 'watch', text: 'เฝ้าหาจุดเข้าในกราฟ 5 นาที', short: 'เฝ้าหาจุดเข้า',
    reason: `ผ่านเกณฑ์รายวันครบ: กลุ่ม ${fmtSigned(s.group_excess_1m, 2)}% เทียบกับ SET · EMA ห่างกัน ${fmtNum(s.squeeze_adr)} ADR · ราคาห่าง EMA21 ${fmtSigned(s.ext_adr, 2)} ADR`,
  };
}

// ── วันประกาศงบ ─────────────────────────────────────────────────────────────
const BKK_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' });

/** วันประกาศงบแรกหลังวันที่ข้อมูล ของหุ้นที่ขอเท่านั้น · days นับจากวันที่ข้อมูลตามวันที่ไทย */
export function nextEarnings(calendar: unknown, symbols: string[], asOf: string): Record<string, LukEarnings> {
  const want = new Set(symbols);
  const out: Record<string, LukEarnings> = {};
  for (const r of Array.isArray(calendar) ? calendar : []) {
    if (!isObj(r) || typeof r.ticker !== 'string' || !want.has(r.ticker) || typeof r.date !== 'string') continue;
    const at = new Date(r.date);
    if (Number.isNaN(at.getTime())) continue;
    const date = BKK_DAY.format(at);
    if (date <= asOf || (out[r.ticker] && out[r.ticker].date <= date)) continue;
    out[r.ticker] = { date, predicted: r.status === 'predicted', days: Math.round((Date.parse(date) - Date.parse(asOf)) / 86_400_000) };
  }
  return out;
}

// ── ช่องราคา (ตารางใหม่ของ SET จาก config.tick_table) ───────────────────────
// คิดเป็นจำนวนเต็มหน่วย 0.0001 บาท กันเศษทศนิยม
const UNIT = 10_000;
const toInt = (p: number): number => Math.round(p * UNIT);

/** ช่องของราคาที่อยู่ใต้ p ลงไป (p ตรงเส้นแบ่ง → ช่องฝั่งล่าง) + ขอบล่างของช่วงนั้น */
function band(p: number, table: TickTable): { size: number; floor: number } {
  let floor = 0;
  for (const [limit, size] of table) {
    if (limit == null || p <= toInt(limit)) return { size: toInt(size), floor };
    floor = toInt(limit);
  }
  return { size: toInt(table[table.length - 1][1]), floor };
}

/** ราคาถัดลงไป 1 ช่อง · ราคาที่ไม่ตรงช่อง → ช่องที่ต่ำกว่าถัดไป · ไม่เหลือราคาบวก → null */
export function tickDown(price: number, table: TickTable): number | null {
  const p = toInt(price);
  const { size } = band(p, table);
  const next = (Math.ceil(p / size) - 1) * size;
  return next > 0 ? next / UNIT : null;
}

/** ราคาถัดขึ้นไป 1 ช่อง · ราคาตรงเส้นแบ่ง → ช่องฝั่งบน */
export function tickUp(price: number, table: TickTable): number {
  const p = toInt(price);
  const size = toInt((table.find(([limit]) => limit == null || p < toInt(limit)) ?? table[table.length - 1])[1]);
  return ((Math.floor(p / size) + 1) * size) / UNIT;
}

/** ต้นทุนต่อหุ้นเมื่อโดน stop: ค่าคอมไปกลับ + ซื้อแพงขึ้นและขายถูกลงฝั่งละ slip_ticks ช่อง */
export function costPerShare(entry: number, stop: number, c: LukStrategyConfig): number {
  let up = entry, down = stop;
  for (let i = 0; i < c.slip_ticks; i++) {
    up = tickUp(up, c.tick_table);
    down = tickDown(down, c.tick_table) ?? 0;
  }
  return (entry * c.fee_pct) / 100 + (up - entry) + (stop - down);
}

/** เพดานระยะ stop (%) = ตัวที่แคบกว่าระหว่าง max_stop_adr × ADR กับ max_stop_pct · ไม่มี ADR → null */
export function stopLimit(adrPct: number | null, c: LukStrategyConfig): { pct: number; by: 'adr' | 'pct' } | null {
  if (adrPct == null || adrPct <= 0) return null;
  const adr = c.max_stop_adr * adrPct;
  return adr <= c.max_stop_pct ? { pct: adr, by: 'adr' } : { pct: c.max_stop_pct, by: 'pct' };
}

/** จำนวนช่องเมื่อเดินลงทีละช่องจาก from จนถึง (หรือต่ำกว่า) to */
export function ticksBetween(from: number, to: number, table: TickTable): number {
  let p = toInt(from);
  const end = toInt(to);
  let n = 0;
  while (p > end) {
    const { size, floor } = band(p, table);
    // เดินทั้งช่วงที่ใช้ช่องขนาดเดียวกันในครั้งเดียว (ผลเท่ากับเดินทีละช่อง แต่ไม่ค้างเมื่อราคาสูงมาก)
    const steps = Math.ceil(p / size) - Math.floor(Math.max(end, floor) / size);
    n += steps;
    p = Math.floor(Math.max(end, floor) / size) * size;
  }
  return n;
}

/** ราคาบนช่องที่สูงสุดซึ่งไม่เกิน x */
function floorToTick(x: number, table: TickTable): number {
  const p = Math.floor(x * UNIT + 1e-6);
  const { size } = band(p, table);
  return (Math.floor(p / size) * size) / UNIT;
}

// ── คำนวณไม้ ────────────────────────────────────────────────────────────────
export const DEFAULT_PORT = '100000';
const LOT = 100;

export interface SizeResult {
  ok: boolean; // ผ่านทุกเกณฑ์และได้อย่างน้อย 1 ล็อต
  messages: string[];
  calc: { stopPct: number; ticks: number; shares: number; sizePct: number; loss: number; maxStopPct: number | null; maxEntry: number | null } | null; // null = ใส่เลขไม่ครบ/ผิด
}

/** ช่องกรอก → ตัวเลข (รับลูกน้ำคั่นหลัก) · ว่างหรือไม่ใช่ตัวเลข → null */
export function parseInput(v: string): number | null {
  const t = v.replace(/[,\s]/g, '').replace(/^−/, '-');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) && Number.isFinite(Number(t)) ? Number(t) : null;
}

export function sizePosition(input: { port: string; entry: string; stop: string }, adrPct: number | null, c: LukStrategyConfig): SizeResult {
  const bad = (message: string): SizeResult => ({ ok: false, messages: [message], calc: null });
  const fields = [['พอร์ต', input.port], ['ราคาเข้า', input.entry], ['stop', input.stop]] as const;
  for (const [name, raw] of fields) {
    if (!raw.trim()) return bad(`ยังไม่ได้ใส่${name === 'stop' ? ' stop' : name}`);
    const v = parseInput(raw);
    if (v == null) return bad(`${name} ต้องเป็นตัวเลข`);
    if (v <= 0) return bad(`${name} ต้องมากกว่า 0`);
  }
  const [port, entry, stop] = fields.map(([, raw]) => parseInput(raw)!);
  const gap = (toInt(entry) - toInt(stop)) / UNIT;
  if (gap <= 0) return bad('ราคาเข้าต้องสูงกว่า stop');

  const table = c.tick_table;
  const stopPct = (gap / entry) * 100;
  const ticks = ticksBetween(entry, stop, table);
  const lossPerShare = gap + costPerShare(entry, stop, c);
  const raw = Math.min((port * c.risk_pct) / 100 / lossPerShare, (port * c.max_position_pct) / 100 / entry);
  const shares = Math.floor(raw / LOT + 1e-9) * LOT;
  const limit = stopLimit(adrPct, c), maxStopPct = limit?.pct ?? null;

  const messages: string[] = [];
  let maxEntry: number | null = null;
  if (limit == null || maxStopPct == null) messages.push('หุ้นนี้ไม่มีค่า ADR จึงเช็คไม่ได้ว่า stop กว้างเกินเกณฑ์หรือไม่');
  else if (stopPct > maxStopPct + 1e-9) {
    const m = maxStopPct < 100 ? floorToTick(stop / (1 - maxStopPct / 100), table) : entry;
    if (m > stop && ticksBetween(m, stop, table) >= c.min_stop_ticks) maxEntry = m;
    messages.push(`Stop ห่าง ${fmtNum(stopPct)}% เกิน ${limit.by === 'adr' ? `${c.max_stop_adr} ADR (${fmtNum(maxStopPct)}%)` : `${c.max_stop_pct}%`} ${maxEntry != null ? `ต้องเข้าไม่เกิน ${fmtNum(maxEntry)}` : '· stop นี้ไม่มีราคาเข้าที่ผ่านทั้งสองเกณฑ์'}`);
  }
  if (ticks < c.min_stop_ticks) messages.push(`Stop แคบกว่า ${c.min_stop_ticks} ช่อง ขยับนิดเดียวก็โดน`);
  if (shares < LOT) messages.push(`พอร์ตนี้ได้ไม่ถึง ${LOT} หุ้นภายใต้ความเสี่ยง ${c.risk_pct}% รวมต้นทุน และเพดาน ${c.max_position_pct}% ของพอร์ต`);
  return {
    ok: messages.length === 0, messages: messages.length ? messages : ['ระยะ stop ผ่านเกณฑ์'],
    calc: { stopPct, ticks, shares, sizePct: ((shares * entry) / port) * 100, loss: shares * lossPerShare, maxStopPct, maxEntry },
  };
}

// ── 5. หุ้นถังแข็งกระจุกกลุ่มเดียว ─────────────────────────────────────────
export function leadingClusters(stocks: LukStock[], clusterMin: number): { name: string; symbols: string[] }[] {
  const m = new Map<string, string[]>();
  for (const s of bucketStocks(stocks, 'leading')) if (s.subsector) m.set(s.subsector, [...(m.get(s.subsector) ?? []), s.symbol]);
  return [...m].filter(([, v]) => v.length >= clusterMin).map(([k, symbols]) => ({ name: groupTh(k), symbols }));
}
