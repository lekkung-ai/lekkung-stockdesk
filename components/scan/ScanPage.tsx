'use client';

// หน้าเดียวกันของ /scanner (Quant Scanner) และ /scan-desk (Lekkung Stock Scanner): แถวบน → แถวเลือก → รายชื่อซ้าย + รายละเอียดขวา · ตาราง · กราฟรวม · มือถือ = รายชื่อ → รายละเอียด
// กติกากลยุทธ์อยู่ใน lib/strategyPage · สูตรและการรวมข้อมูลใน lib/scanPages · ตัวกรอง / เลข / URL ใน lib/scannerView · ข้อความและกลุ่มใน lib/scanList
// "เก็บไว้ดู" = หุ้นที่เก็บไว้ (lib/myStocks)
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import FullWidthPage from '@/components/FullWidthPage';
import StaleDataBanner from '@/components/StaleDataBanner';
import { exportToCSV } from '@/components/StrategyTable';
import { ADTV_URL_VALUES, adtvLabel, DEFAULT_MIN_ADTV_MB } from '@/lib/liquidity';
import { loadMyStockSymbols, toggleMyStockSymbol } from '@/lib/myStocks';
import { livePriceTitle, tvPriceNote } from '@/lib/priceSource';
import { QS_DEFAULT_STAGES } from '@/lib/quantScanner';
import { fmt, miniChart, signed } from '@/lib/scanDesk';
import { groupsOf, listHeight, noEntryHeader, noOwnEntry, orderOf, pickOrder, secondOf, STATE_LABEL, type Second } from '@/lib/scanList';
import { PAGE_NAME, PAGE_PATH, type ScanPageData, type ScanStock } from '@/lib/scanPages';
import { ALL_STAGES } from '@/lib/scannerQuery';
import { ANY, isNewFor, listOf, poolOf, receiveQuery, repick, stateOf, toggleStage, viewFromUrl, viewToQuery, type LkMode, type ScanView } from '@/lib/scannerView';
import { isTableId } from '@/lib/formulaTable';
import { criteriaText, DT_SOURCE, DT_TIPS } from '@/lib/lekkungDaytradeColumns';
import { TO_BREAK_TIP } from '@/lib/breakoutColumns';
import { vcpCut } from '@/lib/strategyPage';
import { SCORE_TIP, TREND_TEMPLATE, type SepaRow } from '@/lib/sepaColumns';
import ScanWarningBanner from '@/components/ScanWarningBanner';
import { firstPctOf, isServerOrder, nextSort, sortOptions, sortRows, sortValue, type SortKey } from '@/lib/scanSort';
import { dated } from '@/lib/dataDay';
import { priceTime, WAIT_LABEL, WAIT_NOTE } from '@/lib/scanNotes';
import { pendingLabel } from '@/lib/stageConfirm';
import { signalNote } from '@/lib/strategyPage';
import { useLivePrices } from '@/lib/useLivePrices';
import { formatShortThaiDate } from '@/lib/utils';
import { BTN, CARD, LINK, MAIN_BTN, MENU_PANEL, New, ON_BTN, Pop, priceCls, StageBadge, upDown, type LivePrice } from './parts';
import { About, PickRow, Sources } from './Picks';
import { EMA_COLOR, PRICE_COLOR } from './PriceChart';
import { FormulaBar, FormulaPanel } from './FormulaBar';
import FormulaTable from './FormulaTable';
import OthersPanel from './OthersPanel';
import { FORMULA_SPECS, FORMULA_WARN } from './formulaTables';
import { SortButton, SortPanel, type SortProps } from './SortMenu';
import StockDetail, { type FoldId, type Folds } from './StockDetail';
import TableView from './TableView';
import { DayProvider, useDated, useDayLabel } from './day';

const VIEWS = [['desk', 'ทีละตัว'], ['table', 'ตาราง'], ['wall', 'กราฟรวม']] as const;
const thaiDate = (iso: string) => `${formatShortThaiDate(iso)} ${Number(iso.slice(0, 4)) + 543}`;
const isUptrend = (s: ReadonlySet<string>) => s.size === QS_DEFAULT_STAGES.length && QS_DEFAULT_STAGES.every(x => s.has(x));
const NO_FOLDS: Folds = { why: false, cross: false, seen: false, facts: false };
const LIGHT: Record<string, { name: string; dot: string; edge: string }> = {
  red: { name: 'แดง', dot: 'bg-[#e5484d]', edge: 'border-l-[#e5484d]' }, yellow: { name: 'เหลือง', dot: 'bg-[#e9b93a]', edge: 'border-l-[#e9b93a]' }, green: { name: 'เขียว', dot: 'bg-[#00a888]', edge: 'border-l-[#00a888]' },
};

