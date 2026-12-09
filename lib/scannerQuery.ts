// ตัวกรองของ /scanner ที่รับจาก URL: ?need=sepa,kell (AND) · ?adtv=0|2|5|10 · ?stage=all — pure, ค่าผิด → ค่าเริ่มต้น (ไม่ throw)
import { QS_DEFAULT_STAGES, STRATEGY_ORDER, type StrategyKey } from './quantScanner';

export const ADTV_URL_VALUES = [0, 2, 5, 10] as const;

/** need=sepa,kell → ['sepa','kell'] (ตัดซ้ำ / ชื่อที่ไม่รู้จัก / ช่องว่าง · เรียงตาม STRATEGY_ORDER) */
export function parseNeed(raw: string | null | undefined): StrategyKey[] {
  if (!raw) return [];
  const want = new Set(raw.split(',').map(s => s.trim().toLowerCase()));
  return STRATEGY_ORDER.filter(k => want.has(k));
}

/** adtv=0|2|5|10 ที่ตรงกับปุ่มในหน้า · อย่างอื่น → ค่าเริ่มต้น */
export function parseAdtv(raw: string | null | undefined, fallback: number, options: readonly number[] = ADTV_URL_VALUES): number {
  if (raw == null || !/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  return options.includes(n) ? n : fallback;
}

/** stage=all → ทุก Stage (set ว่าง) · อย่างอื่น → Stage ขาขึ้นเริ่มต้น */
export function parseStages(raw: string | null | undefined): Set<string> {
  return raw === 'all' ? new Set() : new Set<string>(QS_DEFAULT_STAGES);
}
