// /rs-leaders — RS Leaders (Minervini 7 รูปแบบหุ้นผู้นำ): types + logic ล้วน (ไม่มี I/O) ของ data/scans/rs7.json
// data-engine tools/scanner/scan_rs7.py เขียนไฟล์นี้ · เกณฑ์ตัวเลขทั้งหมดมาจาก config{} ในไฟล์ (ไม่พิมพ์ซ้ำในโค้ด)
// ตัวโหลดไฟล์ (fs) อยู่ที่ lib/rs7Data.ts

import { isSetTradingDay } from './setHolidays';
import { PHASE_NAME, phaseNoteInfo, type PhaseNoteInfo } from './rcNames';

export type Rs7Config = Record<string, unknown>;

export interface Rs7Pattern { id: number; key: string; status: string }

export interface Rs7Reset {
  type: 'pivot' | 'base';
  bo_date?: string | null;
  bo_age?: number | null;
  bo_volx?: number | null;
  old_pivot?: number | null;
  base_low?: number | null;
  new_low?: number | null;
  broken_low?: number | null;
  new_base_high?: number | null;
}

export interface Rs7Stock {
  ticker: string;
  sector: string | null;
  stage: string | null;
  patterns: Rs7Pattern[];
  close: number | null;
  rs_rating: number | null;
  dist_hi: number | null;
  rs_gap: number | null;
  rs_nh: boolean;
  tight10: number | null;
  ants15: number | null;
  tt: { pass: number; total: number } | null;
  pivot: number | null;
  to_pivot: number | null;
  volx: number | null;
  adtv_mb: number | null;
  reset: Rs7Reset | null;
}

export interface Rs7Phase {
  today: 'A' | 'B' | 'C' | 'neutral';
  since: string | null;
  date: string | null;
  idx_close: number | null;
  idx_dd: number | null;
  idx_high: number | null;
  idx_high_date: string | null;
  idx_low: number | null;
  idx_low_date: string | null;
  above_low: number | null;
  bars_since_low: number | null;
  corr_recent: boolean;
  idx_above_sma50: boolean;
  last_ftd: { date: string; rally_day: number; bars_ago: number; pct: number | null } | null;
  /** ป้ายเสริมของวันนี้ ("WAIT_FTD") · ไม่มีฟิลด์ / null = ไม่มีป้าย (แสดงแบบเดิม) — ไม่เปลี่ยน today */
  note?: string | null;
  note_since?: string | null;
}

export interface Rs7SeriesRow {
  date: string;
  set_close: number;
  phase: string; // 'A' | 'B' | 'C' | '-'
  /** ป้ายเสริมของวันนั้น ("WAIT_FTD") · ไม่มีฟิลด์ = null */
  phase_note?: string | null;
  n1: number; n2: number; n3: number;
  /** จำนวนกลุ่มของหุ้นแบบ 1–3 ต่อวัน · null = ไฟล์ไม่มีฟิลด์นี้ (กราฟไม่แสดงชั้น "มาจากกี่กลุ่ม") */
  n_sectors_123: number | null;
  n_all: number;
}

export interface Rs7Data {
  generatedAt: string | null;
  asOf: string | null;
  config: Rs7Config;
  patternNames: Record<number, string>;
  phase: Rs7Phase | null; // null = คำนวณช่วงดัชนีไม่ได้ (ดู warnings)
  stocks: Rs7Stock[];
  series: Rs7SeriesRow[];
  warnings: string[];
}

export type PhaseKey = 'A' | 'B' | 'C' | 'neutral';
export type StatusGroup = 'trigger' | 'setup' | 'watch' | 'reset';

// ── parse (ข้อมูลเสียรูป → ทิ้งแถวนั้น ไม่ throw) ───────────────────────────
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown): string | null => (typeof x === 'string' ? x : null);

function parsePhase(p: unknown): Rs7Phase | null {
  if (!isObj(p)) return null;
  const t = p.today;
  if (t !== 'A' && t !== 'B' && t !== 'C' && t !== 'neutral') return null;
  const f = isObj(p.last_ftd) ? p.last_ftd : null;
  return {
    today: t,
    since: str(p.since), date: str(p.date),
    idx_close: num(p.idx_close), idx_dd: num(p.idx_dd),
    idx_high: num(p.idx_high), idx_high_date: str(p.idx_high_date),
    idx_low: num(p.idx_low), idx_low_date: str(p.idx_low_date),
    above_low: num(p.above_low), bars_since_low: num(p.bars_since_low),
    corr_recent: p.corr_recent === true, idx_above_sma50: p.idx_above_sma50 === true,
    last_ftd: f && str(f.date) && num(f.rally_day) != null && num(f.bars_ago) != null
      ? { date: f.date as string, rally_day: f.rally_day as number, bars_ago: f.bars_ago as number, pct: num(f.pct) }
      : null,
    note: str(p.note), note_since: str(p.note_since),
  };
}

