import fs from 'fs';
import path from 'path';
import { isSetTradingDay } from './setHolidays';

// Tickers that pass SEPA today but didn't on the previous SET trading day
// (data/history/{prev}/sepa.json).
//
// เดิมเทียบกับวันล่าสุดใน data/history/index.json — แต่ pipeline เขียน snapshot ของ "วันนี้" ลง history
// ในรอบเดียวกับ data/scans (history/2026-11-27/sepa.json = scans/sepa.json ทุกไบต์) → ป้าย NEW = 0 ทุกวัน
// ตอนนี้: วันอ้างอิง = วันของสแกน (scanDate) → ย้อนไปวันทำการ SET ก่อนหน้า (ข้ามเสาร์–อาทิตย์ + lib/setHolidays)
// ไม่มีไฟล์ของวันนั้น / อ่านไม่ได้ → set ว่าง (ไม่ throw, ไม่ถอยไปหาวันอื่น — ไม่ขึ้นป้ายดีกว่าเทียบผิดวัน)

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

function readJson(p: string): unknown {
  return JSON.parse(fs.readFileSync(p, 'utf-8'));
}

/**
 * @param todaySepaTickers รายชื่อผ่าน SEPA วันนี้ (data/scans/sepa.json)
 * @param scanDate วันของสแกนวันนี้ 'YYYY-MM-DD' (เวลาไทย) · ไม่มี → ใช้วันล่าสุดใน index.json เป็นวันนี้
 * @param historyDir โฟลเดอร์ data/history (ทดสอบส่งโฟลเดอร์จำลองได้)
 */
export function getNewSepaTickers(
  todaySepaTickers: string[],
  scanDate: string | null = null,
  historyDir: string = path.join(process.cwd(), 'data', 'history'),
): Set<string> {
  try {
    let ref = scanDate && ISO.test(scanDate) ? scanDate : null;
    if (!ref) {
      const dates = readJson(path.join(historyDir, 'index.json'));
      if (!Array.isArray(dates)) return new Set();
      ref = dates.filter((d): d is string => typeof d === 'string' && ISO.test(d)).sort().at(-1) ?? null;
    }
    if (!ref) return new Set();
    const prev = previousTradingDay(ref);
    const prevSepa = readJson(path.join(historyDir, prev, 'sepa.json'));
    if (!Array.isArray(prevSepa)) return new Set();
    const prevTickers = new Set(
      prevSepa.map(r => (r && typeof r === 'object' ? (r as { Ticker?: unknown }).Ticker : null))
        .filter((t): t is string => typeof t === 'string' && t !== ''),
    );
    return new Set(todaySepaTickers.filter(t => !prevTickers.has(t)));
  } catch {
    return new Set();
  }
}
