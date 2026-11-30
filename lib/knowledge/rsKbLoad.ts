// โหลด data/scans/rs7.json (config เกณฑ์) · luk.json (config + กติกา regime) · report_card_events.json (ผลย้อนหลังจริง) สำหรับหน้า /knowledge
// อ่านด้วย fs ตอน build (server เท่านั้น · หน้ายัง static ○) · ไฟล์ไหนไม่มี/อ่านไม่ได้ → ส่วนนั้นเป็น null แล้วหน้าไม่แสดงตัวเลข
// ไม่ใช่ route handler จึงไม่ต้องอยู่ใน outputFileTracingIncludes
import fs from 'fs';
import path from 'path';
import { loadRcEvents } from '@/lib/rcEventsData';
import { EMPTY_KB, parseKbData, type KbData } from '@/lib/knowledge/rsKb';

function readScan(name: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'scans', name), 'utf-8')) as unknown;
  } catch {
    return null;
  }
}

export function loadKbData(): KbData {
  try {
    return parseKbData(readScan('rs7.json'), readScan('luk.json'), loadRcEvents());
  } catch {
    return EMPTY_KB;
  }
}
