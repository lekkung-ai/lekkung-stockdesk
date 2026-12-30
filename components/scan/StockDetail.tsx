'use client';

// รายละเอียดหุ้น 1 ตัว: หัว + กล่องเข้า/คัท (หรือสูตรที่ติด) + คำเตือน + กราฟ + แถบพับ 3 อัน + ลิงก์ข้ามหน้า
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { Cond } from '@/lib/formulaWhy';
import { pctFromFirstDay, shortThaiDate } from '@/lib/firstDay';
import { currentRound, pickSeen, type SeenInfo } from '@/lib/firstSeen';
import { lightKeyOf } from '@/lib/reportCardLight';
import { fmt, signed } from '@/lib/scanDesk';
import { planBoxOf, px } from '@/lib/scanList';
import { priceTime, selFirst, stageWarning } from '@/lib/scanNotes';
import { isTvFormula, PAGE_NAME, PAGE_PATH, type ScanPageData, type ScanStock } from '@/lib/scanPages';
import { isNewFor, stateOf } from '@/lib/scannerView';
import type { DtRow } from '@/lib/lekkungDaytradeColumns';
import { pendingLabel } from '@/lib/stageConfirm';
import { RS7_LIMIT_LABEL, RS7_LIMIT_NOTE } from '@/lib/rs7Study';
import { VCP_STUDY_WARN } from '@/lib/vcpStudy';
import { livePassed, passedText, PLAN_LABEL, PLAN_ORDER } from '@/lib/strategyPage';
import PlanRows from './PlanRows';
import { formatShortThaiDate } from '@/lib/utils';
import { useDated } from './day';
import { isTableId } from '@/lib/formulaTable';
import { FORMULA_SPECS } from './formulaTables';
import { PAGE_HREF, RC_HREF } from './links';
import { CARD, FormulaTag, New, priceCls, StageBadge, upDown, type LivePrice } from './parts';
import { RcText } from './Picks';
import { priceLevels, SEEN_COLOR } from './PriceChart';
import StockGraph from './StockGraph';

export type FoldId = 'why' | 'cross' | 'seen' | 'facts';
export type Folds = Record<FoldId, boolean>;

function Fold({ id, title, sub, open, onToggle, children }: { id: FoldId; title: string; sub: ReactNode; open: boolean; onToggle: (id: FoldId) => void; children: () => ReactNode }) {
  return (
    <div className="border-t border-white/[0.08]">
      <button type="button" aria-expanded={open} onClick={() => onToggle(id)} data-fold-btn={id} className="group flex min-h-11 w-full items-center gap-2.5 text-left">
        <b className="whitespace-nowrap text-body font-semibold text-white group-hover:text-[#c9caff]">{title}</b>
        <span className="min-w-0 truncate text-label text-meta">{sub}</span>
        <span aria-hidden="true" className="ml-auto text-label text-meta">{open ? '▲' : '▼'}</span>
      </button>
      {open && <div className="pb-3.5 pt-0.5" data-fold={id}>{children()}</div>}
    </div>
  );
}

const LINKB = 'inline-flex min-h-11 min-w-11 items-center text-[#6fb1f5] hover:underline';
/** ลิงก์ Report Card / หน้ากลยุทธ์ ชุดเดียวท้ายกล่อง */
function Links({ keys, labels }: { keys: string[]; labels: Record<string, string> }) {
  const uniq = (map: Record<string, string>) => [...new Map(keys.filter(k => map[k]).map(k => [map[k], k])).entries()];
  const rc = uniq(RC_HREF), pages = uniq(PAGE_HREF);
  const name = (_href: string, k: string) => labels[k];
  if (!rc.length && !pages.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 border-t border-white/[0.08] text-label text-meta" data-testid="qs-links">
      {rc.length > 0 && <span>Report Card</span>}
      {rc.map(([href, k]) => <Link key={href} href={href} className={LINKB}>{name(href, k)}</Link>)}
      {pages.length > 0 && <span>หน้ากลยุทธ์</span>}
      {pages.map(([href, k]) => <Link key={href} href={href} className={LINKB}>{name(href, k)}</Link>)}
    </div>
  );
}

