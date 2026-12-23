'use client';

// หน้าเดียวกันของ /scanner (Quant Scanner) และ /scan-desk (โต๊ะคัดหุ้น): ปุ่มเลือก → รายชื่อซ้าย + รายละเอียดขวา · ตาราง · กราฟรวม · มือถือทีละตัว
// กติกากลยุทธ์อยู่ใน lib/strategyPage · สูตรและการรวมข้อมูลใน lib/scanPages · ตัวกรอง / เลข / URL ใน lib/scannerView
// "เก็บไว้ดู" = My Stocks เดิม (lib/myStocks)
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import FullWidthPage from '@/components/FullWidthPage';
import MarketLightBar from '@/components/MarketLightBar';
import StaleDataBanner from '@/components/StaleDataBanner';
import { exportToCSV } from '@/components/StrategyTable';
import { ADTV_URL_VALUES, adtvLabel } from '@/lib/liquidity';
import { loadMyStockSymbols, toggleMyStockSymbol } from '@/lib/myStocks';
import { livePriceTitle } from '@/lib/priceSource';
import { QS_DEFAULT_STAGES } from '@/lib/quantScanner';
import { fmt, miniChart, signed } from '@/lib/scanDesk';
import { PAGE_NAME, PAGE_PATH, type PageId, type ScanPageData, type ScanStock } from '@/lib/scanPages';
import { ALL_STAGES } from '@/lib/scannerQuery';
import { ANY, choose, hasStates, isNewFor, listOf, MULTI, pickCount, poolOf, receiveQuery, stateOf, toggleStage, viewFromUrl, viewToQuery, type ScanView } from '@/lib/scannerView';
import { dated } from '@/lib/dataDay';
import { formulaRoom, selFirst } from '@/lib/scanNotes';
import { livePassed } from '@/lib/strategyPage';
import { useLivePrices } from '@/lib/useLivePrices';
import { formatShortThaiDate } from '@/lib/utils';
import { BTN, CARD, LINK, MAIN_BTN, nearOf, New, ON_BTN, priceCls, StageBadge, Tags, Trend, upDown, type LivePrice } from './parts';
import { FormulaPills, Sources, STATE_LABEL, StateRow, StrategyCards } from './Picks';
import { EMA_COLOR, PRICE_COLOR } from './PriceChart';
import StockDetail from './StockDetail';
import { Near, PhoneList, TableView } from './TableView';
import { DayProvider, useDated, useDayLabel } from './day';

const SUBTITLE: Record<PageId, string> = { scanner: 'เลือกกลยุทธ์ → ดูว่าวันนี้ต้องทำอะไร → ดูแผน', desk: 'หุ้นที่ติดสูตรวันนี้ · ไล่ดูกราฟแล้วเก็บตัวที่สนใจ' };
const VIEWS = [['desk', 'ทีละตัว'], ['table', 'ตาราง'], ['wall', 'กราฟรวม']] as const;
const thaiDate = (iso: string) => `${formatShortThaiDate(iso)} ${Number(iso.slice(0, 4)) + 543}`;
const isUptrend = (s: ReadonlySet<string>) => s.size === QS_DEFAULT_STAGES.length && QS_DEFAULT_STAGES.every(x => s.has(x));

const subscribeSaved = (cb: () => void) => {
  window.addEventListener('mystocks-updated', cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener('mystocks-updated', cb); window.removeEventListener('storage', cb); };
};
function useSaved(): ReadonlySet<string> {
  const key = useSyncExternalStore(subscribeSaved, () => loadMyStockSymbols().join(','), () => '');
  return useMemo(() => new Set(key ? key.split(',') : []), [key]);
}

