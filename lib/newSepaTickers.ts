import { isSetTradingDay } from './setHolidays';
import { readHistoryIndex } from './historySummary/historyIndex';
import { readSepaTickersOn } from './historySummary/sepaTickers';

// Tickers that pass SEPA today but didn't on the previous SET trading day
// (data/history/{prev}/sepa.json).
//
// เดิมเทียบกับวันล่าสุดใน data/history/index.json — แต่ pipeline เขียน snapshot ของ "วันนี้" ลง history
// ในรอบเดียวกับ data/scans (history/2026-11-27/sepa.json = scans/sepa.json ทุกไบต์) → ป้าย NEW = 0 ทุกวัน
// ตอนนี้: วันอ้างอิง = วันของสแกน (scanDate) → ย้อนไปวันทำการ SET ก่อนหน้า (ข้ามเสาร์–อาทิตย์ + lib/setHolidays)
// ไม่มีไฟล์ของวันนั้น / อ่านไม่ได้ → set ว่าง (ไม่ throw, ไม่ถอยไปหาวันอื่น — ไม่ขึ้นป้ายดีกว่าเทียบผิดวัน)
// อ่านจากไฟล์สรุป data/generated (lib/historySummary/) ไม่อ่าน data/history/ ตรง ๆ (Turbopack จะลากทั้งโฟลเดอร์เข้า function)

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** วันทำการ SET ก่อนหน้า iso (ไม่รวม iso) */
export function previousTradingDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  for (let i = 0; i < 30; i++) {
    d.setUTCDate(d.getUTCDate() - 1);
    const k = d.toISOString().slice(0, 10);
    if (isSetTradingDay(k)) return k;
  }
  return d.toISOString().slice(0, 10);
}

/** where the history comes from: index.json dates + SEPA tickers of one snapshot (null = no snapshot) */
export interface SepaHistorySource {
  indexDates(): unknown;
  sepaTickersOn(date: string): string[] | null;
}

const summarySource: SepaHistorySource = { indexDates: readHistoryIndex, sepaTickersOn: readSepaTickersOn };

/**
 * @param todaySepaTickers รายชื่อผ่าน SEPA วันนี้ (data/scans/sepa.json)
 * @param scanDate วันของสแกนวันนี้ 'YYYY-MM-DD' (เวลาไทย) · ไม่มี → ใช้วันล่าสุดใน index.json เป็นวันนี้
 * @param source ประวัติ (ค่าเริ่มต้น = ไฟล์สรุป data/generated · ทดสอบส่งข้อมูลจำลองได้)
 */
export function getNewSepaTickers(
  todaySepaTickers: string[],
  scanDate: string | null = null,
  source: SepaHistorySource = summarySource,
): Set<string> {
  try {
    let ref = scanDate && ISO.test(scanDate) ? scanDate : null;
    if (!ref) {
      const dates = source.indexDates();
      if (!Array.isArray(dates)) return new Set();
      ref = dates.filter((d): d is string => typeof d === 'string' && ISO.test(d)).sort().at(-1) ?? null;
    }
    if (!ref) return new Set();
    const prevTickers = source.sepaTickersOn(previousTradingDay(ref));
    if (!prevTickers) return new Set();
    const prev = new Set(prevTickers);
    return new Set(todaySepaTickers.filter(t => !prev.has(t)));
  } catch {
    return new Set();
  }
}
