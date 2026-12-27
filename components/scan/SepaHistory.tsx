'use client';

// ประวัติสแกน SEPA — โหลดเป็น chunk แยกเฉพาะตอนเปิด "ย้อนหลัง"
import ScanHistoryView from '@/components/ScanHistoryView';
import { sepaHistory } from '@/lib/scanHistoryData/sepa';

export default function SepaHistory({ initialTicker }: { initialTicker?: string | null }) {
  return <ScanHistoryView data={sepaHistory} initialTicker={initialTicker} />;
}
