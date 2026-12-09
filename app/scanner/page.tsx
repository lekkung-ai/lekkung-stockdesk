import { Suspense } from 'react';
import { loadQuantScanner } from '@/lib/quantScannerData';
import ScannerClient from './ScannerClient';

// static ○: อ่าน data/scans/*.json ตอน build (lib/quantScannerData) · ไฟล์ไหนไม่มี → ว่าง หน้ายังขึ้น
// Suspense: ScannerClient อ่าน ?tab= (useSearchParams) — ไม่มี Suspense หน้าจะหลุดจาก static
export default function QuantScannerPage() {
  return (
    <Suspense fallback={null}>
      <ScannerClient data={loadQuantScanner()} />
    </Suspense>
  );
}
