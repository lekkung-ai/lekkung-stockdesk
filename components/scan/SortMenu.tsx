'use client';

// ปุ่ม "เรียง: … ▾" ของรายชื่อ · แผงตัวเลือกกางในเนื้อหา (ไม่ลอย จึงไม่โดนกล่องรายชื่อตัด)
import type { PageId } from '@/lib/scanPages';
import { isDefaultSort, sortLabel, type Sort, type SortKey } from '@/lib/scanSort';

export interface SortProps { page: PageId; sort: Sort; options: SortKey[]; open: boolean; onToggle: () => void; onSort: (k: SortKey) => void }

export const arrow = (s: Sort) => (s.dir === 'asc' ? '↑' : '↓');

export function SortButton({ page, sort, open, onToggle, className = '' }: Omit<SortProps, 'options' | 'onSort'> & { className?: string }) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} data-testid="qs-sort" data-pop-btn="sort"
      className={`-my-[11px] inline-flex min-h-11 min-w-11 items-center justify-end whitespace-nowrap text-label text-[#6fb1f5] hover:underline ${className}`}>
      เรียง: {sortLabel(page, sort.sort)}{!isDefaultSort(sort) && ` ${arrow(sort)}`} ▾
    </button>
  );
}

export function SortPanel({ page, sort, options, open, onSort }: Omit<SortProps, 'onToggle'>) {
  if (!open) return null;
  return (
    <div className="flex flex-wrap gap-1.5 border-b border-white/[0.06] bg-[#181c26] px-3.5 py-2" role="group" aria-label="เรียงตาม" data-testid="qs-sort-panel">
      {options.map(k => (
        <button key={k} type="button" aria-pressed={sort.sort === k} onClick={() => onSort(k)} data-sort={k}
          className={`min-h-11 rounded-lg border px-2.5 text-label ${sort.sort === k ? 'border-[#8e90ff] bg-[#8e90ff]/15 text-white' : 'border-white/15 text-white/85 hover:bg-white/[0.06]'}`}>
          {sortLabel(page, k)}{sort.sort === k && ` ${arrow(sort)}`}
        </button>
      ))}
    </div>
  );
}
