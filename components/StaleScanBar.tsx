'use client';

// แถบเหลืองบนสุดทุกหน้า เมื่อข้อมูลสแกนที่ฝังมากับ build ค้างกว่าวันสแกนที่ควรมี (lib/staleScan.ts)
// ตัดสินในเบราว์เซอร์ตอนคนเปิดดู จึงทำงานได้แม้ deploy ล้มและเว็บค้างเวอร์ชันเก่า
// (1–3 ธ.ค. 2026: deploy ล้ม 2 วันโดยไม่มีใครรู้) — ไม่ fetch อะไร ใช้แค่ generated_at ที่ build ฝังไว้
//
// ประเมินหลัง mount เท่านั้น: server/hydration snapshot = false → ไม่มี hydration mismatch
// (หน้า prerender ตอน build ใช้เวลาของ build ไม่ได้)
//
// แถบเดียวต่อหน้า: StaleDataBanner (แถบเหลืองรายสแกน) ซ่อนตัวเองเมื่อแถบนี้แสดงอยู่

import { useSyncExternalStore } from 'react';
import { isScanStale, scanDateOf } from '@/lib/staleScan';
import { newestScanGeneratedAt } from '@/lib/scanGeneratedAt';

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const RECHECK_MS = 5 * 60 * 1000; // เปิดหน้าค้างไว้ข้าม 18:45 ก็เตือนเอง

export function thaiScanLabel(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${parseInt(d)} ${MONTHS[parseInt(m) - 1]} ${parseInt(y) + 543}`;
}

function subscribe(onChange: () => void): () => void {
  const id = setInterval(onChange, RECHECK_MS);
  return () => clearInterval(id);
}

/** true เมื่อ generated_at ค้าง (เฉพาะฝั่ง client หลัง mount — ตอน SSR/hydrate เป็น false เสมอ) */
export function useIsScanStale(generatedAt: string | null | undefined): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isScanStale(generatedAt, Date.now()),
    () => false,
  );
}

export default function StaleScanBar() {
  const newest = newestScanGeneratedAt();
  const stale = useIsScanStale(newest);
  const scan = scanDateOf(newest);
  if (!stale || !scan) return null;
  return (
    <div
      role="alert"
      data-testid="stale-scan-bar"
      className="flex items-center gap-2 bg-amber-500/10 border-b border-amber-500/30 text-amber-400 text-label px-4 py-2 flex-shrink-0"
    >
      <span className="text-[14px]">⚠</span>
      <span>ข้อมูลค้างจากสแกน {thaiScanLabel(scan)} — เว็บอาจ deploy ไม่สำเร็จหรือ pipeline ไม่ได้รัน</span>
    </div>
  );
}
