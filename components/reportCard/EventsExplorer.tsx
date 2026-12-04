'use client';

// ตาราง "จุดซื้อทั้งหมด" ของ Report Card แบบเหตุการณ์ (RS-7 และ Martin Luk) — กรองทั้งหมดฝั่ง client จากรายการที่ส่งมาจาก server
// หน้าที่ใช้ยังเป็น static (○) · ฟังก์ชันกรอง/สรุปอยู่ lib/rcFilter.ts (มี test)

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { SETUP_LABEL, fmtRate, type LukEvent, type Rs7BuyEvent } from '@/lib/rcEvents';
import {
  LUK_ALL, RS7_ALL, distinct, filterLuk, filterRs7, paginate, sortLuk, sortRs7, summarizeLuk, summarizeRs7,
  type LukFilter, type Rs7Filter, type StopFilter,
} from '@/lib/rcFilter';
import { PHASE_NAME, lukSetupHref, patternBlurb, patternHref, patternName } from '@/lib/rcNames';
import StatusLabel from '@/components/reportCard/StatusLabel';
import RegimeLabel from '@/components/reportCard/RegimeLabel';
import { CARD, Pt, Ret, TD, TDR, TH, THR, thaiDate } from '@/components/reportCard/EventsUi';

const PHASE_STYLE: Record<string, { bg: string; fg: string }> = {
  A: { bg: '#450a0a', fg: '#fecaca' }, B: { bg: '#3b2f0b', fg: '#fde68a' }, C: { bg: '#064e3b', fg: '#a7f3d0' }, neutral: { bg: '#1f2937', fg: '#d1d5db' },
};
const phaseText = (ph: string) => (ph === 'neutral' ? PHASE_NAME.neutral : `${ph} ${PHASE_NAME[ph] ?? ''}`.trim());

function PhaseBadge({ ph }: { ph: string | null }) {
  const k = ph ?? 'neutral';
  const s = PHASE_STYLE[k] ?? PHASE_STYLE.neutral;
  return <span className="whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-bold" style={{ background: s.bg, color: s.fg }}>{phaseText(k)}</span>;
}

// ── ชิ้นส่วนตัวกรอง ──────────────────────────────────────────────────────────
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`rounded-md border px-2.5 py-0.5 text-[13px] font-semibold transition-colors ${on ? 'border-[#338ced] bg-[#338ced]/25 text-white' : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white/85'}`}>
      {children}
    </button>
  );
}

function Lbl({ children }: { children: ReactNode }) {
  return <span className="text-[13px] text-white/50">{children}</span>;
}

function DateBox({ label, value, onChange, min, max, testid }: { label: string; value: string | null; onChange: (v: string | null) => void; min: string; max: string; testid: string }) {
  return (
    <label className="flex items-center gap-1.5">
      <Lbl>{label}</Lbl>
      <input type="date" value={value ?? ''} min={min} max={max} data-testid={testid} onChange={e => onChange(e.target.value || null)}
        className="rounded-md border border-white/10 bg-[#10131b] px-2 py-0.5 text-[13px] text-white [color-scheme:dark]" />
    </label>
  );
}

const toggle = <T,>(xs: T[], x: T): T[] => (xs.includes(x) ? xs.filter(v => v !== x) : [...xs, x]);

function Pager({ page, pages, total, size, onPage }: { page: number; pages: number; total: number; size: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  const a = (page - 1) * size + 1, b = Math.min(total, page * size);
  const btn = 'rounded-md border border-white/10 px-3 py-1 text-[13px] text-white/75 disabled:opacity-35';
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2" data-testid="rce-pager">
      <span className="text-[13px] text-white/50">แถว {a}–{b} จาก {total.toLocaleString('en-US')} · หน้า {page}/{pages}</span>
      <span className="flex gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} data-testid="rce-prev">← ก่อนหน้า</button>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)} data-testid="rce-next">ถัดไป →</button>
      </span>
    </div>
  );
}

