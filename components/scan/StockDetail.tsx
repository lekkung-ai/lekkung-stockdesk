'use client';

// รายละเอียดหุ้น 1 ตัว: หัว + กราฟ + แผนตามกลยุทธ์ (/scanner) หรือ ติดเพราะอะไร (/scan-desk) + ตัวเลข · จอใหญ่ = ช่องขวา มือถือ = ทั้งหน้า
import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import type { Cond } from '@/lib/formulaWhy';
import { pickSeen } from '@/lib/firstSeen';
import { fmt, signed } from '@/lib/scanDesk';
import { isTvFormula, PAGE_NAME, PAGE_PATH, type ScanPageData, type ScanStock } from '@/lib/scanPages';
import { livePassed, PLAN_LABEL, PLAN_ORDER, planLine, type PlanChip } from '@/lib/strategyPage';
import { lightKeyOf } from '@/lib/reportCardLight';
import { priceTime, stageWarning } from '@/lib/scanNotes';
import { isNewFor, stateOf } from '@/lib/scannerView';
import { useDated } from './day';
import { pendingLabel } from '@/lib/stageConfirm';
import { formatShortThaiDate } from '@/lib/utils';
import { PAGE_HREF, RC_HREF } from './links';
import { CARD, FormulaTag, LINK, nearOf, New, PlanTag, priceCls, StageBadge, Tags, upDown, type LivePrice } from './parts';
import { RcBlock } from './Picks';
import { priceLevels } from './PriceChart';
import StockGraph, { SeenLine } from './StockGraph';

const BOX = `${CARD} min-w-0 px-4 py-3.5 md:px-5 md:py-4`;
const px = (v: number) => (v >= 100 && Number.isInteger(v) ? v.toFixed(0) : v.toFixed(2));

function PageLinks({ k }: { k: string }) {
  return (
    <span className="flex flex-wrap gap-x-2.5 text-label">
      {RC_HREF[k] && <Link href={RC_HREF[k]} className={LINK}>Report Card</Link>}
      {PAGE_HREF[k] && <Link href={PAGE_HREF[k]} className={LINK}>หน้ากลยุทธ์</Link>}
    </span>
  );
}

const PLAN_COLS = '@2xl:grid-cols-[104px_minmax(0,1.5fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1.1fr)]';
const Cell = ({ label, children }: { label: string; children: ReactNode }) => <div className="min-w-0"><span className="mr-1.5 text-label text-meta @2xl:hidden">{label}</span>{children}</div>;

function PlanRow({ c }: { c: PlanChip }) {
  const d = c.toEntryPct, t = useDated();
  return (
    <div className={`grid gap-x-4 gap-y-1 py-2.5 text-body text-white/85 ${PLAN_COLS}`} data-plan-row={c.key}>
      <div><PlanTag c={c} /></div>
      <Cell label="สถานะ">{t(c.status)}{c.note && <span className="block text-label text-meta">{t(c.note)}</span>}</Cell>
      <Cell label="จุดเข้า">{c.entry != null ? <><b className="font-semibold text-white">{px(c.entry)}</b>{d != null && <span className="block text-label text-meta">pivot · {d > 0 ? 'ยังต่ำกว่า' : 'สูงกว่า'} {fmt(Math.abs(d))}%</span>}</> : '—'}</Cell>
      <Cell label="คัท">{c.stop != null ? <b className="font-semibold text-[#f09595]">{px(c.stop)}</b> : !c.cutNote && '—'}{c.cutNote && <span className="block text-label text-meta">{c.cutNote}</span>}</Cell>
      <Cell label="ทำอะไรต่อ">{t(c.next)}<PageLinks k={c.key} /></Cell>
    </div>
  );
}

/** แผนครบ 5 กลยุทธ์เสมอ · ที่ไม่ผ่านเป็นแถวจาง */
export function Plan({ s }: { s: ScanStock }) {
  return (
    <div className={BOX} data-testid="qs-plan">
      <h3 className="mb-1.5 text-section font-semibold text-white">แผนตามกลยุทธ์</h3>
      <div className="@container">
        <div className={`hidden gap-x-4 pb-1.5 text-label font-semibold text-meta @2xl:grid ${PLAN_COLS}`}><span>กลยุทธ์</span><span>สถานะ</span><span>จุดเข้า</span><span>คัท</span><span>ทำอะไรต่อ</span></div>
        <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
          {PLAN_ORDER.map(k => {
            const c = s.chips.find(x => x.key === k);
            return c ? <PlanRow key={k} c={c} /> : (
              <div key={k} className={`grid grid-cols-[104px_minmax(0,1fr)] gap-x-4 py-1.5 text-body text-white/50 ${PLAN_COLS}`} data-plan-off={k}><span>{PLAN_LABEL[k]}</span><span>ไม่ผ่าน</span></div>
            );
          })}
        </div>
      </div>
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
        <div key={name} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_20px] items-baseline gap-x-3 py-1.5 @xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1.2fr)_20px]" data-cond={ok == null ? 'none' : ok ? 'pass' : 'fail'}>
          <span className="text-white/85">{d(name)}<span className="block text-label text-meta @xl:hidden">{d(rule)}</span></span>
          <span className="hidden text-meta @xl:block">{d(rule)}</span>
          <span className={value == null ? 'text-label text-meta' : 'font-semibold text-ink'}>{value ?? 'รอสแกนรอบถัดไป'}</span>
          <span className={ok ? 'font-semibold text-emerald-400' : 'text-meta'} aria-label={ok == null ? 'ยังไม่มีค่า' : ok ? 'ผ่าน' : 'ไม่ผ่าน'}>{ok == null ? '—' : ok ? '✓' : '✗'}</span>
        </div>
      ))}
    </div>
  );
}