const subscribeSaved = (cb: () => void) => {
  window.addEventListener('mystocks-updated', cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener('mystocks-updated', cb); window.removeEventListener('storage', cb); };
};
function useSaved(): ReadonlySet<string> {
  const key = useSyncExternalStore(subscribeSaved, () => loadMyStockSymbols().join(','), () => '');
  return useMemo(() => new Set(key ? key.split(',') : []), [key]);
}
const PHONE = '(max-width: 767px)';
const watchPhone = (cb: () => void) => { const m = window.matchMedia(PHONE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
const usePhone = () => useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);
const scroller = () => document.getElementById('app-scroll');

export default function ScanPage({ data }: { data: ScanPageData }) {
  const { page, rows, labels } = data, scanner = page === 'scanner', path = PAGE_PATH[page];
  const saved = useSaved(), phone = usePhone();
  // ค่าของหน้าเก็บใน state แล้วเขียนลง URL ด้วย replaceState (useSearchParams มาช้ากว่าการกดลูกศรรัว ๆ)
  // URL เปลี่ยนจากการนำทาง (กดเมนู / ลิงก์ / back) → อ่านค่าใหม่ · URL ที่หน้าเขียนเอง (written) → ข้าม
  const params = useSearchParams();
  const query = params.toString();
  const readUrl = (sp: Pick<URLSearchParams, 'get'> = params) => viewFromUrl(page, sp, rows, data.picks.map(p => p.key), Object.keys(labels));
  const [v, setV] = useState<ScanView>(() => readUrl());
  const [seen, setSeen] = useState(query);
  const [written, setWritten] = useState<string[]>([]);
  // มือถือ: false = รายชื่อ · true = รายละเอียด (ลิงก์ ?ticker= เข้ารายละเอียดเลย)
  const [detail, setDetail] = useState(() => rows.some(r => r.ticker === params.get('ticker')?.toUpperCase()));
  const [folds, setFolds] = useState<Folds>(NO_FOLDS);
  const [watchOpen, setWatchOpen] = useState(false);
  const [pop, setPop] = useState<string | null>(null);
  const [sources, setSources] = useState(false);
  // keep = ย้อนกลับ / ไปข้างหน้า → เฝ้าดูและแถบที่กางไว้คงเดิม (กดเมนู / ลิงก์ = รีเซ็ต)
  const reread = (sp?: Pick<URLSearchParams, 'get'>, keep = false) => {
    const next = readUrl(sp);
    setV(next);
    setDetail(rows.some(r => r.ticker === next.ticker));
    if (!keep) { setFolds(NO_FOLDS); setWatchOpen(false); }
    setPop(null);
  };
  if (query !== seen) {
    const next = receiveQuery(written, query);
    setSeen(query);
    setWritten(next.written);
    // back / forward: เบราว์เซอร์เปลี่ยน URL ก่อนหน้าวาดใหม่ · กดเมนู / ลิงก์: Next เปลี่ยน URL หลังวาด
    // (ดูจาก popstate ไม่ได้ เพราะตัวรับของ Next มาก่อนของหน้าและวาดใหม่ทันที)
    if (next.navigated) reread(undefined, new URLSearchParams(window.location.search).toString() === query);
  }
  // กดปุ่มแล้วกดเมนูทันที: URL กลับมาค่าเดิมก่อน useSearchParams เห็นค่าที่เขียน (query ไม่เปลี่ยน) → เทียบกับ URL จริงอีกครั้ง
  const settle = useEffectEvent(() => {
    const url = new URLSearchParams(window.location.search);
    if (window.location.pathname !== path || url.toString() === written.at(-1)) return;
    setWritten([]);
    reread(url);
  });
  useEffect(() => {
    if (!written.length) return;
    const t = setTimeout(settle, 300);
    return () => clearTimeout(t);
  }, [written]);

  // ปุ่มย้อนกลับ / ไปข้างหน้าของมือถือ: รายละเอียด ⇄ รายชื่อ (กลับมาที่ตำแหน่งเดิม)
  const listY = useRef(0), wasDetail = useRef(false);
  const onPop = useEffectEvent(() => {
    if (window.location.pathname !== path) return;
    const forward = !!window.history.state?.scanDetail;
    if (!forward && !detail) return;
    const url = new URLSearchParams(window.location.search);
    setV(readUrl(url));
    setWritten([url.toString()]);
    setDetail(forward);
  });
  useEffect(() => {
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useLayoutEffect(() => {
    if (detail) { wasDetail.current = true; scroller()?.scrollTo(0, 0); return; }
    if (!wasDetail.current) return;
    wasDetail.current = false;
    const el = scroller();
    if (!el) return;
    el.scrollTop = listY.current;
    requestAnimationFrame(() => { el.scrollTop = listY.current; });
  }, [detail]);

  // กล่องลอย: Esc / กดนอกกล่อง = ปิด
  useEffect(() => {
    if (!pop) return;
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setPop(null);
      document.querySelector<HTMLElement>(`[data-pop-btn="${pop}"]`)?.focus();
    };
    const out = (e: PointerEvent) => { if (!(e.target as Element).closest(`[data-pop-root="${pop}"]`)) setPop(null); };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', out);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', out); };
  }, [pop]);
  const togglePop = (name: string) => { setPop(p => (p === name ? null : name)); setSources(false); };

  const write = (next: ScanView, push = false) => {
    const q = viewToQuery(page, next);
    setV(next);
    setWritten(w => [...w, new URLSearchParams(q).toString()]);
    // ห้ามส่ง history.state เดิมกลับไป: มี __NA ของ Next → Next ไม่อัปเดต useSearchParams แล้วกดเมนูซ้ำจะไม่รีเซ็ตตัวกรอง
    const state = push || window.history.state?.scanDetail ? { scanDetail: true } : null;
    window.history[push ? 'pushState' : 'replaceState'](state, '', q ? `${path}?${q}` : path);
  };
  const update = (next: ScanView) => write(next);
  const pick = (ticker: string) => update({ ...v, ticker });
  const onPick = (key: string) => { setWatchOpen(false); setPop(null); update({ ...repick(v, key, rows), ticker: null }); };
  /** ป้ายสูตรในรายละเอียดหุ้น: เลือกสูตรนั้น หุ้นเดิมยังเปิดอยู่ */
  const onTag = (key: string) => { if (key === v.sel) return; setWatchOpen(false); setPop(null); update({ ...repick(v, key, rows), ticker: cur?.ticker ?? null }); };
  const setLk = (lk: LkMode | null, hist: string | null = null) => { setPop(null); setDetail(false); update({ ...v, lk, hist }); scroller()?.scrollTo(0, 0); };
  const onSort = (k: SortKey) => { setPop(null); update({ ...v, ...nextSort(v, k), ticker: null }); };
  /** จากรายชื่อ / ตาราง / กราฟรวม */
  const open = (ticker: string) => {
    if (!phone) { update({ ...v, view: 'desk', ticker }); if (v.view !== 'desk') scroller()?.scrollTo(0, 0); return; }
    listY.current = scroller()?.scrollTop ?? 0;
    write({ ...v, view: 'desk', ticker }, true);
    setDetail(true);
  };
  const back = () => {
    if (window.history.state?.scanDetail) { window.history.back(); return; }
    setDetail(false);
    update({ ...v, ticker: null });
  };

  // สูตร / กลยุทธ์ที่มีตารางของตัวเอง: ข้อมูลแถว + คอลัมน์
  const tableId = isTableId(v.sel) ? v.sel : null;
  const tableData = tableId ? data.tables?.[tableId] : undefined;
  const ft = tableId && tableData ? { id: tableId, data: tableData, spec: FORMULA_SPECS[tableId] } : null;
  const ftRow = (t: string) => ft?.data.rows[t] as Parameters<NonNullable<typeof ft>['spec']['chg']>[0] | undefined;
  // หุ้นในตาราง "อีก N ตัว" บางตัวไม่อยู่ในรายชื่อของหน้า → ขอราคาสดด้วย
  const others = ft?.data.others;
  const { priceMap, changePctMap, fetchDone, fetchedAt } = useLivePrices(useMemo(() => [...new Set([...rows.map(r => r.ticker), ...Object.values(data.tables ?? {}).flatMap(t => t.others ?? []).map(o => o.stock.ticker)])], [rows, data.tables]));
  const title = livePriceTitle(fetchedAt);
  const day = useDayLabel(data.scanDate), d = (text: string) => dated(text, day);
  const live = (r: ScanStock): LivePrice => {
    const price = priceMap[r.ticker];
    return price != null ? { price, chg: changePctMap[r.ticker] ?? r.chg, faded: false, title, real: fetchedAt ? { price, at: fetchedAt } : null } : { price: r.price, chg: r.chg, faded: fetchDone, title };
  };
  // ราคาที่ใช้เรียง = ชุดที่แช่ไว้ตอนกดเรียง / เปลี่ยนตัวกรอง / โหลดหน้า · ราคาสดเปลี่ยนระหว่างดู แถวไม่สลับเอง
  const sig = `${fetchDone}|${viewToQuery(page, { ...v, ticker: null, view: 'desk' })}`;
  const [frozen, setFrozen] = useState(() => ({ sig, priceMap, changePctMap }));
  if (frozen.sig !== sig) setFrozen({ sig, priceMap, changePctMap });
  const secondFor = (r: ScanStock): Second => secondOf(r.chips, v.sel, r.price, live(r).real?.price ?? null, fetchedAt ? priceTime(fetchedAt).replace(' น.', '') : '');
  const second = (r: ScanStock): ReactNode => {
    const firstText = () => { const p = firstPctOf(r, v.sel, live(r).price); return `จากวันแรก ${p == null ? '—' : signed(p)}`; };
    if (!scanner) {
      // ค่าที่กำลังเรียง (ที่ยังไม่เห็นในแถว)
      const s = ftRow(r.ticker);
      const extra = v.sort === 'first' ? firstText() : v.sort === 'rs' ? `RS ${r.rs ?? '—'}` : v.sort === 'adtv' ? `ซื้อขาย ${fmt(v.sel === 'lekkung' && s ? (s as { ADTV_MB?: number | null }).ADTV_MB ?? null : r.adtv, 1)} ลบ.`
        : ft && s ? ft.spec.second(v.sort, s, r) : null;
      return `ติด ${r.keys.length} สูตร${extra ? ` · ${extra}` : ''}`;
    }
    if (v.sort === 'first') return firstText();
    // กลยุทธ์ที่มีตาราง: ค่าที่กำลังเรียง
    const own = ftRow(r.ticker), extra = ft && own ? ft.spec.second(v.sort, own, r) : null;
    if (extra) return extra;
    const s = secondFor(r);
    return s.passed ? <span className="whitespace-nowrap text-amber-300" data-testid="qs-passed-short">{s.text}</span> : d(s.text);
  };

  const pool = useMemo(() => poolOf(rows, v, saved), [rows, v, saved]);
  const matched = useMemo(() => listOf(rows, v, saved), [rows, v, saved]);
  // เรียงเอง = รายชื่อเดียวไม่แบ่งกลุ่ม · ค่าเริ่มต้น = ลำดับเดิม (scanner แบ่งกลุ่มสถานะ)
  const list = useMemo(() => (isServerOrder(v) ? orderOf(page, matched, v.sel, v.state)
    : sortRows(matched, v, (r, i) => {
      const s = isTableId(v.sel) ? data.tables?.[v.sel]?.rows[r.ticker] : undefined;
      const fileChg = s && isTableId(v.sel) ? FORMULA_SPECS[v.sel].chg(s as never) : null;
      return sortValue(page, v.sel, v.sort, r, i, { price: frozen.priceMap[r.ticker] ?? r.price, chg: frozen.changePctMap[r.ticker] ?? fileChg ?? r.chg }, s as never);
    })), [page, matched, v, frozen, data.tables]);
  // "อีก N ตัว": หุ้นในไฟล์ของสูตรที่ไม่ขึ้นปุ่ม · เรียงแบบเดียวกับตารางหลัก
  const otherList = useMemo(() => (v.lk !== 'others' || !ft?.data.others ? [] : sortRows(ft.data.others.map(o => o.stock), v, (r, i) => sortValue(page, v.sel, v.sort, r, i, { price: frozen.priceMap[r.ticker] ?? r.price, chg: frozen.changePctMap[r.ticker] ?? r.chg }, ft.data.rows[r.ticker] as never))), [page, v, frozen, ft?.data]);
  const at = Math.max(0, list.findIndex(r => r.ticker === v.ticker));
  const cur = list.at(at);
  const step = (n: number) => { if (list.length) pick(list[(at + n + list.length) % list.length].ticker); };
  const showDetail = phone && detail && v.view === 'desk' && !!cur && cur.ticker === v.ticker;

  const failed = data.picks.filter(p => !p.ok);
  const mismatch = !scanner && data.tradeDate && data.scanDate && data.tradeDate !== data.scanDate;
  const dirty = Number(v.minAdtv !== DEFAULT_MIN_ADTV_MB) + Number(v.stages.size > 0) + Number(!!v.subsector) + Number(v.mine);
  const order = useMemo(() => pickOrder(page, data.picks, phone), [page, data.picks, phone]);

  // สูตรที่มีตาราง: ต่อท้ายทุกคอลัมน์ของไฟล์สแกน (ค่าว่าง = '' ไม่งั้น exportToCSV ตัดคอลัมน์ทิ้ง)
  const rowCsv = (t: string) => (ft?.spec.csvRow && ft.data.rows[t] ? ft.spec.csvRow(ft.data.rows[t] as never) : Object.fromEntries(Object.entries(ft?.data.rows[t] ?? {}).filter(([k]) => !['days', 'first', 'sector'].includes(k)).map(([k, x]) => [ft?.spec.csvNames?.[k] ?? k, x ?? ''])));
  const csv = () => exportToCSV((v.lk === 'others' ? otherList : list).map(r => ({
    ticker: r.ticker, stage: r.stage, price: r.price, rs: r.rs, adtv_mb: r.adtv, tab: scanner ? stateOf(r, ANY) : '',
    strategies: scanner ? r.chips.map(c => `${labels[c.key]}:${c.status}`).join(' | ') : r.cross.map(k => labels[k]).join(' | '),
    formulas: (scanner ? r.cross : r.keys).map(k => labels[k]).join(' | '),
    ...(ft ? rowCsv(r.ticker) : {}),
    ...(v.sel === 'vcp' ? (c => ({ vcp_cut: c?.stop ?? '', vcp_cut_from_entry_pct: c?.pct != null ? c.pct.toFixed(1) : '' }))(vcpCut(r.chips)) : {}),
  })), ft?.spec.file ?? (scanner ? 'quant_scanner.csv' : 'scan_desk.csv'));

  const cleared: ScanView = { ...v, lk: null, hist: null, fund: false, state: 'all', need: [], mine: false, stages: new Set(), subsector: null, minAdtv: DEFAULT_MIN_ADTV_MB };
  const reset = <button type="button" onClick={() => update({ ...repick({ ...v, sel: ANY }, ANY, rows), state: 'all', need: [], mine: false, stages: new Set(), subsector: null, minAdtv: 0 })} className={`${BTN} mt-3`}>ล้างตัวกรองทั้งหมด</button>;
  const empty: ReactNode = v.state !== 'all' && listOf(rows, { ...v, state: 'all' }, saved).length > 0
    ? <>{d(`วันนี้ไม่มีหุ้น “${STATE_LABEL[v.state]}”`)}<br /><button type="button" onClick={() => update({ ...v, state: 'all' })} className={`${BTN} mt-3`} data-testid="qs-empty-all">ดูทุกสถานะ {listOf(rows, { ...v, state: 'all' }, saved).length} ตัว</button></>
    // สแกนของตารางนี้ไม่เจอเลย ≠ โดนตัวกรองซ่อน
    : ft && Object.keys(ft.data.rows).length === 0 ? 'วันนี้ไม่มีหุ้นผ่าน'
      : <>{v.mine ? 'ไม่มีหุ้นที่เก็บไว้ที่ตรงกับที่เลือก' : 'ไม่มีหุ้นตามที่เลือก'}<br />{reset}</>;

  const actions = cur && (
    <>
      <button type="button" aria-pressed={saved.has(cur.ticker)} onClick={() => toggleMyStockSymbol(cur.ticker)} data-testid="qs-save" title={saved.has(cur.ticker) ? 'อยู่ในหุ้นที่เก็บไว้แล้ว (กดเพื่อเอาออก)' : 'เพิ่มเข้าหุ้นที่เก็บไว้'}
        className={saved.has(cur.ticker) ? 'min-h-11 whitespace-nowrap rounded-lg border border-[#8e90ff] bg-[#8e90ff]/15 px-3 text-body text-[#c9caff]' : `${BTN} max-xl:!px-2.5`}>{saved.has(cur.ticker) ? '★ เก็บแล้ว' : 'เก็บไว้ดู'}</button>
      <button type="button" onClick={() => step(-1)} className={`${BTN} max-xl:!px-2.5`} data-testid="qs-prev">ก่อนหน้า</button>
      <button type="button" onClick={() => step(1)} className={`${MAIN_BTN} max-xl:!px-2.5`} data-testid="qs-next">ตัวถัดไป</button>
    </>
  );

  // ── แถวบน ──
  const L = scanner ? data.light : null, tone = (L && LIGHT[L.color]) || { name: '', dot: 'bg-white/30', edge: '' };
  const dateText = `ข้อมูล ${data.scanDate ? thaiDate(data.scanDate) : '—'}`;
  const light = L && (
    <Pop name="light" open={pop === 'light'} onToggle={() => togglePop('light')} testId="qs-market" className="max-md:w-full max-md:flex-1" panelTestId="qs-market-panel"
      cls={`${BTN} !justify-start border-l-4 max-md:w-full ${tone.edge}`} panelCls={`${MENU_PANEL} left-0 w-[min(520px,calc(100vw-32px))] space-y-1.5 p-4 text-body max-md:w-auto`}
      label={<span><span className={`mr-2 inline-block h-3 w-3 rounded-full ${tone.dot}`} />ตลาด{tone.name} {L.nPass}/{L.checks.length}{L.sizeLabel && ` · ใช้เงิน ${L.sizeLabel}`}</span>}>
      {L.sentence && <p>{L.sentence}</p>}
      <ul>{L.checks.map(c => c.hint && <li key={c.key} className="text-white/75"><span className={c.pass ? 'text-emerald-400' : 'text-rose-400'}>{c.pass ? '✓' : '✕'}</span> {c.hint}</li>)}</ul>
      {L.nPass === 0 && <p className="font-semibold text-[#5eead4]">สัญญาณเขียว = ไม้ทดลอง</p>}
      <p className="text-label text-meta">{data.overviewAsOf ? `ข้อมูล ${data.overviewAsOf} · ` : ''}สภาวะตลาดไม่ตัดหุ้นออกจากลิสต์ · <Link href="/" className="text-[#6fb1f5] hover:underline" data-testid="qs-market-link">ดูที่ Overview</Link></p>
    </Pop>
  );
  const how = (
    <Pop name="how" open={pop === 'how'} onToggle={() => togglePop('how')} testId="qs-how" panelTestId="qs-how-panel" cls={BTN} label="วิธีอ่าน" panelCls={`${MENU_PANEL} left-0 w-[min(560px,calc(100vw-32px))] p-4 text-body max-md:w-auto`}>
      <ul className="space-y-1">
        {(scanner ? [
          'เลือกกลยุทธ์ ดูกลุ่มที่เข้าได้หรือใกล้จุดเข้าก่อน แล้วกดหุ้นเพื่อดูแผน', `${signalNote('any')} · VCP มีจุดเข้าและจุดคัท · SEPA, Kell, CAN SLIM ใช้ดูรายชื่อ ยังไม่มีจุดเข้า`, 'VCP บอกจุดเข้าและจุดคัทไว้วางแผน ไม่ใช่สัญญาณซื้อ', 'RS-7: “จำกัดขาดทุน −7%” คิดจากราคาที่ซื้อจริงไว้กันเสียหนัก ไม่ใช่จุดคัทจากฐานราคาแบบ VCP (pivot × 0.93) จึงไม่ขีดบนกราฟ',
          'สีป้ายกลยุทธ์: เขียว = มีสัญญาณซื้อ · เหลือง = ใกล้จุดเข้า · เทา = ผ่านเกณฑ์แต่ยังไม่ใช่จังหวะ', 'ระยะถึงจุดเข้าคิดจากราคาปิดของสแกน · “สดผ่าน” = ราคาสดถึงจุดเข้าแล้ว รอสแกนเย็นยืนยัน',
          'เสี่ยง % = (เข้า − คัท) ÷ เข้า', 'เฉพาะหุ้นสามัญราคาตั้งแต่ 2 บาท',
        ] : ['สูตรคัดหุ้นบอกรายชื่อน่าดู ไม่ได้บอกจุดเข้า', 'เรียงตามจำนวนสูตรที่ติด (eFin กับ Lekkung Growth นับเป็น 1) แล้วตามมูลค่าซื้อขายเฉลี่ย']).concat([
          'เลขบนปุ่ม = จำนวนหุ้นที่จะเห็นเมื่อกด · กดซ้ำเพื่อกลับไป “ทั้งหมด”', 'ลูกศรในกราฟ: ส้ม = เจอครั้งแรก · เขียว = เจอใหม่หลังหลุดไป 5 วัน · เทา = ติดตั้งแต่เริ่มเก็บข้อมูล',
          'แท่งวอลุ่มสีม่วง = วันขึ้นที่วอลุ่มมากกว่าทุกวันลงใน 10 วันก่อน (PPBP)', `${tvPriceNote(fetchedAt)} · ตัวเลขสีจาง = ราคาปิดของสแกน`,
        ]).map(x => <li key={x}>{d(x)}</li>)}
        {v.sel === 'lekkung_daytrade' && [criteriaText(data.tables?.lekkung_daytrade?.universe ?? null), `คอลัมน์: Vol = ${DT_TIPS.vol} · Rel Vol = ${DT_TIPS.relvol} · Mkt Cap = ${DT_TIPS.mcap} · EPS = ${DT_TIPS.eps} · EPS โต = ${DT_TIPS.epsg} · % เหนือ EMA200 = ${DT_TIPS.ema200}`, `Tech Rating = ${DT_TIPS.tech}`, DT_SOURCE].map(x => <li key={x} data-testid="qs-how-daytrade">{x}</li>)}
        {v.sel === 'sepa' && [`Trend Template ครบ 8 ข้อ (เงื่อนไขเข้าสแกน): ${TREND_TEMPLATE.map(([, l]) => l).join(' · ')}`, `Score: ${SCORE_TIP}`, 'ป้ายจากข่าวแจ้งตลาด (SET) · “งบออก ~X วัน” เป็นค่าทำนายจากรอบเดียวกันของปีก่อน'].map(x => <li key={x} data-testid="qs-how-sepa">{x}</li>)}
        {v.sel === 'breakout' && <li data-testid="qs-how-breakout">% To Break: {TO_BREAK_TIP} · ตัวที่อยู่ในสแกนแต่ไม่ขึ้นปุ่ม ดูที่ “อีก N ตัว”</li>}
      </ul>
    </Pop>
  );
  const chipBtn = (on: boolean) => (on ? ON_BTN : BTN);
  const row = 'flex flex-wrap items-center gap-2 py-1.5';
  const filter = (
    <Pop name="filter" open={pop === 'filter'} onToggle={() => togglePop('filter')} testId="qs-filter" panelTestId="qs-panel" cls={BTN} panelCls={`${MENU_PANEL} right-0 w-[min(600px,calc(100vw-32px))] p-4 max-md:w-auto`}
      label={<>ตัวกรอง · <span className="max-md:hidden">ซื้อขาย </span>{adtvLabel(v.minAdtv)}{dirty > 0 && <b className="min-w-5 rounded-full bg-[#8e90ff] text-label leading-5 text-[#0d0f15]" data-testid="qs-filter-count">{dirty}</b>}</>}>
      <div className={row} role="group" aria-label="ซื้อขายเฉลี่ยต่อวัน" data-testid="qs-adtv">
        <span className="min-w-28 text-body">ซื้อขายเฉลี่ยต่อวัน</span>
        {ADTV_URL_VALUES.map(a => <button key={a} type="button" aria-pressed={v.minAdtv === a} data-adtv={a} onClick={() => update({ ...v, minAdtv: a })} className={chipBtn(v.minAdtv === a)}>{adtvLabel(a)}</button>)}
      </div>
      <div className={row} role="group" aria-label="Stage" data-testid="qs-stage">
        <span className="min-w-28 text-body">Stage</span>
        <button type="button" aria-pressed={isUptrend(v.stages)} onClick={() => update({ ...v, stages: new Set(isUptrend(v.stages) ? [] : QS_DEFAULT_STAGES) })} title={QS_DEFAULT_STAGES.join(', ')} className={chipBtn(isUptrend(v.stages))} data-testid="qs-up">เฉพาะขาขึ้น</button>
        {ALL_STAGES.map(s => <button key={s} type="button" aria-pressed={v.stages.has(s)} onClick={() => update(toggleStage(v, s))} className={chipBtn(v.stages.has(s))}>{s}</button>)}
      </div>
      <div className={row}><SubsectorSelect rows={rows} value={v.subsector} onChange={subsector => update({ ...v, subsector })} /></div>
      <div className={row}>
        <button type="button" aria-pressed={v.mine} onClick={() => update({ ...v, mine: !v.mine })} className={chipBtn(v.mine)} data-testid="qs-mine">เฉพาะหุ้นที่เก็บไว้ <span className="opacity-70">{listOf(rows, { ...v, mine: true }, saved).length}</span></button>
        <button type="button" onClick={csv} className={BTN} title="ดาวน์โหลดรายชื่อที่แสดงเป็นไฟล์ CSV" data-testid="qs-csv">ดาวน์โหลด CSV</button>
        <button type="button" onClick={() => update(cleared)} className={BTN} data-testid="qs-reset">ล้างตัวกรอง</button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4">
        <button type="button" aria-expanded={sources} onClick={() => setSources(!sources)} className={`${LINK} min-h-11 text-label`} data-testid="qs-sources-open">{sources ? 'ปิดที่มาของเลข' : 'ที่มาของเลข'}</button>
        <Link href="/report-card" className={`${LINK} inline-flex min-h-11 items-center text-label`} title="ดูผลย้อนหลังของทุกสแกน">Report Card ของทุกสแกน</Link>
      </div>
      {sources && <Sources data={data} pool={pool} v={v} />}
    </Pop>
  );
  const views = (
    <div className="flex flex-none rounded-lg border border-white/[0.14]" role="group" aria-label="มุมมอง">
      {VIEWS.map(([k, name]) => (
        <button key={k} type="button" aria-pressed={v.view === k} onClick={() => { setPop(null); setDetail(false); update({ ...v, view: k }); }} data-testid={`qs-view-${k}`}
          className={`flex min-h-11 min-w-11 flex-col items-center justify-center gap-px whitespace-nowrap rounded-lg px-2.5 text-label leading-[17px] transition-colors ${v.view === k ? 'bg-white/[0.13] font-semibold text-white' : 'text-meta hover:text-white'}`}><ViewIcon k={k} />{name}</button>
      ))}
    </div>
  );

  const alerts = (
    <>
      <StaleDataBanner generatedAt={ft?.data.generatedAt && data.generatedAt && ft.data.generatedAt < data.generatedAt ? ft.data.generatedAt : data.generatedAt} missing={!!ft && !ft.data.generatedAt} />
      {tableId && FORMULA_WARN[tableId] && <ScanWarningBanner {...FORMULA_WARN[tableId]} />}
      {mismatch && <Notice testId="qs-date-mismatch">ผลสูตร TradingView เป็นของวันที่ {thaiDate(data.tradeDate!)} แต่ราคาและสแกนอื่นเป็นของวันที่ {thaiDate(data.scanDate!)}</Notice>}
      {failed.length > 0 && <Notice testId="qs-failed">ดึงไม่สำเร็จในรอบนี้: {failed.map(p => p.label).join(', ')} (ไม่ได้แปลว่าไม่มีหุ้นติด)</Notice>}
      {v.need.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#338ced]/40 bg-[#338ced]/10 px-3 py-1 text-body text-white" data-testid="qs-need-banner">
          <span>กำลังกรอง: เฉพาะหุ้นที่ผ่านทั้ง <b>{v.need.map(k => labels[k]).join(' + ')}</b></span>
          <button type="button" onClick={() => update({ ...v, need: [] })} className={BTN} data-testid="qs-need-clear">ล้าง</button>
        </div>
      )}
      {v.state !== 'all' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#338ced]/40 bg-[#338ced]/10 px-3 py-1 text-body text-white" data-testid="qs-state-banner">
          <span>แสดงเฉพาะ <b>{d(STATE_LABEL[v.state])}</b></span>
          <button type="button" onClick={() => update({ ...v, state: 'all' })} className={BTN} data-testid="qs-state-clear">ดูทุกสถานะ</button>
        </div>
      )}
      {v.ticker && data.elsewhere.includes(v.ticker) && (
        <Notice testId="qs-elsewhere">{v.ticker} ไม่อยู่ในรายชื่อหน้านี้ <Link href={`${PAGE_PATH[scanner ? 'desk' : 'scanner']}?ticker=${encodeURIComponent(v.ticker)}`} className={`${LINK} inline-flex min-h-11 items-center`}>ดูที่ {PAGE_NAME[scanner ? 'desk' : 'scanner']} →</Link></Notice>
      )}
    </>
  );

  const sortProps: SortProps = { page, sort: v, options: sortOptions(rows, v.sel, v.sort), open: pop === 'sort', onToggle: () => togglePop('sort'), onSort };

  const detailBox = cur && (
    <StockDetail data={data} s={cur} sel={v.sel} live={live(cur)} actions={actions} folds={folds} onTag={onTag} onFold={(id: FoldId) => setFolds(f => ({ ...f, [id]: !f[id] }))} next={list.length > 1 ? list[(at + 1) % list.length].ticker : null} />
  );

  if (showDetail) {
    return (
      <DayProvider value={day}>
        <FullWidthPage className="space-y-2 pb-24 tabular-nums !pt-0">
          <div className="flex min-h-12 items-center justify-between">
            <button type="button" onClick={back} className={`${LINK} min-h-11 text-body`} data-testid="qs-back">‹ กลับไปรายชื่อ</button>
            <span className="text-label text-meta" data-testid="qs-position">ตัวที่ {at + 1} จาก {list.length}</span>
          </div>
          {alerts}
          {detailBox}
          <div className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-[1fr_1fr_1.2fr] gap-2 border-t border-white/10 bg-[#0d0f15] px-4 py-2">{actions}</div>
        </FullWidthPage>
      </DayProvider>
    );
  }

  return (
    <DayProvider value={day}>
    <FullWidthPage className="space-y-1.5 tabular-nums !pt-2.5 md:!pt-2.5">
      <nav className="grid grid-cols-[2fr_3fr] rounded-lg border border-white/[0.14] md:hidden" aria-label="สลับหน้า">
        {(['scanner', 'desk'] as const).map(p => <Link key={p} href={PAGE_PATH[p]} aria-current={p === page ? 'page' : undefined} className={`flex min-h-11 items-center justify-center rounded-lg text-body ${p === page ? 'bg-white/[0.13] font-semibold text-white' : 'text-meta'}`}>{PAGE_NAME[p]}</Link>)}
      </nav>
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <div className="max-md:hidden">
          <h1 className="text-stat font-bold leading-[26px] text-white">{PAGE_NAME[page]}</h1>
          <p className="text-label leading-[18px] text-meta" data-testid="qs-date">{dateText}</p>
        </div>
        {light}
        {!scanner && <span className="text-label text-meta md:hidden">{dateText}</span>}
        {how}
        <div className="md:ml-auto">{filter}</div>
        <div className="max-md:ml-auto">{views}</div>
      </header>
      <PickRow items={order.items} fixed={order.fixed} pool={pool} sel={v.sel} menuName={scanner ? 'อื่น ๆ' : 'สูตรอื่น'} open={pop === 'more'} onToggle={() => togglePop('more')} onPick={onPick} />
      {scanner && <p className="text-label text-meta md:hidden">{dateText}</p>}
      <About data={data} pool={pool} v={v} />
      {ft && <FormulaBar data={ft.data} mode={v.lk} onMode={m => setLk(m)} fresh={scanner && data.picks.find(x => x.key === ft.id)?.hasFresh === false ? '—' : pool.filter(r => r.fresh.includes(ft.id)).length}
        hidden={rows.filter(r => r.keys.includes(ft.id) && (r.adtv != null ? r.adtv < v.minAdtv : v.minAdtv > 0)).length} minAdtv={v.minAdtv} onShowHidden={() => update({ ...v, minAdtv: 0 })}
        fund={ft.id === 'sepa' ? { n: pool.filter(r => r.fp && r.keys.includes('sepa')).length, on: v.fund, toggle: () => update({ ...v, fund: !v.fund, lk: null, hist: null, ticker: null }) } : undefined} />}
      {ft?.data.note && <p className="text-label text-meta" data-testid="sepa-bear-note">{ft.data.note}</p>}
      {alerts}

      {ft && v.lk === 'others' && others ? (
        <OthersPanel onBack={() => setLk(null)} id={ft.id} data={ft.data} list={otherList} saved={saved} live={live} sort={v} onSort={onSort} why={Object.fromEntries(others.map(o => [o.stock.ticker, o.why]))}
          onHistory={t => setLk('history', t)}
          sortMenu={<div><div className="flex justify-end px-1 py-[11px]"><SortButton {...sortProps} /></div><SortPanel {...sortProps} options={sortOptions(rows, v.sel, v.sort, true)} /></div>} />
      ) : ft && (v.lk === 'dropped' || v.lk === 'history') ? <FormulaPanel id={ft.id} mode={v.lk} ticker={v.hist} onBack={() => setLk(null)} />
      : !list.length ? <div className={`${CARD} p-8 text-center text-body text-meta`} data-testid="qs-empty">{empty}</div>
      : v.view === 'table' && ft ? <FormulaTable id={ft.id} data={ft.data} list={list} saved={saved} live={live} sort={v} onSort={onSort} onOpen={open} onHistory={t => setLk('history', t)}
          sortMenu={<div data-pop-root="sort"><div className="flex justify-end py-1"><SortButton {...sortProps} /></div><SortPanel {...sortProps} options={sortOptions(rows, v.sel, v.sort, true)} /></div>} />
      : v.view === 'table' ? <TableView data={data} list={list} sel={v.sel} vcpRows={v.sel === 'vcp' ? data.tables?.sepa?.rows as Record<string, SepaRow> | undefined : undefined} sort={v} onSort={onSort} saved={saved} live={live} second={second} onOpen={open} />
      : v.view === 'wall' ? <Wall sortProps={sortProps} list={list} sel={v.sel} saved={saved} live={live} onOpen={open} second={second} />
      : (
        <div className="grid items-start gap-4 md:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
          <StockList sortProps={sortProps} data={data} list={list} cur={cur} v={v} saved={saved} live={live} second={second} secondFor={secondFor} phone={phone}
            watchOpen={watchOpen} onWatch={setWatchOpen} onPick={open} onStep={pick} />
          {!phone && detailBox}
        </div>
      )}
    </FullWidthPage>
    </DayProvider>
  );
}

