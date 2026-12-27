'use client';

// แถวใต้คำอธิบายสูตรที่มีตารางของตัวเอง: เข้าใหม่ · หลุดวันนี้ · ย้อนหลัง · อีก N ตัว · งบไม่ครบ · หุ้นที่ตัวกรองซื้อขายซ่อน
import dynamic from 'next/dynamic';
import IncompletePopover from '@/components/IncompletePopover';
import type { FormulaData, TableId } from '@/lib/formulaTable';
import type { LkMode } from '@/lib/scannerView';

// ของเดิมจากหน้าแยกของสูตร · โหลดเมื่อกดเท่านั้น (พาประวัติและไฟล์ diff มาด้วย)
const Loading = () => <p className="py-8 text-center text-body text-meta">กำลังโหลด…</p>;
const HISTORY = {
  lekkung: dynamic(() => import('./LekkungHistory'), { ssr: false, loading: Loading }),
  lekkung_daytrade: dynamic(() => import('./DaytradeHistory'), { ssr: false, loading: Loading }),
  breakout: dynamic(() => import('./BreakoutHistory'), { ssr: false, loading: Loading }),
  sepa: dynamic(() => import('./SepaHistory'), { ssr: false, loading: Loading }),
  kell: dynamic(() => import('@/components/KellHistoryView'), { ssr: false, loading: Loading }),
  oneil: dynamic(() => import('./OneilHistory'), { ssr: false, loading: Loading }),
};
const Dropped = dynamic(() => import('@/components/DroppedTickersList'), { ssr: false, loading: Loading });

const BTN = '-my-2.5 inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-lg px-1 text-label';

export function FormulaBar({ data, fresh, mode, onMode, hidden, minAdtv, onShowHidden, fund }: { data: FormulaData; fresh: number | string; mode: LkMode | null; onMode: (m: LkMode | null) => void; hidden: number; minAdtv: number; onShowHidden: () => void; fund?: { n: number; on: boolean; toggle: () => void } }) {
  const item = (m: LkMode, label: string) => (
    <button type="button" aria-pressed={mode === m} onClick={() => onMode(mode === m ? null : m)} data-lk={m} className={`${BTN} ${mode === m ? 'font-semibold text-white underline underline-offset-4' : 'text-[#6fb1f5] hover:underline'}`}>{label}</button>
  );
  return (
    <div className="flex min-h-6 flex-wrap items-center gap-x-4 gap-y-3 text-label text-meta" data-testid="lk-bar">
      {item('new', `เข้าใหม่ ${fresh}`)}
      {item('dropped', `หลุดวันนี้ ${data.dropped}`)}
      {item('history', 'ย้อนหลัง')}
      {fund && <button type="button" aria-pressed={fund.on} onClick={fund.toggle} data-lk="fund" title="เฉพาะหุ้นที่ผ่านเกณฑ์งบ · หุ้นที่ไม่มีข้อมูลงบจะถูกซ่อน" className={`${BTN} ${fund.on ? 'font-semibold text-white underline underline-offset-4' : 'text-[#b6b0ff] hover:underline'}`}>งบผ่าน (F+) {fund.n}</button>}
      {!!data.others?.length && item('others', `อีก ${data.others.length} ตัว`)}
      {data.incomplete.length > 0 && <IncompletePopover items={data.incomplete} label={`งบไม่ครบ ${data.incomplete.length}`} buttonCls={`${BTN} text-amber-300 hover:underline`} align="left-0" />}
      {hidden > 0 && (
        <span data-testid="lk-hidden">ซ่อน {hidden} ตัว ซื้อขายต่ำกว่า {minAdtv} ลบ. · <button type="button" onClick={onShowHidden} className={`${BTN} text-[#6fb1f5] hover:underline`}>แสดง</button></span>
      )}
    </div>
  );
}

/** หลุดวันนี้ / ย้อนหลัง: แทนรายชื่อใต้แถว */
export function FormulaPanel({ id, mode, ticker, onBack }: { id: TableId; mode: 'dropped' | 'history'; ticker: string | null; onBack: () => void }) {
  const History = HISTORY[id];
  return (
    <div className="space-y-3" data-testid={`lk-panel-${mode}`}>
      <button type="button" onClick={onBack} className="min-h-11 text-body text-[#6fb1f5] hover:underline" data-testid="lk-back">‹ กลับไปรายชื่อ</button>
      {mode === 'history' ? <History initialTicker={ticker} /> : <Dropped scanName={id} />}
    </div>
  );
}
