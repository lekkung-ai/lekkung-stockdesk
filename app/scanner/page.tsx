import { Suspense } from 'react';
import ScanPage from '@/components/scan/ScanPage';
import { loadScanPage } from '@/lib/scanPagesData';

// static ○: อ่าน data/scans/*.json ตอน build (lib/scanPagesData) · ไฟล์ไหนไม่มี → ว่าง หน้ายังขึ้น
// Suspense: ScanPage อ่าน URL (useSearchParams) — ไม่มี Suspense หน้าจะหลุดจาก static
export default function QuantScannerPage() {
  return <Suspense fallback={null}><ScanPage data={loadScanPage('scanner')} /></Suspense>;
}
