import { PENDING_TITLE, pendingLabel, type StagePending } from '@/lib/stageConfirm';

/** ป้ายเล็ก "รอยืนยัน Bull 2/3" — แสดงเมื่อ Stage_Pending ไม่ว่าง (Stage ที่แสดงยังเป็นค่าที่ยืนยันเดิม) */
export function StagePendingBadge({ pending, className = '' }: { pending: StagePending | null; className?: string }) {
  if (!pending) return null;
  return (
    <span
      title={PENDING_TITLE}
      data-testid="stage-pending"
      className={`inline-flex items-center whitespace-nowrap rounded border border-dashed border-white/25 px-1.5 text-[12px] leading-5 text-white/60 ${className}`}
    >
      {pendingLabel(pending)}
    </span>
  );
}
