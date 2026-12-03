'use client';

import { useIsScanStale } from '@/components/StaleScanBar';
import { newestScanGeneratedAt } from '@/lib/scanGeneratedAt';

// Yellow warning shown on every scan page when its own data is more than 1
// business day old - so a frozen pipeline (the 2026-07-14/15 incident: no
// new scan data for 2 days with nothing on the page hinting at it) is
// visible the moment the page loads instead of only being noticed by
// someone comparing dates by hand.

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function isoToThaiLabel(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${parseInt(d)} ${MONTHS[parseInt(m) - 1]} ${parseInt(y) + 543}`;
}

export default function StaleDataBanner({ generatedAt, missing = false }: { generatedAt: string | null; missing?: boolean }) {
  // แถบรายสแกน (เหลือง) ขึ้นเฉพาะตอนสแกนนี้ค้างแต่ภาพรวมยังสด — ถ้าทั้งเว็บค้าง แถบบนสุด (StaleScanBar)
  // บอกอยู่แล้ว ไม่ให้ซ้อน 2 แถบ · ตัดสินหลัง mount ด้วยกฎเดียวกัน (lib/staleScan.ts: 18:45 + วันหยุด SET)
  const globalStale = useIsScanStale(newestScanGeneratedAt());
  const ownStale = useIsScanStale(generatedAt);
  // missing = scan ถูก drop-guard ข้ามเขียนรอบนี้ (scanner ล่ม) → เตือนแรงสุด
  // ต้องเช็คก่อน generatedAt เพราะตอน missing ค่า generatedAt จะเป็น null อยู่แล้ว
  // (ไม่งั้นจะ return null เงียบ = บั๊กเดิมที่ guard สร้างขึ้น)
  if (missing) {
    return (
      <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/40 text-rose-400 text-label px-4 py-2.5 rounded-xl">
        <span className="text-[14px]">⚠</span>
        <span>ข้อมูลไม่อัปเดตรอบล่าสุด — scanner อาจล่ม กำลังแสดงข้อมูลเดิม</span>
      </div>
    );
  }
  if (!generatedAt || !ownStale || globalStale) return null;

  return (
    <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-label px-4 py-2.5 rounded-xl">
      <span className="text-[14px]">⚠</span>
      <span>ข้อมูลล่าสุด {isoToThaiLabel(generatedAt.slice(0, 10))} — pipeline อาจมีปัญหา</span>
    </div>
  );
}
