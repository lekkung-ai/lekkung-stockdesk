import { loadReportBar } from '@/lib/reportCardBarData';
import BreakoutClient from './BreakoutClient';

// server component บาง ๆ (static): ตัดตัวเลข Report Card ของสแกนนี้ตอน build · ตัวหน้าอยู่ใน BreakoutClient
export default function BreakoutPage() {
  return <BreakoutClient reportBar={loadReportBar('breakout')} />;
}
