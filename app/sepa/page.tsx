import path from 'path';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { loadReportBar } from '@/lib/reportCardBarData';
import SepaClient from './SepaClient';

// server component บาง ๆ: อ่าน rs7_bear_leaders.json ตอน build ด้วย readJsonFile (path literal · เหมือน MarketLightBarServer)
// ไฟล์หาย / เสีย = ไม่มีป้ายผู้นำตอนตลาดลง · ไม่ทำ build ล้ม · ตัวหน้าอยู่ใน SepaClient (client component)
export default function SepaPage() {
  const bearRaw = readJsonFile(path.join(process.cwd(), 'data', 'scans', 'rs7_bear_leaders.json'));
  return <SepaClient bearRaw={bearRaw} reportBar={loadReportBar('sepa')} />;
}
