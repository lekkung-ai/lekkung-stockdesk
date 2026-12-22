// ตัวกรองของ /scanner ที่รับจาก URL: ?need=sepa,kell (AND) · ?adtv=0|2|5|10 · ?stage=all — pure, ค่าผิด → ค่าเริ่มต้น (ไม่ throw)
import { QS_DEFAULT_STAGES, STRATEGY_ORDER, type StrategyKey } from './quantScanner';

export { ADTV_URL_VALUES, parseAdtv } from './liquidity';

/** need=sepa,kell → ['sepa','kell'] (ตัดซ้ำ / ชื่อที่ไม่รู้จัก / ช่องว่าง · เรียงตาม STRATEGY_ORDER) */
export function parseNeed(raw: string | null | undefined): StrategyKey[] {
  if (!raw) return [];
  const want = new Set(raw.split(',').map(s => s.trim().toLowerCase()));
  return STRATEGY_ORDER.filter(k => want.has(k));
}

export const ALL_STAGES = ['S.Bull', 'Bull', 'Accumulation', 'Recovery', 'Warning', 'Distribution', 'Bear'];

/** stage=all → ทุก Stage (set ว่าง) · stage=Bull,Bear → ตามที่ระบุ · อย่างอื่น → Stage ขาขึ้นเริ่มต้น */
export function parseStages(raw: string | null | undefined): Set<string> {
  if (raw === 'all') return new Set();
  const listed = raw ? ALL_STAGES.filter(s => raw.split(',').includes(s)) : [];
  return new Set<string>(listed.length ? listed : QS_DEFAULT_STAGES);
}
