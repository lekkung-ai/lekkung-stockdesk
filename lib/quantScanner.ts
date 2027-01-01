// กติกาป้ายของแต่ละกลยุทธ์ — ฟังก์ชันล้วน ไม่มี I/O · รวมเป็น 5 กลยุทธ์ที่ lib/strategyPage (/scanner, /stock, /market-stage)
// หลัก: ใช้กติกาที่หน้ากลยุทธ์นั้นมีอยู่แล้วเท่านั้น (import จาก lib ของกลยุทธ์) · ไม่มีข้อมูล = null ("—")
// ห้ามคิดเกณฑ์ / จุดคัทใหม่ที่นี่ · สภาวะตลาดไม่ตัดหุ้นออก

import { VCP_STUDY_WARN } from './vcpStudy';
import { tierOf, toNum, type SepaTierFields } from './sepaTier';
import { isBuyStatus, patternName, statusTh } from './rcNames';
import { statusGroup, GROUP_RANK } from './rs7';
import { inBreakoutDefaultView, isBreakoutBroke } from './breakoutRules';

export type ChipColor = 'green' | 'yellow' | 'gray';
/** กลยุทธ์ที่มีกติกาป้ายในไฟล์นี้ */
export type StrategyKey = 'sepa' | 'kell' | 'rs7' | 'breakout';
export type QsTab = 'today' | 'near' | 'watch';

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

// ── อินพุต (ตัวโหลดอ่าน JSON ทีละฟิลด์แล้วส่งเข้ามา) ─────────────────────────────
export interface QsBase { ticker: string; price: number | null; stage: string | null; rs: number | null; isFund: boolean }
export interface QsSepaIn extends SepaTierFields { Ticker: string; VCP_Pivot?: unknown; VCP_Stop?: unknown }
/** Signal / EMA10 / Dist_EMA10_% = ฟิลด์ของ oliver_kell.json (ไม่มี = ไม่มีค่า) */
export interface QsKellIn { Ticker: string; Signal?: unknown; EMA10?: unknown; Dist_EMA10_Pct?: unknown }
export interface QsRs7In { ticker: string; patterns: { id: number; status: string }[]; pivot: number | null; to_pivot: number | null }
export interface QsBreakoutIn { Ticker: string; /** ขอบบนที่แสดง */ boxHigh: number | null; /** % ของสแกน (ใช้คัด) */ toBreak: number | null; boxWidth: number | null; /** % ถึงขอบบนที่แสดง · ไม่มี = toBreak */ away?: number | null }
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

/** SEPA: อยู่ใน sepa.json = ผ่าน · ชั้น 🎯 ใกล้ pivotของหน้า SEPA (lib/sepaTier) = เหลือง · อื่น = เทา
 *  สถานะ: 🎯 ใกล้ pivot · ไม่มี pivot = "ยังไม่มีฐาน" · อื่น = "รอฐาน" · คัท = VCP_Stop จากไฟล์ (เว็บไม่คิดเอง) */
export function sepaChip(r: QsSepaIn): QsChip {
  const ready = tierOf(r) === 'ready';
  const p = toNum(r.VCP_Pivot);
  const pivot = p != null && p > 0 ? p : null;
  const s = toNum(r.VCP_Stop);
  return {
    key: 'sepa', color: ready ? 'yellow' : 'gray',
    status: ready ? '🎯 ใกล้ pivot' : pivot == null ? SEPA_NO_BASE : 'รอฐาน',
    entry: pivot, entryField: 'VCP_Pivot', toEntryPct: toNum(r.VCP_ToPivot),
    stop: s != null && s > 0 ? s : null,
  };
}

export const SEPA_NO_BASE = 'ยังไม่มีฐาน';
const fmtPx = (v: number) => (v >= 100 && Number.isInteger(v) ? v.toFixed(0) : v.toFixed(2));

export const KELL_EMAC = 'EMAC Buy';
export const KELL_TREND = 'Trend Riding';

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