export default function ScanPage({ data }: { data: ScanPageData }) {
  const { page, rows, labels } = data, scanner = page === 'scanner', path = PAGE_PATH[page];
  const saved = useSaved();
  // ค่าของหน้าเก็บใน state แล้วเขียนลง URL ด้วย replaceState (useSearchParams มาช้ากว่าการกดลูกศรรัว ๆ)
  // URL เปลี่ยนจากการนำทาง (กดเมนู / ลิงก์ / back) → อ่านค่าใหม่ · URL ที่หน้าเขียนเอง (written) → ข้าม
  const params = useSearchParams();
  const query = params.toString();
  const readUrl = (sp: Pick<URLSearchParams, 'get'> = params) => viewFromUrl(page, sp, rows, data.picks.map(p => p.key), Object.keys(labels));
  const [v, setV] = useState<ScanView>(() => readUrl());
  const [seen, setSeen] = useState(query);
  const [written, setWritten] = useState<string[]>([]);
  if (query !== seen) {
    const next = receiveQuery(written, query);
    setSeen(query);
    setWritten(next.written);
    if (next.navigated) setV(readUrl());
  }
  // กดปุ่มแล้วกดเมนูทันที: URL กลับมาค่าเดิมก่อน useSearchParams เห็นค่าที่เขียน (query ไม่เปลี่ยน) → เทียบกับ URL จริงอีกครั้ง
  const settle = useEffectEvent(() => {
    const url = new URLSearchParams(window.location.search);
    if (window.location.pathname !== path || url.toString() === written.at(-1)) return;
    setWritten([]);
    setV(readUrl(url));
  });
  useEffect(() => {
    if (!written.length) return;
    const t = setTimeout(settle, 300);
    return () => clearTimeout(t);
  }, [written]);
  const [panel, setPanel] = useState(false);      // ตัวกรองละเอียด
  const [sources, setSources] = useState(false);  // ที่มาของเลข
  const [phoneOpen, setPhoneOpen] = useState(false);
  const update = (next: ScanView) => {
    const q = viewToQuery(page, next);
    setV(next);
    setWritten(w => [...w, new URLSearchParams(q).toString()]);
    window.history.replaceState(null, '', q ? `${path}?${q}` : path);
  };
  const pick = (ticker: string) => update({ ...v, ticker });
  const onPick = (key: string) => update(choose(v, key));
  const openChart = (ticker: string) => { update({ ...v, view: 'desk', ticker }); document.getElementById('app-scroll')?.scrollTo(0, 0); };

  const pool = useMemo(() => poolOf(rows, v, saved), [rows, v, saved]);
  const list = useMemo(() => listOf(rows, v, saved), [rows, v, saved]);
  const at = Math.max(0, list.findIndex(r => r.ticker === v.ticker));
  const cur = list.at(at);
  const step = (n: number) => { if (list.length) pick(list[(at + n + list.length) % list.length].ticker); };

  const { priceMap, changePctMap, fetchDone, fetchedAt } = useLivePrices(useMemo(() => rows.map(r => r.ticker), [rows]));
  const title = livePriceTitle(fetchedAt);
  const day = useDayLabel(data.scanDate), d = (text: string) => dated(text, day);
  const live = (r: ScanStock): LivePrice => {
    const price = priceMap[r.ticker];
    return price != null ? { price, chg: changePctMap[r.ticker] ?? r.chg, faded: false, title, real: fetchedAt ? { price, at: fetchedAt } : null } : { price: r.price, chg: r.chg, faded: fetchDone, title };
  };

  const setChg = data.set && (data.set[1] / data.set[0] - 1) * 100;
  const failed = data.picks.filter(p => !p.ok);
  const mismatch = !scanner && data.tradeDate && data.scanDate && data.tradeDate !== data.scanDate;
  const selLabel = v.sel === ANY ? 'ทั้งหมด' : v.sel === MULTI ? 'ติด 2 สูตรขึ้นไป' : labels[v.sel];

  const csv = () => exportToCSV(list.map(r => ({
    ticker: r.ticker, stage: r.stage, price: r.price, rs: r.rs, adtv_mb: r.adtv, tab: scanner ? stateOf(r, ANY) : '',
    strategies: scanner ? r.chips.map(c => `${labels[c.key]}:${c.status}`).join(' | ') : r.cross.map(k => labels[k]).join(' | '),
    formulas: (scanner ? r.cross : r.keys).map(k => labels[k]).join(' | '),
  })), scanner ? 'quant_scanner.csv' : 'scan_desk.csv');

  const reset = <button type="button" onClick={() => update({ ...v, sel: ANY, state: 'all', need: [], mine: false, stages: new Set(), subsector: null, minAdtv: 0 })} className={`${BTN} mt-3`}>ล้างตัวกรองทั้งหมด</button>;
  const empty: ReactNode = v.state !== 'all' && pickCount(pool, v.sel) > 0
    ? <>{d(`วันนี้ไม่มีหุ้น “${STATE_LABEL[v.state]}”`)}<br /><button type="button" onClick={() => update({ ...v, state: 'all' })} className={`${BTN} mt-3`} data-testid="qs-empty-all">ดูทุกสถานะ {pickCount(pool, v.sel)} ตัว</button></>
    : <>{v.mine ? 'ไม่มีหุ้นใน My Stocks ที่ตรงกับที่เลือก' : 'ไม่มีหุ้นตามที่เลือก'}<br />{reset}</>;

  const actions = cur && (
    <>
      <button type="button" aria-pressed={saved.has(cur.ticker)} onClick={() => toggleMyStockSymbol(cur.ticker)} data-testid="qs-save" title={saved.has(cur.ticker) ? 'อยู่ใน My Stocks แล้ว (กดเพื่อเอาออก)' : 'เพิ่มเข้า My Stocks'}
        className={saved.has(cur.ticker) ? 'min-h-11 whitespace-nowrap rounded-lg border border-[#8e90ff] bg-[#8e90ff]/15 px-3 text-body text-[#c9caff]' : BTN}>{saved.has(cur.ticker) ? '★ เก็บแล้ว' : 'เก็บไว้ดู'}</button>
      <button type="button" onClick={() => step(-1)} className={BTN} data-testid="qs-prev">ก่อนหน้า</button>
      <button type="button" onClick={() => step(1)} className={MAIN_BTN} data-testid="qs-next">ตัวถัดไป</button>
    </>
  );

  const picks = scanner ? <StrategyCards data={data} pool={pool} v={v} onPick={onPick} /> : <FormulaPills data={data} pool={pool} v={v} onPick={onPick} />;
  const filters = v.stages.size && !isUptrend(v.stages) ? 1 : 0, active = filters + (v.subsector ? 1 : 0);
  const tools = (
    <>
      <label className="flex items-center gap-2 text-label text-meta"><span className="max-xl:hidden">ซื้อขายเฉลี่ยต่อวัน</span><span className="xl:hidden" title="ซื้อขายเฉลี่ยต่อวัน">ADTV</span>
        <select value={v.minAdtv} onChange={e => update({ ...v, minAdtv: Number(e.target.value) })} data-testid="qs-adtv" className="min-h-11 rounded-lg border border-white/20 bg-[#13161e] px-2.5 text-body text-ink">
          {ADTV_URL_VALUES.map(a => <option key={a} value={a}>{adtvLabel(a)}</option>)}
        </select>
      </label>
      <button type="button" aria-pressed={isUptrend(v.stages)} onClick={() => update({ ...v, stages: new Set(isUptrend(v.stages) ? [] : QS_DEFAULT_STAGES) })} title={QS_DEFAULT_STAGES.join(', ')} className={isUptrend(v.stages) ? ON_BTN : BTN} data-testid="qs-up">เฉพาะขาขึ้น</button>
      <button type="button" aria-expanded={panel} onClick={() => setPanel(!panel)} className={BTN} data-testid="qs-filter">ตัวกรอง{active > 0 && <b className="text-[#a9abff]">{active}</b>}</button>
      <button type="button" aria-pressed={v.mine} onClick={() => update({ ...v, mine: !v.mine })} className={v.mine ? ON_BTN : BTN} data-testid="qs-mine">My Stocks <span className="opacity-70">{listOf(rows, { ...v, mine: true }, saved).length}</span></button>
      <button type="button" onClick={csv} className={BTN} title="ดาวน์โหลดรายชื่อที่แสดงเป็นไฟล์ CSV" data-testid="qs-csv">CSV</button>
      {scanner && <button type="button" aria-expanded={sources} onClick={() => setSources(!sources)} className={`${LINK} min-h-11 text-label`} data-testid="qs-sources-open">{sources ? 'ปิดที่มาของเลข' : 'ที่มาของเลข'}</button>}
      <Link href="/report-card" className={`${LINK} inline-flex min-h-11 items-center text-label`} title="ดูผลย้อนหลังของทุกสแกน">Report Card</Link>
    </>
  );
  const panels = (
    <>
      {sources && <div className={`${CARD} px-4 py-3`}><Sources data={data} pool={pool} v={v} /></div>}
      {panel && (
        <div className={`${CARD} flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3`} data-testid="qs-panel">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Stage" data-testid="qs-stage">
            <span className="mr-1 text-body font-semibold text-ink">Stage</span>
            {ALL_STAGES.map(s => <button key={s} type="button" aria-pressed={v.stages.has(s)} onClick={() => update(toggleStage(v, s))} className={v.stages.has(s) ? ON_BTN : BTN}>{s}</button>)}
            <button type="button" onClick={() => update({ ...v, stages: new Set() })} className={`${LINK} min-h-11 px-2 text-body`}>ทุก Stage</button>
          </div>
          <SubsectorSelect rows={rows} value={v.subsector} onChange={subsector => update({ ...v, subsector })} />
        </div>
      )}
    </>
  );
  const views = (
    <div className="flex rounded-lg border border-white/[0.14] max-md:w-full" role="group" aria-label="มุมมอง">
      {VIEWS.map(([k, name]) => (
        <button key={k} type="button" aria-pressed={v.view === k} onClick={() => update({ ...v, view: k })} data-testid={`qs-view-${k}`}
          className={`min-h-11 flex-1 whitespace-nowrap rounded-lg px-3 text-body transition-colors ${v.view === k ? 'bg-white/[0.13] font-semibold text-white' : 'text-meta hover:text-white'}`}>{k === 'table' ? <><span className="md:hidden">รายชื่อ</span><span className="max-md:hidden">{name}</span></> : name}</button>
      ))}
    </div>
  );
  const states = scanner && <StateRow pool={pool} v={v} states={hasStates(page, v.sel)} onState={state => update({ ...v, state })} />;

  return (
    <DayProvider value={day}>
    <FullWidthPage className="space-y-2 tabular-nums md:!pt-3">
      <nav className="grid grid-cols-2 rounded-lg border border-white/[0.14] md:hidden" aria-label="สลับหน้า">
        {(['scanner', 'desk'] as const).map(p => <Link key={p} href={PAGE_PATH[p]} aria-current={p === page ? 'page' : undefined} className={`flex min-h-11 items-center justify-center rounded-lg text-body ${p === page ? 'bg-white/[0.13] font-semibold text-white' : 'text-meta'}`}>{PAGE_NAME[p]}</Link>)}
      </nav>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 text-label text-meta">
            <h1 className="text-stat font-bold leading-7 text-white">{PAGE_NAME[page]}</h1>
            <span data-testid="qs-date">ข้อมูลวันที่ {data.scanDate ? thaiDate(data.scanDate) : '—'}</span>
            {data.set && <span>SET <strong className="font-semibold text-ink">{fmt(data.set[1])}</strong> <span className={upDown(setChg)}>{signed(setChg)}</span></span>}
          </div>
          <p className="text-label leading-[18px] text-meta" data-testid="qs-subtitle">{d(SUBTITLE[page])}</p>
        </div>
        {scanner && <div className="md:ml-auto"><MarketLightBar light={data.light} asOf={data.overviewAsOf} compact /></div>}
      </header>

      <StaleDataBanner generatedAt={data.generatedAt} />
      {mismatch && <Notice testId="qs-date-mismatch">ผลสูตร TradingView เป็นของวันที่ {thaiDate(data.tradeDate!)} แต่ราคาและสแกนอื่นเป็นของวันที่ {thaiDate(data.scanDate!)}</Notice>}
      {failed.length > 0 && <Notice testId="qs-failed">ดึงไม่สำเร็จในรอบนี้: {failed.map(p => p.label).join(', ')} (ไม่ได้แปลว่าไม่มีหุ้นติด)</Notice>}
      {v.need.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#338ced]/40 bg-[#338ced]/10 px-3 py-1 text-body text-white" data-testid="qs-need-banner">
          <span>กำลังกรอง: เฉพาะหุ้นที่ผ่านทั้ง <b>{v.need.map(k => labels[k]).join(' + ')}</b></span>
          <button type="button" onClick={() => update({ ...v, need: [] })} className={BTN} data-testid="qs-need-clear">ล้าง</button>
        </div>
      )}
      {v.ticker && data.elsewhere.includes(v.ticker) && (
        <Notice testId="qs-elsewhere">{v.ticker} ไม่อยู่ในรายชื่อหน้านี้ <Link href={`${PAGE_PATH[scanner ? 'desk' : 'scanner']}?ticker=${encodeURIComponent(v.ticker)}`} className={`${LINK} inline-flex min-h-11 items-center`}>ดูที่ {PAGE_NAME[scanner ? 'desk' : 'scanner']} →</Link></Notice>
      )}

      <button type="button" aria-expanded={phoneOpen} onClick={() => setPhoneOpen(!phoneOpen)} className={`${BTN} w-full !whitespace-normal md:hidden`} data-testid="qs-phone-picks">
        {scanner ? 'กลยุทธ์' : 'สูตร'}: <b>{selLabel}</b> {pickCount(pool, v.sel)} ตัว · <span className="text-[#6fb1f5]">{phoneOpen ? 'ปิด' : 'เปลี่ยน / ตัวกรอง'}</span>
      </button>
      <div className={`space-y-2 ${phoneOpen ? '' : 'max-md:hidden'}`}>
        {picks}
        {scanner && <div className="max-md:hidden">{states}</div>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 xl:gap-x-2.5">{tools}<div className="ml-auto max-md:hidden">{views}</div></div>
        {panels}
      </div>
      <div className="space-y-2 md:hidden">{states}{views}</div>

      {!list.length ? <div className={`${CARD} p-8 text-center text-body text-meta`} data-testid="qs-empty">{empty}</div>
      : v.view === 'table' ? (
        <>
          <div className="max-md:hidden"><TableView data={data} list={list} sel={v.sel} saved={saved} live={live} onChart={openChart} /></div>
          <div className="md:hidden"><PhoneList data={data} list={list} sel={v.sel} saved={saved} live={live} onChart={openChart} /></div>
        </>
      ) : v.view === 'wall' ? <Wall data={data} list={list} sel={v.sel} saved={saved} live={live} onOpen={openChart} /> : (
        <div className="@container">
          <div className="grid items-start gap-4 md:grid-cols-[290px_minmax(0,1fr)] @4xl:grid-cols-[330px_minmax(0,1fr)] @6xl:grid-cols-[410px_minmax(0,1fr)]">
            <div className="h-full max-md:hidden"><StockList data={data} list={list} cur={cur} sel={v.sel} saved={saved} live={live} onPick={pick} /></div>
            {cur && <StockDetail data={data} s={cur} sel={v.sel} live={live(cur)} actions={actions} position={`ตัวที่ ${at + 1} จาก ${list.length}`} next={list.length > 1 ? list[(at + 1) % list.length].ticker : null} />}
          </div>
        </div>
      )}
      <Legend scanner={scanner} />
    </FullWidthPage>
    </DayProvider>
  );
}