/** แถวหุ้น 1 แถวของ rs7.json stocks[] → Rs7Stock (รูปผิด / ไม่มีรูปแบบ → null) · ใช้ร่วมกับไฟล์สรุปต่อหุ้นของ /stock */
export function parseStock(r: unknown): Rs7Stock | null {
  if (!isObj(r) || typeof r.ticker !== 'string' || !Array.isArray(r.patterns)) return null;
  const patterns: Rs7Pattern[] = [];
  for (const p of r.patterns) {
    if (isObj(p) && typeof p.id === 'number' && typeof p.status === 'string' && p.status) {
      patterns.push({ id: p.id, key: str(p.key) ?? '', status: p.status });
    }
  }
  if (!patterns.length) return null;
  const tt = isObj(r.tt) && num(r.tt.pass) != null && num(r.tt.total) != null
    ? { pass: r.tt.pass as number, total: r.tt.total as number } : null;
  const rs = isObj(r.reset) && (r.reset.type === 'pivot' || r.reset.type === 'base')
    ? {
        type: r.reset.type, bo_date: str(r.reset.bo_date), bo_age: num(r.reset.bo_age), bo_volx: num(r.reset.bo_volx),
        old_pivot: num(r.reset.old_pivot), base_low: num(r.reset.base_low), new_low: num(r.reset.new_low),
        broken_low: num(r.reset.broken_low), new_base_high: num(r.reset.new_base_high),
      } as Rs7Reset
    : null;
  return {
    ticker: r.ticker, sector: str(r.sector), stage: str(r.stage), patterns,
    close: num(r.close), rs_rating: num(r.rs_rating), dist_hi: num(r.dist_hi), rs_gap: num(r.rs_gap),
    rs_nh: r.rs_nh === true, tight10: num(r.tight10), ants15: num(r.ants15), tt,
    pivot: num(r.pivot), to_pivot: num(r.to_pivot), volx: num(r.volx), adtv_mb: num(r.adtv_mb), reset: rs,
  };
}

function parseSeriesRow(r: unknown): Rs7SeriesRow | null {
  if (!isObj(r) || typeof r.date !== 'string' || num(r.set_close) == null) return null;
  return {
    date: r.date, set_close: r.set_close as number, phase: str(r.phase) ?? '-', phase_note: str(r.phase_note),
    n1: num(r.n1) ?? 0, n2: num(r.n2) ?? 0, n3: num(r.n3) ?? 0,
    n_sectors_123: num(r.n_sectors_123), n_all: num(r.n_all) ?? 0,
  };
}

/** raw JSON → Rs7Data · ไม่ใช่ object ของไฟล์ rs7 (ไม่มี as_of/config/stocks) → null (หน้าขึ้น "ยังไม่มีข้อมูล") */
export function parseRs7(raw: unknown): Rs7Data | null {
  if (!isObj(raw) || !Array.isArray(raw.stocks) || !isObj(raw.config)) return null;
  const names: Record<number, string> = {};
  if (isObj(raw.patterns)) {
    for (const [k, v] of Object.entries(raw.patterns)) {
      if (isObj(v) && typeof v.name === 'string' && Number.isInteger(Number(k))) names[Number(k)] = v.name;
    }
  }
  return {
    generatedAt: str(raw.generated_at), asOf: str(raw.as_of), config: raw.config, patternNames: names,
    phase: parsePhase(raw.phase),
    stocks: raw.stocks.map(parseStock).filter((s): s is Rs7Stock => s !== null),
    series: Array.isArray(raw.series) ? raw.series.map(parseSeriesRow).filter((s): s is Rs7SeriesRow => s !== null) : [],
    warnings: Array.isArray(raw.warnings) ? raw.warnings.filter((w): w is string => typeof w === 'string') : [],
  };
}

// ── config helpers (ค่าตัวเลขทั้งหมดอ่านจาก config{} ของไฟล์) ───────────────
export const cfgNum = (cfg: Rs7Config, key: string): number | null => num(cfg[key]);
export function cfgPair(cfg: Rs7Config, key: string): [number, number] | null {
  const v = cfg[key];
  return Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number' ? [v[0], v[1]] : null;
}

