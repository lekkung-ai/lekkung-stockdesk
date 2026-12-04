// ป้ายสถานะของ RS-7: ชื่อไทย · จุดซื้อมี ⭐ · tooltip = ความหมาย + "(ป้ายของระบบ ไม่ใช่คำของ Minervini)"
// สถานะที่ไม่รู้จัก → แสดงรหัสเดิม · ตารางชื่ออยู่ lib/rcNames.ts ที่เดียว (ไม่มี hook → ใช้ได้ทั้ง server/client)
import { statusLabel, statusTip } from '@/lib/rcNames';

export default function StatusLabel({ status, className = '' }: { status: string; className?: string }) {
  const tip = statusTip(status);
  return (
    <span className={className} title={tip || undefined} data-status={status}>
      {statusLabel(status)}
    </span>
  );
}
