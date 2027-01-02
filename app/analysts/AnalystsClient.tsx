'use client';

import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Search } from 'lucide-react';
import FullWidthPage from '@/components/FullWidthPage';
import { CHANGE_DAYS, SIDE_LABEL, WINDOW_DAYS, consensusUrl, type AnalystChange, type AnalystData, type AnalystRow, type Side } from '@/lib/analystView';
import { formatThaiDay } from '@/lib/sectorFlow';
import { formatShortThaiDate } from '@/lib/utils';

const CARD = 'min-w-0 rounded-xl border border-white/[0.07] bg-[#13161e]';
const H2 = 'text-[17px] font-bold text-white';
const TH = 'px-3 py-2 text-[14px] font-medium text-white/60';
const COLOR: Record<Side, string> = { buy: 'bg-emerald-500', hold: 'bg-white/35', sell: 'bg-rose-500' };
const TEXT: Record<Side, string> = { buy: 'text-emerald-400', hold: 'text-white/70', sell: 'text-rose-400' };
const SIDES: Side[] = ['buy', 'hold', 'sell'];
const SHOW = 40, SHOW_CHANGES = 6;

const SORTS = {
  brokers: ['โบรกเยอะสุด', null],
  buy: ['ซื้อล้วน', (r: AnalystRow) => r.hold === 0 && r.sell === 0],
  sell: ['มีขาย', (r: AnalystRow) => r.sell > 0],
} as const;

function Changes({ title, rows, cls }: { title: string; rows: AnalystChange[]; cls: string }) {
  const [all, setAll] = useState(false);
  return (
    <section className={`${CARD} p-4`}>
      <h2 className={H2}><span className={cls}>{title}</span> <span className="text-[15px] font-medium text-white/60">{rows.length}</span></h2>
      {rows.length === 0 && <p className="mt-2 text-[15px] text-white/65">ไม่มีใน {CHANGE_DAYS} วันล่าสุด</p>}
      <ul className="mt-1">
        {(all ? rows : rows.slice(0, SHOW_CHANGES)).map(r => (
          <li key={`${r.ticker}-${r.broker}`} className="flex items-center gap-3 border-t border-white/[0.05] first:border-0">
            <Link href={`/stock/${r.ticker}`} prefetch={false} className="flex min-h-11 w-[88px] shrink-0 items-center text-[16px] font-bold text-white hover:text-[#7dd3fc] hover:underline">{r.ticker}</Link>
            <span className="min-w-0 flex-1 text-[15px] text-white/75">{r.broker} · {r.from && <span className="text-white/55">{r.from} → </span>}{r.link ? <a href={r.link} target="_blank" rel="noopener noreferrer" className={`font-semibold ${cls} hover:underline`}>{r.to}</a> : <b className={cls}>{r.to}</b>}</span>
            <span className="shrink-0 text-[14px] text-white/60">{formatShortThaiDate(r.date)}</span>
          </li>
        ))}
      </ul>
      {rows.length > SHOW_CHANGES && <button type="button" onClick={() => setAll(v => !v)} className="min-h-11 text-[15px] text-[#7dd3fc] hover:underline">{all ? 'ย่อ' : `ดูทั้งหมด ${rows.length}`}</button>}
    </section>
  );
}

function Bar({ r }: { r: AnalystRow }) {
  return (
    <div className="min-w-0">
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full">{SIDES.map(s => r[s] > 0 && <i key={s} className={`block ${COLOR[s]}`} style={{ flex: r[s] }} />)}</div>
      <div className="mt-1 flex gap-3 text-[14px]">{SIDES.map(s => r[s] > 0 && <span key={s} className={TEXT[s]}>{SIDE_LABEL[s]} {r[s]}</span>)}</div>
    </div>
  );
}

