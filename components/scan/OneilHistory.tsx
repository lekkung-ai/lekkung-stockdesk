'use client';

// ประวัติสแกน CAN SLIM — โหลดเป็น chunk แยกเฉพาะตอนเปิด "ย้อนหลัง"
import ScanHistoryView from '@/components/ScanHistoryView';
import { oneilHistory } from '@/lib/scanHistoryData/oneil';

export default function OneilHistory({ initialTicker }: { initialTicker?: string | null }) {
  return <ScanHistoryView data={oneilHistory} initialTicker={initialTicker} />;
}
