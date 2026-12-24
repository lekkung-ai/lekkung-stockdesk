import { loadReportBar } from '@/lib/reportCardBarData';
import { loadKellPageData } from '@/lib/kellPageData';
import KellClient from './KellClient';

// server component บาง ๆ (static): ตัดตัวเลข Report Card ของสแกนนี้ตอน build · ตัวหน้าอยู่ใน KellClient
export default function KellPage() {
  return <KellClient reportBar={loadReportBar('kell')} data={loadKellPageData()} />;
}
