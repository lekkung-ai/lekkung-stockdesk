import { loadReportBar } from '@/lib/reportCardBarData';
import LekkungClient from './LekkungClient';

// server component บาง ๆ (static): ตัดตัวเลข Report Card ของสแกนนี้ตอน build · ตัวหน้าอยู่ใน LekkungClient
export default function LekkungPage() {
  return <LekkungClient reportBar={loadReportBar('lekkung_growth')} />;
}
