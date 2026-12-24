import { newListingLabel } from '@/lib/newListing';

/** หน้าตาป้าย "IPO · N วัน" · days มาจากผู้เรียก (/stock ส่งจาก server) — ไม่ import ไฟล์ข้อมูล · null → ไม่แสดงอะไร */
export default function NewListingBadgeView({ days, className = '' }: { days: number | null | undefined; className?: string }) {
  if (days == null) return null;
  return (
    <span
      className={`inline-flex items-center px-1.5 py-px rounded border border-white/20 bg-white/[0.07] text-[10px] font-semibold text-white/70 whitespace-nowrap align-middle ${className}`}
      title={`หุ้นจดทะเบียนใหม่ — มีข้อมูลราคา ${days} วันทำการ · ตัวชี้วัดที่ต้องใช้ข้อมูลยาวกว่านี้ (เช่น EMA200 / 52W / RS) จะเป็น —`}
      data-testid="new-listing-badge"
    >
      {newListingLabel(days)}
    </span>
  );
}
