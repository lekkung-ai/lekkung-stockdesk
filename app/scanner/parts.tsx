// ชิ้นเล็กที่ใช้ร่วมกันในหน้า /scanner
import type { ChipColor, QsChip } from '@/lib/quantScanner';
import { StrategyChip } from '@/components/StrategyPlanTable';
import { stageCls } from '@/components/StrategyTable';

export const CARD = 'rounded-xl border border-white/[0.07] bg-[#13161e]';
export const NO_ENTRY = 'ไม่มีจุดเข้า';
export const upDown = (v: number | null) => (v == null || v === 0 ? 'text-meta' : v > 0 ? 'text-emerald-400' : 'text-rose-400');

/** ราคาที่แสดง: สด ถ้าดึงได้ · ไม่ได้ = ราคาปิดของสแกน (สีจาง) */
export interface LivePrice { price: number | null; chg: number | null; faded: boolean; title: string }

export function New() {
  return <span className="text-label font-semibold text-emerald-400" title="เพิ่งติดสูตรคัดหุ้นวันนี้ ไม่ติดในวันก่อนหน้า">NEW</span>;
}

export function StageBadge({ stage }: { stage: string | null }) {
  return stage ? <span className={`shrink-0 rounded px-1.5 text-label font-semibold ${stageCls(stage)}`}>{stage}</span> : null;
}

const RANK: Record<ChipColor, number> = { green: 0, yellow: 1, gray: 2, blue: 2 };
const byColor = (chips: QsChip[]) => [...chips].sort((a, b) => RANK[a.color] - RANK[b.color]);

/** ป้ายกลยุทธ์ · room = ที่ว่าง (Lekkung Growth กว้างเท่า 2 ป้าย) ที่เหลือเป็น +n · ไม่ใส่ = แสดงครบ */
export function StrategyChips({ chips, room = Infinity }: { chips: QsChip[]; room?: number }) {
  const sorted = byColor(chips);
  const width = (list: QsChip[]) => list.reduce((n, c) => n + (c.key === 'lekkung' ? 2 : 1), 0);
  const shown = sorted.filter((_, i) => i === 0 || width(sorted.slice(0, i + 1)) <= room);
  const more = sorted.length - shown.length;
  return <>{shown.map(c => <StrategyChip key={c.key} c={c} />)}{more > 0 && <span className="text-label text-meta" title={sorted.map(c => c.status).join(' · ')}>+{more}</span>}</>;
}