// ── format ─────────────────────────────────────────────────────────────────
const MINUS = '−';
export function fmtPct(x: number | null | undefined, digits = 1, sign = true): string {
  if (x == null || !Number.isFinite(x)) return '-';
  const v = x * 100;
  const s = Math.abs(v).toFixed(digits);
  if (!sign) return `${s}%`;
  if (v > 0) return `+${s}%`;
  if (v < 0 && Number(s) !== 0) return `${MINUS}${s}%`;
  return `${s}%`;
}
/** ตัวเลขเกณฑ์ใน config (สัดส่วน 0.08 → "8%") */
export const fmtCfgPct = (x: number | null): string => (x == null ? '?' : `${+(x * 100).toFixed(2)}%`);
export const fmtPrice = (x: number | null | undefined): string => (x == null || !Number.isFinite(x) ? '-' : x.toFixed(2));
export const fmtX = (x: number | null | undefined): string => (x == null || !Number.isFinite(x) ? '-' : x.toFixed(1));

// ── ช่วงดัชนี ──────────────────────────────────────────────────────────────
export const phaseKey = (p: Rs7Phase | null | undefined): PhaseKey => p?.today ?? 'neutral';
export const seriesPhaseKey = (s: string): PhaseKey => (s === 'A' || s === 'B' || s === 'C' ? s : 'neutral');

export interface PhaseInfo {
  letter: string;
  name: string;
  sentence: string;
  look: number[];
  doText: string;
}
export const PHASE_INFO: Record<PhaseKey, PhaseInfo> = {
  A: {
    letter: 'A', name: 'ก่อนจุดต่ำ', sentence: 'ตลาดยังลง อยู่ใกล้จุดต่ำ', look: [1, 4, 7],
    doText: 'สะสมรายชื่อ A-list จาก 1 Predictive · 4 Sore thumbs · 7 Failure reset · ถ้าซื้อ = ไม้ pilot เล็ก stop แคบ เพราะดัชนีอาจลงอีกขา',
  },
  B: {
    letter: 'B', name: PHASE_NAME.B, sentence: 'ดัชนีเด้งจาก low แล้วมี FTD ยืนยัน', look: [2, 5],
    doText: 'ซื้อตัวที่ขึ้น 2 Coincident และ 5 Fast rebound (รอย่อแรก) ด้วยไม้ pilot · ต้องมีหุ้นออกจากฐานแน่นๆ ด้วย FTD อย่างเดียวไม่ใช่สัญญาณซื้อ',
  },
  C: {
    letter: 'C', name: 'ขาขึ้นยืนยัน', sentence: 'ดัชนีกลับมาเป็นขาขึ้นแล้ว', look: [3, 6],
    doText: 'เพิ่มน้ำหนักที่ 3 Confirming และ 6 Lead and rest ถ้าไม้ pilot กำไร · อย่าไล่ตัวที่ห่าง pivot มาก',
  },
  neutral: {
    letter: '-', name: 'ไม่อยู่ช่วงไหน', sentence: 'ดัชนียังไม่เข้าเงื่อนไขช่วง A / B / C', look: [7],
    doText: 'รอดูว่าดัชนีเข้าช่วงไหน · แบบ 7 Failure reset เกิดได้ทุกช่วง เก็บไว้เป็นรายชื่อเฝ้า',
  },
};

/** ประโยคเงื่อนไขของช่วง (เลขเกณฑ์มาจาก config{}) */
export function phaseCondition(key: PhaseKey, cfg: Rs7Config): string {
  const corr = fmtCfgPct(cfgNum(cfg, 'corr_th'));
  switch (key) {
    case 'A': return `SET ลงจาก high เกินเกณฑ์ปรับฐาน ${corr} และยังห่าง low ไม่ถึง ${fmtCfgPct(cfgNum(cfg, 'near_low'))}`;
    case 'B': return `เคยปรับฐานเกิน ${corr} แล้วเด้งจาก low และมี FTD ของระบบภายในเวลาที่กำหนด · ดัชนียังห่าง high ${fmtCfgPct(cfgNum(cfg, 'b_max_near_high'))} ขึ้นไป`;
    case 'C': return `SET ยืนเหนือ SMA50 ที่กำลังขึ้น และเด้งจาก low ≥ ${fmtCfgPct(cfgNum(cfg, 'phase_c_rally'))} (หรือผ่าน low มานานแล้ว)`;
    default: return 'ยังไม่เข้าเงื่อนไขช่วง A / B / C';
  }
}

