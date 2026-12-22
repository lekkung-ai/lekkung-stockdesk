// /scanner (Quant Scanner) — รวมผลของ 6 กลยุทธ์มาแสดงในที่เดียว · ฟังก์ชันล้วน ไม่มี I/O
// หลัก: ใช้กติกาที่หน้ากลยุทธ์นั้นมีอยู่แล้วเท่านั้น (import จาก lib ของกลยุทธ์) · ไม่มีข้อมูล = null ("—")
// ห้ามคิดเกณฑ์ / จุดคัทใหม่ที่นี่ · สภาวะตลาดไม่ตัดหุ้นออก · Stage อย่างเดียวไม่นับเป็นกลยุทธ์
// ตัวโหลดไฟล์ (server) อยู่ที่ lib/scanPagesData.ts

import { tierOf, toNum, type SepaTierFields } from './sepaTier';
import { isBuyStatus, patternName, statusTh } from './rcNames';
import { statusGroup, GROUP_RANK } from './rs7';
import { inBreakoutDefaultView, isBreakoutBroke } from './breakoutRules';

export type ChipColor = 'green' | 'yellow' | 'gray' | 'blue';
export type StrategyKey = 'sepa' | 'kell' | 'rs7' | 'breakout' | 'lekkung' | 'ppbp';
export type QsTab = 'today' | 'near' | 'watch';

export const STRATEGY_ORDER: StrategyKey[] = ['sepa', 'kell', 'rs7', 'breakout', 'lekkung', 'ppbp'];
export const STRATEGY_LABEL: Record<StrategyKey, string> = {
  sepa: 'SEPA', kell: 'Kell', rs7: 'RS-7', breakout: 'Breakout', lekkung: 'Lekkung Growth', ppbp: 'PPBP',
};
export const STRATEGY_HREF: Record<StrategyKey, string> = {
  sepa: '/sepa', kell: '/kell', rs7: '/rs-leaders', breakout: '/breakout', lekkung: '/lekkung', ppbp: '/report-card/ppbp',
};
/** กลยุทธ์ที่ทำให้หุ้นขึ้นลิสต์ได้ด้วยตัวเอง (PPBP ต้องมีตัวอื่นร่วม) */
const CORE: ReadonlySet<StrategyKey> = new Set(['sepa', 'kell', 'rs7', 'breakout', 'lekkung']);

/** ราคาขั้นต่ำของหุ้นที่ขึ้นลิสต์ (บาท) */
export const QS_MIN_PRICE = 2;
/** Stage ที่กรองเป็นค่าเริ่มต้น (ผู้ใช้ปิดได้) */
export const QS_DEFAULT_STAGES = ['S.Bull', 'Bull', 'Accumulation'] as const;

export interface QsChip {
  key: StrategyKey;
  color: ChipColor;
  /** สถานะตามหน้ากลยุทธ์ (ภาษาไทย) */
  status: string;
  /** จุดเข้าจากไฟล์สแกนของกลยุทธ์นั้น · ไม่มี = null */
  entry: number | null;
  /** ชื่อฟิลด์ของจุดเข้า */
  entryField: string | null;
  /** ระยะราคาถึงจุดเข้า (%) จากฟิลด์ของกลยุทธ์นั้น · + = ยังต่ำกว่าจุดเข้า · − = เลยจุดเข้าแล้ว · ไม่มี = null */
  toEntryPct: number | null;
  /** RS-7: รหัสสถานะของทุกแบบที่ติด (ใช้สร้างข้อความ "ทำอะไรต่อ") */
  codes?: string[];
  /** จุดคัทจากไฟล์สแกน (SEPA = VCP_Stop · pipeline คิด pivot × 0.93 ปัดตาม tick) · ไม่มี = null / ไม่มี key */
  stop?: number | null;
  /** ข้อความระยะแทน "ห่าง ±x%" เมื่อระยะของไฟล์ไม่มีทิศ (Kell: "ห่าง EMA ใกล้สุด x%" จาก Dist_EMA10_%) */
  distNote?: string;
}

