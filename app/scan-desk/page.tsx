import { Suspense } from 'react';
import { loadScanDesk } from '@/lib/scanDeskData';
import ScanDeskClient from './ScanDeskClient';

// static ○: อ่าน data/scans/ ตอน build (ไม่มี tv_scans.json → data = null → หน้าขึ้นข้อความรอข้อมูล)
// Suspense: ScanDeskClient อ่าน ?filter= ?view= ?adtv= ?ticker= (useSearchParams)
export default function ScanDeskPage() {
  return (
    <Suspense fallback={null}>
      <ScanDeskClient data={loadScanDesk()} />
    </Suspense>
  );
}
