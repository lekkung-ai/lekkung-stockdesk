// ชิ้นเล็กที่ใช้ร่วมกันในหน้า /scanner
import { STRATEGY_LABEL, type ChipColor, type QsChip } from '@/lib/quantScanner';
import { toggleMyStockSymbol } from '@/lib/myStocks';
import { extent, linePath, type DeskScan } from '@/lib/scanDesk';
import { CHIP_CLS, StrategyChip } from '@/components/StrategyPlanTable';
import { stageCls } from '@/components/StrategyTable';

export const CARD = 'rounded-xl border border-white/[0.07] bg-[#13161e]';
export const NO_ENTRY = 'ไม่มีจุดเข้า';
export const upDown = (v: number | null) => (v == null || v === 0 ? 'text-meta' : v > 0 ? 'text-emerald-400' : 'text-rose-400');

/** ราคาที่แสดง: สด ถ้าดึงได้ · ไม่ได้ = ราคาปิดของสแกน (สีจาง) */
export interface LivePrice { price: number | null; chg: number | null; faded: boolean; title: string }

export function New() {
  return <span className="text-label font-semibold text-emerald-400" title="เพิ่งติดวันนี้ ไม่ติดในวันก่อนหน้า">NEW</span>;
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
  return <>{shown.map(c => <StrategyChip key={c.key} c={c} />)}{more > 0 && <span className="text-label text-meta" title={sorted.slice(shown.length).map(c => `${STRATEGY_LABEL[c.key]}: ${c.status}`).join('\n')} data-testid="qs-more">+{more}</span>}</>;
}

/** สถานะสั้นบนป้าย: RS-7 ตัดชื่อแบบออกและไม่ซ้ำ (ข้อความเต็มอยู่ใน title และในแผน) */
const shortStatus = (c: QsChip) => (c.key === 'rs7' ? [...new Set(c.status.replace(/ \(แบบ [^)]*\)/g, '').split(' · '))].join(' · ') : c.status);

/** ป้ายครบทุกกลยุทธ์พร้อมสถานะ (ตาราง / รายชื่อมือถือ / หัวรายละเอียด) */
export function StatusChips({ chips }: { chips: QsChip[] }) {
  return (
    <span className="flex flex-wrap gap-1" data-testid="qs-status-chips">
      {byColor(chips).map(c => (
        <span key={c.key} data-key={c.key} data-color={c.color} title={`${STRATEGY_LABEL[c.key]} · ${c.status}`} className={`rounded-md border px-2 py-0.5 text-label ${CHIP_CLS[c.color]}`}>
          <b className="font-semibold">{STRATEGY_LABEL[c.key]}</b> {shortStatus(c)}
        </span>
      ))}
    </span>
  );
}

export function FormulaTags({ scans, all }: { scans: string[]; all: DeskScan[] }) {
  return <>{all.filter(s => scans.includes(s.id)).map(s => <span key={s.id} className="whitespace-nowrap rounded-md border border-dashed border-[#8e90ff]/50 px-2 py-0.5 text-label font-semibold text-[#dcdcff]">{s.label}</span>)}</>;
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

export function SaveStar({ ticker, saved }: { ticker: string; saved: boolean }) {
  return (
    <button type="button" aria-pressed={saved} aria-label={`เก็บไว้ดู ${ticker}`} title={saved ? 'อยู่ใน My Stocks แล้ว (กดเพื่อเอาออก)' : 'เพิ่มเข้า My Stocks'}
      onClick={ev => { ev.stopPropagation(); toggleMyStockSymbol(ticker); }}
      className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg text-section hover:bg-white/10 ${saved ? 'text-[#a9abff]' : 'text-white/45'}`}>{saved ? '★' : '☆'}</button>
  );
}