export interface QsRow {
  ticker: string;
  price: number | null;
  stage: string | null;
  rs: number | null;
  adtv: number | null;
  subsector: string | null;
  chips: QsChip[];
  tab: QsTab;
  /** |ระยะถึงจุดเข้า| ที่ใกล้ที่สุดในทุกกลยุทธ์ · ไม่มีจุดเข้าเลย = null */
  nearestPct: number | null;
}

// ── อินพุต (ตัวโหลดอ่าน JSON ทีละฟิลด์แล้วส่งเข้ามา) ─────────────────────────────
export interface QsBase { ticker: string; price: number | null; stage: string | null; rs: number | null; isFund: boolean }
export interface QsSepaIn extends SepaTierFields { Ticker: string; VCP_Pivot?: unknown; VCP_Stop?: unknown }
/** Signal / EMA10 / Dist_EMA10_% = ฟิลด์ของ oliver_kell.json (ไม่มี = ไม่มีค่า) */
export interface QsKellIn { Ticker: string; Signal?: unknown; EMA10?: unknown; Dist_EMA10_Pct?: unknown }
export interface QsRs7In { ticker: string; patterns: { id: number; status: string }[]; pivot: number | null; to_pivot: number | null }
export interface QsBreakoutIn { Ticker: string; boxHigh: number | null; toBreak: number | null; boxWidth: number | null }
export interface QsInputs {
  base: QsBase[];
  adtv: Record<string, number>;
  subsector: Record<string, string>;
  sepa: QsSepaIn[];
  kell: QsKellIn[];
  rs7: QsRs7In[];
  breakout: QsBreakoutIn[];
  lekkung: string[];
  ppbp: string[];
}

const fin = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// ── ป้ายต่อกลยุทธ์ ─────────────────────────────────────────────────────────

/** SEPA: อยู่ใน sepa.json = ผ่าน · ชั้น 🎯 พร้อมยิงของหน้า SEPA (lib/sepaTier) = เหลือง · อื่น = เทา
 *  สถานะ: 🎯 พร้อมยิง · ไม่มี pivot = "ยังไม่มีฐาน" · อื่น = "รอฐาน" · คัท = VCP_Stop จากไฟล์ (เว็บไม่คิดเอง) */
export function sepaChip(r: QsSepaIn): QsChip {
  const ready = tierOf(r) === 'ready';
  const p = toNum(r.VCP_Pivot);
  const pivot = p != null && p > 0 ? p : null;
  const s = toNum(r.VCP_Stop);
  return {
    key: 'sepa', color: ready ? 'yellow' : 'gray',
    status: ready ? '🎯 พร้อมยิง' : pivot == null ? SEPA_NO_BASE : 'รอฐาน',
    entry: pivot, entryField: 'VCP_Pivot', toEntryPct: toNum(r.VCP_ToPivot),
    stop: s != null && s > 0 ? s : null,
  };
}

export const SEPA_NO_BASE = 'ยังไม่มีฐาน';
const fmtPx = (v: number) => (v >= 100 && Number.isInteger(v) ? v.toFixed(0) : v.toFixed(2));

export const KELL_EMAC = 'EMAC Buy';
export const KELL_TREND = 'Trend Riding';
export const KELL_NEXT = 'ผ่าน · ยังไม่มีจุดเข้าที่ทดสอบแล้ว';

