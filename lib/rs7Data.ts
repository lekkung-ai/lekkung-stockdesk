// ตัวโหลด data/scans/rs7.json (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า /rs-leaders ซึ่งเป็น static ○)
// ไม่ import ตรง เพราะไฟล์อาจยังไม่มี (data-engine step "RS-7 scan" เพิ่งเริ่ม): ไม่มีไฟล์ / อ่านไม่ได้ / รูปผิด → null
// แล้วหน้าขึ้น "ยังไม่มีข้อมูล RS-7" แทนการทำให้ build ล้ม · ไม่ใช่ route handler จึงไม่ต้องอยู่ใน outputFileTracingIncludes
import fs from 'fs';
import path from 'path';
import { parseRs7, type Rs7Data } from '@/lib/rs7';
import { shownStageMap } from '@/lib/stageConfirm';

const FILE = path.join(process.cwd(), 'data', 'scans', 'rs7.json');

/** Stage ที่แสดง = Stage ยืนยันจาก market_stage.json (แบบ D) · ไม่มีไฟล์ / ไม่มีฟิลด์ → ค่าใน rs7.json (ดิบ) เหมือนเดิม */
function confirmedStages(): Map<string, string> {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'scans', 'market_stage.json'), 'utf-8')) as unknown;
    return shownStageMap(raw, { confirmedOnly: true });
  } catch {
    return new Map();
  }
}

export function loadRs7(): Rs7Data | null {
  let data: Rs7Data | null;
  try {
    data = parseRs7(JSON.parse(fs.readFileSync(FILE, 'utf-8')) as unknown);
  } catch {
    return null;
  }
  if (!data) return null;
  const conf = confirmedStages();
  return { ...data, stocks: data.stocks.map(s => ({ ...s, stage: conf.get(s.ticker) ?? s.stage })) };
}