/** ข้อความใต้การ์ดช่วง: เสมอ 1 บรรทัดแรก · ช่วง B เพิ่มคำเตือน FTD */
export const PHASE_NOTE = 'ช่วงนี้เป็นของแท็บนี้ คนละอย่างกับสถานะตลาดหน้า Overview';
export const PHASE_B_NOTE = 'FTD ไม่ได้ถูกทุกครั้ง ช่วง B เกิดได้ทั้งรอบฟื้นจริงและรอบหลอก ใช้ไม้เล็ก';
export function phaseNotes(key: PhaseKey): string[] {
  return key === 'B' ? [PHASE_NOTE, PHASE_B_NOTE] : [PHASE_NOTE];
}

// ── สถานะ → กลุ่ม / ประโยค "ทำอะไรต่อ" ─────────────────────────────────────
const GROUP: Record<string, StatusGroup> = {
  BREAKOUT: 'trigger', PIVOT_RECLAIM: 'trigger', BASE_BREAKOUT: 'trigger',
  SETUP: 'setup',
  WATCH: 'watch', REST: 'watch', RUNNING: 'watch', EXTENDED: 'watch', FIRST_PULLBACK: 'watch',
  PIVOT_RESET: 'reset', BASE_RESET: 'reset',
};
export const statusGroup = (status: string): StatusGroup => GROUP[status] ?? 'watch';
export const GROUP_RANK: Record<StatusGroup, number> = { trigger: 0, setup: 1, watch: 2, reset: 3 };
export const GROUP_LABEL: Record<StatusGroup, string> = { trigger: 'trigger', setup: 'setup', watch: 'watch', reset: 'reset' };

export const PATTERN_NAME_FALLBACK: Record<number, string> = {
  1: 'Predictive', 2: 'Coincident', 3: 'Confirming', 4: 'Sore thumbs', 5: 'Fast rebound', 6: 'Lead and rest', 7: 'Failure reset',
};
export const patternName = (data: Pick<Rs7Data, 'patternNames'>, id: number): string =>
  data.patternNames[id] ?? PATTERN_NAME_FALLBACK[id] ?? `แบบ ${id}`;


/** ประโยค "ทำอะไรต่อ" ของ 1 รูปแบบ — กติกาตายตัว ไม่ใช้ AI · phase = ช่วงดัชนีวันนี้ (ช่วง A/B → ไม้ pilot) */
export function actionSentence(s: Rs7Stock, p: Rs7Pattern, phase: PhaseKey, cfg: Rs7Config): string {
  const pilot = phase === 'A' || phase === 'B' ? ' · ไม้ pilot เท่านั้น' : '';
  const vol = s.volx != null ? ` วอลุ่ม ${fmtX(s.volx)} เท่า` : '';
  switch (p.status) {
    case 'BREAKOUT':
      return `จุดซื้อวันนี้ · เบรก ${fmtPrice(s.pivot)}${vol}${pilot}`;
    case 'PIVOT_RECLAIM':
      return `จุดซื้อวันนี้ · กลับเหนือ ${fmtPrice(s.reset?.old_pivot)}${vol}${pilot}`;
    case 'BASE_BREAKOUT':
      return `จุดซื้อวันนี้ · เบรก high ฐานใหม่ ${fmtPrice(s.reset?.new_base_high)}${vol}${pilot}`;
    case 'SETUP':
      if (s.to_pivot != null && s.to_pivot >= 0) {
        return `เหนือ pivot ${fmtPrice(s.pivot)} แล้ว แต่วอลุ่มยังไม่ถึงเกณฑ์ · ตั้ง alert`;
      }
      return `ใกล้ pivot ${fmtPrice(s.pivot)} (ห่าง ${fmtPct(s.to_pivot == null ? null : Math.abs(s.to_pivot), 1, false)}) · ตั้ง alert`;
    case 'WATCH':
    case 'REST':
    case 'RUNNING': {
      const maxTight = cfgNum(cfg, 'pred_tight10');
      const wide = s.tight10 != null && maxTight != null && s.tight10 > maxTight;
      return `เฝ้า ยังไม่ใช่จุดซื้อ${wide ? ' · ฐานยังกว้าง' : ''}`;
    }
    case 'EXTENDED':
      return 'ขึ้นมาไกลแล้ว · ไม่ไล่ รอย่อแรก';
    case 'FIRST_PULLBACK':
      return 'ย่อแรก วอลุ่มแห้ง · จุดเข้าเมื่อกลับเหนือ high ฐานสั้น';
    case 'PIVOT_RESET': {
      const op = fmtPrice(s.reset?.old_pivot);
      const age = s.reset?.bo_age;
      return `เบรก ${op}${age != null ? ` เมื่อ ${age} วันก่อน` : ''}แล้วโดนตบ · ปิดเหนือ ${op} พร้อมวอลุ่ม = เข้าใหม่ (ห้ามถัว)`;
    }
    case 'BASE_RESET': {
      const nb = s.reset?.new_base_high;
      return `ฐานเดิมพัง · รอเบรก high ฐานใหม่${nb != null ? ` ${fmtPrice(nb)}` : ''}`;
    }
    default:
      return '';
  }
}

