// "วันนี้" บน /scanner และ /scan-desk: ถ้าวันของข้อมูลไม่ใช่วันปัจจุบัน (เวลาไทย) ต้องเขียนวันที่จริง
import { formatShortThaiDate } from './utils';

/** วันปัจจุบันตามเวลาไทย (YYYY-MM-DD) */
export const bkkToday = (ms: number): string => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);

/** ป้ายวันที่ที่ใช้แทนคำว่า "วันนี้" · null = ข้อมูลเป็นของวันนี้จริง (หรือไม่รู้วันของข้อมูล) */
export const dayLabel = (dataDate: string | null, today: string): string | null =>
  dataDate && dataDate !== today ? formatShortThaiDate(dataDate) : null;

export function dated(text: string, day: string | null): string {
  if (!day) return text;
  return text.replaceAll('เข้าได้วันนี้', `เข้าได้ (${day})`)
    .replace(/(\S?)วันนี้/g, (m: string, before: string, at: number, all: string) => {
      const after = all[at + m.length];
      return `${before}${before && !/[\s“(]/.test(before) ? ' ' : ''}${day}${after && !/[\s”)]/.test(after) ? ' ' : ''}`;
    });
}
