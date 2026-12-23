// ชิ้นเล็กที่ใช้ร่วมกันใน /scanner และ /scan-desk
import type { ReactNode } from 'react';
import type { ChipColor } from '@/lib/quantScanner';
import { toggleMyStockSymbol } from '@/lib/myStocks';
import { extent, linePath } from '@/lib/scanDesk';
import { selFirst } from '@/lib/scanNotes';
import { useDated } from './day';
import { planNear, PLAN_LABEL, type PlanChip } from '@/lib/strategyPage';
import type { ScanStock } from '@/lib/scanPages';
import { CHIP_CLS } from '@/components/StrategyPlanTable';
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

export function New() {
  const d = useDated();
  return <span className="text-label font-semibold text-emerald-400" title={d('เพิ่งติดวันนี้ ไม่ติดในวันก่อนหน้า')}>NEW</span>;
}

export function StageBadge({ stage }: { stage: string | null }) {
  return stage ? <span className={`shrink-0 rounded px-1.5 text-label font-semibold ${stageCls(stage)}`}>{stage}</span> : null;
}

const RANK: Record<ChipColor, number> = { green: 0, yellow: 1, gray: 2, blue: 2 };
const byColor = (chips: PlanChip[]) => [...chips].sort((a, b) => RANK[a.color] - RANK[b.color]);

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

/** ป้ายของหุ้น: กลยุทธ์ (scanner) หรือสูตร (desk) · first = ที่เลือกอยู่ (ขึ้นก่อนเสมอ) · room = แสดงกี่ป้าย ที่เหลือเป็น +n · ไม่ใส่ = ครบพร้อมสถานะ */
export function Tags({ s, labels, room, first = '' }: { s: ScanStock; labels: Record<string, string>; room?: number; first?: string }) {
  const chips = selFirst(byColor(s.chips), c => c.key, first);
  const tags: [string, ReactNode][] = chips.length
    ? chips.map(c => [PLAN_LABEL[c.key], <PlanTag key={c.key} c={c} full={room == null} />])
    : selFirst(s.keys, k => k, first).map(k => [labels[k], <FormulaTag key={k} label={labels[k]} />]);
  const n = room ?? tags.length, rest = tags.slice(n);
  return <>{tags.slice(0, n).map(t => t[1])}{rest.length > 0 && <span className="text-label text-meta" title={rest.map(t => t[0]).join(', ')} data-testid="qs-more">+{rest.length}</span>}</>;
}
/** บรรทัด "ใกล้จุดเข้า / สถานะ" ของหน้า scanner */
export const nearOf = (s: ScanStock, sel: string) => planNear(s.chips, sel);

/** เส้นแนวโน้ม 3 เดือน (หุ้นที่มีแค่กราฟย่อ = ราว 30 วัน) */
export function Trend({ closes, className = '' }: { closes: (number | null)[]; className?: string }) {
  const p = closes.slice(-63), e = extent(p), known = p.filter((x): x is number => x != null);
  return (
    <svg viewBox="0 0 64 22" className={`h-[22px] w-full ${className}`} aria-hidden="true">
      {e && <path d={linePath(p, i => 1 + (i * 62) / Math.max(1, p.length - 1), x => 20 - ((x - e[0]) / (e[1] - e[0] || 1)) * 18)} fill="none" stroke={known[known.length - 1] >= known[0] ? '#34d399' : '#fb7185'} strokeWidth={1.4} strokeLinejoin="round" />}
    </svg>
  );
}

export function SaveStar({ ticker, saved }: { ticker: string; saved: boolean }) {
  return (
    <button type="button" aria-pressed={saved} aria-label={`เก็บไว้ดู ${ticker}`} title={saved ? 'อยู่ใน My Stocks แล้ว (กดเพื่อเอาออก)' : 'เพิ่มเข้า My Stocks'}
      onClick={ev => { ev.stopPropagation(); toggleMyStockSymbol(ticker); }}
      className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg text-section hover:bg-white/10 ${saved ? 'text-[#a9abff]' : 'text-white/45'}`}>{saved ? '★' : '☆'}</button>
  );
}