// ── จัดเรียง / กรอง / นับ ──────────────────────────────────────────────────
/** กลุ่มที่ดีที่สุดของหุ้น (trigger < setup < watch < reset) — ถ้าระบุ filterId ดูเฉพาะรูปแบบนั้น */
export function bestGroupRank(s: Rs7Stock, filterId: number | null = null): number {
  let best = 99;
  for (const p of s.patterns) {
    if (filterId != null && p.id !== filterId) continue;
    best = Math.min(best, GROUP_RANK[statusGroup(p.status)]);
  }
  return best;
}

/** trigger ก่อน → setup → watch → reset · ภายในกลุ่มเรียง RS Rating มาก→น้อย (null ท้ายสุด) · เสมอ → ticker */
export function sortStocks(stocks: Rs7Stock[], filterId: number | null = null): Rs7Stock[] {
  return stocks
    .map(s => ({ s, g: bestGroupRank(s, filterId) }))
    .sort((a, b) =>
      a.g - b.g
      || (b.s.rs_rating ?? -1) - (a.s.rs_rating ?? -1)
      || a.s.ticker.localeCompare(b.s.ticker))
    .map(x => x.s);
}

export const filterStocks = (stocks: Rs7Stock[], filterId: number | null): Rs7Stock[] =>
  filterId == null ? stocks : stocks.filter(s => s.patterns.some(p => p.id === filterId));

export interface PatternCount {
  total: number;
  groups: Record<StatusGroup, number>;
  pivot: number; // แบบ 7: pivot reset/reclaim
  base: number;  // แบบ 7: base reset/breakout
}
export function patternCounts(stocks: Rs7Stock[]): Record<number, PatternCount> {
  const out: Record<number, PatternCount> = {};
  for (let id = 1; id <= 7; id++) out[id] = { total: 0, groups: { trigger: 0, setup: 0, watch: 0, reset: 0 }, pivot: 0, base: 0 };
  for (const s of stocks) {
    for (const p of s.patterns) {
      const c = out[p.id];
      if (!c) continue;
      c.total += 1;
      c.groups[statusGroup(p.status)] += 1;
      if (p.status === 'PIVOT_RESET' || p.status === 'PIVOT_RECLAIM') c.pivot += 1;
      if (p.status === 'BASE_RESET' || p.status === 'BASE_BREAKOUT') c.base += 1;
    }
  }
  return out;
}

/** แบบนี้เกิดได้ในช่วงดัชนีวันนี้ไหม · wait = ข้อความว่ารอช่วงไหน (ใช้เมื่อ available=false) */
export function patternAvailability(
  id: number, phase: Rs7Phase | null, series: Rs7SeriesRow[], cfg: Rs7Config,
): { available: boolean; wait: string | null } {
  const key = phaseKey(phase);
  switch (id) {
    case 1: return key === 'A' ? { available: true, wait: null } : { available: false, wait: 'รอช่วง A' };
    case 2: return key === 'B' ? { available: true, wait: null } : { available: false, wait: 'รอช่วง B' };
    case 3: return key === 'C' ? { available: true, wait: null } : { available: false, wait: 'รอช่วง C' };
    case 4: {
      // ดัชนี < SMA50 และผลตอบแทน 63 วัน ≤ เกณฑ์ (คิด 63 วันจากซีรีส์ set_close)
      const th = cfgNum(cfg, 'sore_idx_ret63');
      const n = series.length;
      let weak = phase ? !phase.idx_above_sma50 : false;
      if (weak && th != null && n > 63) weak = series[n - 1].set_close / series[n - 64].set_close - 1 <= th;
      return weak ? { available: true, wait: null } : { available: false, wait: 'รอดัชนีอ่อน' };
    }
    case 5: {
      const r = cfgPair(cfg, 'fast_bsl');
      const bsl = phase?.bars_since_low;
      const ok = !!phase && phase.corr_recent && bsl != null && (r ? bsl >= r[0] && bsl <= r[1] : true);
      return ok ? { available: true, wait: null } : { available: false, wait: r ? `รอ ≤ ${r[1]} วันหลัง low` : 'รอหลัง low' };
    }
    case 6: {
      const th = cfgNum(cfg, 'rest_rally');
      const r = cfgPair(cfg, 'rest_bsl');
      const bsl = phase?.bars_since_low;
      const ok = !!phase && phase.corr_recent && phase.above_low != null && (th == null || phase.above_low >= th)
        && bsl != null && (r ? bsl >= r[0] && bsl <= r[1] : true);
      return ok ? { available: true, wait: null } : { available: false, wait: `รอเด้ง ≥ ${fmtCfgPct(th)}` };
    }
    default: return { available: true, wait: null };
  }
}

