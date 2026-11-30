import type { Metadata } from 'next';
import KbDataProvider from '@/components/KbDataProvider';
import { loadKbData } from '@/lib/knowledge/rsKbLoad';

export const metadata: Metadata = { title: 'Knowledge Base' };

// static ○: อ่าน data/scans (rs7 / luk / report_card_events) ตอน build → แท็บ RS Leaders / Martin Luk ใช้ตัวเลขจริง · ไม่มีไฟล์ = ไม่แสดงตัวเลข
export default function Layout({ children }: { children: React.ReactNode }) {
  return <KbDataProvider value={loadKbData()}>{children}</KbDataProvider>;
}
