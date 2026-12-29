import { breadthConfig } from '@/lib/breadthData';
import { loadRs7 } from '@/lib/rs7Data';
import RsLeadersClient from './RsLeadersClient';

// static ○: อ่าน data/scans/rs7.json ตอน build (ไม่มีไฟล์ → data = null → หน้าขึ้นข้อความรอข้อมูล)
export default function RsLeadersPage() {
  const { ftd_min_gain_pct, ftd_window_start_day, ftd_window_end_day } = breadthConfig;
  return <RsLeadersClient data={loadRs7()} ftd={{ minGainPct: ftd_min_gain_pct, startDay: ftd_window_start_day, endDay: ftd_window_end_day }} />;
}
