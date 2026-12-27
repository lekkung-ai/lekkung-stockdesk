'use client';

// ตารางของ Lekkung Growth ใน /scan-desk (คอลัมน์เดียวกับ /lekkung + ติดกี่สูตร) · หัวติดบนของ #app-scroll → ห้ามมี overflow ครอบ
// จอ ≥ 1360 ครบทุกคอลัมน์ · แคบกว่านั้นซ่อนคอลัมน์รอง · มือถือ = หุ้น, ราคา, ค่าที่เรียง · คอลัมน์ที่กำลังเรียงแสดงเสมอ
import type { ReactNode } from 'react';
import FirstDayCell from '@/components/FirstDayCell';
import { formatPE } from '@/components/StrategyTable';
import { pctFromFirstDay } from '@/lib/firstDay';
import { fyShort, quarterShort } from '@/lib/growthPeriod';
import { ADTV_TIP, adtvText, ema10Diff, GOOD, lowLiquidity, mcapText, npGood, npPeriodTitle, npText, revGood, revText, roeGood, roeText, type LkData, type LkRow } from '@/lib/lekkungColumns';
import { fmt, signed } from '@/lib/scanDesk';
import type { ScanStock } from '@/lib/scanPages';
import type { Sort, SortKey } from '@/lib/scanSort';
import { isNewFor } from '@/lib/scannerView';
import { CARD, New, priceCls, PriceHead, StageBadge, upDown, type LivePrice } from './parts';

interface Props { lk: LkData; list: ScanStock[]; saved: ReadonlySet<string>; live: (r: ScanStock) => LivePrice; sort: Sort; onSort: (k: SortKey) => void; onOpen: (t: string) => void; onHistory: (t: string) => void; sortMenu: ReactNode }

const TH = 'sticky top-0 z-10 bg-[#1a1f2c] px-1.5 py-2.5 text-label font-semibold text-white/75 shadow-[0_1px_0_rgba(255,255,255,0.1)] first:rounded-tl-xl first:pl-3 last:rounded-tr-xl last:pr-3';
const TD = 'border-t border-white/[0.05] px-1.5 py-1.5 align-middle first:pl-3 last:pr-3 group-hover:bg-white/[0.04]';
const two = (a: ReactNode, b: ReactNode) => <div className="leading-tight">{a}<div className="text-label text-meta">{b}</div></div>;

/** ราคาเดียวกับ /lekkung: ราคาสดถ้ามี ไม่งั้นราคาปิดใน lekkung.json */
const shownPrice = (s: LkRow, l: LivePrice) => l.real?.price ?? s.Close;
interface Col { key: SortKey; head: ReactNode; title?: string; tier: 'main' | 'core' | 'side'; cell: (s: LkRow, r: ScanStock, l: LivePrice) => ReactNode }
const COLS: Col[] = [
  { key: 'chg', head: <PriceHead />, tier: 'main', title: 'เรียงตาม % วันนี้', cell: (s, _r, l) => two(<span className={priceCls(l)} data-v="price">{fmt(shownPrice(s, l))}</span>, <span className={upDown(l.chg)}>{signed(l.chg)}</span>) },
  { key: 'count', head: 'ติดสูตร', tier: 'side', cell: (_s, r) => r.keys.length },
  { key: 'days', head: 'Days', tier: 'core', title: 'วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ · กดเลขเพื่อดูย้อนหลัง', cell: s => s.days ?? '—' },
  { key: 'first', head: 'จากวันแรก', tier: 'core', cell: (s, _r, l) => <FirstDayCell first={s.first} pct={pctFromFirstDay(shownPrice(s, l), s.first)} /> },
  { key: 'pe', head: 'P/E', tier: 'core', cell: s => formatPE(s.PE_Ratio) },
  { key: 'roe', head: 'ROE', tier: 'core', cell: s => <span className={roeGood(s) ? GOOD : ''}>{roeText(s)}</span> },
  { key: 'rev', head: 'รายได้โต', tier: 'core', cell: s => two(<span className={revGood(s) ? GOOD : ''}>{revText(s)}</span>, fyShort(s.Rev_Growth_Period_End)) },
  { key: 'np', head: 'กำไรโต', tier: 'core', cell: s => <div title={npPeriodTitle(s)}>{two(<span className={npGood(s) ? GOOD : ''}>{npText(s)}</span>, quarterShort(s.Growth_Quarter_End))}</div> },
  { key: 'high52', head: '52W H/L', tier: 'side', cell: s => <div className="text-label leading-tight"><div className="text-[#E24B4A]">{s['52W_High']?.toFixed(2) || '-'}</div><div className={GOOD}>{s['52W_Low']?.toFixed(2) || '-'}</div></div> },
  { key: 'ema10', head: 'vs EMA10', tier: 'side', cell: s => { const e = ema10Diff(s); return e ? <div className={`text-label leading-tight ${e.up ? GOOD : 'text-[#3B9EFF]'}`}><div>{e.bahtText}</div><div>{e.pctText}</div></div> : <span className="text-meta">—</span>; } },
  { key: 'mcap', head: 'Mkt Cap', tier: 'side', title: 'Market Cap (ล้านบาท)', cell: s => mcapText(s) },
  { key: 'adtv', head: 'ADTV', tier: 'side', title: ADTV_TIP, cell: s => <span className={lowLiquidity(s) ? 'font-semibold text-amber-400' : ''} title={lowLiquidity(s) ? 'สภาพคล่องต่ำกว่า 5 ลบ./วัน' : undefined}>{adtvText(s)}{lowLiquidity(s) && ' ⚠️'}</span> },
];
const HIDE = { main: '', core: 'max-md:hidden', side: 'max-[1359px]:hidden' };

export default function LekkungTable({ lk, list, saved, live, sort, onSort, onOpen, onHistory, sortMenu }: Props) {
  // มือถือ: ค่าที่กำลังเรียง · เรียงด้วยชื่อ / ราคา → แสดงกำไรโต (ค่าเริ่มต้น)
  const phoneKey: SortKey = COLS.some(c => c.key === sort.sort && c.key !== 'chg') ? sort.sort : 'np';
  const hide = (c: Col) => (c.key === sort.sort || c.key === phoneKey ? '' : HIDE[c.tier]);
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
              {COLS.map(c => th(c.key, c.head, `text-right ${hide(c)}`, c.title))}
            </tr>
          </thead>
          <tbody>
            {list.map(r => {
              const s = lk.rows[r.ticker], l = live(r);
              if (!s) return null;
              return (
                <tr key={r.ticker} onClick={() => onOpen(r.ticker)} data-row={r.ticker} className="group h-[52px] cursor-pointer">
                  <td className={TD} data-col="name">
                    <button type="button" onClick={ev => { ev.stopPropagation(); onOpen(r.ticker); }} className="flex min-h-11 flex-col items-start justify-center text-left">
                      <span className="flex items-center gap-1 whitespace-nowrap">
                        <strong className="text-body font-semibold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{isNewFor(r, 'lekkung') && <New />}
                        {saved.has(r.ticker) && <span className="text-label text-[#a9abff]" aria-label="เก็บไว้แล้ว">★</span>}
                      </span>
                      {s.sector && <span className="block max-w-[150px] truncate text-label text-meta" title={s.sector}>{s.sector}</span>}
                    </button>
                  </td>
                  {COLS.map(c => (
                    <td key={c.key} data-col={c.key} title={c.key === 'chg' ? l.title : undefined} className={`${TD} whitespace-nowrap text-right text-body ${hide(c)}`}>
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
