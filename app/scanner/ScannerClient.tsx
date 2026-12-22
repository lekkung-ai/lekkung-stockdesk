'use client';

// /scanner (Quant Scanner) — โต๊ะคัดหุ้น: รายชื่อซ้าย + รายละเอียดขวา · กราฟรวม · มือถือทีละตัว
// กติกากลยุทธ์อยู่ใน lib/quantScanner · รวมกับสูตรคัดหุ้นที่ lib/scannerStocks · แท็บ / ปุ่ม / URL ที่ lib/scannerView
// "เก็บไว้ดู" = My Stocks เดิม (lib/myStocks) · ปุ่ม "ข้าม" ไปตัวถัดไปอย่างเดียว
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import FullWidthPage from '@/components/FullWidthPage';
import MarketLightBar from '@/components/MarketLightBar';
import StaleDataBanner from '@/components/StaleDataBanner';
import { CHIP_CLS } from '@/components/StrategyPlanTable';
import { exportToCSV } from '@/components/StrategyTable';
import { ADTV_URL_VALUES, adtvLabel } from '@/lib/liquidity';
import { addMyStockSymbol, loadMyStockSymbols, toggleMyStockSymbol } from '@/lib/myStocks';
import { livePriceTitle } from '@/lib/priceSource';
import { nearestText, QS_DEFAULT_STAGES, QS_MIN_PRICE, STRATEGY_LABEL } from '@/lib/quantScanner';
import type { QuantScannerData } from '@/lib/quantScannerData';
import { fmt, miniChart, signed } from '@/lib/scanDesk';
import { ALL_STAGES } from '@/lib/scannerQuery';
import type { ScannerStock } from '@/lib/scannerStocks';
import {
  ANY, clearButtons, countTabs, filterStocks, formulaCount, inTab, isNewFor, MULTI, receiveQuery, toggleFormula, toggleStage, toggleStrategy,
  viewFromUrl, viewToQuery, type ScannerView, type TabKey,
} from '@/lib/scannerView';
import { useLivePrices } from '@/lib/useLivePrices';
import { formatShortThaiDate } from '@/lib/utils';
import { CARD, FormulaTags, New, NO_ENTRY, StageBadge, StatusChips, StrategyChips, Trend, upDown, type LivePrice } from './parts';
import { EMA_COLOR, PRICE_COLOR } from './PriceChart';
import StockDetail from './StockDetail';
import { CardSources, StrategyCards } from './StrategyCards';
import { PhoneList, TableView } from './TableView';

const TABS: { key: TabKey; label: string; title: string; num: string }[] = [
  { key: 'today', label: 'เข้าวันนี้', title: 'มีป้ายเขียวอย่างน้อย 1 กลยุทธ์', num: 'text-[#2fd3b3]' },
  { key: 'near', label: 'ใกล้', title: 'ไม่มีป้ายเขียว แต่มีป้ายเหลือง', num: 'text-[#f0c04f]' },
  { key: 'watch', label: 'เฝ้าดู', title: 'มีแต่ป้ายเทา / น้ำเงิน', num: '' },
  { key: 'all', label: 'ทั้งหมด', title: 'ทุกตัวที่ผ่านตัวกรอง รวมหุ้นที่ติดเฉพาะสูตรคัดหุ้น', num: '' },
];
const BTN = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/20 px-3.5 text-body text-ink transition-colors hover:bg-white/5';
const MAIN_BTN = 'min-h-11 rounded-lg bg-[#8e90ff] px-5 text-body font-semibold text-[#0d0f15] transition-colors hover:bg-[#a9abff]';
/** none = เลข 0: สีจางลง แต่ยังอ่านออกและกดได้ */
const pill = (on: boolean, none = false) => `min-h-11 whitespace-nowrap rounded-full border px-3.5 text-body font-medium transition-colors ${on ? 'border-ink bg-ink text-[#0d0f15]' : `hover:bg-white/5 ${none ? 'border-white/10 text-white/55' : 'border-white/20 text-white/85'}`}`;
const thaiDate = (iso: string) => `${formatShortThaiDate(iso)} ${Number(iso.slice(0, 4)) + 543}`;

