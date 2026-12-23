'use client';

// มุมมอง "ตาราง" — กดแถว = เปิดรายละเอียด · หัวตารางติดบนของ #app-scroll → ห้ามมี overflow ครอบตาราง
import type { ReactNode } from 'react';
import { fmt, signed } from '@/lib/scanDesk';
import type { ScanPageData, ScanStock } from '@/lib/scanPages';
import { isNewFor } from '@/lib/scannerView';
import { selFirst } from '@/lib/scanNotes';
import { CARD, FormulaTag, New, PlanTag, priceCls, StageBadge, Trend, upDown, type LivePrice } from './parts';

interface Props { data: ScanPageData; list: ScanStock[]; sel: string; saved: ReadonlySet<string>; live: (r: ScanStock) => LivePrice; second: (r: ScanStock) => ReactNode; onOpen: (ticker: string) => void }

const TH = 'sticky top-0 z-10 bg-[#1a1f2c] px-2.5 py-2.5 text-label font-semibold text-white/75 shadow-[0_1px_0_rgba(255,255,255,0.1)] first:rounded-tl-xl last:rounded-tr-xl';

export default function TableView({ data, list, sel, saved, live, second, onOpen }: Props) {
  const scanner = data.page === 'scanner';
  return (
    <div className={CARD} data-testid="qs-table">
      <table className="w-full border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th className={TH}>หุ้น <span className="font-normal text-meta">{list.length} ตัว</span></th>
            <th className={`${TH} text-right`}>ราคา</th>
            <th className={`${TH} text-right`}>RS</th>
            <th className={`${TH} text-right max-md:hidden`} title="มูลค่าซื้อขายเฉลี่ยต่อวัน (ล้านบาท)">ADTV (ลบ.)</th>
            <th className={`${TH} max-md:hidden`}>{scanner ? 'กลยุทธ์ที่ผ่าน' : 'สูตรที่ติด'}</th>
            <th className={`${TH} max-md:hidden`}>{scanner ? 'จุดเข้า / สถานะ' : 'จำนวนสูตร'}</th>
            <th className={`${TH} max-xl:hidden`}>แนวโน้ม 3 เดือน</th>
          </tr>
        </thead>
        <tbody>
          {list.map(r => {
            const l = live(r), td = 'border-t border-white/[0.05] px-2.5 py-1 align-middle group-hover:bg-white/[0.04]';
            return (
              <tr key={r.ticker} onClick={() => onOpen(r.ticker)} data-row={r.ticker} className="group h-[50px] cursor-pointer">
                <td className={td}>
                  <button type="button" onClick={ev => { ev.stopPropagation(); onOpen(r.ticker); }} className="flex min-h-11 items-center gap-1.5 whitespace-nowrap text-left">
                    <strong className="text-body font-semibold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{isNewFor(r, sel) && <New />}
                    {saved.has(r.ticker) && <span className="text-label text-[#a9abff]" aria-label="เก็บไว้แล้ว">★</span>}
                  </button>
                  <div className="text-label text-meta md:hidden">{second(r)}</div>
                </td>
                <td className={`${td} text-right`} title={l.title}><div className={`text-body ${priceCls(l)}`}>{fmt(l.price)}</div><div className={`text-label ${upDown(l.chg)}`}>{signed(l.chg)}</div></td>
                <td className={`${td} text-right text-body`}>{r.rs ?? '—'}</td>
                <td className={`${td} text-right text-body text-meta max-md:hidden`}>{fmt(r.adtv, 1)}</td>
                <td className={`${td} max-md:hidden`}>
                  <span className="flex flex-wrap gap-1">{scanner
                    ? selFirst(r.chips, c => c.key, sel).map(c => <PlanTag key={c.key} c={c} />)
                    : selFirst(r.keys, k => k, sel).map(k => <FormulaTag key={k} label={data.labels[k]} />)}</span>
                </td>
                <td className={`${td} text-label text-white/85 max-md:hidden`} data-testid="qs-table-nearest">{second(r)}</td>
                <td className={`${td} w-24 max-xl:hidden`}><Trend closes={r.closes} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