/** Kell: ผ่าน = มีแถวใน oliver_kell.json (7/7 · รายชื่อเดียวกับหน้า /kell · ทุกแถวแนบ EMA10/EMA20 ≤ 3.5% อยู่แล้ว)
 *  สี = เทาทุกกรณี: ผลย้อนหลังแยกตาม Signal (scratch/kell-signal_2026-12-10) ไม่มีความได้เปรียบชัด
 *  (EMAC Buy D+10 ชนะ 30% แย่กว่า Trend Riding) → ยังไม่มีจุดเข้าที่ทดสอบแล้ว · Signal / 🔥 ไม่ใช้ตัดสินสี
 *  ชื่อ Signal แสดงเป็นข้อมูลในช่องสถานะ (ไม่มีสี)
 *  รอ refactor Report Card: ทดสอบจุดเข้า Kell (EMAC Buy / Trend Riding) แยกตามสภาวะตลาด
 *  จุดเข้า = ราคา EMA10 จากไฟล์ · ระยะ = Dist_EMA10_% ของไฟล์ = ระยะถึง EMA10 หรือ EMA20 ที่ใกล้กว่า (ไม่มีทิศ)
 *  → แสดง "ห่าง EMA ใกล้สุด x%" · toEntryPct = −x ใช้เรียงเท่านั้น (ราคาอยู่เหนือเส้น) */
export function kellChip(k: QsKellIn = { Ticker: '' }): QsChip {
  const color: ChipColor = 'gray';
  const signal = k.Signal === KELL_EMAC || k.Signal === KELL_TREND ? k.Signal : null;
  const e = toNum(k.EMA10);
  const entry = e != null && e > 0 ? e : null;
  const d = toNum(k.Dist_EMA10_Pct);
  const dist = d == null ? null : Math.abs(d);
  return {
    key: 'kell', color,
    status: signal ?? (entry == null ? 'ผ่าน · ยังไม่มีจุดเข้า' : 'ผ่าน 7/7'),
    entry, entryField: entry == null ? null : 'EMA10', toEntryPct: entry == null || dist == null ? null : -dist,
    ...(dist != null ? { distNote: `ห่าง EMA ใกล้สุด ${dist.toFixed(2)}%` } : {}),
  };
}

/** RS-7: ⭐ (isBuyStatus) = เขียว · ฐานพร้อม (SETUP) = เหลือง · อื่น = เทา · ชื่อไทยจาก lib/rcNames */
export function rs7Chip(s: QsRs7In): QsChip | null {
  if (!s.patterns.length) return null;
  const pats = [...s.patterns].sort((a, b) => GROUP_RANK[statusGroup(a.status)] - GROUP_RANK[statusGroup(b.status)] || a.id - b.id);
  const color: ChipColor = pats.some(p => isBuyStatus(p.status)) ? 'green' : pats.some(p => p.status === 'SETUP') ? 'yellow' : 'gray';
  const status = pats.map(p => `${isBuyStatus(p.status) ? '⭐ ' : ''}${statusTh(p.status)} (แบบ ${p.id} ${patternName(p.id)})`).join(' · ');
  // to_pivot = (ราคา − pivot) / pivot → กลับเครื่องหมายให้ + = ยังต่ำกว่าจุดเข้า เหมือนกลยุทธ์อื่น
  const tp = fin(s.to_pivot);
  return { key: 'rs7', color, status, entry: fin(s.pivot), entryField: 'pivot', toEntryPct: tp == null ? null : -tp * 100, codes: pats.map(p => p.status) };
}

/** Breakout: ผ่านตัวกรองเริ่มต้นของหน้า /breakout เท่านั้น · BROKE = เขียว · อื่น = เทา */
export function breakoutChip(b: QsBreakoutIn): QsChip | null {
  if (!inBreakoutDefaultView(b.toBreak, b.boxWidth)) return null;
  const broke = isBreakoutBroke(b.toBreak);
  return {
    key: 'breakout', color: broke ? 'green' : 'gray', status: broke ? 'BROKE' : 'ยังไม่เบรกกรอบ',
    entry: fin(b.boxHigh), entryField: 'Box_High(Break)', toEntryPct: fin(b.toBreak),
  };
}