// ── กราฟ ───────────────────────────────────────────────────────────────────
export type ChartRange = '3m' | '6m' | '1y';
export const CHART_RANGES: { key: ChartRange; label: string; bars: number }[] = [
  { key: '3m', label: '3 เดือน', bars: 63 },
  { key: '6m', label: '6 เดือน', bars: 126 },
  { key: '1y', label: '1 ปี', bars: 252 },
];
export const DEFAULT_CHART_RANGE: ChartRange = '6m';
export const chartBars = (r: ChartRange): number => CHART_RANGES.find(x => x.key === r)?.bars ?? 126;
export const SERIES_COLORS = { n1: '#338ced', n2: '#e76624', n3: '#00a888' } as const;
/** ชั้นที่ 3 ของกราฟ "มาจากกี่กลุ่ม" (ข้อมูลประกอบ ไม่ใช่สัญญาณ): แท่ง ≥ SECTOR_CLUSTER_MIN กลุ่ม = สีส้ม อื่น ๆ = เทา */
export const SECTOR_CLUSTER_MIN = 3;
export const SECTOR_BAR = { hot: '#e76624', base: '#6b7280' } as const;
/** ซีรีส์มีฟิลด์ n_sectors_123 อย่างน้อย 1 แถวไหม (ไม่มี = ไม่แสดงชั้นที่ 3) */
export const hasSectorSeries = (series: Rs7SeriesRow[]): boolean => series.some(r => r.n_sectors_123 != null);

/** วันที่เท่าไรของช่วงปัจจุบัน = จำนวนวันทำการ SET ตั้งแต่ since ถึง date (รวมทั้งสองวัน) · ข้อมูลไม่พอ → null */
export function phaseDayNumber(since: string | null, date: string | null): number | null {
  const ok = (x: string | null): x is string => !!x && /^\d{4}-\d{2}-\d{2}$/.test(x);
  if (!ok(since) || !ok(date) || since > date) return null;
  let n = 0;
  const d = new Date(since + 'T00:00:00Z');
  const end = new Date(date + 'T00:00:00Z');
  for (let i = 0; d <= end && i < 800; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    if (isSetTradingDay(d.toISOString().slice(0, 10))) n++;
  }
  return n;
}
export const PHASE_BAND: Record<'A' | 'B', string> = { A: 'rgba(239,68,68,0.16)', B: 'rgba(245,158,11,0.16)' };

// ── ประโยค "ทำไม" ของการ์ดช่วง + ตำแหน่งในรอบ + สีรูปแบบ (template เดียว · สร้างจากกติกาจริงของ scan_rs7.index_features) ────────
// กติกาในสแกน: A = ดัชนีลงจาก high 252 วัน ≥ corr_th และห่าง low 126 วันไม่เกิน near_low ·
//   B = เคยปรับฐานใน corr_recent_win วัน · low ผ่านมา phase_b_bsl วัน · มี FTD ภายใน phase_b_ftd_within วัน (หลัง low) · ยังห่าง high > b_max_near_high ·
//   C = เคยปรับฐาน · ดัชนีเหนือ SMA50 ที่กำลังขึ้น · (เด้งจาก low ≥ phase_c_rally หรือ low ผ่านมา > phase_c_bsl_gt วัน) · ลำดับ A > B > C
// ค่าที่ไม่มีในไฟล์ → ข้ามประโยคส่วนนั้น (ไม่ใส่ตัวเลขมั่ว) · ไม่มีส่วนไหนเลย → null (ซ่อนบรรทัด)
const pct1 = (x: number): string => `${+(Math.abs(x) * 100).toFixed(1)}%`;

