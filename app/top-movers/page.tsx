import { loadTopMoversData } from '@/lib/topMoversData';
import TopMoversClient from './TopMoversClient';

// หน้า static ○ — server ตัดข้อมูลสแกนตอน build แล้วส่งเฉพาะส่วนที่ตารางแสดง
export default function TopMoversPage() {
  return <TopMoversClient data={loadTopMoversData()} />;
}