/** สูตรที่เลือกอยู่กางไว้ · สูตรอื่นที่ติดพับไว้ */
export function Why({ s, data, sel }: { s: ScanStock; data: ScanPageData; sel: string }) {
  const main = pickSeen(s.seen, s.keys, sel)?.key ?? s.keys[0], rest = s.keys.filter(k => k !== main), info = (k: string) => data.picks.find(p => p.key === k);
  const d = useDated(), light = lightKeyOf(data.light?.nPass), mainInfo = info(main);
  return (
    <div className={`${BOX} @container`} data-testid="qs-why" data-main={main}>
      <h3 className="text-section font-semibold text-white">ติดเพราะอะไร: {data.labels[main]}</h3>
      <p className="flex flex-wrap gap-x-2.5 text-label text-meta"><span>{d(mainInfo?.about ?? '')} · {condSummary(s.why[main])}</span><PageLinks k={main} /></p>
      {mainInfo?.rc && <RcBlock p={mainInfo} light={light} className="text-label" />}
      <div className="h-2" />
      <Conds list={s.why[main]} />
      {rest.map(k => (
        <details key={k} className="group border-t border-white/[0.07]" data-why={k}>
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2.5 py-1 text-label text-meta [&::-webkit-details-marker]:hidden">
            <FormulaTag label={data.labels[k]} />{condSummary(s.why[k])}<span className="text-[#6fb1f5] group-open:hidden">ดูเงื่อนไข</span><span className="hidden text-[#6fb1f5] group-open:inline">ซ่อน</span>
          </summary>
          <div className="mb-1 text-label text-meta">{info(k)?.rc && <RcBlock p={info(k)!} light={light} />}<PageLinks k={k} /></div>
          <Conds list={s.why[k]} />
        </details>
      ))}
      {s.keys.some(isTvFormula) && <p className="mt-2 text-label text-meta" data-testid="qs-tv-note">ค่าของ {s.keys.filter(isTvFormula).map(k => data.labels[k]).join(', ')} มาจาก TradingView (P/E อาจต่างจากช่องตัวเลขเล็กน้อย)</p>}
    </div>
  );
}

/** ของอีกหน้า: สูตรที่ติด / กลยุทธ์ที่ผ่าน + ลิงก์ไปดูหุ้นตัวเดียวกัน */
function Cross({ s, data }: { s: ScanStock; data: ScanPageData }) {
  const scanner = data.page === 'scanner', to = scanner ? 'desk' : 'scanner';
  return (
    <div className={`${CARD} flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-body text-meta md:px-5`} data-testid="qs-cross">
      <span>{scanner ? 'ติดสูตรคัดหุ้น' : 'ผ่านกลยุทธ์'}: <b className="font-semibold text-ink">{s.cross.map(k => data.labels[k]).join(', ') || (scanner ? 'ไม่ติดสูตรไหน' : 'ไม่ผ่านกลยุทธ์ไหน')}</b></span>
      {s.crossListed ? <Link href={`${PAGE_PATH[to]}?ticker=${encodeURIComponent(s.ticker)}`} className={`${LINK} inline-flex min-h-11 items-center`}>{scanner ? `ดูที่${PAGE_NAME.desk} →` : 'ดูแผน →'}</Link>
        : s.cross.length > 0 && <span className="text-label">ไม่ขึ้นหน้า {PAGE_NAME.scanner} เพราะราคาต่ำกว่า 2 บาทหรือเป็นกองทุน</span>}
    </div>
  );
}

