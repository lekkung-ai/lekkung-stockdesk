import { loadQuantScanner } from '@/lib/quantScannerData';
import ScannerClient from './ScannerClient';

// static ○: อ่าน data/scans/*.json ตอน build (lib/quantScannerData) · ไฟล์ไหนไม่มี → ว่าง หน้ายังขึ้น
export default function QuantScannerPage() {
  return <ScannerClient data={loadQuantScanner()} />;
}
