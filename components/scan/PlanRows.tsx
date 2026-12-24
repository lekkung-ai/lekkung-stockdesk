'use client';

// แถว "แผนตามกลยุทธ์": เฉพาะกลยุทธ์ที่ผ่าน + บรรทัด "ไม่ผ่าน: …" — ใช้ร่วมกันที่ /scanner และการ์ดของ /stock
import type { ReactNode } from 'react';
import { fmt } from '@/lib/scanDesk';
import { px } from '@/lib/scanList';
import { PLAN_LABEL, PLAN_ORDER, type PlanChip, type PlanKey } from '@/lib/strategyPage';
import { useDated } from './day';
import { PlanTag } from './parts';

/** cols = คลาสคอลัมน์ (/scanner ตามความกว้างจอ · /stock ตามความกว้างการ์ด) · below = บรรทัดเสริมใต้แถว */
export default function PlanRows({ chips, cols, below }: { chips: PlanChip[]; cols: string; below?: (key: PlanKey) => ReactNode }) {
  const d = useDated();
  const off = PLAN_ORDER.filter(k => !chips.some(c => c.key === k));
  return (
    <>
      {PLAN_ORDER.flatMap(k => chips.filter(c => c.key === k)).map(c => (
        <div key={c.key} className="border-t border-white/[0.06] py-2 first:border-t-0" data-plan-row={c.key}>
          <div className={`grid gap-x-4 gap-y-1 text-body text-white/85 ${cols}`}>
            <div><PlanTag c={c} /></div>
            <div>{d(c.status)}{c.note && <span className="block text-label text-meta">{d(c.note)}</span>}</div>
            <div>
              {c.entry != null && <><span className="text-label text-meta">{c.color === 'gray' ? 'pivot' : 'เข้า'}</span> {px(c.entry)}{c.toEntryPct != null && <span className="text-label text-meta"> {c.toEntryPct > 0 ? 'ราคายังต่ำกว่า' : 'ราคาสูงกว่า'} {fmt(Math.abs(c.toEntryPct))}%</span>}</>}
              {c.stop != null && <div><span className="text-label text-meta">คัท</span> <span className="text-[#f09595]">{px(c.stop)}</span></div>}
              {c.cutNote && <div className="text-label text-meta">{c.cutNote}</div>}
            </div>
            <div><span className="text-label text-meta">ทำต่อ</span> {d(c.next)}</div>
          </div>
          {below?.(c.key)}
        </div>
      ))}
      {off.length > 0 && <p className="border-t border-white/[0.06] py-2 text-body text-meta" data-testid="qs-plan-off">ไม่ผ่าน: {off.map(k => PLAN_LABEL[k]).join(', ')}</p>}
    </>
  );
}