const Stock = ({ t }: { t: string }) => <Link href={`/stock/${encodeURIComponent(t)}`} className="font-bold text-[#60a5fa] hover:underline">{t}</Link>;
const Wait = () => <span className="text-white/35">รอ</span>;
const DateCell = ({ d, src }: { d: string; src: string | null }) => (
  <td className={`${TD} text-left whitespace-nowrap`}>{thaiDate(d)}{src === 'backfill' && <span className="ml-1 text-[12px] text-white/35">ย้อนหลัง</span>}</td>
);

// ── RS-7 ───────────────────────────────────────────────────────────────────
export function Rs7Explorer({ events }: { events: Rs7BuyEvent[] }) {
  const [f, setF] = useState<Rs7Filter>(RS7_ALL);
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => sortRs7(events), [events]);
  const patterns = useMemo(() => distinct(events.map(e => e.pattern)).sort((a, b) => a - b), [events]);
  const phases = useMemo(() => ['A', 'B', 'C', 'neutral'].filter(p => events.some(e => (e.phase ?? 'neutral') === p)), [events]);
  const minD = sorted.length ? sorted[sorted.length - 1].date : '', maxD = sorted.length ? sorted[0].date : '';
  const rows = useMemo(() => filterRs7(sorted, f), [sorted, f]);
  const sum = useMemo(() => summarizeRs7(rows), [rows]);
  const pg = paginate(rows, page);
  const set = (n: Partial<Rs7Filter>) => { setF(o => ({ ...o, ...n })); setPage(1); };
  const isAll = !f.from && !f.to && !f.patterns.length && !f.phases.length;
  return (
    <section className={`${CARD} p-4`} data-testid="rce-explorer">
      <h2 className="text-[15px] font-extrabold text-white">จุดซื้อทั้งหมด</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <DateBox label="วันที่" value={f.from} min={minD} max={maxD} onChange={v => set({ from: v })} testid="rce-from" />
        <DateBox label="ถึง" value={f.to} min={minD} max={maxD} onChange={v => set({ to: v })} testid="rce-to" />
        <button type="button" onClick={() => { setF(RS7_ALL); setPage(1); }} disabled={isAll} data-testid="rce-clear"
          className="rounded-md border border-white/10 px-2.5 py-0.5 text-[13px] font-semibold text-white/70 disabled:opacity-40">ทั้งหมด</button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="rce-f-pattern">
        <Lbl>รูปแบบ</Lbl>
        {patterns.map(p => <Chip key={p} on={f.patterns.includes(p)} onClick={() => set({ patterns: toggle(f.patterns, p) })}>{p} {patternName(p)}</Chip>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="rce-f-phase">
        <Lbl>ช่วงตลาด</Lbl>
        {phases.map(p => <Chip key={p} on={f.phases.includes(p)} onClick={() => set({ phases: toggle(f.phases, p) })}>{phaseText(p)}</Chip>)}
      </div>
      <div className="mt-3 rounded-lg bg-white/[0.04] px-3 py-2 text-[14px] text-white/80" data-testid="rce-sum">
        <b>{sum.n.toLocaleString('en-US')}</b> ครั้ง · ชนะ <b>{fmtRate(sum.winPct)}</b> (20 วัน) · เฉลี่ย <b><Ret v={sum.avg} /></b>
        {' '}· เทียบ SET <b><Pt v={sum.excess} /></b> จุด
        <span className="ml-2 text-[13px] text-white/45">(วัดครบ 20 วัน {sum.nDone.toLocaleString('en-US')} ครั้ง · ที่เหลือ &ldquo;รอ&rdquo;)</span>
      </div>
      {rows.length === 0 ? (
        <div className="py-8 text-center text-[14px] text-white/55" data-testid="rce-none">ไม่มีจุดซื้อตามตัวกรองนี้</div>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-[14px]" data-testid="rce-table">
            <thead><tr>
              <th className={`${TH} text-left`}>วันที่</th><th className={`${TH} text-left`}>หุ้น</th><th className={`${TH} text-left`}>สัญญาณ</th>
              <th className={`${TH} text-left`}>ตลาดตอนซื้อ</th><th className={THR}>ราคาเข้า</th><th className={THR}>5 วัน</th><th className={THR}>10 วัน</th><th className={THR}>20 วัน</th>
            </tr></thead>
            <tbody>
              {pg.rows.map(r => (
                <tr key={`${r.date}-${r.ticker}-${r.pattern}`} data-row="1">
                  <DateCell d={r.date} src={r.source} />
                  <td className={`${TD} text-left`}><Stock t={r.ticker} /></td>
                  <td className={`${TD} text-left`}>
                    <Link href={patternHref(r.pattern)} className="font-semibold text-white/90 hover:underline" data-testid={`rce-pattern-link-${r.pattern}`}>{r.pattern} {patternName(r.pattern)}</Link>
                    <div className="text-[12px] text-white/50">{patternBlurb(r.pattern)} · <StatusLabel status={r.status} className="font-semibold text-white/80" /></div>
                  </td>
                  <td className={`${TD} text-left`}><PhaseBadge ph={r.phase} /></td>
                  <td className={`${TDR} text-[#7dd3fc]`}>{r.entry?.toFixed(2) ?? '—'}</td>
                  {[r.r5, r.r10, r.r20].map((v, i) => <td key={i} className={TDR}>{v == null ? <Wait /> : <Ret v={v} />}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={pg.page} pages={pg.pages} total={rows.length} size={30} onPage={setPage} />
      <p className="mt-2 text-[12px] text-white/40">กดชื่อหุ้น → หน้า /stock · &ldquo;ย้อนหลัง&rdquo; = จากการคำนวณย้อนหลัง ไม่ใช่สิ่งที่หน้าเว็บแสดงในวันนั้น · ผล 20 วัน = 0 นับเป็นไม่ชนะ</p>
    </section>
  );
}

// ── Luk ────────────────────────────────────────────────────────────────────
const STOP_OPTS: { v: StopFilter; t: string }[] = [{ v: 'all', t: 'ทั้งหมด' }, { v: 'hit', t: 'โดน stop' }, { v: 'miss', t: 'ไม่โดน' }];

export function LukExplorer({ events, regimeRule = null }: { events: LukEvent[]; regimeRule?: string | null }) {
  const [f, setF] = useState<LukFilter>(LUK_ALL);
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => sortLuk(events), [events]);
  const regimes = useMemo(() => ['LONG', 'MIXED', 'DEFENSIVE', 'SHORT'].filter(r => events.some(e => e.regime === r)), [events]);
  const setups = useMemo(() => distinct(events.map(e => e.setup)), [events]);
  const minD = sorted.length ? sorted[sorted.length - 1].date : '', maxD = sorted.length ? sorted[0].date : '';
  const rows = useMemo(() => filterLuk(sorted, f), [sorted, f]);
  const sum = useMemo(() => summarizeLuk(rows), [rows]);
  const pg = paginate(rows, page);
  const set = (n: Partial<LukFilter>) => { setF(o => ({ ...o, ...n })); setPage(1); };
  const isAll = !f.from && !f.to && !f.regimes.length && !f.setups.length && f.stop === 'all';
  return (
    <section className={`${CARD} p-4`} data-testid="rce-explorer">
      <h2 className="text-[15px] font-extrabold text-white">จุดเข้าที่เกิดขึ้นจริงทั้งหมด</h2>
      <p className="mt-0.5 text-[13px] text-white/50">เฉพาะครั้งที่ราคาแตะจุดเข้าวันถัดไป (เข้าได้จริง)</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <DateBox label="วันที่" value={f.from} min={minD} max={maxD} onChange={v => set({ from: v })} testid="rce-from" />
        <DateBox label="ถึง" value={f.to} min={minD} max={maxD} onChange={v => set({ to: v })} testid="rce-to" />
        <span className="flex items-center gap-1.5" data-testid="rce-f-stop">
          <Lbl>โดน stop วันเข้า</Lbl>
          {STOP_OPTS.map(o => <Chip key={o.v} on={f.stop === o.v} onClick={() => set({ stop: o.v })}>{o.t}</Chip>)}
        </span>
        <button type="button" onClick={() => { setF(LUK_ALL); setPage(1); }} disabled={isAll} data-testid="rce-clear"
          className="rounded-md border border-white/10 px-2.5 py-0.5 text-[13px] font-semibold text-white/70 disabled:opacity-40">ทั้งหมด</button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="rce-f-regime">
        <Lbl>สภาพตลาด</Lbl>
        {regimes.map(r => <Chip key={r} on={f.regimes.includes(r)} onClick={() => set({ regimes: toggle(f.regimes, r) })}><RegimeLabel code={r} rule={regimeRule} /></Chip>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="rce-f-setup">
        <Lbl>setup</Lbl>
        {setups.map(s => <Chip key={s} on={f.setups.includes(s)} onClick={() => set({ setups: toggle(f.setups, s) })}>{SETUP_LABEL[s] ?? s}</Chip>)}
      </div>
      <div className="mt-3 rounded-lg bg-white/[0.04] px-3 py-2 text-[14px] text-white/80" data-testid="rce-sum">
        <b>{sum.n.toLocaleString('en-US')}</b> ครั้ง · ชนะ <b>{fmtRate(sum.winPct)}</b> (10 วัน) · เฉลี่ย <b><Ret v={sum.avg} /></b> · โดน stop วันเข้า <b>{fmtRate(sum.stopPct)}</b>
        <span className="ml-2 text-[13px] text-white/45">(วัดครบ 10 วัน {sum.nDone.toLocaleString('en-US')} ครั้ง · ที่เหลือ &ldquo;รอ&rdquo;)</span>
      </div>
      {rows.length === 0 ? (
        <div className="py-8 text-center text-[14px] text-white/55" data-testid="rce-none">ไม่มีรายการตามตัวกรองนี้</div>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-[14px]" data-testid="rce-table">
            <thead><tr>
              <th className={`${TH} text-left`}>วันที่</th><th className={`${TH} text-left`}>หุ้น</th><th className={`${TH} text-left`}>Setup</th><th className={`${TH} text-left`}>สภาพตลาด</th>
              <th className={THR}>ราคาเข้า</th><th className={THR}>stop</th><th className={THR}>โดน stop วันเข้า</th><th className={THR}>ปิดวันเข้า</th>
              <th className={THR}>5 วัน</th><th className={THR}>10 วัน</th><th className={THR}>ผลถ้าใช้ stop</th>
            </tr></thead>
            <tbody>
              {pg.rows.map(r => (
                <tr key={`${r.date}-${r.symbol}-${r.setup}`} data-row="1">
                  <DateCell d={r.date} src={r.source} />
                  <td className={`${TD} text-left`}><Stock t={r.symbol} /></td>
                  <td className={`${TD} text-left whitespace-nowrap`}><Link href={lukSetupHref(r.setup)} className="hover:underline" data-testid={`rce-setup-link-${r.setup}`}>{SETUP_LABEL[r.setup] ?? r.setup}</Link></td>
                  <td className={`${TD} text-left whitespace-nowrap`}><RegimeLabel code={r.regime} rule={regimeRule} /></td>
                  <td className={`${TDR} text-[#7dd3fc]`}>{r.entry?.toFixed(2) ?? '—'}</td>
                  <td className={TDR}>{r.stop?.toFixed(2) ?? '—'}</td>
                  <td className={TDR}>{r.stoppedEntryDay == null ? '—' : r.stoppedEntryDay ? <span className="text-[#fca5a5]">โดน</span> : <span className="text-white/55">ไม่โดน</span>}</td>
                  {[r.rClose, r.r5, r.r10, r.rStop].map((v, i) => <td key={i} className={TDR}>{v == null ? <Wait /> : <Ret v={v} />}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={pg.page} pages={pg.pages} total={rows.length} size={30} onPage={setPage} />
      <p className="mt-2 text-[12px] text-white/40">นับแบบระวังสุด: แท่งวันเข้าแตะทั้งจุดเข้าและ stop = โดน stop (กราฟรายวันไม่รู้ว่าอะไรก่อน) · &ldquo;ย้อนหลัง&rdquo; = จากการคำนวณย้อนหลัง</p>
    </section>
  );
}
