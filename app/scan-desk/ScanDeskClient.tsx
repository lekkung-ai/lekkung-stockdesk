'use client';

// /scan-desk (โต๊ะคัดหุ้น) — 3 มุมมองของข้อมูลชุดเดียว: โต๊ะ (รายชื่อ + รายละเอียด) · กราฟรวม · มือถือทีละตัว
// ติดสูตรอะไรบ้าง / ลำดับ / กราฟ อยู่ใน lib/scanDesk.ts · "เก็บไว้ดู" = My Stocks เดิม (lib/myStocks)
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import FullWidthPage from '@/components/FullWidthPage';
import StaleDataBanner from '@/components/StaleDataBanner';
import { DEFAULT_MIN_ADTV_MB, inMinAdtv, parseAdtv } from '@/lib/liquidity';
import { addMyStockSymbol, loadMyStockSymbols, toggleMyStockSymbol } from '@/lib/myStocks';
import { extent, fmt, inFilter, isNewFor, linePath, miniChart, relativeToSet, signed, type DeskData, type DeskFilter, type DeskScan, type DeskStock } from '@/lib/scanDesk';
import { formatShortThaiDate } from '@/lib/utils';
import PriceChart, { EMA_COLOR, PRICE_COLOR } from './PriceChart';

const CARD = 'rounded-xl border border-white/[0.07] bg-[#13161e]';
const QUIET_BTN = 'h-11 rounded-lg border border-white/20 px-4 text-body text-ink transition-colors hover:bg-white/5';
const MAIN_BTN = 'h-11 rounded-lg bg-[#8e90ff] px-5 text-body font-semibold text-[#0d0f15] transition-colors hover:bg-[#a9abff]';
const upDown = (v: number | null) => (v == null || v === 0 ? 'text-meta' : v > 0 ? 'text-emerald-400' : 'text-rose-400');

type View = 'desk' | 'wall';

const thaiDate = (iso: string) => `${formatShortThaiDate(iso)} ${Number(iso.slice(0, 4)) + 543}`;

function New() {
  return <span className="text-label font-semibold text-emerald-400" title="เพิ่งติดสูตรวันนี้ ไม่ติดในวันก่อนหน้า">NEW</span>;
}

const subscribeSaved = (cb: () => void) => {
  window.addEventListener('mystocks-updated', cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener('mystocks-updated', cb); window.removeEventListener('storage', cb); };
};
function useSaved(): ReadonlySet<string> {
  const key = useSyncExternalStore(subscribeSaved, () => loadMyStockSymbols().join(','), () => '');
  return useMemo(() => new Set(key ? key.split(',') : []), [key]);
}

export default function ScanDeskClient({ data }: { data: DeskData | null }) {
  if (!data) {
    return (
      <FullWidthPage className="space-y-4">
        <h1 className="text-stat-lg font-bold text-white">โต๊ะคัดหุ้น</h1>
        <div className={`${CARD} p-8 text-center text-body text-meta`} data-testid="desk-no-data">ยังไม่มีข้อมูลสแกน · จะมาในรอบสแกนถัดไป</div>
      </FullWidthPage>
    );
  }
  return <Desk data={data} />;
}