/** Breakout: ผ่านเกณฑ์ใน lib/breakoutRules เท่านั้น · BROKE = เขียว · อื่น = เทา */
export function breakoutChip(b: QsBreakoutIn): QsChip | null {
  if (!inBreakoutDefaultView(b.toBreak, b.boxWidth)) return null;
  const away = b.away ?? b.toBreak, broke = isBreakoutBroke(away);
  return {
    key: 'breakout', color: broke ? 'green' : 'gray', status: broke ? 'BROKE' : 'ยังไม่เบรกกรอบ',
    entry: fin(b.boxHigh), entryField: 'Box_High(Break)', toEntryPct: fin(away),
  };
}

export function tabOf(chips: QsChip[]): QsTab {
  if (chips.some(c => c.color === 'green')) return 'today';
  if (chips.some(c => c.color === 'yellow')) return 'near';
  return 'watch';
}

/** ระยะ |%| ถึงจุดเข้าใกล้สุดที่ใช้เรียงแถว: มีชิปเขียว / เหลือง ≥ 1 → คิดเฉพาะชิปเขียว / เหลือง (ตรงกับคอลัมน์ "ใกล้จุดเข้าที่สุด" · ไม่มีระยะ = null)
 *  ไม่มีเขียว / เหลืองเลย (แท็บเฝ้าดู · ชิปเทา) → ใช้ระยะของชิปเทาได้ */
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

/** ไฟสภาวะตลาดผ่าน 0/3 → ป้ายเขียวทุกอันต่อท้าย " · ไม้ทดลอง" (ไม่ซ่อนหุ้น ไม่ลบสัญญาณ) · ไม่มีข้อมูล overview = ไม่ต่อท้าย */
export const EXPERIMENT_SUFFIX = ' · ไม้ทดลอง';
export function applyExperimental<T extends Pick<QsChip, 'color' | 'status'>>(chips: T[], nPass: number | null | undefined): T[] {
  if (nPass !== 0) return chips;
  return chips.map(c => (c.color === 'green' ? { ...c, status: c.status + EXPERIMENT_SUFFIX } : c));
}

/** ข้อความสั้น "ทำอะไรต่อ" ของ VCP (แถว SEPA) และ RS-7 — สร้างจากสถานะของป้ายเท่านั้น (ไม่มีคำแนะนำใหม่) */
export function nextStepText(c: QsChip): string {
  if (c.key === 'sepa') {
    // ไม่มี pivot → ยังไม่มีฐาน · ราคาปิดสแกนต่ำกว่า / เท่ากับ pivot → จุดเข้าตามตำรา + ผลย้อนหลัง (lib/vcpStudy) · เลย pivot → อย่าไล่
    if (c.entry == null) return SEPA_NO_BASE;
    if (c.toEntryPct == null) return 'รอฐาน';
    if (c.toEntryPct > 0) return `จุดเข้าตามตำรา ${fmtPx(c.entry)} · ${VCP_STUDY_WARN}`;
    if (c.toEntryPct === 0) return `ถึงจุดเข้าตามตำรา ${fmtPx(c.entry)} แล้ว · ${VCP_STUDY_WARN}`;
    return 'เลยจุดเข้า · อย่าไล่';
  }
  if (c.color === 'green') return 'จุดซื้อวันนี้';
  if (c.color === 'yellow') return 'ใกล้ pivot';
  if (c.codes?.some(x => x === 'RUNNING' || x === 'EXTENDED')) {
    // ยังต่ำกว่า pivot (toEntryPct > 0) = ไม่ได้ "เลย" จุดเข้า แต่ราคาวิ่งจากฐานไปแล้ว
    return c.toEntryPct != null && c.toEntryPct > 0 ? 'วิ่งไปแล้ว · อย่าไล่' : 'เลยจุดเข้า · อย่าไล่';
  }
  return 'รอสัญญาณ';
}

/** บรรทัดเล็กใต้ช่องคัทของ VCP: ที่มาของคัท / เหตุที่ยังไม่มี */
export function cutNote(c: Pick<QsChip, 'entry' | 'stop'>): string {
  if (c.stop != null) return 'pivot × 0.93 (ปัดตาม tick)';
  return c.entry == null ? 'ไม่มี pivot · ยังไม่มีคัท' : 'คัทจาก pivot · รอสแกนรอบถัดไป';
}
