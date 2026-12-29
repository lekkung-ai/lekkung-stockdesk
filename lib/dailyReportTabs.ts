// /daily-report — Lekkung Growth · SEPA · Market Stage: types ของ daily_report.json + logic ล้วน
// อันดับ / Score / กลุ่ม SEPA ใช้ lib ตัวเดียวกับหน้า /sepa (compositeScore · sepaTier · liquidity) — ห้ามคิดสูตรเอง

import { sepaCompositeScore } from './compositeScore';
import { tierOf, toNum, type Tier } from './sepaTier';
import { inMinAdtv } from './liquidity';
import type { NewsFlag, ChangeNotes } from './dailyReport';

export type ScanStatus = 'new' | 'reentry' | 'stay';

export interface SignalD10 {
  n: number;
  n_win?: number | null;
  n_flat?: number | null;
  n_loss?: number | null;
  win_rate_pct?: number | null;
  avg_return_pct?: number | null;
}

export interface DroppedRow {
  ticker: string;
  status: 'dropped' | 'dropped_earlier';
  days_before_drop?: number;
  last_seen?: string;
  close: number | null;
  chg_pct: number | null;
  price_stale: boolean;
  bar_date: string | null;
  in_scans: string[];
  events: NewsFlag[];
}

// ─── Growth ────────────────────────────────────────────────────────────────

export interface GrowthRow {
  ticker: string;
  status: ScanStatus;
  last_seen: string | null;
  streak_days: number;
  days_web: number | null;
  close: number | null;
  chg_pct: number | null;
  pe: number | null;
  roe_pct: number | null;
  roe?: number | null;
  rev_gr_fy: number | null;
  rev_gr_period: string | null;
  profit_gr_q_yoy: number | null;
  profit_gr_quarter: string | null;
  growth_stale: unknown;
  growth_quarter_end?: string | null;
  seen_before?: string | null;
  ema10: number | null;
  vs_ema10: number | null;
  vs_ema10_pct: number | null;
  high_52w: number | null;
  pct_from_52w_high: number | null;
  value_mb_1d: number | null;
  price_stale: boolean;
  bar_date: string | null;
  in_scans: string[];
  events: NewsFlag[];
  watch?: string[];
}

export interface GrowthSection {
  scan: string;
  page: string;
  date: string;
  compared_to: string | null;
  generated_at: string | null;
  counts: Record<'total' | 'new' | 'reentry' | 'stay' | 'dropped' | 'dropped_earlier', number>;
  lookback_days: number;
  signal_d10: SignalD10 | null;
  report_card_href: string;
  rows: GrowthRow[];
  dropped: DroppedRow[];
  dropped_earlier: DroppedRow[];
  headline?: string;
  change_notes?: ChangeNotes;
}

// ─── SEPA ──────────────────────────────────────────────────────────────────

export interface SepaRawRow {
  Ticker: string;
  Price?: number | null;
  RS_Rating: number;
  '%_From_High': unknown;
  'ADTV(MB)': number | null;
  Fundamental_Pass?: boolean | null;
  '52W_High'?: number | null;
  VCP_T?: unknown;
  VCP_Contracting?: unknown;
  VCP_ToPivot?: unknown;
  VCP_Pivot?: unknown;
  VCP_Footprint?: unknown;
  VCP_Weeks?: unknown;
  VCP_MaxDepth?: unknown;
  VCP_FinalDepth?: unknown;
  VCP_VolRatio?: unknown;
}

export interface SepaRow extends SepaRawRow {
  status: ScanStatus;
  seen_before?: string | null;
  last_seen: string | null;
  streak_days: number;
  days_web: number | null;
  chg_pct: number | null;
  price_stale: boolean;
  bar_date: string | null;
  price_check: 'ok' | 'mismatch' | null;
  in_scans: string[];
  events: NewsFlag[];
}

export interface SepaSection {
  scan: string;
  page: string;
  date: string;
  compared_to: string | null;
  generated_at: string | null;
  counts: Record<'total' | 'new' | 'reentry' | 'stay' | 'dropped', number>;
  web_diff: { previous_date: string | null; new: number; dropped: number; new_tickers: string[]; dropped_tickers: string[] } | null;
  lookback_days: number;
  signal_d10: SignalD10 | null;
  report_card_href: string;
  rows: SepaRow[];
  prev_rows: SepaRawRow[];
  dropped: DroppedRow[];
}

export interface RankedSepa<T extends SepaRawRow> {
  row: T;
  rank: number;
  score: number;
  tier: Tier;
  fromHigh: number | null;
}

/**
 * อันดับแบบหน้า /sepa (โหมดเริ่มต้น "composite"): กรอง ADTV ขั้นต่ำ → เรียง score มาก→น้อย แล้ว RS มาก→น้อย
 * (Array.sort เป็น stable → เสมอกันคงลำดับไฟล์ เหมือน /sepa) · score = sepaCompositeScore ตัวเดียวกัน
 */
