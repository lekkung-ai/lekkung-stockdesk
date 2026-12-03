// "วันสแกนที่ควรมี" ตอนนี้ — ใช้ตัดสินว่าข้อมูลที่ฝังมากับ build ค้างไหม (components/StaleScanBar,
// components/StaleDataBanner). เป็นฟังก์ชันล้วน: เวลาปัจจุบันส่งเข้ามาเอง ไม่อ่านนาฬิกา/ไฟล์
//
// กฎ: สแกนเย็นของวันทำการ D เสร็จราว 18:08–18:30 ICT → หลัง 18:45 ของวันทำการ D ต้องมีสแกนของ D
// ก่อน 18:45 (หรือวันหยุด) ต้องมีสแกนของวันทำการก่อนหน้า · วันหยุดใช้ lib/setHolidays.ts
// ถ้าปีนั้นยังไม่มีปฏิทินวันหยุด (ปีใหม่ที่ยังไม่ได้เพิ่มรายการ) → ผ่อนลง 1 วันทำการ กันเตือนผิดวันหยุดยาว
import { hasHolidayCalendar, isSetTradingDay } from './setHolidays';

const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;
/** นาทีของวัน (ICT) ที่ถือว่าสแกนของวันนั้นควรเสร็จแล้ว = 18:45 */
export const SCAN_DUE_MINUTE = 18 * 60 + 45;

function bkkDateOf(ms: number): string {
  return new Date(ms + BKK_OFFSET_MS).toISOString().slice(0, 10);
}

function previousDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function previousTradingDayOf(iso: string): string {
  let d = previousDay(iso);
  for (let i = 0; i < 20 && !isSetTradingDay(d); i++) d = previousDay(d);
  return d;
}

/** วันสแกน (YYYY-MM-DD, ICT) ที่ควรมี ณ เวลา nowMs (UTC ms) */
export function expectedScanDate(nowMs: number): string {
  const bkk = new Date(nowMs + BKK_OFFSET_MS);
  const today = bkk.toISOString().slice(0, 10);
  const minute = bkk.getUTCHours() * 60 + bkk.getUTCMinutes();
  let d = isSetTradingDay(today) && minute >= SCAN_DUE_MINUTE ? today : previousTradingDayOf(today);
  if (!hasHolidayCalendar(Number(d.slice(0, 4)))) d = previousTradingDayOf(d);
  return d;
}

/** วันสแกน (วันที่ ICT) ของ generated_at · อ่านไม่ได้ = null */
export function scanDateOf(generatedAt: string | null | undefined): string | null {
  if (!generatedAt) return null;
  const ms = new Date(generatedAt).getTime();
  return Number.isNaN(ms) ? null : bkkDateOf(ms);
}

/** true เมื่อข้อมูลเก่ากว่าวันสแกนที่ควรมี · generated_at อ่านไม่ได้ = false (ไม่เตือนมั่ว) */
export function isScanStale(generatedAt: string | null | undefined, nowMs: number): boolean {
  const scan = scanDateOf(generatedAt);
  return scan !== null && scan < expectedScanDate(nowMs);
}
