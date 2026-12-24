import { loadReportBar } from '@/lib/reportCardBarData';
import OneilClient from './OneilClient';

// server component บาง ๆ (static): ตัดตัวเลข Report Card ของสแกนนี้ตอน build · ตัวหน้าอยู่ใน OneilClient
export default function OneilPage() {
  return <OneilClient reportBar={loadReportBar('oneil')} />;
}