function Desk({ data }: { data: DeskData }) {
  const saved = useSaved();
  // URL เป็นค่าเริ่มต้น แล้วเก็บใน state: ค่าจาก useSearchParams มาช้ากว่าการกดลูกศรรัว ๆ (อัปเดตแบบ transition)
  const initial = useSearchParams();
  const [sp, setSp] = useState(() => new URLSearchParams(initial.toString()));
  const view: View = sp.get('view') === 'wall' ? 'wall' : 'desk';
  const rawFilter = sp.get('filter') ?? 'all';
  const filter: DeskFilter = ['multi', 'saved'].includes(rawFilter) || data.scans.some(s => s.id === rawFilter) ? rawFilter : 'all';
  const minAdtv = parseAdtv(sp.get('adtv'), DEFAULT_MIN_ADTV_MB);
  const picked = sp.get('ticker')?.toUpperCase() ?? null;
  /** แก้ค่าใน URL · null = ค่าเริ่มต้น (เอาออก) · replaceState: ไม่โหลดหน้าใหม่ และไม่เพิ่มประวัติทุกครั้งที่เลื่อนหุ้น */
  const setParams = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) { if (v == null) q.delete(k); else q.set(k, v); }
    setSp(q);
    window.history.replaceState(null, '', q.size ? `/scan-desk?${q}` : '/scan-desk');
  };
  const setFilter = (f: DeskFilter) => setParams({ filter: f === 'all' ? null : f });
  const setPicked = (t: string) => setParams({ ticker: t });

  const base = useMemo(() => data.stocks.filter(s => inMinAdtv(s.adtvMb, minAdtv)), [data.stocks, minAdtv]);
  const list = base.filter(s => inFilter(s, filter, saved));
  const labels = useMemo(() => new Map(data.scans.map(s => [s.id, s.label])), [data.scans]);
  const failed = data.scans.filter(s => !s.ok);
  const setNow = data.setClose.at(-1) ?? null, setPrev = data.setClose.at(-2) ?? null;
  const setChg = setNow && setPrev ? (setNow / setPrev - 1) * 100 : null;
  const savedHere = data.stocks.filter(s => saved.has(s.ticker)).map(s => s.ticker);
  const savedText = savedHere.length ? `เก็บไว้ ${savedHere.length} ตัว: ${savedHere.join(', ')}` : 'ยังไม่ได้เก็บตัวไหน';

  const failedFilter = failed.find(s => s.id === filter);
  const emptyText = failedFilter ? `สูตร ${failedFilter.label} ดึงไม่สำเร็จในรอบนี้ จึงยังไม่รู้ว่ามีหุ้นติดกี่ตัว`
    : filter === 'saved' ? 'ไม่มีหุ้นใน My Stocks ที่ติดสแกนรอบนี้ กด "เก็บไว้ดู" ที่หุ้นตัวที่สนใจ'
    : 'ไม่มีหุ้นตามตัวกรองนี้';

  const chips: { key: DeskFilter; label: string; ok: boolean }[] = [
    { key: 'all', label: 'ทั้งหมด', ok: true },
    { key: 'multi', label: 'ติด 2 สูตรขึ้นไป', ok: true },
    ...data.scans.map(s => ({ key: s.id, label: s.label, ok: s.ok })),
    { key: 'saved', label: 'My Stocks', ok: true },
  ];
  const liquidToggle = (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-body text-white/80">
      <input type="checkbox" checked={minAdtv > 0} onChange={e => setParams({ adtv: e.target.checked ? null : '0' })} className="h-[18px] w-[18px] accent-[#8e90ff]" />
      ซ่อนหุ้นที่ซื้อขายเฉลี่ยไม่ถึง {minAdtv || DEFAULT_MIN_ADTV_MB} ล้านบาทต่อวัน
    </label>
  );

  return (
    <FullWidthPage className="space-y-4 tabular-nums">
      <header className="hidden flex-wrap items-center gap-x-6 gap-y-2 md:flex">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-stat-lg font-bold text-white">โต๊ะคัดหุ้น</h1>
          <span className="text-body text-meta" data-testid="desk-date">ข้อมูลวันที่ {thaiDate(data.tradeDate)}</span>
        </div>
        {setNow != null && (
          <div className="flex items-baseline gap-2 text-body">
            <span className="text-meta">SET</span><strong className="font-semibold text-ink">{fmt(setNow)}</strong><span className={upDown(setChg)}>{signed(setChg)}</span>
          </div>
        )}
        <div className="ml-auto flex rounded-lg border border-white/[0.12] p-0.5" role="group" aria-label="มุมมอง">
          {([['desk', 'ทีละตัว'], ['wall', 'กราฟรวม']] as [View, string][]).map(([k, label]) => (
            <button
              key={k} type="button" aria-pressed={view === k} onClick={() => setParams({ view: k === 'desk' ? null : k })}
              className={`h-11 rounded-md px-4 text-body transition-colors ${view === k ? 'bg-white/10 text-white' : 'text-meta hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {data.statsDate && data.statsDate > data.tradeDate ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-label text-amber-400" data-testid="desk-stale">
          <span aria-hidden="true">⚠</span>
          <span>ข้อมูลหน้านี้เป็นของวันที่ {thaiDate(data.tradeDate)} แต่สแกนอื่นของเว็บเป็นวันที่ {thaiDate(data.statsDate)} แล้ว</span>
        </div>
      ) : <StaleDataBanner generatedAt={`${data.tradeDate}T18:00:00+07:00`} />}
      {failed.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-label text-amber-400" data-testid="desk-failed">
          ดึงไม่สำเร็จในรอบนี้: {failed.map(s => s.label).join(', ')} (ไม่ได้แปลว่าไม่มีหุ้นติด)
        </div>
      )}

      <div className="hidden space-y-4 md:block">
        <div className="flex flex-wrap items-center gap-2">
          {chips.map(c => {
            const on = filter === c.key;
            return (
              <button
                key={c.key} type="button" aria-pressed={on} onClick={() => setFilter(c.key)} data-testid={`desk-chip-${c.key}`}
                className={`min-h-11 rounded-full border px-4 text-body font-medium transition-colors ${on ? 'border-ink bg-ink text-[#0d0f15]' : 'border-white/20 text-white/80 hover:bg-white/5'}`}
              >
                {c.label} <span className={c.ok ? 'opacity-75' : on ? 'text-amber-800' : 'text-amber-400'}>{c.ok ? base.filter(s => inFilter(s, c.key, saved)).length : 'ดึงไม่สำเร็จ'}</span>
              </button>
            );
          })}
          <div className="ml-auto">{liquidToggle}</div>
        </div>
        {view === 'desk'
          ? <DeskView data={data} list={list} labels={labels} filter={filter} saved={saved} picked={picked} onPick={setPicked} emptyText={emptyText} />
          : <WallView list={list} labels={labels} filter={filter} saved={saved} savedText={savedText} emptyText={emptyText} onOpen={t => setParams({ view: null, ticker: t })} />}
      </div>

      <div className="md:hidden">
        {filter !== 'all' && (
          <button type="button" onClick={() => setFilter('all')} className="mb-3 min-h-11 rounded-full border border-white/20 px-4 text-body text-ink" data-testid="desk-phone-filter">
            กรอง: {chips.find(c => c.key === filter)?.label} <span className="text-meta">แตะเพื่อดูทั้งหมด</span>
          </button>
        )}
        <PhoneView data={data} list={list} labels={labels} saved={saved} savedText={savedText} emptyText={emptyText} setNow={setNow} setChg={setChg} picked={picked} onPick={setPicked} />
        <div className="mt-2 flex justify-center">{liquidToggle}</div>
      </div>
    </FullWidthPage>
  );
}

/** ชื่อ 2 สูตรแรก (ตัดปลายได้) + จำนวนที่เหลือ (ไม่โดนตัด) */
function ScanSummary({ s, labels }: { s: DeskStock; labels: Map<string, string> }) {
  const more = s.scans.length - 2;
  return (
    <span className="flex min-w-0 gap-1 text-label text-meta">
      <span className="truncate">{s.scans.slice(0, 2).map(id => labels.get(id)).join(', ')}</span>{more > 0 && <span>+{more}</span>}
    </span>
  );
}

// ── มุมมองโต๊ะ ─────────────────────────────────────────────
function DeskView({ data, list, labels, filter, saved, picked, onPick, emptyText }: {
  data: DeskData; list: DeskStock[]; labels: Map<string, string>; filter: DeskFilter; saved: ReadonlySet<string>;
  picked: string | null; onPick: (t: string) => void; emptyText: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const at = Math.max(0, list.findIndex(s => s.ticker === picked));
  const cur = list[at];
  const go = (step: number) => onPick(list[(at + step + list.length) % list.length].ticker);

  // เลื่อนเฉพาะกล่องรายชื่อให้เห็นตัวที่เลือก (scrollIntoView จะเลื่อนทั้งหน้าด้วย)
  useEffect(() => {
    const el = box.current, row = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !row) return;
    const top = row.offsetTop, bottom = top + row.offsetHeight;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
  }, [cur?.ticker]);

  const onKey = (ev: KeyboardEvent) => {
    if (!list.length || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return;
    ev.preventDefault();
    const to = Math.max(0, Math.min(list.length - 1, at + (ev.key === 'ArrowDown' ? 1 : -1)));
    onPick(list[to].ticker);
    box.current?.querySelectorAll<HTMLElement>('button')[to]?.focus({ preventScroll: true });
  };

  return (
    <div className="@container">
      <div className="grid gap-4 @2xl:grid-cols-[300px_minmax(0,1fr)] @4xl:grid-cols-[340px_minmax(0,1fr)] @6xl:grid-cols-[400px_minmax(0,1fr)]">
        <section aria-label="รายชื่อหุ้น" className={`${CARD} flex min-h-[480px] min-w-0 flex-col overflow-hidden`}>
          <div className={`${ROW} border-b border-white/[0.07] py-3 text-label text-meta`}>
            <span data-testid="desk-count">{list.length} ตัว</span><span>3 เดือน</span><span className="text-right">ราคา</span><span className="text-right">RS</span>
          </div>
          <div ref={box} onKeyDown={onKey} className="relative min-h-0 flex-1 basis-0 overflow-y-auto">
            {list.map(s => <DeskRow key={s.ticker} s={s} labels={labels} on={s === cur} isNew={isNewFor(s, filter)} saved={saved.has(s.ticker)} onPick={onPick} />)}
            {!list.length && <p className="px-4 py-7 text-body text-meta" data-testid="desk-empty">{emptyText}</p>}
          </div>
        </section>
        {cur && <Detail data={data} s={cur} saved={saved.has(cur.ticker)} onStep={go} />}
      </div>
    </div>
  );
}

const ROW = 'grid grid-cols-[minmax(0,1fr)_72px_66px_30px] gap-2.5 px-4 @6xl:grid-cols-[minmax(0,1fr)_88px_70px_34px] @6xl:gap-3';

function DeskRow({ s, labels, on, isNew, saved, onPick }: { s: DeskStock; labels: Map<string, string>; on: boolean; isNew: boolean; saved: boolean; onPick: (t: string) => void }) {
  const p = s.closes.slice(-63), r = extent(p), known = p.filter((v): v is number => v != null);
  const up = known.length > 0 && known[known.length - 1] >= known[0];
  return (
    <button
      type="button" aria-pressed={on} onClick={() => onPick(s.ticker)} data-testid="desk-row"
      className={`${ROW} min-h-[62px] w-full items-center border-b border-white/[0.05] py-2 text-left transition-colors ${on ? 'bg-[#8e90ff]/15' : 'hover:bg-white/[0.04]'}`}
    >
      <span className="min-w-0">
        <span className="flex items-baseline gap-2"><strong className="text-section font-semibold text-white">{s.ticker}</strong>{isNew && <New />}{saved && <span className="text-label text-[#a9abff]">เก็บไว้</span>}</span>
        <ScanSummary s={s} labels={labels} />
      </span>
      <svg viewBox="0 0 88 32" className="h-8 w-full" aria-hidden="true">
        {r && <path d={linePath(p, i => 1 + (i * 86) / Math.max(1, p.length - 1), v => 29 - ((v - r[0]) / (r[1] - r[0] || 1)) * 26)} fill="none" stroke={up ? '#34d399' : '#fb7185'} strokeWidth={1.6} strokeLinejoin="round" />}
      </svg>
      <span className="text-right"><span className="block text-body text-ink">{fmt(s.close)}</span><span className={`block text-label ${upDown(s.chg)}`}>{signed(s.chg)}</span></span>
      <span className={`text-right text-body font-semibold ${s.rs != null && s.rs >= 90 ? 'text-white' : 'text-meta'}`}>{s.rs ?? '—'}</span>
    </button>
  );
}

function Detail({ data, s, saved, onStep }: { data: DeskData; s: DeskStock; saved: boolean; onStep: (step: number) => void }) {
  const day = formatShortThaiDate(data.tradeDate);
  const stats = data.statsDate ? ` (${formatShortThaiDate(data.statsDate)})` : '';
  const facts: [string, string][] = [
    [`RS Rating${stats}`, String(s.rs ?? '—')],
    [`Stage${stats}`, s.stage ? `${s.stage}${s.stageDays != null ? ` (${s.stageDays} วัน)` : ''}` : '—'],
    ['เทียบ SET ใน 3 เดือน', signed(relativeToSet(s, data.setClose), 1)],
    ['ห่างจากจุดสูงสุด 52 สัปดาห์', fromHigh(s)],
    [`มูลค่าซื้อขาย (${day})`, `${mb(s.valueMb)}${vsAverage(s) ? ` (${vsAverage(s)} ของเฉลี่ย)` : ''}`],
    ['P/E', fmt(s.pe, 1)],
    ['ติดสูตร eFin ใน 6 เดือน', s.efinDays.length ? `${s.efinDays.length} วัน` : 'ไม่เคย'],
    ['สแกนอื่นใน StockDesk', s.otherScans.join(', ') || 'ไม่มี'],
  ];
  return (
    <section aria-label="รายละเอียดหุ้น" className="flex min-w-0 flex-col gap-4" data-testid="desk-detail">
      <div className={`${CARD} px-5 py-4`}>
        <div className="flex flex-wrap items-start gap-x-7 gap-y-3">
          <div className="min-w-0">
            <h2 className="text-stat-lg font-bold text-white"><Link href={`/stock/${encodeURIComponent(s.ticker)}`} title="เปิดหน้าหุ้น" className="hover:underline">{s.ticker}</Link></h2>
            <div className="text-body text-meta">{s.name}</div>
          </div>
          <div>
            <div className="text-stat-lg font-semibold text-white">{fmt(s.close)}</div>
            <div className={`text-body ${upDown(s.chg)}`}>{signed(s.chg)} ({day})</div>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <button
              type="button" aria-pressed={saved} onClick={() => toggleMyStockSymbol(s.ticker)} data-testid="desk-save"
              title={saved ? 'อยู่ใน My Stocks แล้ว (กดเพื่อเอาออก)' : 'เพิ่มเข้า My Stocks'}
              className={saved ? 'h-11 rounded-lg border border-[#8e90ff] bg-[#8e90ff]/15 px-4 text-body text-[#c9caff]' : QUIET_BTN}
            >
              {saved ? 'เก็บไว้แล้ว' : 'เก็บไว้ดู'}
            </button>
            <button type="button" onClick={() => onStep(-1)} className={QUIET_BTN}>ก่อนหน้า</button>
            <button type="button" onClick={() => onStep(1)} className={MAIN_BTN} data-testid="desk-next">ตัวถัดไป</button>
          </div>
        </div>
        <PriceChart stock={s} dates={data.dates} />
      </div>
      <div className="grid gap-4 @5xl:grid-cols-[1.35fr_1fr]">
        <div className={`${CARD} px-5 py-4`}>
          <h3 className="mb-2 text-section font-semibold text-white">ติด {s.scans.length} จาก {data.scans.length} สูตร</h3>
          <ul>{data.scans.map(x => <Why key={x.id} scan={x} on={s.scans.includes(x.id)} isNew={s.newIn.includes(x.id)} />)}</ul>
        </div>
        <div className={`${CARD} px-5 py-4`}>
          <h3 className="mb-2 text-section font-semibold text-white">ตัวเลขที่ใช้ตัดสินใจ</h3>
          <dl>
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-1.5 text-body"><dt className="text-meta">{k}</dt><dd className="text-right font-medium text-ink">{v}</dd></div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function Why({ scan, on, isNew }: { scan: DeskScan; on: boolean; isNew: boolean }) {
  return (
    <li className={`grid grid-cols-[22px_132px_minmax(0,1fr)] items-baseline gap-2 py-1.5 text-body ${on ? 'text-ink' : 'text-meta'}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" className="self-center" role="img" aria-label={!scan.ok ? 'ดึงไม่สำเร็จ' : on ? 'ติด' : 'ไม่ติด'}>
        {scan.ok
          ? <path d={on ? 'M3 8.5L6.5 12L13 4.5' : 'M4 8H12'} stroke={on ? '#34d399' : 'rgba(255,255,255,0.35)'} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          : <path d="M8 3V9M8 12V12.5" stroke="#fbbf24" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
      </svg>
      <span className="font-semibold">{scan.label} {isNew && <New />}</span>
      <span className={scan.ok ? '' : 'text-amber-400'}>{scan.ok ? scan.rule : 'ดึงไม่สำเร็จในรอบนี้'}</span>
    </li>
  );
}

const mb = (v: number | null) => (v == null ? '—' : `${fmt(v, 1)} ลบ.`);
const fromHigh = (s: DeskStock) => (s.close != null && s.high52 ? signed((s.close / s.high52 - 1) * 100, 1) : '—');
const vsAverage = (s: DeskStock) => (s.valueMb != null && s.adtvMb ? `${fmt(s.valueMb / s.adtvMb, 1)} เท่า` : null);

// ── มุมมองกราฟรวม ─────────────────────────────────────────────
function MiniChart({ s, h, className }: { s: DeskStock; h: number; className: string }) {
  const c = miniChart(s, 63, 300, h);
  if (!c) return <span className={`${className} flex items-center justify-center text-label text-meta`}>ไม่มีข้อมูลราคา</span>;
  return (
    <svg viewBox={`0 0 300 ${h}`} preserveAspectRatio="none" className={className} role="img" aria-label={`กราฟราคา 3 เดือน ${s.ticker}`}>
      <path d={c.ema} fill="none" stroke={EMA_COLOR} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      <path d={c.price} fill="none" stroke={PRICE_COLOR} strokeWidth={2.1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function WallView({ list, labels, filter, saved, savedText, emptyText, onOpen }: {
  list: DeskStock[]; labels: Map<string, string>; filter: DeskFilter; saved: ReadonlySet<string>; savedText: string; emptyText: string; onOpen: (t: string) => void;
}) {
  const groups: [string, DeskStock[]][] = [['ติดหลายสูตร', list.filter(s => s.scans.length > 1)], ['ติดสูตรเดียว', list.filter(s => s.scans.length === 1)]];
  return (
    <div className="space-y-5" data-testid="desk-wall">
      <div className="flex flex-wrap justify-between gap-x-6 text-body">
        <span className="text-meta">กราฟ 3 เดือน พร้อมเส้น EMA50 (สีม่วง) · กดการ์ดเพื่อดูรายละเอียด · กรอบม่วง = อยู่ใน My Stocks</span>
        <strong className="font-semibold text-[#c9caff]">{savedText}</strong>
      </div>
      {!list.length && <div className={`${CARD} p-8 text-center text-body text-meta`}>{emptyText}</div>}
      {groups.filter(([, g]) => g.length).map(([title, g]) => (
        <section key={title} className="space-y-3">
          <h2 className="text-section font-semibold text-white">{title} <span className="font-normal text-meta">{g.length} ตัว</span></h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-3">
            {g.map(s => {
              const on = saved.has(s.ticker);
              return (
                <button
                  key={s.ticker} type="button" onClick={() => onOpen(s.ticker)} data-testid="desk-card"
                  className={`flex min-w-0 flex-col gap-2 rounded-xl border-2 bg-[#13161e] px-4 py-3 text-left transition-colors ${on ? 'border-[#8e90ff]' : 'border-transparent hover:border-white/15'}`}
                >
                  <span className="flex w-full items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-baseline gap-2"><strong className="text-stat font-bold text-white">{s.ticker}</strong>{isNewFor(s, filter) && <New />}</span>
                    <span className="whitespace-nowrap text-body text-ink">{fmt(s.close)} <span className={upDown(s.chg)}>{signed(s.chg)}</span></span>
                  </span>
                  <MiniChart s={s} h={110} className="block h-[110px] w-full" />
                  <span className="flex w-full justify-between gap-2 text-label text-meta"><ScanSummary s={s} labels={labels} /><span className="whitespace-nowrap">RS {s.rs ?? '—'}</span></span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

// ── มือถือ: ดูทีละตัว ─────────────────────────────────────────────
function PhoneView({ data, list, labels, saved, savedText, emptyText, setNow, setChg, picked, onPick }: {
  data: DeskData; list: DeskStock[]; labels: Map<string, string>; saved: ReadonlySet<string>; savedText: string; emptyText: string;
  setNow: number | null; setChg: number | null; picked: string | null; onPick: (t: string) => void;
}) {
  const at = Math.max(0, list.findIndex(x => x.ticker === picked));
  const s = list[at];
  if (!s) return <div className={`${CARD} p-8 text-center text-body text-meta`}>{emptyText}</div>;
  const day = formatShortThaiDate(data.tradeDate);
  const next = () => onPick(list[(at + 1) % list.length].ticker);
  const facts: [string, string][] = [
    ['RS Rating', String(s.rs ?? '—')], ['Stage', s.stage ?? '—'],
    ['ห่างจุดสูงสุด 52 สัปดาห์', fromHigh(s)], ['มูลค่าซื้อขาย', mb(s.valueMb)],
    ['เทียบค่าเฉลี่ย', vsAverage(s) ?? '—'], ['P/E', fmt(s.pe, 1)],
  ];
  return (
    <div className="flex flex-col gap-3.5" data-testid="desk-phone">
      <div className="flex justify-between gap-3 text-label text-meta">
        <span>ข้อมูลวันที่ {day} · ตัวที่ {at + 1} จาก {list.length}</span>
        {setNow != null && <span>SET {fmt(setNow)} <span className={upDown(setChg)}>{signed(setChg)}</span></span>}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-stat-lg font-bold text-white"><Link href={`/stock/${encodeURIComponent(s.ticker)}`}>{s.ticker}</Link></h1>
          <div className="truncate text-label text-meta">{s.name}</div>
        </div>
        <div className="whitespace-nowrap text-right"><div className="text-stat-lg font-semibold text-white">{fmt(s.close)}</div><div className={`text-body ${upDown(s.chg)}`}>{signed(s.chg)}</div></div>
      </div>
      <div className={`${CARD} px-3.5 pb-2.5 pt-3.5`}>
        <MiniChart s={s} h={220} className="block h-[270px] w-full" />
        <div className="mt-1.5 flex justify-between text-label text-meta"><span>{formatShortThaiDate(data.dates.slice(-63)[0])}</span><span className="text-[#a9abff]">เส้นม่วง EMA50</span><span>{day}</span></div>
      </div>
      <div className="flex flex-wrap gap-1.5">{s.scans.map(id => <span key={id} className="rounded-full bg-[#8e90ff]/15 px-3 py-1 text-label text-[#dcdcff]">{labels.get(id)}{s.newIn.includes(id) && <> <New /></>}</span>)}</div>
      <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
        {facts.map(([k, v]) => <div key={k}><dt className="text-label text-meta">{k}</dt><dd className="text-section font-semibold text-ink">{v}</dd></div>)}
      </dl>
      <div className="sticky bottom-0 grid grid-cols-2 gap-2.5 bg-[#0d0f15] py-2">
        <button type="button" onClick={next} data-testid="desk-skip" className="h-14 rounded-xl border border-white/20 text-body font-semibold text-ink">ข้าม</button>
        <button type="button" onClick={() => { addMyStockSymbol(s.ticker); next(); }} data-testid="desk-keep" className="h-14 rounded-xl bg-[#8e90ff] text-body font-semibold text-[#0d0f15]">{saved.has(s.ticker) ? 'เก็บไว้แล้ว ไปต่อ' : 'เก็บไว้ดู'}</button>
      </div>
      <div className="truncate text-center text-label text-meta">{savedText}</div>
    </div>
  );
}