const LEKKUNG_CHIP: QsChip = { key: 'lekkung', color: 'blue', status: 'คุณภาพ ✓', entry: null, entryField: null, toEntryPct: null };
/** PPBP: อยู่ใน ppbp.json = สัญญาณวันนี้ · ผ่าน Lekkung Growth ด้วย = เขียว · ไม่ผ่าน = เหลือง
 *  (ไม่มีสัญญาณวันนี้ = ไม่มีแถวใน ppbp.json = ไม่มีป้าย) */
export const PPBP_PASS = 'สัญญาณวันนี้ · คุณภาพผ่าน';
export const PPBP_NOT_PASS = 'สัญญาณวันนี้ · ยังไม่ผ่านคุณภาพ';
export function ppbpChip(passLekkung: boolean): QsChip {
  return { key: 'ppbp', color: passLekkung ? 'green' : 'yellow', status: passLekkung ? PPBP_PASS : PPBP_NOT_PASS, entry: null, entryField: null, toEntryPct: null };
}

export function tabOf(chips: QsChip[]): QsTab {
  if (chips.some(c => c.color === 'green')) return 'today';
  if (chips.some(c => c.color === 'yellow')) return 'near';
  return 'watch';
}

/** ระยะ |%| ถึงจุดเข้าใกล้สุดที่ใช้เรียงแถว: มีชิปเขียว / เหลือง ≥ 1 → คิดเฉพาะชิปเขียว / เหลือง (ตรงกับคอลัมน์ "ใกล้จุดเข้าที่สุด" · ไม่มีระยะ = null)
 *  ไม่มีเขียว / เหลืองเลย (แท็บเฝ้าดู · ชิปเทา / น้ำเงิน) → ใช้ระยะของชิปเทาได้ */
export function nearestEntryPct(chips: QsChip[]): number | null {
  let best: number | null = null;
  const strong = chips.filter(c => c.color === 'green' || c.color === 'yellow');
  for (const c of strong.length ? strong : chips) {
    if (c.toEntryPct == null) continue;
    const d = Math.abs(c.toEntryPct);
    if (best == null || d < best) best = d;
  }
  return best;
}

/** กลยุทธ์ที่ไม่ใช่เทา / น้ำเงิน และใกล้จุดเข้าที่สุด (|ระยะ| เล็กสุด) · ไม่มี = null
 *  ตรงกับค่าที่ใช้เรียง (nearestEntryPct) เฉพาะหุ้นที่มีชิปเขียว / เหลือง · หุ้นที่มีแต่ชิปเทาเรียงด้วยระยะของชิปเทา แต่คอลัมน์ไม่แสดงระยะนั้น */
export function nearestStrategy(chips: QsChip[]): { key: StrategyKey; pct: number; distNote?: string } | null {
  let best: { key: StrategyKey; pct: number; distNote?: string } | null = null;
  for (const c of chips) {
    if ((c.color !== 'green' && c.color !== 'yellow') || c.toEntryPct == null) continue;
    if (best == null || Math.abs(c.toEntryPct) < Math.abs(best.pct)) best = { key: c.key, pct: c.toEntryPct, distNote: c.distNote };
  }
  return best;
}

export const NO_ENTRY = 'ไม่มีจุดเข้า';
/** กลยุทธ์ที่มีจุดเข้าจากไฟล์สแกน (Kell ยังไม่มีจุดเข้าที่ทดสอบแล้ว · Lekkung Growth = คุณภาพ) */
const ENTRY_STRATEGIES: ReadonlySet<StrategyKey> = new Set(['sepa', 'rs7', 'breakout']);

/** ข้อความคอลัมน์ "ใกล้จุดเข้าที่สุด": ชื่อกลยุทธ์ + ระยะ % ของชิปเขียว / เหลืองที่ใกล้สุด
 *  มีป้ายเขียว / เหลืองแต่ไม่มีระยะจากไฟล์ → "<ชื่อกลยุทธ์> · <status ของชิป>" (ตัวแรกตาม STRATEGY_ORDER)
 *  ไม่มีเขียว / เหลือง → ชิปเทาของ SEPA / RS-7 / Breakout ที่ |ระยะ| น้อยสุด (ไม่มีระยะ = ตัวแรกตาม STRATEGY_ORDER) แสดงสถานะตามจริง
 *  Breakout ที่ยังต่ำกว่ากรอบต่อท้ายระยะ · มีแต่ Kell / Lekkung Growth → "ไม่มีจุดเข้า" */