const subscribeSaved = (cb: () => void) => {
  window.addEventListener('mystocks-updated', cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener('mystocks-updated', cb); window.removeEventListener('storage', cb); };
};
function useSaved(): ReadonlySet<string> {
  const key = useSyncExternalStore(subscribeSaved, () => loadMyStockSymbols().join(','), () => '');
  return useMemo(() => new Set(key ? key.split(',') : []), [key]);
}

export default function ScannerClient({ data }: { data: QuantScannerData }) {
  const { rows, formula } = data;
  const saved = useSaved();
  // ค่าของหน้าเก็บใน state แล้วเขียนลง URL ด้วย replaceState (useSearchParams มาช้ากว่าการกดลูกศรรัว ๆ)
  // URL เปลี่ยนจากการนำทาง (กดเมนู / ลิงก์ / back) → อ่านค่าใหม่ · URL ที่หน้าเขียนเอง (written) → ข้าม
  const params = useSearchParams();
  const query = params.toString();
  const readUrl = (sp: Pick<URLSearchParams, 'get'> = params) => viewFromUrl(sp, rows, (formula?.scans ?? []).map(s => s.id), saved);
  const [v, setV] = useState<ScannerView>(() => readUrl());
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
    if (window.location.pathname !== '/scanner' || url.toString() === written.at(-1)) return;
    setWritten([]);
    setV(readUrl(url));
  });
  useEffect(() => {
    if (!written.length) return;
    const t = setTimeout(settle, 300);
    return () => clearTimeout(t);
  }, [written]);
  const [panel, setPanel] = useState(false);
  const [sources, setSources] = useState(false);
  const update = (next: ScannerView) => {
    const q = viewToQuery(next);
    setV(next);
    setWritten(w => [...w, new URLSearchParams(q).toString()]);
    window.history.replaceState(null, '', `/scanner?${q}`);
  };
  const pick = (ticker: string) => update({ ...v, ticker });
  const openChart = (ticker: string) => { update({ ...v, view: 'desk', ticker }); document.getElementById('app-scroll')?.scrollTo(0, 0); };

  const filtered = useMemo(() => filterStocks(rows, v, saved), [rows, v, saved]);
  const counts = countTabs(filtered);
  const list = filtered.filter(r => inTab(r, v.tab));
  const at = Math.max(0, list.findIndex(r => r.ticker === v.ticker));
  const cur = list.at(at);
  const step = (n: number) => { if (list.length) pick(list[(at + n + list.length) % list.length].ticker); };

  const { priceMap, changePctMap, fetchDone, fetchedAt } = useLivePrices(useMemo(() => rows.map(r => r.ticker), [rows]));
  const title = livePriceTitle(fetchedAt);
  const live = (r: ScannerStock): LivePrice => {
    const price = priceMap[r.ticker];
    return price != null ? { price, chg: changePctMap[r.ticker] ?? r.chg, faded: false, title } : { price: r.price, chg: r.chg, faded: fetchDone, title };
  };

  const [setNow, setPrev] = [formula?.setClose.at(-1), formula?.setClose.at(-2)];
  const setChg = setNow && setPrev ? (setNow / setPrev - 1) * 100 : null;
  const failed = (formula?.scans ?? []).filter(s => !s.ok);
  const dateMismatch = formula && data.scanDate && formula.tradeDate !== data.scanDate;
  const picked = (v.strategy ? 1 : 0) + (v.formula ? 1 : 0) + (v.mine ? 1 : 0);
  const formulaOnly = v.tab === 'all' ? list.filter(r => r.tab == null).length : 0;

  const csv = () => exportToCSV(list.map(r => ({
    ticker: r.ticker, stage: r.stage, price: r.price, rs: r.rs, adtv_mb: r.adtv, tab: r.tab ?? 'formula_only',
    strategies: r.chips.map(c => `${STRATEGY_LABEL[c.key]}:${c.status}`).join(' | '),
    formulas: (formula?.scans ?? []).filter(s => r.scans.includes(s.id)).map(s => s.label).join(' | '),
  })), 'quant_scanner.csv');

  const empty: ReactNode = v.tab !== 'all' && filtered.length > 0
    ? <>ไม่มีหุ้นในแท็บนี้ตามตัวกรอง<br /><button type="button" onClick={() => update({ ...v, tab: 'all' })} className={`${BTN} mt-3`}>ดูแท็บทั้งหมด {filtered.length} ตัว</button></>
    : v.mine ? 'ไม่มีหุ้นใน My Stocks ที่ผ่านตัวกรองนี้' : 'ไม่มีหุ้นตามตัวกรองปัจจุบัน';

  const save = cur && (
    <button type="button" aria-pressed={saved.has(cur.ticker)} onClick={() => toggleMyStockSymbol(cur.ticker)} data-testid="qs-save"
      title={saved.has(cur.ticker) ? 'อยู่ใน My Stocks แล้ว (กดเพื่อเอาออก)' : 'เพิ่มเข้า My Stocks'}
      className={saved.has(cur.ticker) ? 'min-h-11 rounded-lg border border-[#8e90ff] bg-[#8e90ff]/15 px-4 text-body text-[#c9caff]' : BTN}>
      {saved.has(cur.ticker) ? 'เก็บไว้แล้ว' : 'เก็บไว้ดู'}
    </button>
  );

  const groups = (
    <div className="space-y-2">
      <div className="relative">
        <ChipGroup label="กลยุทธ์" hint="แผนและผลย้อนหลัง" testId="qs-strategy-row" extra={
          <button type="button" aria-expanded={sources} onClick={() => setSources(!sources)} data-testid="qs-sources-open" className="min-h-11 text-left text-label text-[#6fb1f5] hover:underline" title="เลือกทั้ง 2 แถว = ต้องติดทั้งคู่">{sources ? 'ปิดที่มาของเลข' : 'ที่มาของเลข'}</button>
        }>
          <StrategyCards data={data} v={v} saved={saved} onPick={k => update(toggleStrategy(v, k))} />
        </ChipGroup>
        {sources && <div className={`${CARD} mt-2 px-4 py-3 shadow-2xl md:absolute md:left-0 md:top-full md:z-20 md:max-w-[760px] md:border-white/20`}><CardSources data={data} v={v} saved={saved} /></div>}
      </div>
      <ChipGroup label="สูตรคัดหุ้น" hint="รายชื่อน่าดู ไม่มีจุดเข้า" testId="qs-formula">
        {formula ? [{ id: ANY, label: 'ทั้งหมด', ok: true }, ...formula.scans, { id: MULTI, label: 'ติด 2 สูตรขึ้นไป', ok: true }].map(s => {
          const n = s.ok ? formulaCount(rows, v, s.id, saved) : null;
          return (
            <button key={s.id} type="button" aria-pressed={v.formula === s.id} onClick={() => update(toggleFormula(v, s.id))} disabled={!s.ok && v.formula !== s.id} data-key={s.id} data-n={n ?? undefined} className={pill(v.formula === s.id, n === 0)}>
              {s.label} <span className={s.ok ? 'opacity-70' : 'text-amber-400'}>{n ?? 'ดึงไม่สำเร็จ'}</span>
            </button>
          );
        }) : <span className="flex min-h-11 items-center text-body text-amber-400" data-testid="qs-no-formula">ดึงไม่สำเร็จในรอบนี้ (ไม่ได้แปลว่าไม่มีหุ้นติด)</span>}
      </ChipGroup>
    </div>
  );

  return (
    <FullWidthPage className="space-y-2 tabular-nums md:!pt-4">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 text-label text-meta">
            <h1 className="text-stat font-bold text-white md:text-stat-lg">Quant Scanner</h1>
            <span data-testid="qs-date">ข้อมูลวันที่ {data.scanDate ? thaiDate(data.scanDate) : '—'}</span>
            {setNow != null && <span>SET <strong className="font-semibold text-ink">{fmt(setNow)}</strong> <span className={upDown(setChg)}>{signed(setChg)}</span></span>}
          </div>
          <p className="text-label text-meta" data-testid="qs-subtitle">รวมผลทุกสแกน · กลยุทธ์บอกแผนและผลย้อนหลัง · สูตรคัดหุ้นบอกรายชื่อน่าดู</p>
        </div>
        <MarketLightBar light={data.light} asOf={data.overviewAsOf} compact />
        <div className="ml-auto hidden gap-2 md:flex">
          <Link href="/report-card" className={BTN} title="ดูผลย้อนหลังของสแกน">Report Card</Link>
          <button type="button" onClick={csv} className={BTN} title="ดาวน์โหลดรายชื่อที่แสดงเป็นไฟล์ CSV" data-testid="qs-csv">CSV</button>
        </div>
      </header>

      <StaleDataBanner generatedAt={data.generatedAt} />
      {dateMismatch && (
        <Notice testId="qs-date-mismatch">ผลสูตรคัดหุ้นเป็นของวันที่ {thaiDate(formula.tradeDate)} แต่กลยุทธ์และราคาเป็นของวันที่ {thaiDate(data.scanDate!)}</Notice>
      )}
      {failed.length > 0 && <Notice testId="qs-failed">ดึงไม่สำเร็จในรอบนี้: {failed.map(s => s.label).join(', ')} (ไม่ได้แปลว่าไม่มีหุ้นติด)</Notice>}
      {v.need.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#338ced]/40 bg-[#338ced]/10 px-3 py-1 text-body text-white" data-testid="qs-need-banner">
          <span>กำลังกรอง: เฉพาะหุ้นที่ผ่านทั้ง <b>{v.need.map(k => STRATEGY_LABEL[k]).join(' + ')}</b></span>
          <button type="button" onClick={() => update({ ...v, need: [] })} className={BTN} data-testid="qs-need-clear">ล้าง</button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-white/[0.1] md:border-b">
        <div className="flex w-full border-b border-white/[0.1] md:w-auto md:border-0" data-testid="qs-tabs">
          {TABS.map(t => (
            <button key={t.key} type="button" title={t.title} aria-pressed={v.tab === t.key} onClick={() => update({ ...v, tab: t.key })} data-tab={t.key}
              className={`min-h-11 flex-1 whitespace-nowrap border-b-2 px-1 text-body md:flex-none md:px-3.5 ${v.tab === t.key ? 'border-[#8e90ff] font-semibold text-white' : 'border-transparent text-white/65 hover:text-white'}`}>
              {t.label} <span className={`font-semibold ${t.num}`}>{counts[t.key]}</span>
            </button>
          ))}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 md:ml-auto md:pb-1.5">
          {picked > 0 && <button type="button" onClick={() => update(clearButtons(v))} className={BTN} data-testid="qs-clear">ล้างปุ่ม ({picked})</button>}
          <button type="button" aria-expanded={panel} onClick={() => setPanel(!panel)} className={`${BTN} min-w-0 text-left`} data-testid="qs-filter">
            {panel ? 'ปิดตัวกรอง' : 'ตัวกรอง'}
            <span className="min-w-0 truncate text-label text-meta">ADTV {adtvLabel(v.minAdtv)}<span className="hidden min-[87.5rem]:inline"> · {v.stages.size ? ALL_STAGES.filter(s => v.stages.has(s)).join(', ') : 'ทุก Stage'}{v.subsector && ` · ${v.subsector}`}</span></span>
          </button>
          <button type="button" aria-pressed={v.mine} onClick={() => update({ ...v, mine: !v.mine })} className={pill(v.mine)} data-testid="qs-mine">
            My Stocks <span className="opacity-70">{filterStocks(rows, { ...v, mine: true }, saved).filter(r => inTab(r, v.tab)).length}</span>
          </button>
          <div className="hidden rounded-lg border border-white/[0.12] md:flex" role="group" aria-label="มุมมอง">
            {([['desk', 'ทีละตัว'], ['table', 'ตาราง'], ['wall', 'กราฟรวม']] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={v.view === k} onClick={() => update({ ...v, view: k })} data-testid={`qs-view-${k}`}
                className={`min-h-11 rounded-lg px-3 text-body transition-colors ${v.view === k ? 'bg-white/10 text-white' : 'text-meta hover:text-white'}`}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      {panel && (
        <div className={`${CARD} space-y-2 px-4 py-3`} data-testid="qs-panel">
          <ChipGroup label="ADTV" testId="qs-adtv">
            {ADTV_URL_VALUES.map(a => <button key={a} type="button" aria-pressed={v.minAdtv === a} onClick={() => update({ ...v, minAdtv: a })} className={pill(v.minAdtv === a)}>{adtvLabel(a)}</button>)}
          </ChipGroup>
          <ChipGroup label="Stage" testId="qs-stage">
            {ALL_STAGES.map(s => <button key={s} type="button" aria-pressed={v.stages.has(s)} onClick={() => update(toggleStage(v, s))} className={pill(v.stages.has(s))}>{s}</button>)}
            <button type="button" onClick={() => update({ ...v, stages: new Set(v.stages.size ? [] : QS_DEFAULT_STAGES) })} className={BTN}>{v.stages.size ? 'ทุก Stage' : 'เฉพาะขาขึ้น'}</button>
          </ChipGroup>
          <ChipGroup label="Subsector" testId="qs-subsector">
            <SubsectorSelect rows={rows} value={v.subsector} onChange={subsector => update({ ...v, subsector })} />
          </ChipGroup>
          <div className="md:hidden">{groups}</div>
        </div>
      )}
      <div className="hidden md:block">{groups}</div>

      <div className="hidden md:block">
        {v.view === 'table' ? <TableView data={data} list={list} v={v} saved={saved} live={live} empty={empty} onChart={openChart} />
        : v.view === 'wall' ? <Wall list={list} v={v} saved={saved} live={live} empty={empty} onOpen={openChart} /> : (
          <div className="@container">
            <div className="grid items-start gap-4 @2xl:grid-cols-[300px_minmax(0,1fr)] @4xl:grid-cols-[340px_minmax(0,1fr)] @6xl:grid-cols-[410px_minmax(0,1fr)]">
              <StockList list={list} cur={cur} v={v} saved={saved} live={live} empty={empty} onPick={pick}
                head={<>{list.length} ตัว{formulaOnly > 0 && ` · เฉพาะสูตร ${formulaOnly}`}</>} />
              {cur && (
                <StockDetail data={data} s={cur} v={v} live={live(cur)} actions={<>
                  {save}
                  <button type="button" onClick={() => step(-1)} className={BTN}>ก่อนหน้า</button>
                  <button type="button" onClick={() => step(1)} className={MAIN_BTN} data-testid="qs-next">ตัวถัดไป</button>
                </>} />
              )}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 md:hidden" data-testid="qs-phone">
        <div className="grid grid-cols-2 rounded-lg border border-white/[0.12]" role="group" aria-label="มุมมอง">
          {([['desk', 'ทีละตัว'], ['table', 'รายชื่อ']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={(v.view === 'table') === (k === 'table')} onClick={() => update({ ...v, view: k })} data-testid={`qs-phone-${k}`}
              className={`min-h-11 rounded-lg text-body ${(v.view === 'table') === (k === 'table') ? 'bg-white/10 text-white' : 'text-meta'}`}>{label}</button>
          ))}
        </div>
        {v.view === 'table' ? <PhoneList data={data} list={list} v={v} saved={saved} live={live} empty={empty} onChart={openChart} />
        : !cur ? <div className={`${CARD} p-8 text-center text-body text-meta`}>{empty}</div> : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-label text-meta">ตัวที่ {at + 1} จาก {list.length}</span>
              <StatusChips chips={cur.chips} />
              <FormulaTags scans={cur.scans} all={formula?.scans ?? []} />
            </div>
            <StockDetail data={data} s={cur} v={v} live={live(cur)} phone actions={
              // อยู่ในเนื้อหน้า ไม่ลอยทับตัวเลข
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" onClick={() => step(1)} data-testid="qs-skip" className="h-14 rounded-xl border border-white/20 text-body font-semibold text-ink">ข้าม</button>
                <button type="button" onClick={() => { addMyStockSymbol(cur.ticker); if (!v.mine) step(1); }} data-testid="qs-keep" className="h-14 rounded-xl bg-[#8e90ff] text-body font-semibold text-[#0d0f15]">{saved.has(cur.ticker) ? 'เก็บไว้แล้ว ไปต่อ' : 'เก็บไว้ดู'}</button>
              </div>
            } />
          </>
        )}
      </div>

      <Legend />
    </FullWidthPage>
  );
}

function Notice({ children, testId }: { children: ReactNode; testId: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-label text-amber-400" data-testid={testId}>
      <span aria-hidden="true">⚠</span><span>{children}</span>
    </div>
  );
}

function ChipGroup({ label, hint, extra, testId, children }: { label: string; hint?: string; extra?: ReactNode; testId: string; children: ReactNode }) {
  return (
    // คำอธิบายใต้ชื่อแถวต้องไม่ดันความสูง (สองบรรทัดรวมกันไม่เกินปุ่ม 44px) · จอเล็กวางต่อท้ายชื่อ
    <div className="md:grid md:grid-cols-[92px_minmax(0,1fr)] min-[87.5rem]:grid-cols-[134px_minmax(0,1fr)] md:gap-2">
      <span className="flex min-h-11 flex-wrap items-center gap-x-2 md:flex-col md:items-start md:justify-center">
        <span className="text-body font-semibold leading-5 text-ink">{label}</span>
        {hint && <span className="text-label leading-[18px] text-meta">{hint}</span>}
        {extra}
      </span>
      <div className="flex min-w-0 flex-wrap gap-2" data-testid={testId}>{children}</div>
    </div>
  );
}

function SubsectorSelect({ rows, value, onChange }: { rows: ScannerStock[]; value: string | null; onChange: (s: string | null) => void }) {
  const all = useMemo(() => [...new Set(rows.map(r => r.subsector).filter((s): s is string => s != null))].sort(), [rows]);
  return (
    <select aria-label="Subsector" value={value ?? ''} onChange={e => onChange(e.target.value || null)} className="min-h-11 w-full max-w-[320px] rounded-lg border border-white/20 bg-[#13161e] px-3 text-body text-ink">
      <option value="">ทั้งหมด</option>
      {all.map(s => <option key={s} value={s}>{s}</option>)}
    </select>
  );
}

// ── รายชื่อ ─────────────────────────────────────────────
const ROW = 'grid grid-cols-[minmax(0,1fr)_60px_28px] gap-x-2.5 px-3.5 @6xl:grid-cols-[minmax(0,1fr)_64px_64px_28px]';

interface ListProps { list: ScannerStock[]; v: ScannerView; saved: ReadonlySet<string>; live: (r: ScannerStock) => LivePrice; empty: ReactNode }

function StockList({ list, cur, v, saved, live, empty, onPick, head }: ListProps & { cur: ScannerStock | undefined; onPick: (t: string) => void; head: ReactNode }) {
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
    <section ref={card} aria-label="รายชื่อหุ้น" className={`${CARD} sticky top-4 flex h-[calc(100dvh-330px)] min-w-0 flex-col overflow-hidden`} data-testid="qs-list">
      <div className={`${ROW} border-b border-white/[0.07] py-2 text-label text-meta`}>
        <span data-testid="qs-count">{head}</span><span className="hidden @6xl:block">แนวโน้ม</span><span className="text-right">ราคา</span><span className="text-right">RS</span>
      </div>
      <div ref={box} onKeyDown={onKey} className="relative min-h-0 flex-1 overflow-y-auto">
        {list.map(r => <Row key={r.ticker} r={r} on={r === cur} isNew={isNewFor(r, v)} saved={saved.has(r.ticker)} live={live(r)} onPick={onPick} />)}
        {!list.length && <p className="px-4 py-7 text-center text-body text-meta" data-testid="qs-empty">{empty}</p>}
      </div>
    </section>
  );
}

function Row({ r, on, isNew, saved, live, onPick }: { r: ScannerStock; on: boolean; isNew: boolean; saved: boolean; live: LivePrice; onPick: (t: string) => void }) {
  const near = r.chips.length ? nearestText(r.chips) : NO_ENTRY;
  return (
    <button type="button" aria-pressed={on} onClick={() => onPick(r.ticker)} data-row={r.ticker} data-only={r.tab == null ? 'formula' : undefined}
      className={`${ROW} h-[62px] w-full content-center items-center gap-y-0.5 border-b border-white/[0.05] text-left transition-colors ${on ? 'bg-[#8e90ff]/15' : 'hover:bg-white/[0.04]'}`}>
      <span className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap">
        <strong className="text-body font-semibold text-white">{r.ticker}</strong><StageBadge stage={r.stage} />{isNew && <New />}
        {saved && <span className="text-label text-[#a9abff]" title="อยู่ใน My Stocks" aria-label="เก็บไว้แล้ว">★</span>}
      </span>
      <Trend closes={r.closes} className="hidden @6xl:block" />
      <span className={`text-right text-body font-semibold ${live.faded ? 'text-[#7dd3fc]/60' : 'text-[#7dd3fc]'}`} title={live.title}>{fmt(live.price)}</span>
      <span className={`text-right text-body font-semibold ${r.rs != null && r.rs >= 90 ? 'text-white' : 'text-meta'}`}>{r.rs ?? '—'}</span>
      <span className="flex min-w-0 items-center gap-1.5 @6xl:col-span-2">
        <span className="flex shrink-0 items-center gap-1"><StrategyChips chips={r.chips} room={2} /></span>
        <span className="truncate text-label text-white/75" title={near} data-testid="qs-nearest">{near}</span>
      </span>
      <span className={`text-right text-label ${upDown(live.chg)}`}>{signed(live.chg)}</span>
    </button>
  );
}

// ── มุมมองกราฟรวม ─────────────────────────────────────────────
function MiniChart({ r }: { r: ScannerStock }) {
  const c = miniChart(r, 63, 300, 104);
  if (!c) return <span className="flex h-[104px] items-center justify-center text-label text-meta">ไม่มีข้อมูลราคา</span>;
  return (
    <svg viewBox="0 0 300 104" preserveAspectRatio="none" className="block h-[104px] w-full" role="img" aria-label={`กราฟราคา ${r.ticker}`}>
      <path d={c.ema} fill="none" stroke={EMA_COLOR} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      <path d={c.price} fill="none" stroke={PRICE_COLOR} strokeWidth={2.1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Wall({ list, v, saved, live, empty, onOpen }: ListProps & { onOpen: (t: string) => void }) {
  const sections: [string, ScannerStock[]][] = [
    ...TABS.filter(t => t.key !== 'all').map((t): [string, ScannerStock[]] => [t.label, list.filter(r => r.tab === t.key)]),
    [`เฉพาะสูตรคัดหุ้น · ${NO_ENTRY}`, list.filter(r => r.tab == null)],
  ];
  return (
    <div className="space-y-5 pt-1" data-testid="qs-wall">
      <p className="text-label text-meta">กราฟ 3 เดือนพร้อม EMA50 (สีม่วง) · ตัวที่เขียนว่ากราฟย่อมีราคาราว 30 วัน · กดการ์ดเพื่อดูรายละเอียด · กรอบม่วง = อยู่ใน My Stocks</p>
      {!list.length && <div className={`${CARD} p-8 text-center text-body text-meta`}>{empty}</div>}
      {sections.filter(([, g]) => g.length).map(([title, g]) => (
        <section key={title} className="space-y-2.5">
          <h2 className="text-section font-semibold text-white">{title} <span className="font-normal text-meta">{g.length} ตัว</span></h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-3">
            {g.map(r => {
              const l = live(r);
              return (
                <button key={r.ticker} type="button" onClick={() => onOpen(r.ticker)} data-card={r.ticker}
                  className={`flex min-w-0 flex-col gap-2 rounded-xl border-2 bg-[#13161e] px-4 py-3 text-left transition-colors ${saved.has(r.ticker) ? 'border-[#8e90ff]' : 'border-transparent hover:border-white/15'}`}>
                  <span className="flex w-full items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-baseline gap-2"><strong className="text-section font-bold text-white">{r.ticker}</strong>{isNewFor(r, v) && <New />}</span>
                    <span className="whitespace-nowrap text-body"><b className={l.faded ? 'text-[#7dd3fc]/60' : 'text-[#7dd3fc]'}>{fmt(l.price)}</b> <span className={upDown(l.chg)}>{signed(l.chg)}</span></span>
                  </span>
                  <MiniChart r={r} />
                  <span className="flex min-h-6 flex-wrap items-center gap-1"><StrategyChips chips={r.chips} room={4} /></span>
                  <span className="flex w-full justify-between gap-2 text-label text-meta"><span className="truncate">{r.chips.length ? nearestText(r.chips) : NO_ENTRY}</span><span className="whitespace-nowrap">{r.chart === 'short' && 'กราฟย่อ · '}RS {r.rs ?? '—'}</span></span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function Legend() {
  const tag = (c: keyof typeof CHIP_CLS, text: string) => <span className={`rounded-md border px-1.5 font-semibold ${CHIP_CLS[c]}`}>{text}</span>;
  return (
    <div className={`${CARD} space-y-1.5 px-4 py-3 text-label text-meta`} data-testid="qs-legend">
      <p>{tag('green', 'เขียว')} เข้าได้วันนี้ (Breakout BROKE · RS-7 ⭐ · PPBP ที่ผ่านคุณภาพ) {tag('yellow', 'เหลือง')} ใกล้จุดเข้า (SEPA 🎯 พร้อมยิง · RS-7 ฐานพร้อม · PPBP ที่ยังไม่ผ่านคุณภาพ) {tag('gray', 'เทา')} ผ่าน แต่ยังไม่ใช่จุดเข้า (ดูสถานะของกลยุทธ์นั้น) {tag('blue', 'น้ำเงิน')} Lekkung Growth คุณภาพผ่าน</p>
      <p>ระยะถึงจุดเข้า: + = ราคายังต่ำกว่าจุดเข้า · − = เลยจุดเข้าแล้ว · เรียงตามระยะถึงจุดเข้า จำนวนกลยุทธ์ แล้ว RS · หุ้นที่ติดเฉพาะสูตรคัดหุ้นอยู่ท้ายแท็บทั้งหมด</p>
      <p>กลยุทธ์นับเฉพาะหุ้นสามัญราคา ≥ {QS_MIN_PRICE} บาท · PPBP นับเมื่อผ่านกลยุทธ์อื่นด้วย · ราคาสด TradingView ช้า 15 นาที ตัวเลขสีจาง = ราคาปิดของสแกน</p>
    </div>
  );
}
