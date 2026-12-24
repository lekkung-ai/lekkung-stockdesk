'use client';

import { useContext } from 'react';
import NewListingBadgeView from './NewListingBadgeView';
import { NewListingContext } from './NewListingContext';

/** ป้าย "IPO · N วัน" ข้างชื่อหุ้นที่มีข้อมูลราคาไม่ถึง 200 วัน (ยังไม่มี RS / stage) · ไม่ใช่ → ไม่แสดงอะไร */
export default function NewListingBadge({ ticker, className = '' }: { ticker: string; className?: string }) {
  return <NewListingBadgeView days={useContext(NewListingContext).get(ticker)} className={className} />;
}