export function nearestText(chips: QsChip[]): string {
  const n = nearestStrategy(chips);
  if (n) return n.distNote ? `${STRATEGY_LABEL[n.key]} ${n.distNote}` : `${STRATEGY_LABEL[n.key]} ${n.pct > 0 ? '+' : ''}${n.pct.toFixed(2)}%`;
  const inOrder = STRATEGY_ORDER.flatMap(k => chips.filter(c => c.key === k));
  const strong = inOrder.find(c => c.color === 'green' || c.color === 'yellow');
  if (strong) return `${STRATEGY_LABEL[strong.key]} · ${strong.status}`;
  const dist = (c: QsChip) => (c.toEntryPct == null ? Infinity : Math.abs(c.toEntryPct));
  const c = inOrder.filter(x => x.color === 'gray' && ENTRY_STRATEGIES.has(x.key)).sort((a, b) => dist(a) - dist(b))[0];
  if (!c) return NO_ENTRY;
  const below = c.key === 'breakout' && c.toEntryPct != null && c.toEntryPct > 0 ? ` +${c.toEntryPct.toFixed(2)}%` : '';
  return `${STRATEGY_LABEL[c.key]} · ${c.status}${below}`;
}

/** ระยะถึงจุดเข้าใกล้สุด → จำนวนกลยุทธ์ที่ผ่าน → RS (ค่าว่างไว้ท้าย) → ชื่อหุ้น (ลำดับคงที่เมื่อเท่ากันทุกอย่าง) */
export function compareRows(a: QsRow, b: QsRow): number {
  if (a.nearestPct !== b.nearestPct) {
    if (a.nearestPct == null) return 1;
    if (b.nearestPct == null) return -1;
    return a.nearestPct - b.nearestPct;
  }
  if (a.chips.length !== b.chips.length) return b.chips.length - a.chips.length;
  const rs = (b.rs ?? -1) - (a.rs ?? -1);
  return rs || a.ticker.localeCompare(b.ticker);
}

/** ป้ายของทุกหุ้น: เฉพาะหุ้นที่ผ่าน ≥ 1 กลยุทธ์หลัก · PPBP ต่อท้ายเมื่อผ่านตัวอื่นด้วย · เรียงตาม STRATEGY_ORDER */
export function chipMap(inp: QsInputs): Map<string, QsChip[]> {
  const chips = new Map<string, QsChip[]>();
  const add = (t: string, c: QsChip | null) => {
    if (!c) return;
    const list = chips.get(t) ?? [];
    if (!list.some(x => x.key === c.key)) list.push(c);
    chips.set(t, list);
  };
  for (const s of inp.sepa) add(s.Ticker, sepaChip(s));
  for (const k of inp.kell) add(k.Ticker, kellChip(k));
  for (const s of inp.rs7) add(s.ticker, rs7Chip(s));
  for (const b of inp.breakout) add(b.Ticker, breakoutChip(b));
  for (const t of inp.lekkung) add(t, LEKKUNG_CHIP);
  const ppbp = new Set(inp.ppbp);
  const lekkung = new Set(inp.lekkung);
  const out = new Map<string, QsChip[]>();
  for (const [t, list] of chips) {
    const core = list.filter(c => CORE.has(c.key));
    if (!core.length) continue;
    if (ppbp.has(t)) core.push(ppbpChip(lekkung.has(t)));
    core.sort((x, y) => STRATEGY_ORDER.indexOf(x.key) - STRATEGY_ORDER.indexOf(y.key));
    out.set(t, core);
  }
  return out;
}

