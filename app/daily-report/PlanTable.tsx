'use client';

// ตาราง "ใกล้จุดเข้า": จอกว้าง = ตาราง · มือถือ = รายการ (ไม่ต้องเลื่อนขวา) · แถวมาจาก lib/tomorrowPlan
import { Fragment, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { fmtNum } from '@/lib/dailyReport';
import { APPROX_TIP } from '@/lib/breakoutBox';
import { LIMIT_LABEL } from '@/lib/exitStudy';
import { WAIT_LABEL, WAIT_NOTE } from '@/lib/scanNotes';
import { PLAN_LABEL, PLAN_VISIBLE_ROWS, type PlanRow } from '@/lib/tomorrowPlan';

// ≈ = ไฟล์สแกนไม่มีขอบบนจริง ราคานี้มาจากราคาปรับปันผล (lib/breakoutBox)
const near = (r: PlanRow) => (r.approx ? '≈ ' : '');
const stopText = (r: PlanRow) => `${r.stop != null ? near(r) : ''}${fmtNum(r.stop)}`;
const kindText = (r: PlanRow) => (r.approx ? `${r.entryKind} · ดูกราฟ` : r.entryKind);
const awayText = (r: PlanRow) => `${r.away.toFixed(1)}%`;

const NEW = <span className="ml-1 rounded bg-[#1D9E75] px-1 font-semibold text-white">ใหม่</span>;

/** สูตรที่ให้ราคา แล้วตามด้วยสูตรอื่นที่หุ้นผ่านวันนี้ (ไม่ได้ใช้ราคาของสูตรนั้น) */
function From({ r }: { r: PlanRow }) {
  const [main, ...rest] = r.from, also = r.both ? rest.filter(f => f.key === 'breakout') : rest;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
      {r.wait && <span className="rounded bg-[#f0a35e]/15 px-1.5 font-semibold text-[#f0a35e]" data-testid="plan-wait-tag">{r.wait}</span>}
      {r.both && <span className="rounded border border-[#5fd0a8]/50 bg-[#1D9E75]/20 px-1.5 font-semibold text-[#7ee2bd]" data-testid="plan-both">ผ่านทั้ง SEPA + Growth</span>}
      <span className="font-semibold text-white/85">{PLAN_LABEL[main.key]}{main.isNew && NEW}</span>
      {also.length > 0 && <span className="text-white/55" data-testid="plan-also">ผ่าน {also.map((f, i) => <Fragment key={f.key}>{i > 0 && ', '}{PLAN_LABEL[f.key]}{f.isNew && NEW}</Fragment>)} ด้วย</span>}
    </span>
  );
}

function Detail({ r }: { r: PlanRow }) {
  return (
    <dl className="grid gap-x-4 gap-y-1.5 text-[14px] text-white/75 md:grid-cols-[150px_minmax(0,1fr)]">
      <dt className="text-white/45">ทำไมติด</dt>
      <dd>{r.why.map(w => <span key={w} className="block">{w}</span>)}{r.approx && <span className="block text-[#f0a35e]">{APPROX_TIP}</span>}</dd>
      {r.vcp && <><dt className="text-white/45">ฐาน VCP</dt><dd>{r.vcp.text}{r.vcp.note && <span className="block text-white/50">{r.vcp.note}</span>}</dd></>}
      {r.events && <><dt className="text-white/45">เครื่องหมาย / ข่าว</dt>
      <dd>{r.events.length ? r.events.map(e => <span key={e.text} className="block">{e.text}{e.title && <span className="text-white/50"> · {e.title}</span>}</span>) : '—'}</dd></>}
    </dl>
  );
}

function Toggle({ open, onClick, id, ticker }: { open: boolean; onClick: () => void; id: string; ticker: string }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} aria-controls={id} aria-label={`${open ? 'พับ' : 'กาง'}รายละเอียด ${ticker}`}
      className="inline-flex h-8 w-8 items-center justify-center rounded text-white/50 hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-[#8b9cff] max-md:h-11 max-md:w-11">
      <ChevronDown size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  );
}

const Kind = ({ text }: { text: string | null }) => text && <span className="block text-[13px] font-normal text-white/55" data-testid="plan-kind">{text}</span>;

const WAIT_HEAD = 'border-t border-white/[0.07] bg-[#f0a35e]/[0.08] py-2.5 text-[15px] text-[#f0a35e]';
const TH = 'px-3 py-2.5 font-semibold whitespace-nowrap';
const TD = 'px-3 py-2 tabular-nums whitespace-nowrap';