export default function AnalystsClient({ data }: { data: AnalystData }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<keyof typeof SORTS>('brokers');
  const [open, setOpen] = useState<string | null>(null);
  const [n, setN] = useState(SHOW);
  const rows = useMemo(() => {
    const t = q.trim().toUpperCase(), keep = SORTS[sort][1];
    return data.rows.filter(r => (t ? r.ticker.includes(t) : !keep || keep(r)));
  }, [data.rows, q, sort]);

  return (
    <FullWidthPage className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-[23px] font-extrabold tracking-tight text-white">มุมมองโบรก</h1>
          <p className="mt-0.5 text-[15px] text-white/65">เรตติ้งล่าสุดของแต่ละโบรกใน {WINDOW_DAYS} วัน · ข้อมูล ณ {data.asOf ? formatThaiDay(data.asOf) : '—'}</p>
        </div>
        <div className="relative w-full md:w-[300px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" aria-hidden />
          <input type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="ค้นหาหุ้น เช่น CPALL" aria-label="ค้นหาหุ้น"
            className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-white/[0.05] pl-9 pr-3 text-[16px] text-white outline-none placeholder:text-white/60 focus:border-white/40" />
        </div>
      </header>

      {data.rows.length === 0 ? <p className={`${CARD} p-5 text-[16px] text-white/70`}>ยังไม่มีข้อมูลบทวิเคราะห์</p> : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Changes title="โบรกปรับคำแนะนำขึ้น" rows={data.ups} cls="text-emerald-400" />
            <Changes title="โบรกปรับคำแนะนำลง" rows={data.downs} cls="text-rose-400" />
          </div>

          <section className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
              <h2 className={H2}>รายหุ้น <span className="text-[15px] font-medium text-white/60">{rows.length} ตัว</span></h2>
              <div className="flex rounded-xl border border-white/[0.1] bg-white/[0.04] p-1" role="group" aria-label="เลือกรายชื่อ">
                {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map(k => (
                  <button key={k} type="button" aria-pressed={sort === k} onClick={() => { setSort(k); setQ(''); setN(SHOW); }}
                    className={`min-h-11 rounded-lg px-3 text-[15px] font-semibold ${sort === k ? 'bg-[#338ced] text-white' : 'text-white/65 hover:text-white'}`}>{SORTS[k][0]}</button>
                ))}
              </div>
            </div>
            {rows.length === 0 ? <p className="p-4 text-[16px] text-white/70">ไม่พบหุ้นนี้</p> : (
              <table className="mt-2 w-full text-[16px] md:table-fixed">
                <thead><tr className="border-b border-white/[0.08]">
                  <th className={`${TH} w-[92px] pl-4 text-left md:w-[140px]`}>หุ้น</th>
                  <th className={`${TH} hidden w-[110px] text-right md:table-cell`}>ราคา</th>
                  <th className={`${TH} hidden w-[150px] text-left md:table-cell md:pl-8`}>Stage</th>
                  <th className={`${TH} w-full text-left md:w-auto`}>มุมมอง</th>
                  <th className={`${TH} hidden w-[130px] text-right md:table-cell`}>รายงานล่าสุด</th>
                  <th className={`${TH} w-[52px] pr-3`}><span className="sr-only">รายโบรก</span></th>
                </tr></thead>
                <tbody>
                  {rows.slice(0, n).map(r => (
                    <Fragment key={r.ticker}>
                      <tr className="border-b border-white/[0.05]" data-testid="analyst-row" data-symbol={r.ticker}>
                        <td className="pl-4"><Link href={`/stock/${r.ticker}`} prefetch={false} className="flex min-h-14 items-center font-bold text-white hover:text-[#7dd3fc] hover:underline">{r.ticker}</Link></td>
                        <td className="hidden px-3 text-right tabular-nums text-white/85 md:table-cell">{r.price ?? '—'}</td>
                        <td className="hidden px-3 text-[15px] text-white/70 md:table-cell md:pl-8">{r.stage ?? '—'}</td>
                        <td className="px-3 py-2"><Bar r={r} /></td>
                        <td className="hidden px-3 text-right text-[14px] text-white/60 md:table-cell">{formatShortThaiDate(r.latest)}</td>
                        <td className="pr-2"><button type="button" aria-expanded={open === r.ticker} aria-label={`ดูรายโบรกของ ${r.ticker}`} onClick={() => setOpen(o => (o === r.ticker ? null : r.ticker))} className="flex h-11 w-11 items-center justify-center text-white/60 hover:text-white"><ChevronDown size={18} className={open === r.ticker ? 'rotate-180' : ''} /></button></td>
                      </tr>
                      {open === r.ticker && (
                        <tr className="border-b border-white/[0.05] bg-white/[0.02]"><td colSpan={6} className="px-4 py-2">
                          <ul className="grid gap-x-8 md:grid-cols-2" data-testid="analyst-brokers">
                            {r.brokers.map(b => (
                              <li key={b.broker} className="flex min-h-9 items-center gap-3 text-[15px]">
                                <span className="w-16 shrink-0 font-semibold text-white">{b.broker}</span>
                                <span className={`min-w-0 flex-1 ${TEXT[b.side]}`}>{b.link ? <a href={b.link} target="_blank" rel="noopener noreferrer" className="hover:underline">{b.rating}</a> : b.rating}{b.change && (b.change === 'up' ? ' ▲' : ' ▼')}</span>
                                <span className="shrink-0 text-[14px] text-white/60">{formatShortThaiDate(b.date)}</span>
                              </li>
                            ))}
                          </ul>
                          <a href={consensusUrl(r.ticker)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[#7dd3fc] hover:underline">ดูราคาเป้าของ {r.ticker} ที่ SETTRADE ↗</a>
                        </td></tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
            {rows.length > n && <button type="button" onClick={() => setN(v => v + SHOW)} className="min-h-12 w-full text-[15px] text-[#7dd3fc] hover:underline">ดูเพิ่ม (อีก {rows.length - n} ตัว)</button>}
          </section>
          <p className="text-[14px] leading-relaxed text-white/60">ที่มา SETTrade IAA · Trading นับเป็นถือ · ไม่นับเครดิตเรตติ้งและรายงานที่รวมหลายหุ้น · ราคาเป้าหมายกดดูที่ SETTRADE ในแถวของแต่ละหุ้น</p>
        </>
      )}
    </FullWidthPage>
  );
}