/** ไฟสภาวะตลาดผ่าน 0/3 → ป้ายเขียวทุกอันต่อท้าย " · ไม้ทดลอง" (ไม่ซ่อนหุ้น ไม่ลบสัญญาณ) · ไม่มีข้อมูล overview = ไม่ต่อท้าย */
export const EXPERIMENT_SUFFIX = ' · ไม้ทดลอง';
/** ข้อความบนตัวชิป: ชื่อกลยุทธ์ · ชิปเขียวที่ติด "ไม้ทดลอง" ต่อท้ายด้วยคำเดียวกัน (ชิปสีอื่นไม่เปลี่ยน) */
export function chipLabel(c: Pick<QsChip, 'key' | 'color' | 'status'>): string {
  return c.color === 'green' && c.status.endsWith(EXPERIMENT_SUFFIX) ? STRATEGY_LABEL[c.key] + EXPERIMENT_SUFFIX : STRATEGY_LABEL[c.key];
}
export function applyExperimental<T extends Pick<QsChip, 'color' | 'status'>>(chips: T[], nPass: number | null | undefined): T[] {
  if (nPass !== 0) return chips;
  return chips.map(c => (c.color === 'green' ? { ...c, status: c.status + EXPERIMENT_SUFFIX } : c));
}

/** ป้ายของหุ้นตัวเดียว (หน้า /stock) — กฎชุดเดียวกับ /scanner · ไม่ติดกลยุทธ์ไหน = [] · ไม่กรองราคา / กองทุน (เป็นเกณฑ์ขึ้นลิสต์ของ /scanner) */
export function strategyChips(inp: QsInputs, ticker: string): QsChip[] {
  return chipMap(inp).get(ticker) ?? [];
}

/** หุ้นสามัญ ราคา ≥ 2 ที่ผ่าน ≥ 1 กลยุทธ์ (PPBP นับเมื่อผ่านตัวอื่นด้วย) — ยังไม่กรอง ADTV / Stage (ผู้ใช้ปรับในหน้า) */
export function buildRows(inp: QsInputs): QsRow[] {
  const chips = chipMap(inp);
  const rows: QsRow[] = [];
  for (const b of inp.base) {
    if (b.isFund || b.price == null || b.price < QS_MIN_PRICE) continue;
    const list = chips.get(b.ticker);
    if (!list) continue;
    rows.push({
      ticker: b.ticker, price: b.price, stage: b.stage, rs: b.rs,
      adtv: fin(inp.adtv[b.ticker]), subsector: inp.subsector[b.ticker] ?? null,
      chips: list, tab: tabOf(list), nearestPct: nearestEntryPct(list),
    });
  }
  return rows.sort(compareRows);
}

/** ข้อความสั้น "ทำอะไรต่อ" — สร้างจากสถานะของป้ายเท่านั้น (ไม่มีคำแนะนำใหม่) */
export function nextStepText(c: QsChip): string {
  const passed = c.toEntryPct != null && c.toEntryPct < 0;
  switch (c.key) {
    case 'sepa':
      // ไม่มี pivot → ยังไม่มีฐาน · ราคาปิดสแกนต่ำกว่า pivot (VCP_ToPivot > 0) → รอทะลุ · ถึง / เลย pivot → สถานะเดิมของหน้า SEPA
      if (c.entry == null) return SEPA_NO_BASE;
      if (c.toEntryPct != null && c.toEntryPct > 0) return `รอทะลุ pivot ${fmtPx(c.entry)}`;
      if (c.color === 'yellow') return 'ใกล้ pivot';
      return passed ? 'เลยจุดเข้า · อย่าไล่' : 'รอฐาน';
    case 'kell':
      return KELL_NEXT;
    case 'rs7': {
      if (c.color === 'green') return 'จุดซื้อวันนี้';
      if (c.color === 'yellow') return 'ใกล้ pivot';
      if (c.codes?.some(x => x === 'RUNNING' || x === 'EXTENDED')) {
        // ยังต่ำกว่า pivot (toEntryPct > 0) = ไม่ได้ "เลย" จุดเข้า แต่ราคาวิ่งจากฐานไปแล้ว
        return c.toEntryPct != null && c.toEntryPct > 0 ? 'วิ่งไปแล้ว · อย่าไล่' : 'เลยจุดเข้า · อย่าไล่';
      }
      return 'รอสัญญาณ';
    }
    case 'breakout':
      return c.color === 'green' ? 'เบรกกรอบวันนี้' : 'รอเบรกกรอบ';
    case 'ppbp':
      return c.color === 'green' ? PPBP_PASS : PPBP_NOT_PASS;
    case 'lekkung':
      return 'คุณภาพ · ไม่มีจุดเข้า';
  }
}

