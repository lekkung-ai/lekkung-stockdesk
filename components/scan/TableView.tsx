'use client';

// มุมมอง "ตาราง" — กดแถว = เปิดรายละเอียด · หัวตารางติดบนของ #app-scroll → ห้ามมี overflow ครอบตาราง
import type { ReactNode } from 'react';
import { fmt, signed } from '@/lib/scanDesk';
import type { ScanPageData, ScanStock } from '@/lib/scanPages';
import { isNewFor } from '@/lib/scannerView';
import { firstPctOf, hasFirstDay, type Sort, type SortKey } from '@/lib/scanSort';
import { selFirst } from '@/lib/scanNotes';
import { fmtOrDash, toNum } from '@/lib/sepaTier';
import { fromHighCls, HIGH52_TIP, type SepaRow } from '@/lib/sepaColumns';
import { VcpCell } from './sepaCells';
import { px } from '@/lib/scanList';
import { vcpCut } from '@/lib/strategyPage';
import { CARD, FormulaTag, New, PlanTag, priceCls, PriceHead, StageBadge, Trend, upDown, type LivePrice } from './parts';

interface Props { data: ScanPageData; list: ScanStock[]; sel: string; saved: ReadonlySet<string>; live: (r: ScanStock) => LivePrice; second: (r: ScanStock) => ReactNode; onOpen: (ticker: string) => void; sort: Sort; onSort: (k: SortKey) => void;
  /** ปุ่ม VCP: แถวของ sepa.json (คอลัมน์รูปแบบ VCP / จาก 52W High) */
  vcpRows?: Record<string, SepaRow>;
}

const TH = 'sticky top-0 z-10 bg-[#1a1f2c] px-2.5 py-2.5 text-label font-semibold text-white/75 shadow-[0_1px_0_rgba(255,255,255,0.1)] first:rounded-tl-xl last:rounded-tr-xl';

/** จุดคัทจากป้าย VCP เดิม + % ห่างจากจุดเข้า */
function cutCell(r: ScanStock) {
  const c = vcpCut(r.chips);
  if (!c) return <span className="text-meta">—</span>;
  return <><span className="text-[#f09595]">{px(c.stop)}</span>{c.pct != null && <span className="ml-1 text-label text-meta">{c.pct.toFixed(1)}%</span>}</>;
}

export default function TableView({ data, list, sel, saved, live, second, onOpen, sort, onSort, vcpRows }: Props) {
  const scanner = data.page === 'scanner', first = hasFirstDay(data.rows, sel);
  /** หัวคอลัมน์ที่กดเรียงได้ */
  const th = (k: SortKey, content: ReactNode, cls = '', title?: string) => (
    <th className={`${TH} ${cls}`} title={title} aria-sort={sort.sort === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(k)} data-sort={k} className={`-my-2.5 inline-flex min-h-11 min-w-11 items-center gap-1 hover:text-white ${cls.includes('text-right') ? 'justify-end' : ''}`}>
        {content}{sort.sort === k && <span aria-hidden="true">{sort.dir === 'asc' ? '↑' : '↓'}</span>}
      </button>
    </th>
  );
  return (
    <div className={CARD} data-testid="qs-table">
      <table className="w-full border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            {th('name', <>หุ้น <span className="font-normal text-meta">{list.length} ตัว</span></>)}
            {th('chg', <PriceHead />, 'text-right', 'เรียงตาม % วันนี้')}
            {th('rs', 'RS', 'text-right')}
            {th('adtv', 'ADTV (ลบ.)', 'text-right max-md:hidden', 'มูลค่าซื้อขายเฉลี่ยต่อวัน (ล้านบาท)')}
            {first && th('first', 'จากวันแรก', 'text-right')}
            {vcpRows && <th className={`${TH} max-lg:hidden`} title="รูปแบบ VCP · วอลุ่มแห้ง">รูปแบบ VCP</th>}
            {vcpRows && <th className={`${TH} text-right max-lg:hidden`} title={HIGH52_TIP}>จาก 52W High</th>}
            <th className={`${TH} max-md:hidden`}>{scanner ? 'กลยุทธ์ที่ผ่าน' : 'สูตรที่ติด'}</th>
            {th('count', scanner ? 'จุดเข้า / สถานะ' : 'จำนวนสูตร', 'max-md:hidden', scanner ? 'ลำดับเริ่มต้น' : undefined)}
            {sel === 'vcp' && <th className={`${TH} text-right max-[1359px]:hidden`} title="จุดคัทของ VCP และระยะจากจุดเข้า">จุดคัท</th>}
            <th className={`${TH} max-xl:hidden`}>แนวโน้ม 3 เดือน</th>
          </tr>
        </thead>
        <tbody>
          {list.map(r => {
            const l = live(r), td = 'border-t border-white/[0.05] px-2.5 py-1 align-middle group-hover:bg-white/[0.04]';
            return (
              <tr key={r.ticker} onClick={() => onOpen(r.ticker)} data-row={r.ticker} className="group h-[50px] cursor-pointer">
                <td className={td}>
                  <button type="button" onClick={ev => { ev.stopPropagation(); onOpen(r.ticker); }} className="flex min-h-11 items-center gap-1.5 whitespace-nowrap text-left max-md:flex-wrap max-md:content-center max-md:gap-y-0">
                    <strong className="text-body font-semibold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{isNewFor(r, sel) && <New />}
                    {saved.has(r.ticker) && <span className="text-label text-[#a9abff]" aria-label="เก็บไว้แล้ว">★</span>}
                  </button>
                  <div className="text-label text-meta md:hidden">{second(r)}</div>
                </td>
                <td className={`${td} text-right`} title={l.title}><div className={`text-body ${priceCls(l)}`}>{fmt(l.price)}</div><div className={`text-label ${upDown(l.chg)}`}>{signed(l.chg)}</div></td>
                <td className={`${td} text-right text-body`}>{r.rs ?? '—'}</td>
                <td className={`${td} text-right text-body text-meta max-md:hidden`}>{fmt(r.adtv, 1)}</td>
                {first && (() => { const p = firstPctOf(r, sel, l.price); return <td className={`${td} text-right text-body ${upDown(p)}`}>{p == null ? '—' : signed(p)}</td>; })()}
                {vcpRows && <td className={`${td} text-body max-lg:hidden`} data-col="vcp">{vcpRows[r.ticker] ? <VcpCell row={vcpRows[r.ticker]} /> : '—'}</td>}
                {vcpRows && <td className={`${td} text-right text-body max-lg:hidden ${fromHighCls(toNum(vcpRows[r.ticker]?.['%_From_High']))}`} data-col="from52">{fmtOrDash(vcpRows[r.ticker]?.['%_From_High'], 1, '%')}</td>}
                <td className={`${td} max-md:hidden`}>
                  <span className="flex flex-wrap gap-1">{scanner
                    ? selFirst(r.chips, c => c.key, sel).map(c => <PlanTag key={c.key} c={c} />)
                    : selFirst(r.keys, k => k, sel).map(k => <FormulaTag key={k} label={data.labels[k]} />)}</span>
                </td>
                <td className={`${td} text-label text-white/85 max-md:hidden`} data-testid="qs-table-nearest">{second(r)}</td>
                {sel === 'vcp' && <td className={`${td} whitespace-nowrap text-right text-body max-[1359px]:hidden`} data-col="cut">{cutCell(r)}</td>}
                <td className={`${td} w-24 max-xl:hidden`}><Trend closes={r.closes} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