/** แผนของกลยุทธ์ที่ผ่าน · ที่ไม่ผ่านรวมเป็นบรรทัดเดียว */
function Plan({ s, labels, date, live, onTag }: { onTag: (key: string) => void; s: ScanStock; labels: Record<string, string>; date: string | null; live: number | null }) {
  return (
    <div data-testid="qs-plan">
      <PlanRows onTag={onTag} chips={s.chips} date={date} close={s.price} live={live} cols="md:grid-cols-[88px_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.1fr)]" />
      <Links keys={s.keys} labels={labels} />
    </div>
  );
}

// ── ติดเพราะอะไร ──
const PENDING = 'ค่าจริงขึ้นหลังสแกนรอบถัดไป';
function condSummary(list: Cond[]): string {
  const have = list.filter(c => c[3] != null), miss = list.length - have.length;
  if (!have.length) return `${list.length} เงื่อนไข · ${PENDING}`;
  const pass = have.filter(c => c[3]).length;
  return miss ? `${list.length} เงื่อนไข · มีค่าจริง ${have.length} ข้อ ผ่าน ${pass} · อีก ${miss} ข้อ${PENDING}` : `ผ่าน ${pass} จาก ${list.length} ข้อ`;
}
function Conds({ list }: { list: Cond[] }) {
  const d = useDated();
  return (
    <div className="divide-y divide-white/[0.07] border-t border-white/[0.07] text-body">
      {list.map(([name, rule, value, ok]) => (
        <div key={name} className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_20px] items-baseline gap-x-3 py-1.5 @xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1.2fr)_20px]" data-cond={ok == null ? 'none' : ok ? 'pass' : 'fail'}>
          <span className="text-white/85">{d(name)}<span className="block text-label text-meta @xl:hidden">{d(rule)}</span></span>
          <span className="hidden text-meta @xl:block">{d(rule)}</span>
          <span className={value == null ? 'text-label text-meta' : 'font-semibold text-ink'}>{value ?? 'รอสแกนรอบถัดไป'}</span>
          <span className={ok ? 'font-semibold text-emerald-400' : 'text-meta'} aria-label={ok == null ? 'ยังไม่มีค่า' : ok ? 'ผ่าน' : 'ไม่ผ่าน'}>{ok == null ? '—' : ok ? '✓' : '✗'}</span>
        </div>
      ))}
    </div>
  );
}

/** สูตรหลัก (ที่เลือกอยู่) กางไว้ · สูตรอื่นที่ติดพับไว้ */
function Why({ s, data, sel }: { s: ScanStock; data: ScanPageData; sel: string }) {
  const main = pickSeen(s.seen, s.keys, sel)?.key ?? s.keys[0], light = lightKeyOf(data.light?.nPass), d = useDated();
  const off = data.picks.filter(p => !s.keys.includes(p.key)), tv = s.keys.filter(isTvFormula);
  return (
    <div className="@container" data-testid="qs-why" data-main={main}>
      {selFirst(s.keys, k => k, main).map(k => {
        const info = data.picks.find(p => p.key === k);
        return (
          <details key={`${s.ticker}-${k}`} open={k === main} className="group border-t border-white/[0.07] first:border-t-0" data-why={k}>
            <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2.5 py-1 text-label text-meta [&::-webkit-details-marker]:hidden">
              <FormulaTag label={data.labels[k]} />{condSummary(s.why[k])}<span aria-hidden="true" className="ml-auto group-open:hidden">▼</span><span aria-hidden="true" className="ml-auto hidden group-open:inline">▲</span>
            </summary>
            <p className="pb-1 text-label text-meta">{info && (info.rc || info.rcExtra) ? <RcText p={info} light={light} /> : d(info?.about ?? '')}</p>
            <Conds list={s.why[k]} />
          </details>
        );
      })}
      {off.length > 0 && <p className="border-t border-white/[0.06] py-2 text-body text-meta" data-testid="qs-why-off">ไม่ติด: {off.map(p => p.label).join(', ')}</p>}
      {tv.length > 0 && <p className="pb-2 text-label text-meta" data-testid="qs-tv-note">ค่าของ {tv.map(k => data.labels[k]).join(', ')} มาจาก TradingView (P/E อาจต่างจากช่องตัวเลขเล็กน้อย)</p>}
      <Links keys={s.keys} labels={data.labels} />
    </div>
  );
}

