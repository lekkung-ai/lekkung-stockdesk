'use client';

// มุมมอง "ตาราง" (จอใหญ่) และ "รายชื่อ" บนมือถือ (การ์ด) — กดแถวเพื่อกางแผน (/scanner) หรือเงื่อนไขที่ติด (/scan-desk)
// หัวตารางติดบนของ #app-scroll → ห้ามมี overflow (hidden / auto) ครอบตาราง
import { Fragment, useState } from 'react';
import Link from 'next/link';
import { rsColor } from '@/components/StrategyTable';
import { fmt, signed } from '@/lib/scanDesk';
import type { ScanPageData, ScanStock } from '@/lib/scanPages';
import { isNewFor } from '@/lib/scannerView';
import { priceTime } from '@/lib/scanNotes';
import { livePassed } from '@/lib/strategyPage';
import { useDated } from './day';
import { BTN, CARD, MAIN_BTN, nearOf, New, priceCls, SaveStar, StageBadge, Tags, Trend, upDown, type LivePrice } from './parts';
import { Plan, Why } from './StockDetail';

interface Props { data: ScanPageData; list: ScanStock[]; sel: string; saved: ReadonlySet<string>; live: (r: ScanStock) => LivePrice; onChart: (ticker: string) => void }

function Expanded({ r, data, sel, onChart }: { r: ScanStock } & Pick<Props, 'data' | 'sel' | 'onChart'>) {
  return (
    <div className="space-y-3">
      {data.page === 'scanner' ? <Plan s={r} /> : <Why s={r} data={data} sel={sel} />}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onChart(r.ticker)} className={MAIN_BTN} data-testid="qs-open-chart">ดูกราฟ</button>
        <Link href={`/stock/${encodeURIComponent(r.ticker)}`} className={BTN}>หน้าหุ้น {r.ticker}</Link>
      </div>
    </div>
  );
}

/** ใกล้จุดเข้า / สถานะ · ราคาสดผ่านจุดเข้าแล้ว = แบบสั้น */
export function Near({ r, sel, live }: { r: ScanStock; sel: string; live: LivePrice }) {
  const d = useDated(), passed = livePassed(r.chips, sel, r.price, live.real?.price ?? null);
  return passed
    ? <span className="text-amber-300" data-testid="qs-passed-short" title={`ราคาสดผ่านจุดเข้า ${passed} แล้ว · รอสแกนเย็นยืนยัน`}>สดผ่าน {passed.split(' ').at(-1)} · {priceTime(live.real!.at).replace(' น.', '')}</span>
    : <>{d(nearOf(r, sel).text)}</>;
}

const TH = 'sticky top-0 z-10 bg-[#1a1f2c] px-2 py-2.5 text-label font-semibold text-white/75 shadow-[0_1px_0_rgba(255,255,255,0.1)] first:rounded-tl-xl last:rounded-tr-xl';