export function phaseWhy(p: Rs7Phase, cfg: Rs7Config): string | null {
  const corr = cfgNum(cfg, 'corr_th'), near = cfgNum(cfg, 'near_low'), bo = cfgPair(cfg, 'phase_b_bsl');
  const ftdWin = cfgNum(cfg, 'phase_b_ftd_within'), bHigh = cfgNum(cfg, 'b_max_near_high');
  const cRally = cfgNum(cfg, 'phase_c_rally'), cBsl = cfgNum(cfg, 'phase_c_bsl_gt'), corrWin = cfgNum(cfg, 'corr_recent_win');
  const dd = p.idx_dd, up = p.above_low, bsl = p.bars_since_low, ftd = p.last_ftd;
  const need = (label: string, v: number | null) => (v == null ? '' : ` (${label} ${pct1(v)})`);
  const join = (xs: (string | null)[]): string | null => {
    const o = xs.filter((x): x is string => !!x);
    return o.length ? o.join(' · ') : null;
  };
  switch (p.today) {
    case 'A':
      return join([
        dd != null ? `ดัชนีห่าง high ${pct1(dd)}${need('ช่วง A ต้อง ≥', corr)}` : null,
        up != null ? `และเหนือจุดต่ำแค่ ${pct1(up)}${need('ต้องไม่เกิน', near)} → ยังปรับฐานอยู่ใกล้จุดต่ำ` : null,
      ]);
    case 'B':
      return join([
        bsl != null ? `ดัชนีทำ low มา ${bsl} วัน${bo ? ` (ช่วง B = ${bo[0]}–${bo[1]} วัน)` : ''}` : null,
        ftd ? `มี FTD เมื่อ ${ftd.bars_ago} วันก่อน${ftdWin != null ? ` (ต้องไม่เกิน ${ftdWin} วัน)` : ''}` : null,
        dd != null ? `ยังห่าง high ${pct1(dd)}${bHigh != null ? ` (ต้องมากกว่า ${pct1(bHigh)})` : ''}` : null,
      ]);
    case 'C': {
      const rally = up != null && cRally != null && up >= cRally;
      return join([
        p.idx_above_sma50 ? 'ดัชนียืนเหนือ SMA50 ที่กำลังขึ้น' : null,
        rally ? `เด้งจาก low ${pct1(up as number)} (ช่วง C ต้อง ≥ ${pct1(cRally as number)})`
          : bsl != null && cBsl != null && bsl > cBsl ? `low ผ่านมา ${bsl} วันแล้ว (ต้องมากกว่า ${cBsl} วัน)` : null,
      ]);
    }
    default: {
      if (!p.corr_recent) {
        return `ดัชนีไม่ได้ปรับฐานเกิน ${corr != null ? pct1(corr) : 'เกณฑ์'}${corrWin != null ? ` ใน ${corrWin} วันที่ผ่านมา` : ''} → ไม่เข้าช่วง A / B / C`;
      }
      const notA = dd != null && corr != null && Math.abs(dd) < corr
        ? `ห่าง high แค่ ${pct1(dd)} (A ต้อง ≥ ${pct1(corr)})`
        : up != null && near != null && up > near ? `เหนือจุดต่ำ ${pct1(up)} แล้ว (A ต้องไม่เกิน ${pct1(near)})` : null;
      let notB: string | null = null;
      if (bo && bsl != null && (bsl < bo[0] || bsl > bo[1])) notB = `low ผ่านมา ${bsl} วัน (B ต้อง ${bo[0]}–${bo[1]} วัน)`;
      else if (ftdWin != null && (!ftd || ftd.bars_ago > ftdWin || (bsl != null && ftd.bars_ago >= bsl))) {
        notB = `ยังไม่มี FTD ภายใน ${ftdWin} วันหลัง low${ftd ? ` (FTD ล่าสุด ${ftd.bars_ago} วันก่อน)` : ''}`;
      } else if (dd != null && bHigh != null && Math.abs(dd) <= bHigh) notB = `ดัชนีกลับใกล้ high แล้ว (ห่างแค่ ${pct1(dd)})`;
      const notC = !p.idx_above_sma50
        ? 'ดัชนียังต่ำกว่า SMA50'
        : up != null && cRally != null && up < cRally && bsl != null && cBsl != null && bsl <= cBsl
          ? `เด้งจาก low แค่ ${pct1(up)} (C ต้อง ≥ ${pct1(cRally)}) และ low ผ่านมาแค่ ${bsl} วัน`
          : 'SMA50 ของดัชนียังไม่ชี้ขึ้น';
      return join([notA && `ไม่ใช่ A: ${notA}`, notB && `ไม่ใช่ B: ${notB}`, `ไม่ใช่ C: ${notC}`]);
    }
  }
}