export interface QsFilter {
  minAdtv: number;
  /** ว่าง = ทุก Stage */
  stages: ReadonlySet<string>;
  /** ว่าง = ทุกกลยุทธ์ · มีค่า = ผ่านอย่างน้อย 1 ตัวที่เลือก */
  strategies: ReadonlySet<StrategyKey>;
  /** ต้องผ่าน "ทุก" กลยุทธ์ที่ระบุ (AND · มาจาก ?need=) · ว่าง/ไม่ใส่ = ไม่กรอง */
  need?: ReadonlySet<StrategyKey>;
  /** null = ทุก subsector */
  subsector: string | null;
}

export function filterRows<T extends Pick<QsRow, 'adtv' | 'stage' | 'chips' | 'subsector'>>(rows: T[], f: QsFilter): T[] {
  return rows.filter(r =>
    (r.adtv ?? 0) >= f.minAdtv
    && (f.stages.size === 0 || (r.stage != null && f.stages.has(r.stage)))
    && (f.strategies.size === 0 || r.chips.some(c => f.strategies.has(c.key)))
    && (!f.need || [...f.need].every(k => r.chips.some(c => c.key === k)))
    && (f.subsector == null || r.subsector === f.subsector));
}

export function tabCounts(rows: QsRow[]): Record<QsTab | 'all', number> {
  const c = { today: 0, near: 0, watch: 0, all: rows.length };
  for (const r of rows) c[r.tab]++;
  return c;
}

/** บรรทัดเล็กใต้ช่องคัท: SEPA = ที่มาของคัท / เหตุที่ยังไม่มี · กลยุทธ์อื่น = REFACTOR_NOTE */
export function cutNote(c: QsChip): string {
  if (c.key !== 'sepa') return REFACTOR_NOTE[c.key];
  if (c.stop != null) return 'pivot × 0.93 (ปัดตาม tick)';
  return c.entry == null ? 'ไม่มี pivot · ยังไม่มีคัท' : 'คัทจาก pivot · รอสแกนรอบถัดไป';
}

/** ข้อความสรุปว่าจุดคัทมีที่ไหนบ้าง (หน้า /stock ใต้แผนตามกลยุทธ์) — เก็บที่เดียว · ต้องตรงกับ cutNote / REFACTOR_NOTE ข้างล่าง */
export const CUT_AVAILABILITY_NOTE = 'จุดคัทมีเฉพาะ SEPA (pivot × 0.93) · กลยุทธ์อื่นรอ refactor';

/** สิ่งที่ยังไม่มีข้อมูลในไฟล์สแกน (แสดงใต้แผนตามกลยุทธ์) · SEPA ใช้ cutNote แทน */
export const REFACTOR_NOTE: Record<StrategyKey, string> = {
  sepa: 'คัท = VCP_Stop จากไฟล์สแกน',
  kell: 'ยังไม่มีจุดคัท · รอ refactor',
  rs7: 'ยังไม่มีจุดคัท · รอ refactor',
  breakout: 'ยังไม่มีจุดคัท · รอ refactor',
  lekkung: 'กลยุทธ์คุณภาพ ไม่มีจุดเข้า / คัท',
  ppbp: 'ยังไม่มีจุดเข้า / คัท · รอ refactor',
};
