import type { Metadata } from 'next';
import { Suspense } from 'react';
import ScanPage from '@/components/scan/ScanPage';
import { loadScanPage } from '@/lib/scanPagesData';

export const metadata: Metadata = { title: 'Lekkung Stock Scanner' };

// static ○: หน้าเดียวกับ /scanner แต่เป็นหุ้นที่ติดสูตรคัดหุ้น 9 สูตร
export default function ScanDeskPage() {
  return <Suspense fallback={null}><ScanPage data={loadScanPage('desk')} /></Suspense>;
}
