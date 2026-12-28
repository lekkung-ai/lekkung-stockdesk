'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { BOTH_UP_TIP, TF_NOTE } from '@/lib/stageCompare';

export type Timeframe = 'day' | 'week';
export const parseTf = (v: string | null): Timeframe => (v === 'week' ? 'week' : 'day');

/** สลับรายวัน / รายสัปดาห์ (?tf=week) · stage / sort / page ของอีกโหมดถูกล้าง เหลือเฉพาะ type และ up ที่ใช้ร่วมกัน */
export function tfHref(current: URLSearchParams, tf: Timeframe): string {
  const q = new URLSearchParams();
  if (tf === 'week') q.set('tf', 'week');
  for (const k of ['type', 'up']) { const v = current.get(k); if (v) q.set(k, v); }
  const qs = q.toString();
  return qs ? `/market-stage?${qs}` : '/market-stage';
}

export function TimeframeSwitch({ tf }: { tf: Timeframe }) {
  const router = useRouter(), params = useSearchParams();
  return (
    <div className="space-y-1" data-testid="ms-tf">
      <div className="inline-flex gap-0.5 rounded-xl border border-white/[0.07] bg-[#13161e] p-0.5">
        {([['day', 'รายวัน'], ['week', 'รายสัปดาห์']] as const).map(([k, label]) => (
          <button key={k} type="button" data-tf={k} aria-pressed={tf === k}
            onClick={() => { if (k !== tf) router.replace(tfHref(new URLSearchParams(params.toString()), k), { scroll: false }); }}
            className={`min-h-11 rounded-lg px-5 text-body font-semibold transition-colors ${tf === k ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white'}`}>
            {label}
          </button>
        ))}
      </div>
      <p className="text-label text-meta">{TF_NOTE[tf]}</p>
    </div>
  );
}

export function BothUpButton({ n, on, onToggle }: { n: number; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onToggle} title={BOTH_UP_TIP} data-testid="ms-both-up"
      className={`min-h-11 rounded-lg border px-3 text-label font-medium transition-colors ${on ? 'border-[#1D9E75]/50 bg-[#1D9E75]/15 text-[#5eead4]' : 'border-white/[0.09] bg-white/[0.04] text-white/60 hover:text-white'}`}>
      ขาขึ้นทั้งสองแบบ {n}
    </button>
  );
}
