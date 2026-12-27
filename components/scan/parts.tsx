// ชิ้นเล็กที่ใช้ร่วมกันใน /scanner และ /scan-desk
import type { ReactNode } from 'react';
import { extent, linePath } from '@/lib/scanDesk';
import { useDated } from './day';
import type { ChipColor } from '@/lib/quantScanner';
import { PLAN_LABEL, type PlanChip } from '@/lib/strategyPage';
import { stageCls } from '@/components/StrategyTable';

export const CARD = 'rounded-xl border border-white/[0.07] bg-[#13161e]';
export const BTN = 'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-white/20 px-3.5 text-body text-ink transition-colors hover:bg-white/5';
export const ON_BTN = 'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-ink bg-ink px-3.5 text-body text-[#0d0f15]';
export const MAIN_BTN = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg bg-[#8e90ff] px-4 text-body font-semibold text-[#0d0f15] transition-colors hover:bg-[#a9abff]';
export const LINK = 'whitespace-nowrap text-[#6fb1f5] hover:underline';
export const upDown = (v: number | null) => (v == null || v === 0 ? 'text-meta' : v > 0 ? 'text-emerald-400' : 'text-rose-400');

/** ราคาที่แสดง: สด ถ้าดึงได้ · ไม่ได้ = ราคาปิดของสแกน (สีจาง) */
export interface LivePrice { price: number | null; chg: number | null; faded: boolean; title: string; /** ราคาสดที่ดึงได้จริง + เวลา · ดึงไม่ได้ = null */ real?: { price: number; at: string } | null }
export const priceCls = (l: LivePrice) => `font-semibold ${l.faded ? 'text-[#7dd3fc]/60' : 'text-[#7dd3fc]'}`;

/** หัวคอลัมน์ราคา (กดแล้วเรียงตาม % วันนี้) */
export const PriceHead = () => <><span className="max-md:hidden">ราคา · % วันนี้</span><span className="md:hidden">ราคา · %</span></>;

export function New() {
  const d = useDated();
  return <span className="text-label font-semibold text-emerald-400" title={d('เพิ่งติดวันนี้ ไม่ติดในวันก่อนหน้า')}>NEW</span>;
}

export function StageBadge({ stage }: { stage: string | null }) {
  return stage ? <span className={`shrink-0 rounded px-1.5 text-label font-semibold ${stageCls(stage)}`}>{stage}</span> : null;
}

export const CHIP_CLS: Record<ChipColor, string> = {
  green: 'bg-[#00a888]/20 text-[#5eead4] border-[#00a888]/50',
  yellow: 'bg-[#e9b93a]/15 text-[#f6d57a] border-[#e9b93a]/45',
  gray: 'bg-white/[0.05] text-white/60 border-white/10',
};

/** ป้ายกลยุทธ์ · full = พร้อมสถานะ */
export function PlanTag({ c, full = false }: { c: PlanChip; full?: boolean }) {
  const d = useDated();
  return (
    <span data-key={c.key} data-color={c.color} title={d(`${PLAN_LABEL[c.key]} · ${c.status}`)} className={`rounded-md border px-2 py-0.5 text-label ${full ? '' : 'whitespace-nowrap'} ${CHIP_CLS[c.color]}`}>
      <b className="font-semibold">{PLAN_LABEL[c.key]}</b>{full && ` ${d(c.short)}`}
    </span>
  );
}
export function FormulaTag({ label }: { label: string }) {
  return <span className="whitespace-nowrap rounded-md border border-dashed border-[#8e90ff]/50 px-2 py-0.5 text-label font-semibold text-[#dcdcff]">{label}</span>;
}

/** เส้นแนวโน้ม 3 เดือน (หุ้นที่มีแค่กราฟย่อ = ราว 30 วัน) */
export function Trend({ closes, className = '' }: { closes: (number | null)[]; className?: string }) {
  const p = closes.slice(-63), e = extent(p), known = p.filter((x): x is number => x != null);
  return (
    <svg viewBox="0 0 64 22" className={`h-[22px] w-full ${className}`} aria-hidden="true">
      {e && <path d={linePath(p, i => 1 + (i * 62) / Math.max(1, p.length - 1), x => 20 - ((x - e[0]) / (e[1] - e[0] || 1)) * 18)} fill="none" stroke={known[known.length - 1] >= known[0] ? '#34d399' : '#fb7185'} strokeWidth={1.4} strokeLinejoin="round" />}
    </svg>
  );
}

/** กล่องลอย (ตัวกรอง / วิธีอ่าน / ไฟตลาด / สูตรอื่น) · เปิดได้ทีละกล่อง · Esc และกดนอกกล่องปิดที่ ScanPage */
export const MENU_PANEL = 'absolute top-full z-30 mt-1.5 max-h-[70vh] overflow-auto rounded-xl border border-white/20 bg-[#1a1e28] text-ink shadow-2xl max-md:fixed max-md:inset-x-4 max-md:top-16 max-md:mt-0 max-md:max-h-[calc(100dvh-90px)]';
export function Pop({ name, open, onToggle, label, cls, panelCls, testId, panelTestId, children, className = '' }: { name: string; open: boolean; onToggle: () => void; label: ReactNode; cls: string; panelCls: string; testId?: string; panelTestId?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`relative flex-none ${className}`} data-pop-root={name}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={cls} data-testid={testId} data-pop-btn={name}>{label}</button>
      {open && <div className={panelCls} data-testid={panelTestId}>{children}</div>}
    </div>
  );
}
