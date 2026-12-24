'use client';

// ประวัติสแกน Kell ทั้งก้อน — โหลดเป็น chunk แยกเฉพาะตอนเปิดแท็บ "ย้อนหลัง"
import ScanHistoryView from '@/components/ScanHistoryView';
import { kellHistory } from '@/lib/scanHistoryData/kell';

export default function KellHistoryView() {
  return <ScanHistoryView data={kellHistory} />;
}
