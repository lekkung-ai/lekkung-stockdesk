'use client';

// หน้าแรก "กำลังจะขึ้นเครื่องหมาย": XR / XW / หุ้นเพิ่มทุนเข้าเทรด (เดิม) + XD จาก news_flags · "เพิ่งเข้ามา" กดกาง
// Facts: /data/capital_events.json (static file, same fetch as /calendar) · prices: the scan closes the page already has (props) ·
// XD rows come from the server (lib/homeEvents xdRows) · every number comes from lib/capitalCalc (selectCapitalCard → xrCalc / listingCalc / xwCalc), none is computed here.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  fmtDay, fmtPct, fmtPrice, isHalted, niceNum, parseRatio, selectCapitalCard, tradingDaysAhead, CARD_AHEAD_TRADING_DAYS, CARD_BACK_TRADING_DAYS, CARD_VISIBLE_ROWS,
  type CapitalCardRow, type CapitalEventsFile,
} from '@/lib/capitalCalc';
import { mergeMarks, type MarkRow, type XdRow } from '@/lib/homeEvents';
import type { NewsFlagsFile } from '@/lib/newsFlags';
import { rightsAsOf, rightsStamp } from '@/lib/keptRights';
import { useBangkokToday } from './useBangkokToday';

const AMBER = '#f59e0b';

const CHIP: Record<string, string> = {
  XD: 'bg-[#0c2f3f] text-[#7dd3fc] border-[#155e75]',
  XR: 'bg-[#2e1065] text-[#c4b5fd] border-[#4c1d95]',
  XW: 'bg-[#3f2a06] text-[#fcd34d] border-[#78350f]',
  PP: 'bg-[#3b0764] text-[#f0abfc] border-[#86198f]',
  RO: 'bg-[#1e1b4b] text-[#a5b4fc] border-[#3730a3]',
  DEFAULT: 'bg-[#1f2937] text-[#d1d5db] border-[#374151]',
};

function when(row: { date: string }, today: string): { text: string; cls: string } {
  if (row.date === today) return { text: 'วันนี้', cls: 'text-[#fbbf24] font-semibold' };
  if (row.date === tradingDaysAhead(today, 1)) return { text: `พรุ่งนี้ ${fmtDay(row.date, today)}`, cls: 'text-white/70' };
  return { text: fmtDay(row.date, today), cls: 'text-white/55' };
}

/** Main figure of a row: "5.5 : 1 @ 0.32 · +18.2%" / "+9.0% @ 1.35 · ⚠ ต่ำกว่าตลาด 33%". */
function Figure({ row }: { row: CapitalCardRow }) {
  const parts: React.ReactNode[] = [];
  const ratio = parseRatio(row.ratioText);
  if (row.kind === 'XR') {
    if (ratio) parts.push(<span key="r">{niceNum(ratio.old)} : {niceNum(ratio.new)}{row.price != null ? ` @ ${fmtPrice(row.price)}` : ''}</span>);
    if (row.pctNew != null) parts.push(<span key="p">{fmtPct(row.pctNew)}</span>);
    if (row.warn) parts.push(<span key="w" style={{ color: AMBER }}>⚠ หุ้นเพิ่มมาก</span>);
  } else if (row.kind === 'XW') {
    if (ratio) parts.push(<span key="r">W {niceNum(ratio.old)} : {niceNum(ratio.new)}</span>);
    if (row.pctNew != null) parts.push(<span key="p">{fmtPct(row.pctNew)} ถ้าแปลงหมด</span>);
  } else {
    if (row.pctNew != null) parts.push(<span key="p">{fmtPct(row.pctNew)}{row.price != null ? ` @ ${fmtPrice(row.price)}` : ''}</span>);
    if (row.warn && row.discountPct != null) parts.push(<span key="w" style={{ color: AMBER }}>⚠ ต่ำกว่าตลาด {Math.round(row.discountPct)}%</span>);
  }
  if (row.halted) parts.push(<span key="h" className="text-white/45">งดซื้อขาย</span>);
  if (parts.length === 0) parts.push(<span key="n" className="text-white/40">ดูรายละเอียดในปฏิทิน</span>);
  return <>{parts.map((p, i) => <span key={i}>{i > 0 && <span className="text-white/25"> · </span>}{p}</span>)}</>;
}

function EventRow({ row, today }: { row: MarkRow; today: string }) {
  const w = when(row, today);
  const label = row.capital?.label ?? row.xd!.kind;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 border-t border-white/[0.05] first:border-t-0" data-testid="mark-row" data-ticker={row.ticker} data-kind={label}>
      <Link href={`/stock/${row.ticker}`} prefetch={false} className="text-[14px] font-bold text-blue-400 hover:text-blue-300">{row.ticker}</Link>
      <span className={`text-[13px] font-bold px-1.5 py-px rounded border whitespace-nowrap ${CHIP[label] ?? CHIP[row.capital?.kind ?? ''] ?? CHIP.DEFAULT}`}>{label}</span>
      <span className="text-[13px] text-white/80 min-w-0">
        {row.capital ? <Figure row={row.capital} /> : row.xd!.detail ?? '—'}
      </span>
      <span className={`ml-auto text-[13px] whitespace-nowrap ${w.cls}`}>{w.text}</span>
    </div>
  );
}

const MORE = 'inline-flex items-center max-md:min-w-11 text-[13px] text-white/60 hover:text-white max-md:min-h-11';
const LINK = 'inline-flex items-center text-[13px] text-[#7dd3fc] hover:underline max-md:min-h-11';

