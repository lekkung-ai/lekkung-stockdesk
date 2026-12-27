'use client';

// ตาราง "อีก N ตัว": หุ้นในไฟล์ของสูตรที่ไม่ขึ้นปุ่ม พร้อมเหตุผล · กดแถวไปหน้าหุ้น
import { useRouter } from 'next/navigation';
import type { ComponentProps } from 'react';
import FormulaTable from './FormulaTable';

export default function OthersPanel({ onBack, ...table }: Omit<ComponentProps<typeof FormulaTable>, 'onOpen'> & { onBack: () => void }) {
  const router = useRouter();
  return (
    <div className="space-y-2" data-testid="lk-panel-others">
      <button type="button" onClick={onBack} className="min-h-11 text-body text-[#6fb1f5] hover:underline" data-testid="lk-back">‹ กลับไปรายชื่อ</button>
      <FormulaTable {...table} onOpen={t => router.push(`/stock/${t}`)} />
    </div>
  );
}