function ViewIcon({ k }: { k: 'desk' | 'table' | 'wall' }) {
  return (
    <svg width="18" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {k === 'desk' ? <><rect x="1" y="1" width="5" height="14" rx="1" /><rect x="9" y="1" width="8" height="14" rx="1" /></>
        : k === 'table' ? <path d="M1 2h16M1 8h16M1 14h16" />
          : <><rect x="1" y="1" width="6.5" height="6" /><rect x="10.5" y="1" width="6.5" height="6" /><rect x="1" y="9.5" width="6.5" height="5.5" /><rect x="10.5" y="9.5" width="6.5" height="5.5" /></>}
    </svg>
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
    <label className="flex min-w-0 flex-1 items-center gap-2 text-body"><span className="min-w-28">Subsector</span>
      <select value={value ?? ''} onChange={e => onChange(e.target.value || null)} data-testid="qs-subsector" className="min-h-11 min-w-0 max-w-[320px] flex-1 rounded-lg border border-white/20 bg-[#13161e] px-3 text-body text-ink">
        <option value="">ทั้งหมด</option>
        {all.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
    </label>
  );
}

// ── รายชื่อ ─────────────────────────────────────────────
interface ListProps {
  data: ScanPageData; list: ScanStock[]; cur: ScanStock | undefined; v: ScanView; saved: ReadonlySet<string>; live: (r: ScanStock) => LivePrice;
  second: (r: ScanStock) => ReactNode; secondFor: (r: ScanStock) => Second; phone: boolean; watchOpen: boolean; onWatch: (open: boolean) => void;
  onPick: (t: string) => void; onStep: (t: string) => void; sortProps: SortProps;
}
const HEAD = 'flex w-full flex-wrap items-center gap-x-2 border-b border-white/[0.06] bg-[#181c26] px-3.5 py-1 text-left text-label';
const GROUP_COLOR = { today: 'text-[#2fd3b3]', near: 'text-[#f0c04f]', wait: 'text-[#f0a35e]', watch: 'text-ink' };

function StockList({ data, list, cur, v, saved, live, second, secondFor, phone, watchOpen, onWatch, onPick, onStep, sortProps }: ListProps) {
  const card = useRef<HTMLElement>(null), box = useRef<HTMLDivElement>(null);
  const d = useDated(), scanner = data.page === 'scanner', sel = v.sel;

  // ความสูงคงที่ = จากตำแหน่งบนของ grid ถึงขอบล่างของจอตอนยังไม่เลื่อน (ดู listHeight) · เลื่อนแล้วไม่คิดใหม่ รายชื่อแค่เกาะด้านบน (sticky) · มือถือ = เลื่อนทั้งหน้า
  // คิดใหม่เมื่อขนาดจอหรือเนื้อหาเปลี่ยน (แถบเตือน บรรทัดใต้ปุ่ม) · วัดจาก grid ตัวแม่ เพราะตัวกล่องเป็น sticky
  useEffect(() => {
    const sc = scroller(), el = card.current, grid = el?.parentElement;
    if (!sc || !el || !grid) return;
    if (phone) { el.style.height = ''; return; }
    const fit = () => { el.style.height = `${listHeight(sc.clientHeight, grid.getBoundingClientRect().top, sc.getBoundingClientRect().top, sc.scrollTop)}px`; };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(sc);
    if (sc.firstElementChild) watch.observe(sc.firstElementChild);
    return () => watch.disconnect();
  }, [phone]);

  // เลื่อนเฉพาะกล่องรายชื่อให้เห็นตัวที่เลือก (scrollIntoView จะเลื่อนทั้งหน้าด้วย)
  useEffect(() => {
    const el = box.current, row = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !row || phone) return;
    const top = row.offsetTop, bottom = top + row.offsetHeight;
    if (top < el.scrollTop) el.scrollTop = Math.max(0, top - 34);
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
  }, [cur?.ticker, phone]);

  const onKey = (ev: KeyboardEvent) => {
    if (!cur || phone || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return;
    ev.preventDefault();
    const to = list[Math.max(0, Math.min(list.length - 1, list.indexOf(cur) + (ev.key === 'ArrowDown' ? 1 : -1)))].ticker;
    onStep(to);
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`button[data-row="${to}"]`)?.focus({ preventScroll: true }));
  };
  const item = (r: ScanStock, wait = false) => (
    <Row key={r.ticker} r={r} wait={wait} on={!phone && r === cur} sel={sel} saved={saved.has(r.ticker)} live={live(r)} second={second(r)} onPick={onPick} />
  );

  const sortButton = <SortButton {...sortProps} className="ml-auto" />;
  /** หัวรายชื่อ + แผงเลือกเรียงใต้หัว */
  const head = (content: ReactNode, testId?: string) => (
    <div data-pop-root="sort">
      <div className={`${HEAD} min-h-[30px] text-meta`} data-testid={testId}>{content}{sortButton}</div>
      <SortPanel {...sortProps} />
    </div>
  );

  let body: ReactNode;
  if (!scanner || !isServerOrder(v)) {
    body = <>{head(<span>{list.length} ตัว</span>, 'qs-count')}{list.map(r => item(r))}</>;
  } else if (noOwnEntry(sel)) {
    // ข้อความยาว 2 บรรทัด: ปุ่มลอยขวาในบรรทัดแรก ไม่เพิ่มบรรทัด
    body = (
      <>
        <div data-pop-root="sort">
          <div className="border-b border-white/[0.06] bg-[#181c26] px-3.5 py-1 text-label text-meta" data-testid="qs-count">
            <span className="float-right ml-2 flex h-[18px] items-center"><SortButton {...sortProps} /></span>
            <b className="mr-2 text-ink">เฝ้าดู {list.length}</b>{noEntryHeader(sel, list.map(secondFor))}
          </div>
          <SortPanel {...sortProps} />
        </div>
        {list.map(r => item(r))}
      </>
    );
  } else {
    const groups = groupsOf(list, sel, v.state), only = !groups.some(g => g.key !== 'watch' && g.rows.length);
    // ปุ่มเรียงอยู่ในหัวกลุ่มแรก (ไม่เพิ่มบรรทัด) · กลุ่มแรกเป็น "เฝ้าดู" (หัวเป็นปุ่มอยู่แล้ว) → หัวแยก
    body = groups.map(({ key, rows }, gi) => {
      const name = key === 'wait' ? WAIT_LABEL : d(key === 'today' ? 'เข้าได้วันนี้' : STATE_LABEL[key]);
      const lead = gi === 0 && key !== 'watch';
      if (!rows.length) {
        const text = <><b className={GROUP_COLOR[key]}>{name} 0</b><span>· {key === 'today' ? (lead ? 'ยังไม่มีสัญญาณ' : 'ยังไม่มีตัวไหนให้สัญญาณซื้อ') : 'ไม่มี'}</span></>;
        return <div key={key} data-group={key} data-n="0">{lead ? head(text) : <p className={`${HEAD} min-h-[30px] text-meta`}>{text}</p>}</div>;
      }
      if (key !== 'watch') {
        const text = <><b className={GROUP_COLOR[key]}>{name} {rows.length}</b>{key === 'near' ? <span>· {d('ระยะจากราคาปิด')} {data.scanDate ? formatShortThaiDate(data.scanDate) : '—'}</span> : key === 'wait' ? <span>· {WAIT_NOTE}</span> : data.light?.nPass === 0 && <span>· ไม้ทดลอง</span>}</>;
        return (
          <div key={key} data-group={key} data-n={rows.length}>
            {lead ? head(text) : <p className={`${HEAD} min-h-[30px] text-meta`}>{text}</p>}
            {rows.map(r => item(r, key === 'wait'))}
          </div>
        );
      }
      const open = watchOpen || only || v.state === 'watch' || (!phone && rows.includes(cur!));
      const toggle = () => {
        // ปิดขณะตัวที่เลือกอยู่ในกลุ่ม → กลับไปเลือกตัวแรก
        if (open && !phone && cur && rows.includes(cur) && rows[0] !== list[0]) onStep(list[0].ticker);
        onWatch(!open);
      };
      return (
        <div key={key} data-group={key} data-n={rows.length}>
          {gi === 0 && head(<span>{list.length} ตัว</span>, 'qs-count')}
          <button type="button" aria-expanded={open} onClick={toggle} className={`${HEAD} min-h-11 text-body hover:bg-[#1f2431]`} data-testid="qs-watch-toggle">
            <b className={GROUP_COLOR[key]}>{name} {rows.length}</b><span className="text-label text-meta">ยังไม่ใช่จังหวะ</span><span aria-hidden="true" className="ml-auto text-label text-meta">{open ? '▲' : '▼'}</span>
          </button>
          {open && rows.map(r => item(r))}
        </div>
      );
    });
  }

  return (
    <section ref={card} aria-label="รายชื่อหุ้น" className={`${CARD} flex min-w-0 flex-col overflow-hidden md:sticky md:top-2 md:h-[calc(100dvh-260px)]`} data-testid="qs-list">
      <div ref={box} onKeyDown={onKey} className="relative min-h-0 flex-1 overflow-y-auto max-md:overflow-visible">{body}</div>
    </section>
  );
}