function Rows({ rows, today, empty }: { rows: MarkRow[]; today: string; empty: string }) {
  const [open, setOpen] = useState(false);
  const more = rows.length - CARD_VISIBLE_ROWS;
  if (rows.length === 0) return <p className="text-[13px] text-white/45 py-1.5">{empty}</p>;
  return (
    <>
      <div>{(open ? rows : rows.slice(0, CARD_VISIBLE_ROWS)).map(r => <EventRow key={r.id} row={r} today={today} />)}</div>
      {more > 0 && <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} className={MORE}>{open ? '▴ ย่อ' : `อีก ${more} รายการ ▾`}</button>}
    </>
  );
}

function stamp(generatedAt: string | undefined): string {
  if (!generatedAt) return '';
  const m = generatedAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return '';
  return `${fmtDay(`${m[1]}-${m[2]}-${m[3]}`, `${m[1]}-01-01`)} ${m[4]}:${m[5]}`;
}

/** xd = null → อ่าน news_flags.json ไม่ได้ · asOf = วันของข้อมูล (ใช้ก่อนรู้วันจริงในเบราว์เซอร์) */
export default function CapitalEventsCard({ prices, xd, asOf }: { prices: Record<string, number>; xd: XdRow[] | null; asOf: string }) {
  const [recentOpen, setRecentOpen] = useState(false);
  const [file, setFile] = useState<CapitalEventsFile | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [halted, setHalted] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch('/data/capital_events.json')
      .then(r => (r.ok ? (r.json() as Promise<CapitalEventsFile>) : null))
      .then(f => {
        const ok = !!f && Array.isArray(f.events);
        setFile(ok ? f : null);
        setState(ok ? 'ok' : 'failed');
      })
      .catch(() => setState('failed'));
    fetch('/data/news_flags.json')
      .then(r => (r.ok ? (r.json() as Promise<NewsFlagsFile>) : null))
      .then(f => {
        const s = new Set<string>();
        for (const [t, flags] of Object.entries(f?.flags ?? {})) {
          if (Array.isArray(flags) && isHalted(flags.filter(x => x?.type === 'mark').map(x => x.label))) s.add(t);
        }
        setHalted(s);
      })
      .catch(() => { /* no marks → nothing treated as halted */ });
  }, []);

  const today = useBangkokToday(asOf);
  const card = useMemo(() => selectCapitalCard(file?.events, { today, prices, halted }), [file, today, prices, halted]);

  const marks = useMemo(() => mergeMarks(card.upcoming, xd ?? [], today), [card, xd, today]);
  const recent = useMemo<MarkRow[]>(() => card.recent.map(r => ({ id: r.id, ticker: r.ticker, date: r.date, capital: r, xd: null })), [card]);

  return (
    <section className="bg-[#13161e] border border-white/[0.07] rounded-xl p-4 min-w-0" data-testid="home-capital-events">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 mb-2">
        <h2 className="text-[14px] font-semibold text-white">กำลังจะขึ้นเครื่องหมาย</h2>
        {state === 'ok' && file?.generated_at && <span className="text-[13px] text-white/45">ข่าว SET ถึง {stamp(file.generated_at)}</span>}
      </div>
      {state === 'loading' ? (
        <div className="h-24 bg-white/[0.04] rounded animate-pulse" />
      ) : (
        <>
          {state === 'failed' && <p className="text-[13px] text-white/45 py-1">ยังโหลดข้อมูล XR / XW / หุ้นเพิ่มทุนไม่ได้</p>}
          {state === 'ok' && file?.sources?.settrade_calendar?.ok === false && (
            <p className="text-[13px] text-[#EF9F27] py-1" data-testid="rights-kept">{rightsAsOf(file) ? `รอบล่าสุดดึง XR / XW ไม่ได้ · ใช้ข้อมูลที่เก็บไว้เมื่อ ${rightsStamp(rightsAsOf(file), today)}` : 'รอบล่าสุดดึง XR / XW ไม่ได้ · รายการอาจไม่ครบ'}</p>
          )}
          {xd == null && <p className="text-[13px] text-white/45 py-1">ยังโหลดข้อมูล XD ไม่ได้</p>}
          {(state === 'ok' || (xd?.length ?? 0) > 0) && <Rows rows={marks} today={today} empty={`ไม่มีเครื่องหมายใน ${CARD_AHEAD_TRADING_DAYS} วันทำการข้างหน้า`} />}
          <div><Link href="/calendar" className={LINK}>ดูทั้งหมดในปฏิทิน →</Link></div>
          {state === 'ok' && (
            <div className="mt-1 border-t border-white/[0.06] pt-1">
              <button type="button" onClick={() => setRecentOpen(v => !v)} aria-expanded={recentOpen} aria-controls="home-recent-listings" className={MORE} data-testid="recent-toggle">
                เพิ่งเข้ามา ({CARD_BACK_TRADING_DAYS} วันทำการ) · {recent.length} รายการ {recentOpen ? '▴' : '▾'}
              </button>
              <div id="home-recent-listings" hidden={!recentOpen}>
                <Rows rows={recent} today={today} empty={`ไม่มีเหตุการณ์ทุนใน ${CARD_BACK_TRADING_DAYS} วันที่ผ่านมา`} />
                <Link href="/calendar?type=new" className={LINK}>ดูหุ้นใหม่เข้าทั้งหมดในปฏิทิน →</Link>
              </div>
            </div>
          )}
          <p className="text-[13px] text-white/45 mt-1 leading-snug">
            ⚠ = หุ้นใหม่ได้มาถูกกว่าราคาตลาดเกิน 10% และมากกว่า 5% ของหุ้นเดิม → ผู้ได้หุ้นมีกำไร อาจมีแรงขาย · XR ที่หุ้นเพิ่ม ≥ 50% ก็ขึ้น ⚠
          </p>
        </>
      )}
    </section>
  );
}
