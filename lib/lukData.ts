// ตัวโหลดของหน้า /luk (server เท่านั้น — อ่านด้วย fs ตอน build ซึ่งเป็น static ○)
// ไม่ import ตรง เพราะไฟล์อาจยังไม่มี: ไม่มีไฟล์ / อ่านไม่ได้ / รูปผิด → null แล้วหน้าขึ้น "รอข้อมูลรอบสแกนถัดไป"
// แทนการทำให้ build ล้ม · ไม่ใช่ route handler จึงไม่ต้องอยู่ใน outputFileTracingIncludes
import fs from 'fs';
import path from 'path';
import { nextEarnings, parseLuk, type LukData, type LukEarnings } from '@/lib/luk';

const LUK_FILE = path.join(process.cwd(), 'data', 'scans', 'luk.json');
const EARNINGS_FILE = path.join(process.cwd(), 'public', 'data', 'earnings', 'earnings_feed.json');

export function loadLuk(): LukData | null {
  try {
    return parseLuk(JSON.parse(fs.readFileSync(LUK_FILE, 'utf-8')) as unknown);
  } catch {
    return null;
  }
}

/** วันประกาศงบถัดไปของหุ้นในหน้านี้เท่านั้น (ไฟล์เต็มหลายร้อย KB ไม่ส่งเข้า client) · อ่านไม่ได้ → {} = "ไม่มีข้อมูล" */
export function loadLukEarnings(data: LukData | null): Record<string, LukEarnings> {
  const s = data?.strategy;
  if (!s) return {};
  try {
    const feed = JSON.parse(fs.readFileSync(EARNINGS_FILE, 'utf-8')) as { calendar?: unknown } | null;
    return nextEarnings(feed?.calendar, s.stocks.map(x => x.symbol), s.asOf);
  } catch {
    return {};
  }
}
