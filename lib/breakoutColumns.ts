// คอลัมน์ สี และเหตุผล "ไม่ขึ้นปุ่ม" ของตาราง Breakout ใน /scan-desk (ยกมาจากหน้า /breakout เดิม) · data/scans/breakout.json
// เกณฑ์ขึ้นปุ่ม / ป้าย BROKE อยู่ใน lib/breakoutRules ที่เดียว
import { BREAKOUT_BOX_WIDTH_MAX_DEFAULT, BREAKOUT_TO_BREAK_MAX_DEFAULT } from './breakoutRules';
import type { ShownBox } from './breakoutBox';
import type { FirstDay } from './firstDay';
import { QS_MIN_PRICE } from './quantScanner';

/** แถวในไฟล์ (To_Break / Box_Width แปลง "%"-string เป็นตัวเลขแล้ว) + Days, วันแรกของไม้, กลุ่มธุรกิจ */
export interface BoRow {
  Ticker: string;
  Price: number | null;
  Box_Low: number | null;
  'Box_High(Break)': number | null;
  To_Break: number | null;
  'ADTV(MB)': number | null;
  Box_Width: number | null;
  SMA150_Chg: number | null;
  /** ขอบกรอบและระยะที่แสดง (ราคาจริงบนกราฟ) · ฟิลด์ด้านบน = ราคาปรับปันผล ใช้คัดเท่านั้น */
  box: ShownBox;
  days: number | null;
  first: FirstDay | null;
  sector: string | null;
}

export const TO_BREAK_NEAR = 3;
export const BOX_TIGHT = 8;
export const TO_BREAK_TIP = 'ยิ่งน้อยยิ่งใกล้ขอบบนกรอบ · 0 หรือติดลบ = ถึงหรือผ่านแล้ว';

export const boxHighText = (b: ShownBox) => (b.high == null ? '—' : `${b.approx ? '≈ ' : ''}${b.high.toFixed(2)}`);
export const toBreakText = (v: number | null) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`);
export const toBreakCls = (v: number | null) => (v == null ? '' : v <= 0 ? 'font-semibold text-[#1D9E75]' : v <= TO_BREAK_NEAR ? 'font-semibold text-[#EF9F27]' : 'font-semibold');
export const boxWidthText = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);
export const boxWidthCls = (v: number | null) => (v != null && v <= BOX_TIGHT ? 'text-[#1D9E75]' : '');
export const sma150Text = (v: number | null) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);
export const sma150Cls = (v: number | null) => (v == null ? '' : v >= 0 ? 'text-[#1D9E75]' : 'text-[#E24B4A]');
/** บรรทัดรองของรายชื่อ */
export const toEdgeText = ({ away: v, approx }: ShownBox) => {
  const near = approx ? '≈ ' : '';
  return v == null ? 'ไม่มีระยะถึงขอบบน' : v > 0 ? `อีก ${near}${v.toFixed(1)}% ถึงขอบบน` : v === 0 ? `ถึงขอบบนแล้ว${approx ? ' (≈)' : ''}` : `ผ่านขอบบนแล้ว ${near}${Math.abs(v).toFixed(1)}%`;
};

const two = (v: number) => v.toFixed(2).replace(/\.?0+$/, '');
/** ทำไมหุ้นในไฟล์ไม่ขึ้นปุ่ม Breakout · base = ข้อมูลหุ้นตัวเดียวกับที่ isListable ใช้ */
export function breakoutHiddenWhy(toBreak: number | null, boxWidth: number | null, base: { isFund?: boolean; price: number | null } | undefined): string {
  const why: string[] = [];
  if (boxWidth == null) why.push('ไม่มีความกว้างกรอบ');
  else if (boxWidth > BREAKOUT_BOX_WIDTH_MAX_DEFAULT) why.push(`กรอบกว้าง ${two(boxWidth)}% (เกิน ${BREAKOUT_BOX_WIDTH_MAX_DEFAULT}%)`);
  if (toBreak == null) why.push('ไม่มีระยะถึงขอบบน');
  else if (toBreak > BREAKOUT_TO_BREAK_MAX_DEFAULT) why.push(`ห่างขอบบน ${two(toBreak)}% (เกิน ${BREAKOUT_TO_BREAK_MAX_DEFAULT}%)`);
  const unlisted = listableWhy(base);
  if (unlisted) why.push(unlisted);
  return why.join(' · ');
}

/** เหตุที่หุ้นไม่ขึ้นปุ่มเพราะไม่ใช่หุ้นสามัญราคา ≥ 2 บาท (ตรงกับ isListable) · ขึ้นได้ = '' */
export function listableWhy(base: { isFund?: boolean; price: number | null } | undefined): string {
  if (!base) return 'ไม่มีในข้อมูลหุ้นหลัก';
  if (base.isFund) return 'กองทุน / REIT';
  if (base.price == null) return 'ไม่มีราคา';
  return base.price < QS_MIN_PRICE ? `ราคา ${two(base.price)} ต่ำกว่า ${QS_MIN_PRICE} บาท` : '';
}