function Row({ r, on, wait, sel, saved, live, second, onPick }: { r: ScanStock; on: boolean; wait: boolean; sel: string; saved: boolean; live: LivePrice; second: ReactNode; onPick: (t: string) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onPick(r.ticker)} data-row={r.ticker}
      className={`grid min-h-[54px] w-full grid-cols-[minmax(0,1fr)_auto] content-center gap-x-2.5 border-b border-white/[0.05] px-3.5 py-1 text-left transition-colors ${on ? 'bg-[#8e90ff]/15 shadow-[inset_3px_0_#8e90ff]' : 'hover:bg-white/[0.04]'}`}>
      <span className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap" data-name>
        <strong className="text-body font-semibold text-white">{r.ticker}</strong>{wait && r.pending ? <span className="shrink-0 rounded bg-[#f0a35e]/15 px-1.5 text-label font-semibold text-[#f0a35e]" data-testid="qs-pending">{pendingLabel(r.pending)}</span> : <StageBadge stage={r.stage} />}{isNewFor(r, sel) && <New />}
        {saved && <span className="text-label text-[#a9abff]" title="อยู่ในหุ้นที่เก็บไว้" aria-label="เก็บไว้แล้ว">★</span>}
      </span>
      <span className={`text-right text-body ${priceCls(live)}`} title={live.title}>{fmt(live.price)}</span>
      <span className="min-w-0 truncate text-label text-meta" data-testid="qs-nearest">{second}</span>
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

function Wall({ list, sel, saved, live, onOpen, second, sortProps }: Pick<ListProps, 'list' | 'saved' | 'live' | 'second' | 'sortProps'> & { sel: string; onOpen: (t: string) => void }) {
  return (
    <div className="space-y-2.5" data-testid="qs-wall">
      <div data-pop-root="sort">
        <p className="flex flex-wrap items-center gap-x-3 py-1 text-label text-meta"><SortButton {...sortProps} />{list.length} ตัว · กราฟ 3 เดือนพร้อม EMA50 (สีเหลือง) · ตัวที่เขียนว่ากราฟย่อมีราคาราว 30 วัน · กดการ์ดเพื่อดูรายละเอียด · กรอบม่วง = อยู่ในหุ้นที่เก็บไว้</p>
        <SortPanel {...sortProps} />
      </div>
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
              <span className="flex w-full justify-between gap-2 text-label text-meta"><span className="min-w-0">{second(r)}</span><span className="whitespace-nowrap">{r.chart === 'short' && 'กราฟย่อ · '}RS {r.rs ?? '—'}</span></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