export default function PlanTable({ rows, waiting }: { rows: PlanRow[]; waiting: PlanRow[] }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [all, setAll] = useState(false);
  const flip = (t: string) => setOpen(prev => { const n = new Set(prev); if (!n.delete(t)) n.add(t); return n; });
  // กดที่ไหนในแถวก็กางได้ ยกเว้นลิงก์ / ปุ่ม (ปุ่มลูกศรคือทางของแป้นพิมพ์)
  const onRow = (e: React.MouseEvent, t: string) => { if (!(e.target as HTMLElement).closest('a,button')) flip(t); };
  if (!rows.length && !waiting.length) return <p className="px-4 py-6 text-[14px] text-white/60" data-testid="plan-empty">วันนี้ไม่มีหุ้นใกล้จุดเข้าในกลุ่มนี้</p>;
  const shown = all ? rows : rows.slice(0, PLAN_VISIBLE_ROWS);
  const more = rows.length - PLAN_VISIBLE_ROWS;
  const stock = (t: string) => <Link href={`/stock/${t}`} prefetch={false} className="font-bold text-white hover:underline">{t}</Link>;

  const waitHead = <><b>{WAIT_LABEL} {waiting.length} ตัว</b><span className="ml-2 font-normal text-white/60">{WAIT_NOTE}</span></>;
  const tableRow = (r: PlanRow) => {
    const on = open.has(r.ticker), id = `plan-d-${r.ticker}`;
    return (
      <Fragment key={r.ticker}>
        <tr className="cursor-pointer border-t border-white/[0.05] hover:bg-white/[0.025]" onClick={e => onRow(e, r.ticker)} data-testid="plan-row" data-ticker={r.ticker}>
          <td className={TD}>{stock(r.ticker)}</td>
          <td className={`${TD} text-right font-semibold text-[#7dd3fc]`}>{fmtNum(r.close)}</td>
          <td className={`${TD} text-right font-semibold text-white`}>{near(r)}{fmtNum(r.entry)}<Kind text={kindText(r)} /></td>
          <td className={`${TD} text-right text-white/80`}>{awayText(r)}</td>
          <td className={`${TD} text-right text-[#c4b5fd]`}>{stopText(r)}</td>
          <td className="py-2 pl-6 pr-3"><From r={r} /></td>
          <td className="px-2 py-1"><Toggle open={on} onClick={() => flip(r.ticker)} id={id} ticker={r.ticker} /></td>
        </tr>
        <tr id={id} hidden={!on}><td colSpan={7} className="bg-white/[0.02] px-3 py-3"><Detail r={r} /></td></tr>
      </Fragment>
    );
  };
  const listRow = (r: PlanRow) => {
    const on = open.has(r.ticker), id = `plan-m-${r.ticker}`;
    return (
      <li key={r.ticker} className="border-t border-white/[0.06] first:border-t-0" data-testid="plan-item" data-ticker={r.ticker}>
        <div className="py-2 pl-4 pr-1" onClick={e => onRow(e, r.ticker)}>
          <div className="flex items-center gap-3">
            <span className="text-[17px]">{stock(r.ticker)}</span>
            <span className="text-[17px] font-semibold tabular-nums text-[#7dd3fc]">{fmtNum(r.close)}</span>
            <span className="ml-auto text-[14px] text-white/60">อีก <b className="tabular-nums text-white">{awayText(r)}</b></span>
            <Toggle open={on} onClick={() => flip(r.ticker)} id={id} ticker={r.ticker} />
          </div>
          <div className="flex flex-wrap gap-x-5 text-[14px] text-white/55">
            <span>ต้องผ่าน{r.entryKind && ` ${kindText(r)}`} <b className="tabular-nums text-white">{near(r)}{fmtNum(r.entry)}</b></span>
            <span>{r.stop == null ? 'ยังไม่มีจุดออก' : <>{r.stopKind} <b className="tabular-nums text-[#c4b5fd]">{stopText(r)}</b></>}</span>
          </div>
          <div className="mt-1 pr-3"><From r={r} /></div>
        </div>
        <div id={id} hidden={!on} className="bg-white/[0.02] px-4 py-3"><Detail r={r} /></div>
      </li>
    );
  };
  const moreButton = (
    <button type="button" onClick={() => setAll(v => !v)} aria-expanded={all} className="min-h-11 w-full text-[14px] text-[#6fb1f5] hover:bg-white/[0.03]" data-testid="plan-more">
      {all ? 'ย่อ' : `ดูอีก ${more} ตัว`}
    </button>
  );

  return (
    <div>
      <table className="w-full border-collapse text-[15px] max-md:hidden lg:table-fixed" data-testid="plan-table">
        <colgroup><col className="lg:w-[96px]" /><col className="lg:w-[92px]" /><col className="lg:w-[150px]" /><col className="lg:w-[84px]" /><col className="lg:w-[160px]" /><col /><col className="lg:w-[56px]" /></colgroup>
        <thead>
          <tr className="border-b border-white/[0.07] text-left text-[13px] text-white/45">
            <th className={TH}>หุ้น</th><th className={`${TH} text-right`}>ราคา</th><th className={`${TH} text-right`}>ต้องผ่าน</th>
            <th className={`${TH} text-right`}>อีก</th><th className={`${TH} text-right`}>{LIMIT_LABEL}</th><th className={`${TH} pl-6`}>มาจากสูตร</th>
            <th className={TH}><span className="sr-only">รายละเอียด</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map(tableRow)}
          {more > 0 && <tr><td colSpan={7} className="border-t border-white/[0.06] p-0">{moreButton}</td></tr>}
          {waiting.length > 0 && <tr><td colSpan={7} className={`${WAIT_HEAD} px-3`} data-testid="plan-wait-head">{waitHead}</td></tr>}
          {waiting.map(tableRow)}
        </tbody>
      </table>

      <ul className="md:hidden" data-testid="plan-list">
        {shown.map(listRow)}
        {more > 0 && <li className="border-t border-white/[0.06]">{moreButton}</li>}
        {waiting.length > 0 && <li className={`${WAIT_HEAD} px-4`}>{waitHead}</li>}
        {waiting.map(listRow)}
      </ul>
    </div>
  );
}
