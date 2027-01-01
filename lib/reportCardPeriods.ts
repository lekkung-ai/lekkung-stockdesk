// สูตรที่เก็บรายชื่อมานานกว่าสูตรอื่น (ตอนนี้คือ eFin เริ่ม 5 ม.ค. 2026) เอาผลทั้งช่วงไปวางเทียบกันตรงๆ ไม่ได้
// → แสดง "ช่วงเดียวกับสูตรอื่น" คู่กับ "ทั้งหมด" · คิดจากไม้ที่ปิดแล้วจริง ไม่นับไม้ผิดปกติ แบ่งด้วยวันที่ติดสแกนครั้งแรก (first_hit)
import { fmtShortDate, type ScanReport, type SetupEntry } from './reportCard';
import { signedPctText } from './reportCardLight';

/** วันเริ่มของช่วงที่ใช้เทียบ = วันเริ่มของ Lekkung Growth (สูตรเดิมที่เริ่มช้าสุด) */
export const COMPARE_FROM = '2026-07-01';
/** สูตรที่เริ่มก่อนวันนี้ = ยาวกว่าสูตรอื่น ต้องแยกช่วง (สูตรเดิมเริ่มปลาย มิ.ย.) */
export const LONG_HISTORY_BEFORE = '2026-06-01';

export const isLongHistory = (first: string | null | undefined): boolean => !!first && first < LONG_HISTORY_BEFORE;

export interface PeriodStats { n: number; avg: number | null; winPct: number | null; payoff: number | null }

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
export function periodStats(setups: SetupEntry[], from = ''): PeriodStats {
  const r = setups.filter(s => s.status === 'closed' && !s.excluded_outlier && (s.first_hit ?? '') >= from)
    .map(s => s.return_pct).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (r.length === 0) return { n: 0, avg: null, winPct: null, payoff: null };
  const win = r.filter(v => v > 1e-9), loss = r.filter(v => v < -1e-9);
  return { n: r.length, avg: mean(r), winPct: (win.length / r.length) * 100, payoff: win.length && loss.length ? mean(win) / -mean(loss) : null };
}

export interface Periods { since: PeriodStats; all: PeriodStats; allFrom: string }
/** null = สูตรไม่ได้ยาวกว่าสูตรอื่น (หน้าตาเหมือนเดิม) */
export function comparePeriods(scan: Pick<ScanReport, 'scan_range' | 'setups'>): Periods | null {
  const first = scan.scan_range?.first_date;
  if (!isLongHistory(first) || !scan.setups?.length) return null;
  return { since: periodStats(scan.setups, COMPARE_FROM), all: periodStats(scan.setups), allFrom: first! };
}

export const lineText = (p: PeriodStats) => `${signedPctText(p.avg)} · ชนะ ${p.winPct == null ? '—' : `${p.winPct.toFixed(0)}%`} · ${p.n.toLocaleString('en-US')} ไม้`;
export const sinceLabel = () => `ตั้งแต่ ${fmtShortDate(COMPARE_FROM)} (ช่วงเดียวกับสูตรอื่น)`;
export const sinceText = (p: Periods) => `${sinceLabel()}: ${lineText(p.since)}`;
export const allText = (p: Periods) => `ทั้งหมดตั้งแต่ ${fmtShortDate(p.allFrom)}: ${lineText(p.all)}`;

/** SET มีข้อมูลไม่ครบช่วง → บอกว่าเทียบได้กี่ครั้ง · เทียบได้ครบ = null */
export const setCountText = (m: { n: number; n_set?: number }): string | null =>
  m.n_set != null && m.n_set < m.n ? `เทียบได้ ${m.n_set.toLocaleString('en-US')} จาก ${m.n.toLocaleString('en-US')} ครั้ง` : null;