export function rankSepa<T extends SepaRawRow>(rows: T[], minAdtv: number): RankedSepa<T>[] {
  const scored = rows
    .filter(r => inMinAdtv(r['ADTV(MB)'], minAdtv))
    .map(r => {
      const fromHigh = toNum(r['%_From_High']);
      const score = sepaCompositeScore({
        RS_Rating: r.RS_Rating,
        Fundamental_Pass: r.Fundamental_Pass,
        '%_From_High': fromHigh ?? NaN,
      }).total;
      return { row: r, score, fromHigh, tier: tierOf(r) };
    });
  scored.sort((a, b) => b.score - a.score || b.row.RS_Rating - a.row.RS_Rating);
  return scored.map((x, i) => ({ ...x, rank: i + 1 }));
}

/** เรียงตามระยะถึง Pivot: ค่า ≥ 0 น้อย→มาก · ค่าติดลบ (ผ่าน Pivot แล้ว) ต่อท้าย · ไม่มี Pivot ท้ายสุด */
export function pivotSortKey(v: unknown): [number, number] {
  const n = toNum(v);
  if (n == null) return [2, 0];
  if (n < 0) return [1, -n];
  return [0, n];
}
export function comparePivot(a: unknown, b: unknown): number {
  const [ga, va] = pivotSortKey(a);
  const [gb, vb] = pivotSortKey(b);
  return ga - gb || va - vb;
}

// ─── Market Stage ──────────────────────────────────────────────────────────

export interface StageDetail {
  ticker: string;
  is_fund: boolean;
  price: number | null;
  chg_pct: number | null;
  price_stale: boolean;
  bar_date: string | null;
  ema50: number | null;
  ema200: number | null;
  vs_ema200_pct: number | null;
  adtv_mb: number | null;
  pe: number | null;
  roe_pct: number | null;
  days_in_stage: number | null;
  flips_5d: number;
  pct_from_52w_high?: number | null;
  /** Stage ที่รอยืนยัน (แบบ D) — มีตั้งแต่สแกนที่ market_stage.json มี Stage_Confirmed · ไม่มี = null / ไม่มี key */
  stage_pending?: string | null;
  stage_pending_days?: number | null;
}

export interface StageMove extends StageDetail {
  from: string;
  to: string;
  to_bear: boolean;
  /** น่าดู = ADTV/ราคาผ่านเกณฑ์ focus_rule */
  watch: boolean;
  /** บรรทัด "จับตา" (กติกาในสคริปต์) */
  notes?: string[];
}

export interface StageSection {
  scan: string;
  page: string;
  date: string;
  compared_to: string | null;
  stage_order: string[];
  groups: { key: string; label: string; stages: string[] }[];
  counts: { stock: Record<string, number>; fund: Record<string, number> };
  counts_prev: { stock: Record<string, number>; fund: Record<string, number> } | null;
  total_stock: number;
  total_fund: number;
  transitions_total: number;
  focus: StageMove[];
  summary: { from: string; to: string; count: number; examples: string[] }[];
  focus_rule: { stages: string[]; watch_min_adtv_mb: number; watch_min_price: number };
  lists: Record<string, { count: number; rows: StageDetail[] }>;
  list_limit: number;
  flip_days: number;
  price_stale: string[];
  headline?: string;
}

// ─── เกณฑ์เลือกหุ้นของแผนพรุ่งนี้ (ฟังก์ชันล้วน มี test · ใช้ใน lib/tomorrowPlan) ───

export const WATCH_NEAR_HIGH_PCT = 3; // Growth: ห่าง 52W High ≤ 3%

/** SEPA: เฉพาะใกล้ pivotของมุมมองที่ส่งเข้ามา (rankSepa แล้ว) เรียงระยะถึง Pivot ใกล้ → ไกล (ผ่าน Pivot แล้ว/ไม่มี Pivot ท้ายสุด) */
export function sepaReadyList(ranked: RankedSepa<SepaRow>[]): RankedSepa<SepaRow>[] {
  return ranked.filter(x => x.tier === 'ready').sort((a, b) => comparePivot(a.row.VCP_ToPivot, b.row.VCP_ToPivot) || a.rank - b.rank);
}

/** Stage: "เพิ่งเข้ากลุ่มสะสม/ฟื้นตัว" = ย้ายเข้า stage ใน focus_rule.stages จากนอกกลุ่ม · "หลุดลงขาลง" = to_bear · เฉพาะสภาพคล่องดี (watch) */
export function stageWatchLists(ms: StageSection): { entered: StageMove[]; fellToBear: StageMove[] } {
  const base = new Set(ms.focus_rule.stages);
  const liquid = ms.focus.filter(m => m.watch);
  return {
    entered: liquid.filter(m => base.has(m.to) && !base.has(m.from)),
    fellToBear: liquid.filter(m => m.to_bear),
  };
}
