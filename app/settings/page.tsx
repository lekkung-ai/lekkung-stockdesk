import rawCombined from '@/data/scans/combined.json';
import SettingsClient from './SettingsClient';

const raw = rawCombined as unknown as { ticker: string }[] | { data: { ticker: string }[] };

// หน้า static ○ — server ส่งแค่รายชื่อหุ้นที่มีข้อมูลสแกน
export default function SettingsPage() {
  return <SettingsClient scanned={(Array.isArray(raw) ? raw : raw.data).map(c => c.ticker)} />;
}