// ── ป้ายเสริม "รอ FTD" (ป้ายอย่างเดียว · ช่วงยังเป็น neutral) ─────────────────────────────────────
/** ป้ายของวันนี้ — ติดเฉพาะวันที่ today = neutral และรหัสป้ายรู้จัก · อื่น ๆ → null (แสดงแบบเดิม) */
export function phaseNote(p: Rs7Phase | null | undefined): (PhaseNoteInfo & { code: string }) | null {
  if (!p || p.today !== 'neutral') return null;
  const info = phaseNoteInfo(p.note);
  return info ? { ...info, code: p.note as string } : null;
}
/** ป้ายของแถวซีรีส์ (เฉพาะวันที่ phase = '-') */
export function seriesNote(r: Pick<Rs7SeriesRow, 'phase' | 'phase_note'>): PhaseNoteInfo | null {
  return r.phase === '-' ? phaseNoteInfo(r.phase_note) : null;
}

/** ประโยค "ทำไม" ของป้ายรอ FTD จากตัวเลขจริง เช่น "เด้งจากจุดต่ำแล้ว 4.4% เกินเกณฑ์ช่วง A (4%) แต่ยังไม่มี FTD" · ค่าที่ไม่มี → ข้ามส่วนนั้น */
export function phaseNoteWhy(p: Rs7Phase, cfg: Rs7Config): string | null {
  if (p.note !== 'WAIT_FTD') return null;
  const near = cfgNum(cfg, 'near_low'), ftdWin = cfgNum(cfg, 'phase_b_ftd_within');
  const up = p.above_low, dd = p.idx_dd, bsl = p.bars_since_low, ftd = p.last_ftd;
  const first = up != null
    ? `เด้งจากจุดต่ำแล้ว ${pct1(up)}${near != null ? ` เกินเกณฑ์ช่วง A (${pct1(near)})` : ''} แต่ยังไม่มี FTD`
    : 'ยังไม่มี FTD หลังจุดต่ำ';
  // FTD ล่าสุดเกิดก่อนจุดต่ำ (ไม่นับ) หรือหลังจุดต่ำแต่นานเกินกรอบของช่วง B
  const ftdNote = !ftd ? null
    : bsl != null && ftd.bars_ago >= bsl ? `FTD ล่าสุด ${ftd.bars_ago} วันก่อน เกิดก่อนจุดต่ำรอบนี้`
      : ftdWin != null && ftd.bars_ago > ftdWin ? `FTD ล่าสุด ${ftd.bars_ago} วันก่อน เกิน ${ftdWin} วันที่ช่วง B กำหนด` : null;
  const parts = [
    first + (bsl != null ? ` (ทำ low มา ${bsl} วัน)` : ''),
    ftdNote,
    dd != null ? `ดัชนียังห่าง high ${pct1(dd)}` : null,
  ];
  return parts.filter(Boolean).join(' · ');
}

/** ตำแหน่งในรอบ: ช่วงเดียว = "ตอนนี้อยู่ช่วง X" · ไม่อยู่ช่วงไหน = ระหว่างขั้น (ตามว่าเคยปรับฐานและดัชนีเหนือ SMA50 ไหม) */
export function phaseHere(p: Rs7Phase): { text: string; between: 'AB' | 'BC' | null } {
  if (p.today !== 'neutral') return { text: `ตอนนี้อยู่ช่วง ${p.today}`, between: null };
  if (!p.corr_recent) return { text: 'ตอนนี้ไม่ได้อยู่ในรอบปรับฐาน', between: null };
  const note = phaseNote(p);
  if (note) return { text: `ตอนนี้อยู่ระหว่าง A กับ B · ${note.name}`, between: 'AB' };
  return p.idx_above_sma50 ? { text: 'ตอนนี้อยู่ระหว่าง B กับ C', between: 'BC' } : { text: 'ตอนนี้อยู่ระหว่าง A กับ B', between: 'AB' };
}

/** รูปแบบ → ช่วงที่ใช้ (สีชิป): 1·4·7 = A · 2·5 = B · 3·6 = C */
export const PATTERN_PHASE: Record<number, 'A' | 'B' | 'C'> = { 1: 'A', 4: 'A', 7: 'A', 2: 'B', 5: 'B', 3: 'C', 6: 'C' };
export const patternPhase = (id: number): 'A' | 'B' | 'C' | null => PATTERN_PHASE[id] ?? null;
