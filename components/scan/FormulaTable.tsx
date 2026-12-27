'use client';

// ตารางกลางของสูตรที่มีตารางของตัวเองใน /scan-desk (คอลัมน์มาจาก formulaTables) · หัวติดบนของ #app-scroll → ห้ามมี overflow ครอบ
// คอลัมน์รองซ่อนตามความกว้างจอ · มือถือ = หุ้น, ราคา, ค่าที่เรียง · คอลัมน์ที่กำลังเรียงแสดงเสมอ
import type { ReactNode } from 'react';
import type { FormulaData, TableId } from '@/lib/formulaTable';
import type { ScanStock } from '@/lib/scanPages';
import type { Sort, SortKey } from '@/lib/scanSort';
import { isNewFor } from '@/lib/scannerView';
import { FORMULA_SPECS, type Col, type FormulaSpec } from './formulaTables';
import { CARD, New, StageBadge, type LivePrice } from './parts';

interface Props { id: TableId; data: FormulaData; list: ScanStock[]; saved: ReadonlySet<string>; live: (r: ScanStock) => LivePrice; sort: Sort; onSort: (k: SortKey) => void; onOpen: (t: string) => void; onHistory: (t: string) => void; sortMenu: ReactNode; why?: Record<string, string> }

const TH = 'sticky top-0 z-10 bg-[#1a1f2c] px-1.5 py-2.5 text-label font-semibold text-white/75 shadow-[0_1px_0_rgba(255,255,255,0.1)] first:rounded-tl-xl first:pl-3 last:rounded-tr-xl last:pr-3';
const TD = 'border-t border-white/[0.05] px-1.5 py-1.5 align-middle first:pl-3 last:pr-3 group-hover:bg-white/[0.04]';
const HIDE = { main: '', core: 'max-md:hidden', side: 'max-[1359px]:hidden', extra: 'max-[1599px]:hidden' };

export default function FormulaTable({ id, data, list, saved, live, sort, onSort, onOpen, onHistory, sortMenu, why }: Props) {
  const spec = FORMULA_SPECS[id];
  const phoneKey: SortKey | null = spec.cols.some(c => c.key === sort.sort && c.key !== 'chg') ? sort.sort : spec.phoneFallback;
  const hide = (c: Col<never>) => (c.key === sort.sort || c.key === phoneKey ? '' : HIDE[c.tier]);
  const th = (k: SortKey, content: ReactNode, cls: string, title?: string) => (
    <th key={k} className={`${TH} ${cls}`} title={title} aria-sort={sort.sort === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(k)} data-sort={k} className={`-my-2.5 inline-flex min-h-11 min-w-11 items-center gap-0.5 whitespace-nowrap hover:text-white ${cls.includes('text-right') ? 'justify-end' : ''}`}>
        {content}{sort.sort === k && <span aria-hidden="true">{sort.dir === 'asc' ? '↑' : '↓'}</span>}
      </button>
    </th>
  );
  return (
    <div className="space-y-1">
      <div className="md:hidden">{sortMenu}</div>
      <div className={CARD} data-testid="qs-table">
        <table className="w-full border-separate border-spacing-0 text-left tabular-nums" data-testid="lk-table">
          <thead>
            <tr>
              {th('name', <>หุ้น <span className="font-normal text-meta">{list.length}</span></>, '')}
              {why && <th className={`${TH} max-md:hidden`}>ไม่ขึ้นเพราะ</th>}
              {spec.cols.map(c => th(c.key, c.head, `text-right ${hide(c as Col<never>)}`, c.title))}
            </tr>
          </thead>
          <tbody>
            {list.map(r => {
              const s = data.rows[r.ticker] as Parameters<FormulaSpec['chg']>[0] | undefined, l = live(r);
              if (!s) return null;
              return (
                <tr key={r.ticker} onClick={() => onOpen(r.ticker)} data-row={r.ticker} className="group h-[52px] cursor-pointer">
                  <td className={TD} data-col="name">
                    <button type="button" onClick={ev => { ev.stopPropagation(); onOpen(r.ticker); }} className="flex min-h-11 flex-col items-start justify-center text-left">
                      <span className="flex items-center gap-1 whitespace-nowrap max-md:flex-wrap" title={r.name || undefined}>
                        <strong className="text-body font-semibold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{spec.tags?.(s)}{isNewFor(r, id) && <New />}
                        {saved.has(r.ticker) && <span className="text-label text-[#a9abff]" aria-label="เก็บไว้แล้ว">★</span>}
                      </span>
                      {s.sector && <span className="block max-w-[150px] truncate text-label text-meta" title={s.sector}>{s.sector}</span>}
                      {why && <span className="block max-w-[140px] text-label text-amber-300 md:hidden">{why[r.ticker]}</span>}
                    </button>
                    {spec.below?.(r.ticker, s)}
                  </td>
                  {why && <td data-col="why" className={`${TD} text-label text-amber-300 max-md:hidden`}>{why[r.ticker]}</td>}
                  {spec.cols.map(c => (
                    <td key={c.key} data-col={c.key} title={c.key === 'chg' ? l.title : undefined} className={`${TD} whitespace-nowrap text-right text-body ${c.key === 'first' ? 'max-md:w-24 max-md:whitespace-normal' : ''} ${hide(c as Col<never>)}`}>
                      {c.key === 'days' && s.days != null
                        ? <button type="button" onClick={ev => { ev.stopPropagation(); onHistory(r.ticker); }} title="ดูประวัติการติด scan ย้อนหลัง" data-testid="lk-days" className="min-h-11 min-w-11 text-right underline decoration-dotted underline-offset-2 hover:text-white">{s.days}</button>
                        : c.cell(s, r, l)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