export function TableView({ data, list, sel, saved, live, onChart }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const scanner = data.page === 'scanner';
  return (
    <div className={CARD} data-testid="qs-table">
      <table className="w-full border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th className={`${TH} pl-3`}>หุ้น <span className="font-normal text-meta">{list.length} ตัว</span></th>
            <th className={`${TH} text-right`}>ราคา</th>
            <th className={`${TH} text-right`}>RS</th>
            <th className={`${TH} text-right`} title="มูลค่าซื้อขายเฉลี่ยต่อวัน (ล้านบาท)">ADTV</th>
            <th className={`${TH} w-[36%]`}>{scanner ? 'กลยุทธ์ที่ผ่าน' : 'สูตรที่ติด'}</th>
            {scanner && <th className={TH} title="+ = ราคายังต่ำกว่าจุดเข้า · − = สูงกว่า · ไม่มีระยะ = สถานะตามจริง">ใกล้จุดเข้าที่สุด</th>}
            <th className={`${TH} hidden lg:table-cell`}>แนวโน้ม</th>
            <th className={TH}><span className="sr-only">รายละเอียด</span></th>
          </tr>
        </thead>
        <tbody>
          {list.map(r => {
            const isOpen = open === r.ticker, l = live(r), toggle = () => setOpen(isOpen ? null : r.ticker);
            const td = `border-b border-white/[0.05] px-2 py-1 align-middle ${isOpen ? 'bg-[#8e90ff]/10' : 'group-hover:bg-white/[0.03]'}`;
            return (
              <Fragment key={r.ticker}>
                <tr onClick={toggle} data-row={r.ticker} className="group cursor-pointer">
                  <td className={`${td} pl-3`}>
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <Link href={`/stock/${encodeURIComponent(r.ticker)}`} onClick={ev => ev.stopPropagation()} className="text-body font-semibold text-white hover:underline">{r.ticker}</Link>
                      <StageBadge stage={r.stage} />{isNewFor(r, sel) && <New />}
                      <span className="ml-auto"><SaveStar ticker={r.ticker} saved={saved.has(r.ticker)} /></span>
                    </div>
                  </td>
                  <td className={`${td} text-right`} title={l.title}><div className={`text-body ${priceCls(l)}`}>{fmt(l.price)}</div><div className={`text-label ${upDown(l.chg)}`}>{signed(l.chg)}</div></td>
                  <td className={`${td} text-right text-body font-semibold`} style={{ color: r.rs != null ? rsColor(r.rs) : undefined }}>{r.rs ?? '—'}</td>
                  <td className={`${td} text-right text-body text-meta`}>{fmt(r.adtv, 1)}</td>
                  <td className={td}><span className="flex flex-wrap gap-1"><Tags s={r} labels={data.labels} first={sel} /></span></td>
                  {scanner && <td className={`${td} text-label text-white/80`} data-testid="qs-table-nearest"><Near r={r} sel={sel} live={l} /></td>}
                  <td className={`${td} hidden w-20 lg:table-cell`}><Trend closes={r.closes} /></td>
                  <td className={td}><button type="button" aria-expanded={isOpen} aria-label={`${scanner ? 'แผน' : 'เงื่อนไข'}ของ ${r.ticker}`} onClick={ev => { ev.stopPropagation(); toggle(); }} className="flex h-11 w-11 items-center justify-center text-label text-meta">{isOpen ? '▲' : '▼'}</button></td>
                </tr>
                {isOpen && <tr data-plan={r.ticker}><td colSpan={8} className="border-b border-white/[0.05] bg-black/25 px-3 py-3"><Expanded r={r} data={data} sel={sel} onChart={onChart} /></td></tr>}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PhoneList({ data, list, sel, saved, live, onChart }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-2" data-testid="qs-phone-list">
      {list.map(r => {
        const isOpen = open === r.ticker, l = live(r), near = data.page === 'scanner';
        return (
          <div key={r.ticker} data-card={r.ticker} className={`rounded-xl border border-white/[0.07] ${isOpen ? 'bg-[#8e90ff]/10' : 'bg-[#13161e]'}`}>
            <div className="flex items-start">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.ticker)} className="min-w-0 flex-1 space-y-1.5 py-2.5 pl-3 text-left">
                <span className="flex flex-wrap items-center gap-x-2">
                  <strong className="text-body font-semibold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{isNewFor(r, sel) && <New />}
                  <span className="ml-auto text-right"><span className={`text-body ${priceCls(l)}`}>{fmt(l.price)}</span> <span className={`text-label ${upDown(l.chg)}`}>{signed(l.chg)}</span></span>
                </span>
                <span className="flex flex-wrap gap-1"><Tags s={r} labels={data.labels} first={sel} /></span>
                <span className="flex flex-wrap gap-x-3 text-label text-meta">{near && <span className="text-white/80"><Near r={r} sel={sel} live={l} /></span>}<span>RS {r.rs ?? '—'}</span><span>ADTV {fmt(r.adtv, 1)} ลบ.</span><span className="text-[#6fb1f5]">{isOpen ? 'ปิด' : near ? 'ดูแผน' : 'ติดเพราะอะไร'}</span></span>
              </button>
              <SaveStar ticker={r.ticker} saved={saved.has(r.ticker)} />
            </div>
            {isOpen && <div className="border-t border-white/[0.06] p-2.5"><Expanded r={r} data={data} sel={sel} onChart={onChart} /></div>}
          </div>
        );
      })}
    </div>
  );
}
