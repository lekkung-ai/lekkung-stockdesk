// ข้อความกำกับเล็ก ๆ ของ /scanner และ /scan-desk (แสดงอย่างเดียว)
import { QS_DEFAULT_STAGES } from './quantScanner';
import { pendingLabel, type StagePending } from './stageConfirm';

/** หุ้นกลุ่มเข้าได้ / ใกล้จุดเข้า ที่ Stage ยังไม่ใช่ขาขึ้น · ไม่มี Stage / IPO = null */
export function stageWarning(state: string, stage: string | null, pending: StagePending | null): string | null {
  if (state === 'watch' || !stage || /ipo/i.test(stage) || (QS_DEFAULT_STAGES as readonly string[]).includes(stage)) return null;
  return `Stage ยังไม่ใช่ขาขึ้น${pending ? ` · ${pendingLabel(pending)}` : ''}`;
}

/** กลุ่มที่อยู่ใกล้จุดเข้าแล้วแต่ stageWarning ยังเตือน (Quant Scanner และแผนพรุ่งนี้) */
export const WAIT_LABEL = 'รอยืนยัน';
export const WAIT_NOTE = 'Stage ยังไม่ยืนยันเป็นขาขึ้น';

/** ป้ายที่เลือกอยู่ขึ้นก่อน ที่เหลือคงลำดับเดิม */
export const selFirst = <T>(list: T[], keyOf: (x: T) => string, sel: string): T[] =>
  [...list].sort((a, b) => Number(keyOf(b) === sel) - Number(keyOf(a) === sel));

/** เวลาไทยของราคา เช่น "10:45 น." */
export const priceTime = (iso: string): string =>
  `${new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(11, 16)} น.`;
