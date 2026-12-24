import rawCombined from '@/data/scans/combined.json';
import { buildNewListingMap, type NewListingFields } from '@/lib/newListing';
import NewListingBadgeView from './NewListingBadgeView';

const _c = rawCombined as unknown as NewListingFields[] | { data?: NewListingFields[] };
const NEW_LISTINGS = buildNewListingMap(Array.isArray(_c) ? _c : _c.data);

/** ป้าย "IPO · N วัน" ข้างชื่อหุ้นที่มีข้อมูลราคาไม่ถึง 200 วัน (ยังไม่มี RS / stage) · ไม่ใช่ → ไม่แสดงอะไร */
export default function NewListingBadge({ ticker, className = '' }: { ticker: string; className?: string }) {
  return <NewListingBadgeView days={NEW_LISTINGS.get(ticker)} className={className} />;
}
