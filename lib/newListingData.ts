// server: ตัด combined.json เหลือเฉพาะหุ้น IPO (ไม่กี่ตัว) ให้ layout ส่งเข้า client
import rawCombined from '../data/scans/combined.json';
import { buildNewListingMap, type NewListingFields } from './newListing';

const c = rawCombined as unknown as NewListingFields[] | { data?: NewListingFields[] };

export function newListingEntries(): [string, number][] {
  return [...buildNewListingMap(Array.isArray(c) ? c : c.data)];
}
