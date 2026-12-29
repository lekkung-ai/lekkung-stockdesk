'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import FullWidthPage from '@/components/FullWidthPage';
import { flowOf, fmtMb, parseDays, searchStocks, sortedGroups, topFlows, TOP_N, type Flow, type FlowDays, type NvdrView } from '@/lib/nvdrFlow';
import { formatThaiDay } from '@/lib/sectorFlow';

const CARD = 'min-w-0 rounded-xl border border-white/[0.07] bg-[#13161e]';
const H2 = 'text-[17px] font-bold text-white';
const TH = 'px-3 py-2 text-[14px] font-medium text-white/60';
const NUM = 'whitespace-nowrap px-3 text-right tabular-nums';
const UP = 'text-emerald-400', DOWN = 'text-rose-400';
const tone = (n: number | null | undefined) => (n == null || fmtMb(n) === '0.0' ? 'text-white/70' : n > 0 ? UP : DOWN);
const LINK = 'flex min-h-11 items-center text-[16px] font-bold text-white hover:text-[#7dd3fc] hover:underline';

export default function NvdrClient({ view }: { view: NvdrView }) {
  const sp = useSearchParams();
  return <NvdrBody view={view} days={parseDays(sp.get('d'))} />;
}

function setDays(d: FlowDays) {
  const p = new URLSearchParams(window.location.search);
  if (d === 5) p.set('d', '5'); else p.delete('d');
  const q = p.toString();
  window.history.replaceState(null, '', q ? `?${q}` : window.location.pathname);
}

