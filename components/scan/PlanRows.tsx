'use client';

// แถว "แผนตามกลยุทธ์": เฉพาะกลยุทธ์ที่ผ่าน + บรรทัด "ไม่ผ่าน: …" — ใช้ร่วมกันที่ /scanner และการ์ดของ /stock
import type { ReactNode } from 'react';
import { fmt } from '@/lib/scanDesk';
import { px } from '@/lib/scanList';
import { RS7_LIMIT_LABEL, RS7_LIMIT_NOTE } from '@/lib/rs7Study';
import { livePassed, passedText, rs7LimitOf, PLAN_LABEL, PLAN_ORDER, type PlanChip, type PlanKey } from '@/lib/strategyPage';
import { useDated } from './day';
import { PlanTag } from './parts';

interface Props {
  chips: PlanChip[];
  /** คลาสคอลัมน์ (/scanner ตามความกว้างจอ · /stock ตามความกว้างการ์ด) */
  cols: string;
  /** วันที่สแกน (ข้อความ) · ราคาปิดของสแกน · ราคาสดที่ดึงได้จริง (ไม่มี = null) */
  date: string | null;
  close: number | null;
  live: number | null;
  /** บรรทัดเสริมใต้แถว · แถวที่กล่องข้างล่างบอกแทน note แล้ว → hideNote */
  below?: (key: PlanKey) => ReactNode;
  hideNote?: (key: PlanKey) => boolean;
  /** กดป้ายกลยุทธ์ = เลือกกลยุทธ์นั้น (/scanner) */
  onTag?: (key: PlanKey) => void;
}

export default function PlanRows({ chips, cols, date, close, live, below, hideNote, onTag }: Props) {
  const d = useDated();
  const off = PLAN_ORDER.filter(k => !chips.some(c => c.key === k));
  return (
    <>
      {PLAN_ORDER.flatMap(k => chips.filter(c => c.key === k)).map(c => {
        // ราคาสดถึงจุดเข้าแล้วแต่ราคาปิดสแกนยังต่ำกว่า (ชิปเหลือง) → ไม่แสดงระยะ
        const passed = livePassed([c], c.key, close, live), limit = rs7LimitOf(c);
        return (
        <div key={c.key} className="border-t border-white/[0.06] py-2 first:border-t-0" data-plan-row={c.key}>
          <div className={`grid gap-x-4 gap-y-1 text-body text-white/85 ${cols}`}>
            <div>{onTag ? <button type="button" onClick={() => onTag(c.key)} data-tag={c.key} title={`เลือก ${PLAN_LABEL[c.key]}`} className="-my-2.5 inline-flex min-h-11 min-w-11 items-center rounded-md hover:brightness-125"><PlanTag c={c} /></button> : <PlanTag c={c} />}</div>
            <div>{d(c.status)}{c.note && !hideNote?.(c.key) && <span className="block text-label text-meta">{d(c.note)}</span>}</div>
            <div>
              {c.entry != null && <><span className="text-label text-meta">{c.color === 'gray' ? 'pivot' : 'เข้า'}</span> {px(c.entry)}{!passed && c.toEntryPct != null && <span className="text-label text-meta" data-testid="plan-away"> {c.toEntryPct === 0 ? 'ราคาเท่ากับจุดเข้า' : `${c.toEntryPct > 0 ? 'ราคายังต่ำกว่า' : 'ราคาสูงกว่า'} ${fmt(Math.abs(c.toEntryPct))}%`}{date && ` จากราคาปิด ${date}`}</span>}</>}
              {passed && <div className="text-label text-amber-300" data-testid="plan-passed">{passedText(passed)}</div>}
              {c.stop != null && <div><span className="text-label text-meta">คัท</span> <span className="text-[#f09595]">{px(c.stop)}</span></div>}
              {limit != null ? (
                <div data-testid="plan-limit">
                  <div className="text-[#c4b5fd]"><span className="text-label">{RS7_LIMIT_LABEL}</span> {px(limit)}</div>
                  <div className="text-label text-meta">{RS7_LIMIT_NOTE}</div>
                </div>
              ) : c.cutNote && <div className="text-label text-meta">{c.cutNote}</div>}
            </div>
            <div><span className="text-label text-meta">ทำต่อ</span> {d(c.next)}</div>
          </div>
          {below?.(c.key)}
        </div>
        );
      })}
      {off.length > 0 && <p className="border-t border-white/[0.06] py-2 text-body text-meta" data-testid="qs-plan-off">ไม่ผ่าน: {off.map(k => PLAN_LABEL[k]).join(', ')}</p>}
    </>
  );
}
