import path from 'path';
import MarketLightBar from '@/components/MarketLightBar';
import { readOverview, thaiShortDate } from '@/lib/overviewData';
import { readJsonFile } from '@/lib/quantScannerFiles';

// แถบตลาดบนสุดของหน้ากลยุทธ์ (server component อยู่ใน layout) · อ่าน overview.json ด้วย path literal ตอน build · ไม่มีไฟล์ → ไม่แสดงแถบ
export default function MarketLightBarServer() {
  const ov = readOverview(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'overview.json')));
  if (!ov.light) return null;
  return (
    <div className="px-4 pt-4 md:px-6 md:pt-6">
      <MarketLightBar light={ov.light} asOf={thaiShortDate(ov.asOf)} note="สภาวะตลาดไม่ตัดหุ้นออกจากรายการ" />
    </div>
  );
}