/** ของอีกหน้า แสดงในหน้านี้เลย: แผนตามกลยุทธ์ (หน้าสูตร) · เงื่อนไขของสูตร (หน้ากลยุทธ์) */
function Cross({ s, data, date, live }: { s: ScanStock; data: ScanPageData; date: string | null; live: number | null }) {
  const to = data.page === 'scanner' ? 'desk' : 'scanner';
  return (
    <div className="@container" data-testid="qs-cross-body">
      {s.crossChips && <PlanRows chips={s.crossChips} date={date} close={s.price} live={live} cols="md:grid-cols-[88px_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.1fr)]" />}
      {s.crossWhy && Object.entries(s.crossWhy).map(([k, list]) => (
        <details key={`${s.ticker}-${k}`} className="group border-t border-white/[0.07] first:border-t-0" data-why={k}>
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2.5 py-1 text-label text-meta [&::-webkit-details-marker]:hidden">
            <FormulaTag label={data.labels[k]} />{condSummary(list)}<span aria-hidden="true" className="ml-auto group-open:hidden">▼</span><span aria-hidden="true" className="ml-auto hidden group-open:inline">▲</span>
          </summary>
          <Conds list={list} />
        </details>
      ))}
      <Link href={`${PAGE_PATH[to]}?ticker=${encodeURIComponent(s.ticker)}`} className="inline-flex min-h-11 items-center text-label text-[#6fb1f5] hover:underline" data-testid="qs-cross-link">เปิด {s.ticker} ในหน้า {PAGE_NAME[to]} →</Link>
    </div>
  );
}

/** วันที่เจอของ 1 กลยุทธ์ / สูตร */
function SeenItem({ label, info, price, main }: { label: string; info: SeenInfo | undefined; price: number | null; main: boolean }) {
  if (!info) return <li className="border-t border-white/[0.06] py-1.5 text-body first:border-t-0"><b className="text-ink">{label}</b> <span className="text-meta">ยังไม่มีข้อมูลวันที่เจอครั้งแรก</span></li>;
  const first = info.rounds[0], now = currentRound(info), many = info.rounds.length > 1;
  const pct = now.price != null ? pctFromFirstDay(price, { date: now.date, price: now.price }) : null;
  const at = (v: number | null) => v != null && <> ที่ <b className="text-ink">{fmt(v)}</b></>; // ไฟล์เก็บราคาย้อนหลังจำกัด → รอบเก่าไม่มีราคา
  return (
    <li className="border-t border-white/[0.06] py-1.5 text-body first:border-t-0" data-testid="qs-seen" data-rounds={info.rounds.length}>
      <b className="text-ink">{label}</b>{main && <span className="text-label text-meta"> (ลูกศรในกราฟ)</span>}
      <div className="text-meta">
        {info.since ? <span className="text-white/75">ติดตั้งแต่เริ่มเก็บข้อมูล {shortThaiDate(first.date)}</span> : <span style={{ color: SEEN_COLOR.first }}>เจอครั้งแรก {shortThaiDate(first.date)}</span>}{at(first.price)}
        {many && <> · <span style={{ color: SEEN_COLOR.again }}>รอบนี้เริ่ม {shortThaiDate(now.date)}</span>{at(now.price)}</>}
        {' '}· ตอนนี้ <b className={upDown(pct)}>{signed(pct, 1)}</b> · เจอมาแล้ว {info.atLeast && 'อย่างน้อย '}{now.days} วัน{many && 'ในรอบนี้'}
      </div>
    </li>
  );
}

/** ตัวเลขของสูตรที่มีตารางของตัวเอง (ว่าง = สูตรอื่น / หุ้นนี้ไม่อยู่ในไฟล์) */
function factsOf(data: ScanPageData, sel: string, ticker: string): [string, ReactNode | null][] {
  const row = isTableId(sel) ? data.tables?.[sel]?.rows[ticker] : undefined;
  return row && isTableId(sel) ? FORMULA_SPECS[sel].facts(row as never) : [];
}

