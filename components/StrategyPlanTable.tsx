// ตาราง "แผนตามกลยุทธ์" — ใช้ร่วมกันที่รายละเอียดหุ้นของ /scanner และการ์ดในหน้า /stock/[ticker]
// แสดงอย่างเดียว: ป้าย / จุดเข้า / คัท / ทำอะไรต่อ มาจาก lib/quantScanner (กฎชุดเดียว)
// คัท: SEPA = VCP_Stop จาก sepa.json (pipeline คิด) · กลยุทธ์อื่น "—" (รอ refactor)
import type { ReactNode } from 'react';
import {
  STRATEGY_LABEL, chipLabel, cutNote, nextStepText, type ChipColor, type QsChip, type StrategyKey,
} from '@/lib/quantScanner';

export const CHIP_CLS: Record<ChipColor, string> = {
  green: 'bg-[#00a888]/20 text-[#5eead4] border-[#00a888]/50',
  yellow: 'bg-[#e9b93a]/15 text-[#f6d57a] border-[#e9b93a]/45',
  gray: 'bg-white/[0.05] text-white/60 border-white/10',
  blue: 'bg-[#338ced]/20 text-[#9cc8f7] border-[#338ced]/50',
};

export function StrategyChip({ c }: { c: QsChip }) {
  return (
    <span title={`${STRATEGY_LABEL[c.key]} · ${c.status}`} data-color={c.color}
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-label font-semibold ${CHIP_CLS[c.color]}`}>
      {chipLabel(c)}
    </span>
  );
}

const fmt = (v: number) => (v >= 100 && Number.isInteger(v) ? v.toFixed(0) : v.toFixed(2));
const sgn = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`;

/** ตารางแผน · extra = คอลัมน์เสริมท้ายแถว (เช่น Report Card ของ /scanner) · below = บรรทัดเสริมใต้แถว (เช่น ฐาน VCP ใต้ SEPA ในหน้า /stock) */
export default function StrategyPlanTable({ chips, extra, below }: {
  chips: QsChip[]; extra?: (key: StrategyKey) => ReactNode; below?: (key: StrategyKey) => ReactNode;
}) {
  const cols = extra
    ? '@2xl:grid-cols-[120px_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.1fr)]'
    : '@2xl:grid-cols-[120px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]';
  return (
    <div className="@container text-[13px]" data-testid="strategy-plan">
      <div className={`hidden gap-x-4 border-b border-white/[0.06] pb-1.5 text-label text-white/40 @2xl:grid ${cols}`}>
        <span>กลยุทธ์</span><span>สถานะ</span><span>จุดเข้า</span><span>คัท</span><span>ทำอะไรต่อ</span>{extra && <span>Report Card</span>}
      </div>
      <div className="divide-y divide-white/[0.05]">
        {chips.map(c => (
          <div key={c.key} data-plan-row={c.key} className="py-2">
          <div className={`grid gap-x-4 gap-y-1 ${cols}`}>
            <div className="flex items-center gap-2"><StrategyChip c={c} /></div>
            <div className="text-white/80"><span className="text-white/40 @2xl:hidden">สถานะ: </span>{c.status}</div>
            <div>
              <span className="text-white/40 @2xl:hidden">จุดเข้า </span>
              {c.entry != null ? (
                <><span className="font-semibold tabular-nums text-white">{fmt(c.entry)}</span>{' '}
                  <span className="text-label text-white/40">{c.entryField}{c.distNote ? ` · ${c.distNote}` : c.toEntryPct != null && ` · ห่าง ${sgn(c.toEntryPct)}%`}</span></>
              ) : <span className="text-white/30">—</span>}
            </div>
            <div>
              <span className="text-white/40 @2xl:hidden">คัท </span>
              {c.stop != null
                ? <span className="font-semibold tabular-nums text-[#f09595]" data-testid="plan-stop">{fmt(c.stop)}</span>
                : <span className="text-white/30">—</span>}
              <div className={`text-label ${c.stop != null ? 'text-white/40' : 'text-[#e76624]/90'}`}>{cutNote(c)}</div>
            </div>
            <div className="text-white/85"><span className="text-white/40 @2xl:hidden">ทำอะไรต่อ: </span>{nextStepText(c)}</div>
            {extra && <div className="text-label">{extra(c.key)}</div>}
          </div>
          {below?.(c.key)}
          </div>
        ))}
      </div>
    </div>
  );
}