const mb = (v: number | null) => (v == null ? '—' : `${fmt(v, 1)} ลบ.`);
function Facts({ s, day }: { s: ScanStock; day: string | null }) {
  const facts: [string, ReactNode][] = [
    ['RS Rating', s.rs ?? '—'],
    ['Stage', s.stage ? <>{s.stage}{s.stageDays != null && ` ${s.stageDays} วัน`}{s.pending && <span className="block text-label font-normal text-meta">{pendingLabel(s.pending)}</span>}</> : '—'],
    ['ADTV', mb(s.adtv)],
    ['P/E', fmt(s.pe, 1)],
    ['ห่างจากสูงสุด 52 สัปดาห์', s.price != null && s.high52 ? signed((s.price / s.high52 - 1) * 100, 1) : '—'],
    [`มูลค่าซื้อขาย${day ? ` (${day})` : ''}`, s.valueMb != null && s.adtv ? `${mb(s.valueMb)} (${fmt(s.valueMb / s.adtv, 1)} เท่าของเฉลี่ย)` : mb(s.valueMb)],
    ['เทียบ SET ใน 3 เดือน', signed(s.vsSet, 1)],
    ['ติดสูตร eFin ใน 6 เดือน', s.efinDays == null ? '—' : s.efinDays ? `${s.efinDays} วัน` : 'ไม่เคย'],
    ['Subsector', s.subsector ?? '—'],
  ];
  return (
    <div className={`${BOX} @container`} data-testid="qs-facts">
      <h3 className="mb-1.5 text-section font-semibold text-white">ตัวเลขที่ใช้ตัดสินใจ</h3>
      <dl className="grid gap-x-9 @2xl:grid-cols-2">
        {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1.5 text-body"><dt className="text-meta">{k}</dt><dd className="text-right font-medium text-ink">{v}</dd></div>)}
      </dl>
    </div>
  );
}

export default function StockDetail({ data, s, sel, live, actions, position, next }: { data: ScanPageData; s: ScanStock; sel: string; live: LivePrice; actions: ReactNode; position: string; /** ตัวถัดไปในรายชื่อ (โหลดกราฟล่วงหน้า) */ next: string | null }) {
  const scanner = data.page === 'scanner', near = nearOf(s, sel), d = useDated();
  const plan = scanner ? planLine(s.chips, sel) : null;
  const passed = scanner ? livePassed(s.chips, sel, s.price, live.real?.price ?? null) : null;
  const warn = scanner ? stageWarning(stateOf(s, sel), s.stage, s.pending) : null;
  const seen = pickSeen(s.seen, s.keys, sel), label = seen ? data.labels[seen.key] : '';
  const levels = useMemo(() => priceLevels(s, k => data.labels[k]), [s, data.labels]);
  return (
    <section aria-label="รายละเอียดหุ้น" className="flex min-w-0 flex-col gap-3" data-testid="qs-detail" data-ticker={s.ticker}>
      <div className={BOX}>
        <p className="text-label text-meta md:hidden">{position}</p>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
          <div className="min-w-0 max-md:flex-1">
            <h2 className="flex flex-wrap items-center gap-x-2 text-stat-lg font-bold leading-8 text-white">
              <Link href={`/stock/${encodeURIComponent(s.ticker)}`} title="เปิดหน้าหุ้น" className="hover:underline">{s.ticker}</Link>
              <StageBadge stage={s.stage} />{isNewFor(s, sel) && <New />}
            </h2>
            <div className="text-label text-meta">{s.name || s.subsector}</div>
          </div>
          <div className="max-md:text-right">
            <div className={`text-stat-lg leading-8 ${priceCls(live)}`} title={live.title} data-testid="qs-price">{fmt(live.price)}</div>
            <div className={`text-label ${upDown(live.chg)}`}>{signed(live.chg)}</div>
          </div>
          {scanner && <div className="max-md:w-full"><div className="text-body text-ink" data-testid="qs-near">{d(near.text)}</div><div className="text-label text-meta">{near.distance ? 'ระยะถึงจุดเข้า' : 'สถานะตอนนี้'}</div></div>}
          <div className="ml-auto flex flex-wrap gap-2 max-md:grid max-md:w-full max-md:grid-cols-3">{actions}</div>
        </div>
        {(plan || warn || passed) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-body">
            {plan && <span className="font-semibold text-white" data-testid="qs-planline">{plan}</span>}
            {warn && <span className="text-label text-amber-300" data-testid="qs-stagewarn">{warn}</span>}
            {passed && <span className="rounded border border-amber-400/50 bg-amber-400/10 px-2 py-0.5 text-label text-amber-300" data-testid="qs-passed">ราคาสดผ่านจุดเข้า {passed} แล้ว · รอสแกนเย็นยืนยัน · ราคา ณ {priceTime(live.real!.at)}</span>}
          </div>
        )}
        <div className="mb-1.5 mt-2.5 flex flex-wrap gap-1.5" data-testid="qs-tags"><Tags s={s} labels={data.labels} first={sel} /></div>
        <SeenLine label={label} info={seen?.info ?? null} price={live.price} />
        <StockGraph key={s.ticker} stock={s} dates={data.dates} label={label} seen={seen?.info ?? null} levels={levels} next={next} />
      </div>
      {scanner ? <><Plan s={s} /><Cross s={s} data={data} /></> : <><Cross s={s} data={data} /><Why key={`${s.ticker}-${sel}`} s={s} data={data} sel={sel} /></>}
      <Facts s={s} day={data.tradeDate ? formatShortThaiDate(data.tradeDate) : null} />
    </section>
  );
}
