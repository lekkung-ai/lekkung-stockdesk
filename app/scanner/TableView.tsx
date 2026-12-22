'use client';

// มุมมอง "ตาราง" ของ /scanner (จอใหญ่) และ "รายชื่อ" บนมือถือ (การ์ด) — ส่วนสรุปของหน้าเดิม: ป้ายครบทุกกลยุทธ์พร้อมสถานะ + กดกางแผน
// หัวตารางติดบนของ #app-scroll → ห้ามมี overflow (hidden / auto) ครอบตาราง
import { Fragment, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { rsColor } from '@/components/StrategyTable';
import { nearestText } from '@/lib/quantScanner';
import type { QuantScannerData } from '@/lib/quantScannerData';
import { fmt, signed } from '@/lib/scanDesk';
import type { ScannerStock } from '@/lib/scannerStocks';
import { isNewFor, type ScannerView } from '@/lib/scannerView';
import { CARD, FormulaTags, New, NO_ENTRY, SaveStar, StageBadge, StatusChips, Trend, upDown, type LivePrice } from './parts';
import { Plan } from './StockDetail';

interface Props {
  data: QuantScannerData; list: ScannerStock[]; v: ScannerView; saved: ReadonlySet<string>;
  live: (r: ScannerStock) => LivePrice; empty: ReactNode; onChart: (ticker: string) => void;
}
const near = (r: ScannerStock) => (r.chips.length ? nearestText(r.chips) : NO_ENTRY);
const CHART_BTN = 'inline-flex min-h-11 items-center rounded-lg bg-[#8e90ff] px-4 text-body font-semibold text-[#0d0f15] hover:bg-[#a9abff]';
const LINK_BTN = 'inline-flex min-h-11 items-center rounded-lg border border-white/20 px-4 text-body text-ink hover:bg-white/5';
const priceCls = (l: LivePrice) => `text-body font-semibold ${l.faded ? 'text-[#7dd3fc]/60' : 'text-[#7dd3fc]'}`;

function Expanded({ r, data, onChart }: { r: ScannerStock } & Pick<Props, 'data' | 'onChart'>) {
  return (
    <div className="space-y-3">
      <Plan s={r} rc={data.reportCard} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onChart(r.ticker)} className={CHART_BTN} data-testid="qs-open-chart">ดูกราฟ</button>
        <Link href={`/stock/${encodeURIComponent(r.ticker)}`} className={LINK_BTN}>หน้าหุ้น {r.ticker}</Link>
      </div>
    </div>
  );
}

const TH = 'sticky top-0 z-10 bg-[#1a1f2c] px-2 py-2.5 text-label font-semibold text-white/75 shadow-[0_1px_0_rgba(255,255,255,0.1)] first:rounded-tl-xl last:rounded-tr-xl';