export function NvdrBody({ view, days }: { view: NvdrView; days: FlowDays }) {
  const [query, setQuery] = useState('');
  const total = flowOf(view.totals, days);
  const found = useMemo(() => searchStocks(view.stocks, query), [view.stocks, query]);
  const buys = useMemo(() => topFlows(view.stocks, days, 'buy'), [view.stocks, days]);
  const sells = useMemo(() => topFlows(view.stocks, days, 'sell'), [view.stocks, days]);
  const groups = useMemo(() => sortedGroups(view.groups, days), [view.groups, days]);
  const span = `${days} วัน`;

  return (
    <FullWidthPage className="space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <h1 className="text-[23px] font-extrabold tracking-tight text-white">Fund Flow (NVDR)</h1>
            <p className="mt-0.5 text-[15px] text-white/65" data-testid="nvdr-asof">ข้อมูล ณ {view.date ? formatThaiDay(view.date) : '—'}</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 md:w-auto">
            <div className="flex rounded-xl border border-white/[0.1] bg-white/[0.04] p-1" role="group" aria-label="ช่วงเวลา">
              {([1, 5] as const).map(d => (
                <button key={d} type="button" onClick={() => setDays(d)} aria-pressed={days === d} data-testid={`nvdr-days-${d}`}
                  className={`min-h-11 rounded-lg px-4 text-[15px] font-semibold ${days === d ? 'bg-[#338ced] text-white' : 'text-white/65 hover:text-white'}`}>
                  {d} วัน
                </button>
              ))}
            </div>
            <div className="relative min-w-0 flex-1 md:w-[300px] md:flex-none">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" aria-hidden />
              <input type="text" value={query} onChange={e => setQuery(e.target.value)} placeholder="ค้นหาหุ้น เช่น PTT" aria-label="ค้นหาหุ้น"
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-white/[0.05] pl-9 pr-12 text-[16px] text-white outline-none placeholder:text-white/60 focus:border-white/40" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label="ล้างคำค้น" className="absolute right-0 top-0 h-11 w-11 text-[16px] text-white/65 hover:text-white">✕</button>}
            </div>
          </div>
        </div>
        <p className="text-[15px] leading-relaxed text-white/65">NVDR มักใช้แทนแรงต่างชาติ แต่ไม่ใช่ยอดต่างชาติทั้งหมด · SET ออกข้อมูลช้า 1 วันทำการ</p>
      </header>

      {view.stocks.length === 0 ? (
        <p className={`${CARD} p-5 text-[16px] text-white/70`} data-testid="nvdr-empty">ยังไม่มีข้อมูล NVDR</p>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3 md:gap-4" aria-label={`ยอดรวม ${span}`} data-testid="nvdr-totals">
            <Total label="สุทธิ" value={fmtMb(total?.net, true)} cls={tone(total?.net)} />
            <Total label="ซื้อ" value={fmtMb(total?.buy)} cls="text-white" />
            <Total label="ขาย" value={fmtMb(total?.sell)} cls="text-white" />
          </section>

          {query.trim() ? (
            <section className={CARD} data-testid="nvdr-search">
              <h2 className={`${H2} px-4 pt-4`}>ผลค้นหา {found.length} ตัว</h2>
              {found.length === 0 ? <p className="px-4 py-4 text-[16px] text-white/70">ไม่พบหุ้นนี้ในข้อมูล NVDR</p> : (
                <table className="mt-1 w-full text-[16px]">
                  <thead><tr className="border-b border-white/[0.08]">
                    <th className={`${TH} pl-4 text-left`}>หุ้น</th><th className={`${TH} text-right`}>สุทธิ 1 วัน (ลบ.)</th><th className={`${TH} text-right`}>สุทธิ 5 วัน (ลบ.)</th>
                    <th className={`${TH} hidden text-right md:table-cell`}>ซื้อ {span}</th><th className={`${TH} hidden pr-4 text-right md:table-cell`}>ขาย {span}</th>
                  </tr></thead>
                  <tbody>{found.map(s => {
                    const f = flowOf(s, days);
                    return (
                      <tr key={s.symbol} className="border-b border-white/[0.05] last:border-0" data-testid="nvdr-found" data-symbol={s.symbol}>
                        <td className="pl-4"><Link href={`/stock/${s.symbol}`} prefetch={false} className={LINK}>{s.symbol}</Link></td>
                        <td className={`${NUM} font-semibold ${tone(s.d1?.net)}`}>{fmtMb(s.d1?.net, true)}</td>
                        <td className={`${NUM} font-semibold ${tone(s.d5?.net)}`}>{fmtMb(s.d5?.net, true)}</td>
                        <td className={`${NUM} hidden text-white/80 md:table-cell`}>{fmtMb(f?.buy)}</td>
                        <td className={`${NUM} hidden pr-4 text-white/80 md:table-cell`}>{fmtMb(f?.sell)}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              )}
            </section>
          ) : (
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <TopTable title="ซื้อสุทธิสูงสุด" span={span} rows={buys} side="buy" />
              <TopTable title="ขายสุทธิสูงสุด" span={span} rows={sells} side="sell" />
            </div>
          )}

          <Groups rows={groups} span={span} />
        </>
      )}
    </FullWidthPage>
  );
}

function Total({ label, value, cls }: { label: string; value: string; cls: string }) {
  return (
    <div className={`${CARD} px-4 py-3 md:px-5 md:py-4`}>
      <p className="text-[15px] text-white/65">{label} (ลบ.)</p>
      <p className={`mt-0.5 whitespace-nowrap text-[24px] font-extrabold tabular-nums md:text-[30px] ${cls}`} data-testid={`nvdr-total-${label}`}>{value}</p>
    </div>
  );
}

function TopTable({ title, span, rows, side }: { title: string; span: string; rows: (Flow & { symbol: string })[]; side: 'buy' | 'sell' }) {
  const max = Math.max(...rows.map(r => Math.abs(r.net)), 1);
  return (
    <section className={CARD} data-testid={`nvdr-top-${side}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pt-4">
        <h2 className={H2}>{title} <span className="text-[15px] font-normal text-white/65">· {span}</span></h2>
        <span className="text-[14px] text-white/60">{TOP_N} อันดับ</span>
      </div>
      {rows.length === 0 ? <p className="px-4 py-4 text-[16px] text-white/70">ไม่มีหุ้นที่{side === 'buy' ? 'ซื้อ' : 'ขาย'}สุทธิ</p> : (
        <table className="mt-1 w-full table-fixed text-[16px]">
          <thead><tr className="border-b border-white/[0.08]">
            <th className={`${TH} w-[42%] pl-4 text-left md:w-[30%]`}>หุ้น</th><th className={`${TH} pr-4 text-right md:pr-3`}>สุทธิ (ลบ.)</th>
            <th className={`${TH} hidden w-[20%] text-right md:table-cell`}>ซื้อ</th><th className={`${TH} hidden w-[20%] pr-4 text-right md:table-cell`}>ขาย</th>
          </tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={r.symbol} className="border-b border-white/[0.05] last:border-0 hover:bg-white/[0.03]" data-testid="nvdr-row" data-symbol={r.symbol}>
              <td className="pl-4"><div className="flex items-center gap-2"><span className="w-6 shrink-0 text-[14px] tabular-nums text-white/60">{i + 1}</span>
                <Link href={`/stock/${r.symbol}`} prefetch={false} className={`${LINK} min-w-0 flex-1`}>{r.symbol}</Link></div></td>
              <td className={`${NUM} pr-4 font-bold md:pr-3 ${side === 'buy' ? UP : DOWN}`}>
                {fmtMb(r.net, true)}
                <span className="mt-0.5 flex h-1.5 justify-end rounded-full bg-white/[0.05]" aria-hidden>
                  <span className={`h-full rounded-full ${side === 'buy' ? 'bg-emerald-500/70' : 'bg-rose-500/70'}`} style={{ width: `${(Math.abs(r.net) / max) * 100}%` }} />
                </span>
              </td>
              <td className={`${NUM} hidden text-white/80 md:table-cell`}>{fmtMb(r.buy)}</td>
              <td className={`${NUM} hidden pr-4 text-white/80 md:table-cell`}>{fmtMb(r.sell)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

function Groups({ rows, span }: { rows: (Flow & { name: string })[]; span: string }) {
  const max = Math.max(...rows.map(r => Math.abs(r.net)), 1);
  const cols = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[200px_minmax(0,1fr)_110px_110px_110px]';
  return (
    <section className={`${CARD} p-4`} data-testid="nvdr-groups">
      <h2 className={H2}>กลุ่มอุตสาหกรรม <span className="text-[15px] font-normal text-white/65">· {span}</span></h2>
      <div className={`${cols} mt-2 border-b border-white/[0.08] pb-2 text-[14px] text-white/60`}>
        <span>กลุ่ม</span>
        <span className="hidden grid-cols-2 md:grid"><span className="pr-3 text-right">← ขายสุทธิ</span><span className="pl-3">ซื้อสุทธิ →</span></span>
        <span className="text-right">สุทธิ (ลบ.)</span><span className="hidden text-right md:block">ซื้อ</span><span className="hidden text-right md:block">ขาย</span>
      </div>
      {rows.map(r => (
        <div key={r.name} className={`${cols} border-b border-white/[0.05] py-2.5 text-[16px] last:border-0`} data-testid="nvdr-group" data-group={r.name}>
          <span className="font-semibold text-white">{r.name}</span>
          <span className="relative order-last col-span-2 mt-1.5 h-4 rounded bg-white/[0.04] md:order-none md:col-span-1 md:mt-0" aria-hidden>
            <span className="absolute inset-y-[-3px] left-1/2 w-px bg-white/60" />
            <span className={`absolute inset-y-0 rounded ${r.net >= 0 ? 'left-1/2 bg-emerald-500/75' : 'right-1/2 bg-rose-500/75'}`} style={{ width: `${(Math.abs(r.net) / max) * 50}%` }} />
          </span>
          <span className={`text-right font-bold tabular-nums ${tone(r.net)}`}>{fmtMb(r.net, true)}</span>
          <span className="hidden text-right tabular-nums text-white/80 md:block">{fmtMb(r.buy)}</span>
          <span className="hidden text-right tabular-nums text-white/80 md:block">{fmtMb(r.sell)}</span>
        </div>
      ))}
    </section>
  );
}