const mb = (v: number) => `${fmt(v, 1)} ลบ.`;
function Facts({ s, day, warned, high, adj, extra }: { s: ScanStock; day: string | null; warned: boolean; high: number | null; adj: boolean; extra: [string, ReactNode | null][] }) {
  const base: [string, ReactNode | null][] = [
    ['บริษัท', s.name || null],
    ['Subsector', s.subsector],
    ['RS Rating', s.rs],
    ['อยู่ใน Stage นี้', s.stageDays != null ? `${s.stageDays} วัน` : null],
    ['Stage ถัดไป', s.pending && !warned ? pendingLabel(s.pending) : null],
    ['ซื้อขายเฉลี่ยต่อวัน', s.adtv != null ? mb(s.adtv) : null],
    [`มูลค่าซื้อขาย${day ? ` ${day}` : ''}`, s.valueMb != null ? `${mb(s.valueMb)}${s.adtv ? ` (${fmt(s.valueMb / s.adtv, 1)} เท่าของเฉลี่ย)` : ''}` : null],
    ['P/E', s.pe != null ? fmt(s.pe, 1) : null],
    [`ห่างจากสูงสุด 52 สัปดาห์${adj ? ' (ปรับปันผล)' : ''}`, s.price != null && high ? signed((s.price / high - 1) * 100, 1) : null],
    ['เทียบ SET ใน 3 เดือน', s.vsSet != null ? signed(s.vsSet, 1) : null],
  ];
  // ค่าจากไฟล์ของสูตรที่เลือก: ชื่อซ้ำกับของเดิม = แทนของเดิม (ไม่แสดงซ้ำ)
  const over = new Map(extra.filter(([, v]) => v != null));
  const all: [string, ReactNode | null][] = [...base.map(([k, v]): [string, ReactNode | null] => [k, over.get(k) ?? v]), ...[...over].filter(([k]) => !base.some(([b]) => b === k))];
  return (
    <dl className="grid gap-x-9 md:grid-cols-2" data-testid="qs-facts">
      {all.filter(([, v]) => v != null).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1 text-body"><dt className="text-meta">{k}</dt><dd className="text-right font-medium text-ink">{v}</dd></div>)}
    </dl>
  );
}

function PlanBox({ s, sel, passed, date }: { s: ScanStock; sel: string; passed: string | null; date: string }) {
  const d = useDated(), b = planBoxOf(s.chips, sel, passed);
  if (b.kind === 'status') {
    return (
      <p className="mt-2 flex min-h-12 flex-wrap items-center gap-x-2 rounded-[10px] border border-white/[0.16] bg-white/[0.03] px-3.5 py-1.5 text-body" data-testid="qs-planbox">
        <span data-testid="qs-near">{b.key && <span className="mr-1.5 text-label text-white/70">{PLAN_LABEL[b.key]}</span>}{d(b.text)}{b.next && <span className="text-meta"> · {d(b.next)}</span>}</span>
      </p>
    );
  }
  const item = (name: string, v: string, cls = 'text-white') => <span><span className="mr-1.5 text-label text-white/70">{name}</span><b className={`text-section font-semibold ${cls}`}>{v}</b></span>;
  return (
    <p className={`mt-2 flex min-h-12 flex-wrap items-center gap-x-5 gap-y-0.5 rounded-[10px] border px-3.5 py-1.5 ${b.green ? 'border-[#00a888]/60 bg-[#00a888]/10' : 'border-[#e9b93a]/45 bg-[#e9b93a]/[0.08]'}`} data-testid="qs-planbox">
      <b className="text-body font-semibold text-white">{PLAN_LABEL[b.key]}</b>
      <span className="contents" data-testid="qs-planline">
        {item('เข้า', px(b.entry))}
        {b.stop != null ? <>{item('คัท', px(b.stop), 'text-[#f09595]')}{item('เสี่ยง', `${b.risk!.toFixed(1)}%`)}</> : b.limit != null ? <span className="text-[#c4b5fd]" data-testid="qs-limit"><span className="mr-1.5 text-label">{RS7_LIMIT_LABEL}</span><b className="text-section font-semibold">{px(b.limit)}</b></span> : <span className="text-meta">ยังไม่มีจุดคัท</span>}
      </span>
      {b.test && <span className="text-label font-semibold text-[#5eead4]">ไม้ทดลอง</span>}
      {b.distance && <span className="text-label text-meta" data-testid="qs-away">{b.distance} จากราคาปิด {date}</span>}
      {b.key === 'vcp' && <span className="text-label text-amber-300" data-testid="qs-vcp-warn">{VCP_STUDY_WARN}</span>}
      {b.limit != null && <span className="text-label text-meta" data-testid="qs-limit-note">{RS7_LIMIT_NOTE}</span>}
    </p>
  );
}

interface Props { data: ScanPageData; s: ScanStock; sel: string; live: LivePrice; actions: ReactNode; folds: Folds; onFold: (id: FoldId) => void; /** กดป้ายสูตร / กลยุทธ์ = เลือกอันนั้นโดยคงหุ้นตัวนี้ไว้ */ onTag: (key: string) => void; /** ตัวถัดไปในรายชื่อ (โหลดกราฟล่วงหน้า) */ next: string | null }

export default function StockDetail({ data, s, sel, live, actions, folds, onFold, onTag, next }: Props) {
  const scanner = data.page === 'scanner';
  const passed = scanner ? livePassed(s.chips, sel, s.price, live.real?.price ?? null) : null;
  const warn = stageWarning(scanner ? stateOf(s, sel) : 'today', s.stage, s.pending);
  const seen = pickSeen(s.seen, s.keys, sel), label = seen ? data.labels[seen.key] : '';
  // สูงสุด 52 สัปดาห์: ใช้ High ของแท่งกราฟเมื่อครบปี · ไม่ครบ / โหลดไม่ได้ = ค่าจากไฟล์ (เส้นและ % ใช้ค่าเดียวกัน)
  const [top, setTop] = useState<{ ticker: string; high: number | null } | null>(null);
  const onYearHigh = useCallback((ticker: string, high: number | null) => setTop({ ticker, high }), []);
  const year = top?.ticker === s.ticker ? top.high : null;
  const high52 = year ?? s.high52, adj = year == null && !!s.high52Adj;
  const levels = useMemo(() => priceLevels({ ...s, high52, high52Adj: adj }, k => data.labels[k]), [s, data.labels, high52, adj]);
  const date = data.scanDate ? formatShortThaiDate(data.scanDate) : '—';
  const cur = seen?.info ? currentRound(seen.info) : null;
  const curPct = cur?.price != null ? pctFromFirstDay(live.price, { date: cur.date, price: cur.price }) : null;
  const dt = (data.tables?.lekkung_daytrade?.rows[s.ticker] as DtRow | undefined)?.plan;
  const crossNames = s.cross.map(k => data.labels[k]).join(', ');
  return (
    <section aria-label="รายละเอียดหุ้น" className={`${CARD} min-w-0 px-3.5 pt-3 md:px-4`} data-testid="qs-detail" data-ticker={s.ticker}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 max-md:flex-nowrap max-md:justify-between">
        <h2 className="flex items-center gap-2 text-stat-lg font-bold leading-7 text-white">
          <Link href={`/stock/${encodeURIComponent(s.ticker)}`} title="เปิดหน้าหุ้น" className="-my-2 inline-flex min-h-11 min-w-11 items-center hover:underline">{s.ticker}</Link>
          <StageBadge stage={s.stage} />{isNewFor(s, sel) && <New />}
        </h2>
        <div className="max-md:text-right">
          <span className={`text-stat-lg ${priceCls(live)}`} title={live.title} data-testid="qs-price">{fmt(live.price)}</span> <span className={`text-body ${upDown(live.chg)}`}>{signed(live.chg)}</span>
        </div>
        <div className="ml-auto flex gap-2 max-xl:gap-1.5 max-md:hidden">{actions}</div>
      </div>
      {scanner ? <PlanBox s={s} sel={sel} passed={passed} date={date} /> : (
        <div className="mt-2 flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 rounded-[10px] border border-white/[0.16] bg-white/[0.03] px-3.5 py-1.5" data-testid="qs-planbox">
          <span className="text-label text-white/70">ติด {s.keys.length} สูตร</span>
          <span className="flex flex-wrap gap-x-1.5 gap-y-3" data-testid="qs-tags">{selFirst(s.keys, k => k, sel).map(k => <button key={k} type="button" aria-pressed={k === sel} onClick={() => onTag(k)} data-tag={k} title={`เลือกสูตร ${data.labels[k]}`} className="group -my-1.5 inline-flex min-h-11 min-w-11 items-center justify-center"><span className={`whitespace-nowrap rounded-md border px-2 py-0.5 text-label text-[#dcdcff] group-hover:bg-[#8e90ff]/30 ${k === sel ? 'border-[#8e90ff] bg-[#8e90ff]/20 font-semibold' : 'border-dashed border-[#8e90ff]/60'}`}>{data.labels[k]}</span></button>)}</span>
        </div>
      )}
      {dt && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-body text-white/85" data-testid="qs-dt-plan">
          <span className="text-label text-white/70">Daytrade</span>
          <span><span className="text-label text-meta">ต้องผ่าน{dt.entryKind && ` ${dt.entryKind}`}</span> <b>{px(dt.entry)}</b></span>
          {dt.stop != null && <span><span className="text-label text-meta">ออกเมื่อหลุด{dt.stopKind && ` ${dt.stopKind}`}</span> <b className="text-[#f09595]">{px(dt.stop)}</b></span>}
          {dt.vol1030 != null && <span><span className="text-label text-meta">วอลุ่มถึง 10:30 ควรได้</span> <b>≥ {fmt(dt.vol1030, 2)} ล้านหุ้น</b></span>}
        </p>
      )}
      {(warn || passed) && (
        <div className="mt-1.5 flex flex-wrap gap-x-4 text-label leading-5 text-amber-300">
          {warn && <span data-testid="qs-stagewarn">⚠ {warn}</span>}
          {passed && <span data-testid="qs-passed">{passedText(passed)} · ราคา ณ {priceTime(live.real!.at)}</span>}
        </div>
      )}
      <StockGraph key={s.ticker} stock={s} dates={data.dates} label={label} seen={seen?.info ?? null} levels={levels} next={next} onYearHigh={onYearHigh} />
      <div className="mt-2">
        {scanner
          ? <Fold id="why" title="แผนตามกลยุทธ์" sub={`ผ่าน ${s.keys.length} จาก ${PLAN_ORDER.length}`} open={folds.why} onToggle={onFold}>{() => <Plan onTag={onTag} s={s} labels={data.labels} date={data.scanDate ? date : null} live={live.real?.price ?? null} />}</Fold>
          : <Fold id="why" title="ติดเพราะอะไร" sub={`เงื่อนไขของ ${s.keys.length} สูตร`} open={folds.why} onToggle={onFold}>{() => <Why s={s} data={data} sel={sel} />}</Fold>}
        {s.cross.length > 0 && s.crossListed && (
          <Fold id="cross" title={scanner ? 'ติดสูตรคัดหุ้น' : 'แผนตามกลยุทธ์'} sub={crossNames} open={folds.cross} onToggle={onFold}>{() => <Cross s={s} data={data} date={data.scanDate ? date : null} live={live.real?.price ?? null} />}</Fold>
        )}
        <Fold id="seen" title="ประวัติที่เจอ" open={folds.seen} onToggle={onFold}
          sub={seen?.info && cur ? <>{label} {seen.info.rounds.length > 1 ? 'รอบนี้เริ่ม' : seen.info.since ? 'ติดตั้งแต่เริ่มเก็บ' : 'เจอครั้งแรก'} {shortThaiDate(cur.date)}{curPct != null && ` · ${signed(curPct, 1)}`}</> : ''}>
          {() => (
            <>
              <ul>{selFirst(s.keys, k => k, seen?.key ?? '').map(k => <SeenItem key={k} label={data.labels[k]} info={s.seen[k]} price={live.price} main={k === seen?.key} />)}</ul>
              {s.efinDays != null && <p className="border-t border-white/[0.06] pt-1.5 text-body text-meta" data-testid="qs-efin-days">ติดสูตร eFin ใน 6 เดือน: {s.efinDays ? `${s.efinDays} วัน` : 'ไม่เคย'}</p>}
            </>
          )}
        </Fold>
        <Fold id="facts" title="ตัวเลขอื่น" sub={s.rs != null ? `RS ${s.rs}` : ''} open={folds.facts} onToggle={onFold}>{() => <Facts s={s} day={data.tradeDate ? formatShortThaiDate(data.tradeDate) : null} warned={!!warn} high={high52} adj={adj} extra={factsOf(data, sel, s.ticker)} />}</Fold>
        {s.cross.length > 0 && !s.crossListed && (
          <div className="flex min-h-11 items-center border-t border-white/[0.08] text-body" data-testid="qs-cross">
            <span className="py-1 text-label text-meta">ผ่านกลยุทธ์ {crossNames} แต่ไม่ขึ้นหน้า {PAGE_NAME.scanner} เพราะราคาต่ำกว่า 2 บาทหรือเป็นกองทุน</span>
          </div>
        )}
      </div>
    </section>
  );
}
