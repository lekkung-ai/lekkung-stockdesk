// ส่วนที่พับไว้ กดเปิดเมื่ออยากดู (หน้าหุ้น) · ใช้ <details> ของ browser จึงกดด้วยคีย์บอร์ดได้เอง
import type { ReactNode } from 'react';

export default function StockFold({ label, children, testId, className = '' }: { label: ReactNode; children: ReactNode; testId?: string; className?: string }) {
  return (
    <details className={`group/fold ${className}`} data-testid={testId}>
      <summary className="flex min-h-11 cursor-pointer select-none list-none items-center gap-2 text-[15px] font-medium text-[#a5b2ff] hover:text-white [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="w-3.5 text-[19px] leading-none group-open/fold:hidden">+</span>
        <span aria-hidden className="hidden w-3.5 text-[19px] leading-none group-open/fold:inline">–</span>
        {label}
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  );
}