function Notice({ children, testId }: { children: ReactNode; testId: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-label text-amber-400" data-testid={testId}>
      <span aria-hidden="true">⚠</span><span>{children}</span>
    </div>
  );
}

function SubsectorSelect({ rows, value, onChange }: { rows: ScanStock[]; value: string | null; onChange: (s: string | null) => void }) {
  const all = useMemo(() => [...new Set(rows.map(r => r.subsector).filter((s): s is string => s != null))].sort(), [rows]);
  return (
    <label className="flex min-w-0 items-center gap-2 text-body font-semibold text-ink">Subsector
      <select value={value ?? ''} onChange={e => onChange(e.target.value || null)} data-testid="qs-subsector" className="min-h-11 min-w-0 max-w-[320px] flex-1 rounded-lg border border-white/20 bg-[#13161e] px-3 text-body font-normal text-ink">
        <option value="">ทั้งหมด</option>
        {all.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
    </label>
  );
}

// ── รายชื่อ ─────────────────────────────────────────────
const ROW = 'grid grid-cols-[minmax(0,1fr)_60px_28px] gap-x-2.5 px-3.5 @6xl:grid-cols-[minmax(0,1fr)_60px_60px_28px]';

interface ListProps { data: ScanPageData; list: ScanStock[]; sel: string; saved: ReadonlySet<string>; live: (r: ScanStock) => LivePrice }

function StockList({ data, list, cur, sel, saved, live, onPick }: ListProps & { cur: ScanStock | undefined; onPick: (t: string) => void }) {
  const card = useRef<HTMLElement>(null), box = useRef<HTMLDivElement>(null);

  // สูงถึงขอบล่างของจอเสมอ: ก่อนเลื่อน = จากตำแหน่งรายชื่อ · เลื่อนฝั่งขวาแล้ว (sticky) = เกือบเต็มจอ
  useEffect(() => {
    const scroller = document.getElementById('app-scroll');
    if (!scroller) return;
    const fit = () => {
      const el = card.current;
      if (el) el.style.height = `${Math.max(320, scroller.getBoundingClientRect().bottom - el.getBoundingClientRect().top - 16)}px`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(scroller);
    if (scroller.firstElementChild) watch.observe(scroller.firstElementChild);
    scroller.addEventListener('scroll', fit, { passive: true });
    return () => { watch.disconnect(); scroller.removeEventListener('scroll', fit); };
  }, []);

  // เลื่อนเฉพาะกล่องรายชื่อให้เห็นตัวที่เลือก (scrollIntoView จะเลื่อนทั้งหน้าด้วย)
  useEffect(() => {
    const el = box.current, row = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !row) return;
    const top = row.offsetTop, bottom = top + row.offsetHeight;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
  }, [cur?.ticker]);

  const onKey = (ev: KeyboardEvent) => {
    if (!cur || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return;
    ev.preventDefault();
    const to = Math.max(0, Math.min(list.length - 1, list.indexOf(cur) + (ev.key === 'ArrowDown' ? 1 : -1)));
    onPick(list[to].ticker);
    box.current?.querySelectorAll<HTMLElement>('button[data-row]')[to]?.focus({ preventScroll: true });
  };

  return (
    <section ref={card} aria-label="รายชื่อหุ้น" className={`${CARD} sticky top-4 flex h-[calc(100dvh-420px)] min-w-0 flex-col overflow-hidden`} data-testid="qs-list">
      <div className={`${ROW} border-b border-white/[0.07] py-2 text-label text-meta`}>
        <span data-testid="qs-count">{list.length} ตัว</span><span className="hidden @6xl:block">แนวโน้ม</span><span className="text-right">ราคา</span><span className="text-right">RS</span>
      </div>
      <div ref={box} onKeyDown={onKey} className="relative min-h-0 flex-1 overflow-y-auto">
        {list.map(r => <Row key={r.ticker} data={data} r={r} on={r === cur} sel={sel} saved={saved.has(r.ticker)} live={live(r)} onPick={onPick} />)}
      </div>
    </section>
  );
}

function Row({ data, r, on, sel, saved, live, onPick }: { data: ScanPageData; r: ScanStock; on: boolean; sel: string; saved: boolean; live: LivePrice; onPick: (t: string) => void }) {
  const d = useDated(), passed = data.page === 'scanner' && livePassed(r.chips, sel, r.price, live.real?.price ?? null) != null;
  const near = data.page === 'scanner' ? d(nearOf(r, sel).text) : null;
  return (
    <button type="button" aria-pressed={on} onClick={() => onPick(r.ticker)} data-row={r.ticker}
      className={`${ROW} h-[62px] w-full content-center items-center gap-y-0.5 border-b border-white/[0.05] text-left transition-colors ${on ? 'bg-[#8e90ff]/15' : 'hover:bg-white/[0.04]'}`}>
      <span className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap" data-name>
        <strong className="text-body font-semibold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{isNewFor(r, sel) && <New />}
        {saved && <span className="text-label text-[#a9abff]" title="อยู่ใน My Stocks" aria-label="เก็บไว้แล้ว">★</span>}
      </span>
      <Trend closes={r.closes} className="hidden @6xl:block" />
      <span className={`text-right text-body ${priceCls(live)}`} title={live.title}>{fmt(live.price)}</span>
      <span className={`text-right text-body font-semibold ${r.rs != null && r.rs >= 90 ? 'text-white' : 'text-meta'}`}>{r.rs ?? '—'}</span>
      <span className="flex min-w-0 items-center gap-1.5 overflow-hidden @6xl:col-span-2">
        {near && <span className="flex shrink-0 items-center gap-1 @6xl:hidden"><Tags s={r} labels={data.labels} room={1} first={sel} /></span>}
        <span className={`flex shrink-0 items-center gap-1 ${near ? 'hidden @6xl:flex' : ''}`}><Tags s={r} labels={data.labels} room={near ? 2 : formulaRoom(selFirst(r.keys, k => k, sel), data.labels)} first={sel} /></span>
        {near && <span className="truncate text-label text-white/75" title={passed ? undefined : near} data-testid="qs-nearest">{passed ? <Near r={r} sel={sel} live={live} /> : near}</span>}
      </span>
      <span className={`text-right text-label ${upDown(live.chg)}`}>{signed(live.chg)}</span>
    </button>
  );
}

// ── มุมมองกราฟรวม ─────────────────────────────────────────────
function MiniChart({ r }: { r: ScanStock }) {
  const c = miniChart(r, 63, 300, 104);
  if (!c) return <span className="flex h-[104px] items-center justify-center text-label text-meta">ไม่มีข้อมูลราคา</span>;
  return (
    <svg viewBox="0 0 300 104" preserveAspectRatio="none" className="block h-[104px] w-full" role="img" aria-label={`กราฟราคา ${r.ticker}`}>
      <path d={c.ema} fill="none" stroke={EMA_COLOR} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      <path d={c.price} fill="none" stroke={PRICE_COLOR} strokeWidth={2.1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Wall({ data, list, sel, saved, live, onOpen }: ListProps & { onOpen: (t: string) => void }) {
  const d = useDated();
  return (
    <div className="space-y-2.5" data-testid="qs-wall">
      <p className="text-label text-meta">{list.length} ตัว · กราฟ 3 เดือนพร้อม EMA50 (สีเหลือง) · ตัวที่เขียนว่ากราฟย่อมีราคาราว 30 วัน · กดการ์ดเพื่อดูรายละเอียด · กรอบม่วง = อยู่ใน My Stocks</p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-3">
        {list.map(r => {
          const l = live(r);
          return (
            <button key={r.ticker} type="button" onClick={() => onOpen(r.ticker)} data-card={r.ticker}
              className={`flex min-w-0 flex-col gap-2 rounded-xl border-2 bg-[#13161e] px-4 py-3 text-left transition-colors ${saved.has(r.ticker) ? 'border-[#8e90ff]' : 'border-transparent hover:border-white/15'}`}>
              <span className="flex w-full flex-wrap items-center gap-x-2">
                <strong className="text-section font-bold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{isNewFor(r, sel) && <New />}
                <span className="ml-auto whitespace-nowrap text-body"><b className={priceCls(l)}>{fmt(l.price)}</b> <span className={`text-label ${upDown(l.chg)}`}>{signed(l.chg)}</span></span>
              </span>
              <MiniChart r={r} />
              <span className="flex w-full justify-between gap-2 text-label text-meta"><span className="min-w-0">{data.page === 'scanner' ? d(nearOf(r, sel).text) : selFirst(r.keys, k => k, sel).map(k => data.labels[k]).join(', ')}</span><span className="whitespace-nowrap">{r.chart === 'short' && 'กราฟย่อ · '}RS {r.rs ?? '—'}</span></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Legend({ scanner }: { scanner: boolean }) {
  const d = useDated();
  return (
    <p className="px-1 pt-1 text-label text-meta" data-testid="qs-legend">
      {scanner ? d('ป้ายเขียว = สัญญาณซื้อวันนี้ · เหลือง = ใกล้จุดเข้า · เทา = ผ่านเกณฑ์แต่ยังไม่ใช่จังหวะ · ระยะ + = ราคายังต่ำกว่าจุดเข้า − = สูงกว่า · เฉพาะหุ้นสามัญราคาตั้งแต่ 2 บาท')
        : 'เรียงตามจำนวนสูตรที่ติด (eFin กับ Lekkung Growth นับเป็น 1) แล้วตามมูลค่าซื้อขายเฉลี่ย · สูตรคัดหุ้นบอกรายชื่อน่าดู ไม่ได้บอกจุดเข้า'}
      {' '}· ราคาสด TradingView ช้า 15 นาที ตัวเลขสีจาง = ราคาปิดของสแกน
    </p>
  );
}
