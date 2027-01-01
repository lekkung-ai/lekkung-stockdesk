// ผล Report Card เฉพาะหุ้นที่หน้าสแกนแสดง (ซื้อขายเฉลี่ย ≥ DEFAULT_MIN_ADTV_MB ณ วันแรกที่ติดสแกน) — ฟังก์ชันล้วน
// ไม้ / ราคาเข้าออก / ผลต่อไม้ = ของ report_card.json เดิมทุกไม้ ที่นี่แค่เลือกว่านับไม้ไหน
import { DEFAULT_MIN_ADTV_MB } from './liquidity';
import type { SetupEntry } from './reportCard';
import { periodStats, type PeriodStats } from './reportCardPeriods';

export type SetupAdtv = Record<string, number>;
export const LIQUID_LABEL = `≥ ${DEFAULT_MIN_ADTV_MB} ลบ./วัน`;
export const COST_NOTE = 'ยังไม่หักค่าธรรมเนียมและช่องราคา';

export interface LiquidStats {
  liquid: PeriodStats & { /** ± ของค่าเฉลี่ย จับกลุ่มตามวันที่ติดสแกน */ se: number | null };
  thin: PeriodStats;
  /** ไม้ที่ไม่มีข้อมูลสภาพคล่อง (ไม่นับในสองกลุ่ม) */
  unknown: number;
  all: PeriodStats;
}

/** ไม้วันเดียวกันขึ้นลงพร้อมกัน → SE รวมเป็นก้อนตามวัน */
export function clusterSe(rows: { day: string; v: number }[]): number | null {
  if (rows.length < 2) return null;
  const avg = rows.reduce((a, r) => a + r.v, 0) / rows.length, by = new Map<string, number>();
  for (const r of rows) by.set(r.day, (by.get(r.day) ?? 0) + r.v - avg);
  return by.size < 2 ? null : Math.sqrt([...by.values()].reduce((a, x) => a + x * x, 0)) / rows.length;
}

/** null = ไม่มีไฟล์สภาพคล่องหรือไม่มีไม้ที่ปิด → หน้าใช้ผลรวมเดิม */
export function liquidStats(setups: SetupEntry[] | undefined, adtv: SetupAdtv | undefined, from = ''): LiquidStats | null {
  if (!setups?.length || !adtv || !Object.keys(adtv).length) return null;
  const closed = setups.filter(s => s.status === 'closed' && !s.excluded_outlier && (s.first_hit ?? '') >= from);
  if (!closed.length) return null;
  const of = (s: SetupEntry) => adtv[`${s.ticker}|${s.first_hit}`];
  const liquid = closed.filter(s => of(s) >= DEFAULT_MIN_ADTV_MB);
  return {
    liquid: { ...periodStats(liquid), se: clusterSe(liquid.flatMap(s => (typeof s.return_pct === 'number' ? [{ day: s.first_hit ?? '', v: s.return_pct }] : []))) },
    thin: periodStats(closed.filter(s => of(s) < DEFAULT_MIN_ADTV_MB)),
    unknown: closed.filter(s => of(s) == null).length,
    all: periodStats(closed),
  };
}
