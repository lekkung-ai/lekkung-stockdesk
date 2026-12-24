import { loadFundScans } from '@/lib/fundsData';
import FundsClient from './FundsClient';

// หน้า static ○ — server ตัดข้อมูลสแกนของกองทุน / REIT ตอน build
export default function FundsPage() {
  return <FundsClient scans={loadFundScans()} />;
}