export function TableView({ data, list, v, saved, live, empty, onChart }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const scans = data.formula?.scans ?? [];
  if (!list.length) return <div className={`${CARD} p-8 text-center text-body text-meta`}>{empty}</div>;
  return (
    <div className={CARD} data-testid="qs-table">
      <table className="w-full border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th className={`${TH} pl-3`}>หุ้น <span className="font-normal text-meta">{list.length} ตัว</span></th>
            <th className={`${TH} text-right`}>ราคา</th>
            <th className={`${TH} text-right`}>RS</th>
            <th className={`${TH} text-right`} title="มูลค่าซื้อขายเฉลี่ยต่อวัน (ล้านบาท)">ADTV</th>
            <th className={`${TH} w-[34%]`}>กลยุทธ์ที่ผ่าน</th>
            <th className={TH} title="กลยุทธ์สีเขียว / เหลืองที่ใกล้จุดเข้าที่สุด · + = ราคายังต่ำกว่าจุดเข้า · − = เลยจุดเข้าแล้ว · ไม่มีเขียว / เหลือง = สถานะของกลยุทธ์ตามจริง">ใกล้จุดเข้าที่สุด</th>
            <th className={TH}>สูตรที่ติด</th>
            <th className={`${TH} hidden xl:table-cell`}>แนวโน้ม</th>
            <th className={TH}><span className="sr-only">แผน</span></th>
          </tr>
        </thead>
        <tbody>
          {list.map(r => {
            const isOpen = open === r.ticker, l = live(r), toggle = () => setOpen(isOpen ? null : r.ticker);
            const td = `border-b border-white/[0.05] px-2 py-1 align-middle ${isOpen ? 'bg-[#8e90ff]/10' : 'group-hover:bg-white/[0.03]'}`;
            return (
              <Fragment key={r.ticker}>
                <tr onClick={toggle} data-row={r.ticker} data-only={r.tab == null ? 'formula' : undefined} className="group cursor-pointer">
                  <td className={`${td} pl-3`}>
                    <div className="flex items-center">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5"><Link href={`/stock/${encodeURIComponent(r.ticker)}`} onClick={ev => ev.stopPropagation()} className="text-body font-semibold text-white hover:underline">{r.ticker}</Link>{isNewFor(r, v) && <New />}</span>
                        <StageBadge stage={r.stage} />
                      </span>
                      <SaveStar ticker={r.ticker} saved={saved.has(r.ticker)} />
                    </div>
                  </td>
                  <td className={`${td} text-right`} title={l.title}><div className={priceCls(l)}>{fmt(l.price)}</div><div className={`text-label ${upDown(l.chg)}`}>{signed(l.chg)}</div></td>
                  <td className={`${td} text-right text-body font-semibold`} style={{ color: r.rs != null ? rsColor(r.rs) : undefined }}>{r.rs ?? '—'}</td>
                  <td className={`${td} text-right text-body text-meta`}>{fmt(r.adtv, 1)}</td>
                  <td className={td}>{r.chips.length ? <StatusChips chips={r.chips} /> : <span className="text-label text-meta">—</span>}</td>
                  <td className={`${td} text-label text-white/80`} data-testid="qs-table-nearest">{near(r)}</td>
                  <td className={td}><span className="flex flex-wrap gap-1">{r.scans.length ? <FormulaTags scans={r.scans} all={scans} /> : <span className="text-label text-meta">—</span>}</span></td>
                  <td className={`${td} hidden w-20 xl:table-cell`}><Trend closes={r.closes} /></td>
                  <td className={td}><button type="button" aria-expanded={isOpen} aria-label={`แผนของ ${r.ticker}`} onClick={ev => { ev.stopPropagation(); toggle(); }} className="flex h-11 w-11 items-center justify-center text-label text-meta">{isOpen ? '▲' : '▼'}</button></td>
                </tr>
                {isOpen && <tr data-plan={r.ticker}><td colSpan={9} className="border-b border-white/[0.05] bg-black/25 px-3 py-3"><Expanded r={r} data={data} onChart={onChart} /></td></tr>}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PhoneList({ data, list, v, saved, live, empty, onChart }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const scans = data.formula?.scans ?? [];
  if (!list.length) return <div className={`${CARD} p-8 text-center text-body text-meta`}>{empty}</div>;
  return (
    <div className="space-y-2" data-testid="qs-phone-list">
      {list.map(r => {
        const isOpen = open === r.ticker, l = live(r);
        return (
          <div key={r.ticker} data-card={r.ticker} className={`rounded-xl border border-white/[0.07] ${isOpen ? 'bg-[#8e90ff]/10' : 'bg-[#13161e]'}`}>
            <div className="flex items-start">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.ticker)} className="min-w-0 flex-1 space-y-1.5 py-2.5 pl-3 text-left">
                <span className="flex items-center gap-2">
                  <strong className="text-body font-semibold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{isNewFor(r, v) && <New />}
                  <span className="ml-auto text-right"><span className={priceCls(l)}>{fmt(l.price)}</span> <span className={`text-label ${upDown(l.chg)}`}>{signed(l.chg)}</span></span>
                </span>
                {r.chips.length > 0 && <StatusChips chips={r.chips} />}
                {r.scans.length > 0 && <span className="flex flex-wrap gap-1"><FormulaTags scans={r.scans} all={scans} /></span>}
                <span className="flex flex-wrap gap-x-3 text-label text-meta"><span className="text-white/80">{near(r) !== NO_ENTRY && 'ใกล้จุดเข้า: '}{near(r)}</span><span>RS {r.rs ?? '—'}</span><span>ADTV {fmt(r.adtv, 1)} ลบ.</span></span>
              </button>
              <SaveStar ticker={r.ticker} saved={saved.has(r.ticker)} />
            </div>
            {isOpen && <div className="border-t border-white/[0.06] p-2.5"><Expanded r={r} data={data} onChart={onChart} /></div>}
          </div>
        );
      })}
    </div>
  );
}
