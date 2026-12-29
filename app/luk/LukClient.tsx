'use client';

// /luk — เฝ้าหุ้นผู้นำตอนย่อ (กลยุทธ์ Martin Luk): ตลาดเอื้อไหม → หุ้นตัวไหนเข้าเกณฑ์ → ถ้าจะเข้าใช้ไม้เท่าไร
// หน้าเฝ้าหุ้น ไม่ใช่สัญญาณซื้อ · สูตรและข้อความทั้งหมดอยู่ใน lib/luk.ts
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import FullWidthPage from '@/components/FullWidthPage';
import {
  MARKET_TEXT, NONE, STOP_STREAK, bucketStocks, defaultPick, fmtSigned, funnelText, groupRows, leadingClusters, leadingSentence,
  midHeading, setSentence, verdict,
  type LukData, type LukEarnings, type LukFlow, type LukMarket, type LukSignal, type LukStock, type LukStrategy, type LukStrategyConfig,
} from '@/lib/luk';
import { regimeTh } from '@/lib/rcNames';
import { formatShortThaiDate } from '@/lib/utils';
import PlanSection from './PlanSection';
import RulesSection, { type FirstTest } from './RulesSection';
import { BAD, CARD, FOCUS, GOOD, H2, LINK, MUTED, SOFT, WARN, signColor, stockHref, thaiDate } from './ui';

interface Props { data: LukData | null; earnings: Record<string, LukEarnings>; knowledge: string; firstTest: FirstTest | null }

export default function LukClient({ data, earnings, knowledge, firstTest }: Props) {
  const s = data?.strategy ?? null;
  const asOf = s?.asOf ?? data?.asOf ?? null;
  return (
    <FullWidthPage className="space-y-8 text-[15px] leading-relaxed text-[#e8eaed]">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <div className={`text-[13px] ${MUTED}`}>กลยุทธ์ › Martin Luk</div>
          <h1 className="mt-1 text-[26px] md:text-[32px] font-bold leading-snug text-white">เฝ้าหุ้นผู้นำตอนย่อ</h1>
          {asOf && <div className={SOFT} data-testid="luk-asof">ข้อมูลสิ้นวัน {thaiDate(asOf)} สำหรับเฝ้าวันทำการถัดไป</div>}
          <nav className="flex flex-wrap gap-x-5" aria-label="หน้าที่เกี่ยวข้อง">
            <Link href={knowledge} className={`inline-flex min-h-[44px] items-center ${LINK} ${FOCUS}`}>อ่านวิธีใน Knowledge</Link>
            <Link href="/report-card/luk" className={`inline-flex min-h-[44px] items-center ${LINK} ${FOCUS}`}>ผลย้อนหลังใน Report Card</Link>
          </nav>
        </div>
        <div className="rounded-lg bg-[#33260c] px-4 py-2.5 font-medium text-[#fbd68a]" data-testid="luk-badge">
          ใช้เฝ้าหุ้น ไม่ใช่สัญญาณซื้อ: ทดสอบกับหุ้นไทยแล้วไม่ผ่าน
        </div>
      </header>

      {data && s
        ? <Content data={data} s={s} earnings={earnings} firstTest={firstTest} />
        : <div className={`${CARD} p-8 text-center text-[17px]`} data-testid="luk-empty">รอข้อมูลรอบสแกนถัดไป</div>}

      {!!data?.warnings.length && (
        <div className={`text-[13px] ${MUTED}`} data-testid="luk-warnings">
          {data.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
        </div>
      )}
    </FullWidthPage>
  );
}

function Content({ data, s, earnings, firstTest }: { data: LukData; s: LukStrategy; earnings: Props['earnings']; firstTest: FirstTest | null }) {
  const [picked, setPicked] = useState<string | null>(null);
  const symbol = picked ?? defaultPick(s.stocks, s.config);
  const stock = s.stocks.find(x => x.symbol === symbol) ?? null;
  return (
    <>
      <MarketSection data={data} s={s} />
      {s.stocks.length > 0 && <GroupSection stocks={s.stocks} />}
      <BucketSection data={data} s={s} symbol={symbol} onPick={setPicked} />
      {stock && <PlanSection stock={stock} config={s.config} asOf={s.asOf} earnings={earnings[stock.symbol] ?? null} />}
      <SignalSection data={data} s={s} />
      <RulesSection config={s.config} firstTest={firstTest} />
    </>
  );
}

// ── 1. ตลาดวันนี้ ───────────────────────────────────────────────────────────
const MARKET_COLOR: Record<LukMarket, string> = { strong: GOOD, mixed: WARN, weak: WARN, unknown: SOFT };
const PARTS = [
  { key: 'leading', name: 'แข็ง', bg: 'bg-[#2f8f5f]' },
  { key: 'mediocre', name: 'กลางๆ', bg: 'bg-[#6b5a22]' },
  { key: 'lagging', name: 'อ่อน', bg: 'bg-[#3a4150]' },
] as const;

function MarketSection({ data, s }: { data: LukData; s: LukStrategy }) {
  const { title, action } = MARKET_TEXT[s.market];
  const leading = leadingSentence(s.flow, s.config.flow_offsets);
  const set = setSentence(data.regime);
  const sameCount = new Set(s.flow.map(f => f.counted)).size <= 1;
  return (
    <section className={`${CARD} flex flex-wrap items-center gap-x-14 gap-y-7 p-5 md:p-6`} data-testid="luk-market" data-market={s.market}>
      <div className="min-w-0 flex-[1_1_280px] md:flex-[1_1_380px]">
        <h2 className={`font-medium ${MUTED}`}>1. ตลาดวันนี้</h2>
        <div className={`text-[26px] md:text-[34px] font-bold leading-snug ${MARKET_COLOR[s.market]}`}>{title}</div>
        {leading && <div data-testid="luk-leading">{leading}</div>}
        {set && <div data-testid="luk-set">{set}</div>}
        {action && <div className={`mt-2.5 ${SOFT}`}><b className="text-[#e8eaed]">ทำอะไร:</b> {action} · {STOP_STREAK}</div>}
        {data.regime && <div className={`mt-2.5 text-[13px] ${MUTED}`} data-testid="luk-old-regime">สูตรเดิมที่ Report Card ใช้: {regimeTh(data.regime.mode)} ({data.regime.mode})</div>}
      </div>
      {s.flow.length > 0 && (
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-2.5 md:flex-[1_1_440px]" data-testid="luk-flow">
          {s.flow.map((f, i) => <FlowBar key={f.offset} f={f} now={i === s.flow.length - 1} showCount={!sameCount} />)}
          <div className={`flex flex-wrap gap-x-4 gap-y-1 text-[13px] ${MUTED}`}>
            <span><b className={GOOD}>เขียว</b> แข็ง</span><span><b className={WARN}>เหลือง</b> กลางๆ</span><span><b className={SOFT}>เทา</b> อ่อน</span>
            <span>{sameCount ? `นับจากหุ้น ${s.flow[0].counted} ตัวชุดเดียวกัน` : 'หุ้นชุดเดียวกัน บางวันนับได้ไม่เท่ากันเพราะบางตัวไม่มีราคาหรือประวัติไม่พอ'}</span>
          </div>
        </div>
      )}
    </section>
  );
}

function FlowBar({ f, now, showCount }: { f: LukFlow; now: boolean; showCount: boolean }) {
  const day = formatShortThaiDate(f.date);
  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-3">
      <span className={now ? 'font-semibold' : MUTED}>{day}{showCount && <span className={`block text-[13px] font-normal ${MUTED}`}>{f.counted} ตัว</span>}</span>
      {f.counted > 0 ? (
        <div className="flex gap-0.5 overflow-hidden rounded-md" role="img" aria-label={`${day}: ${PARTS.map(p => `${p.name} ${f[p.key]}`).join(' ')}`}>
          {PARTS.filter(p => f[p.key] > 0).map(p => (
            <div key={p.key} className={`${p.bg} min-w-0 overflow-hidden px-2 py-1 font-bold text-white`} style={{ flex: `${f[p.key]} 1 0` }}>{f[p.key]}</div>
          ))}
        </div>
      ) : <span className={MUTED}>ไม่มีข้อมูล</span>}
    </div>
  );
}

// ── 2. กลุ่มไหนแข็ง ─────────────────────────────────────────────────────────
const CELL = 'px-3 py-2.5 border-b border-[#252b38] text-left align-middle';

function GroupSection({ stocks }: { stocks: LukStock[] }) {
  const rows = groupRows(stocks);
  const max = Math.max(...rows.map(r => Math.abs(r.excess ?? 0)), 0.01);
  return (
    <section className="space-y-4">
      <div><h2 className={H2}>2. กลุ่มไหนแข็ง</h2><div className={SOFT}>ผลตอบแทน 1 เดือนของกลุ่ม เทียบกับ SET</div></div>
      <ul className={`${CARD} divide-y divide-[#252b38] px-4 md:hidden`} data-testid="luk-groups-list">
        {rows.map(g => (
          <li key={g.key} className="space-y-1.5 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">{g.name}</span>
              {g.excess == null ? <span className={`whitespace-nowrap ${MUTED}`}>ไม่มีข้อมูล</span> : <ExcessValue excess={g.excess} />}
            </div>
            {g.excess != null && <div className="flex"><ExcessBar excess={g.excess} max={max} /></div>}
            <div className={`break-words text-[14px] ${SOFT}`}>{g.symbols.join(', ')}</div>
          </li>
        ))}
      </ul>
      <div className={`${CARD} hidden overflow-x-auto px-3 py-2 md:block`} tabIndex={0} role="region" aria-label="ตารางกลุ่ม">
        <table className="w-full min-w-[620px] border-separate border-spacing-0" data-testid="luk-groups">
          <thead>
            <tr className={`text-[13px] ${MUTED}`}>
              <th scope="col" className={`${CELL} w-[24%] font-medium`}>กลุ่ม</th>
              <th scope="col" className={`${CELL} w-[46%] font-medium`}>แข็งหรืออ่อนกว่า SET</th>
              <th scope="col" className={`${CELL} w-[30%] font-medium`}>หุ้นที่เฝ้า</th>
            </tr>
          </thead>
          <tbody className="[&>tr:last-child>*]:border-b-0">
            {rows.map(g => (
              <tr key={g.key}>
                <th scope="row" className={`${CELL} font-normal`}>{g.name}</th>
                <td className={CELL}>
                  {g.excess == null ? <span className={MUTED}>ไม่มีข้อมูล</span> : (
                    <div className="flex items-center gap-3">
                      <ExcessBar excess={g.excess} max={max} />
                      <ExcessValue excess={g.excess} />
                    </div>
                  )}
                </td>
                <td className={CELL}>{g.symbols.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ExcessBar({ excess, max }: { excess: number; max: number }) {
  return (
    <div className="relative h-2.5 flex-1 rounded-[3px] bg-[#1b2230]" aria-hidden>
      <div className={`absolute h-2.5 rounded-[3px] ${excess > 0 ? 'left-1/2 bg-[#6fd49a]' : 'right-1/2 bg-[#f2a07b]'}`} style={{ width: `${(Math.abs(excess) / max) * 49}%` }} />
    </div>
  );
}

function ExcessValue({ excess }: { excess: number }) {
  return <b className={`w-[60px] shrink-0 text-right tabular-nums ${signColor(excess)}`}>{fmtSigned(excess)}%</b>;
}

// ── 3. หุ้นอยู่ถังไหน ────────────────────────────────────────────────────────
interface PickProps { symbol: string | null; onPick: (s: string) => void }

function BucketSection({ data, s, symbol, onPick }: { data: LukData; s: LukStrategy } & PickProps) {
  const mid = bucketStocks(s.stocks, 'mediocre');
  const noHistory = bucketStocks(s.stocks, null);
  const long = `EMA${s.config.ema_long}`;
  const pick = { symbol, onPick, config: s.config };
  return (
    <section className="space-y-4" data-testid="luk-buckets">
      <div>
        <h2 className={H2}>3. หุ้นอยู่ถังไหน</h2>
        <div className={SOFT}>
          {data.funnel && <span data-testid="luk-funnel">{funnelText(data.funnel, data.screen)}</span>}
          {s.stocks.length > 0 && <>{data.funnel && ' · '}ตัวเลขคือผลตอบแทน 1 เดือน กดชื่อหุ้นเพื่อดูแผน</>}
        </div>
      </div>
      {!s.stocks.length ? <div className={`${CARD} p-8 text-center`} data-testid="luk-no-stocks">วันนี้ไม่มีหุ้นผ่านเกณฑ์คัด</div> : (
        <>
          <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr))]">
            <Column {...pick} id="leading" bg="bg-[#14291f]" dot="bg-[#6fd49a]" title="แข็ง (Leading)" sub={`ราคาเหนือ EMA50 และ ${long}`} rows={bucketStocks(s.stocks, 'leading')} detail />
            <Column {...pick} id="mediocre" bg="bg-[#28230f]" dot="bg-[#f9b64a]" title="กลางๆ (Mediocre)" sub={mid.length ? midHeading(mid) : 'เหนือเส้นเดียว'} rows={mid} />
            <Column {...pick} id="lagging" bg="bg-[#1a1e27]" dot="bg-[#8b95a6]" title="อ่อน (Lagging)" sub="ไม่เหนือทั้งสองเส้น · ยังไม่ดู" rows={bucketStocks(s.stocks, 'lagging')} />
          </div>
          {noHistory.length > 0 && (
            <div className="flex flex-wrap items-center gap-3" data-bucket="none">
              <span className={SOFT}>ประวัติราคาไม่พอ</span>
              {noHistory.map(r => <StockButton key={r.symbol} r={r} {...pick} />)}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Column({ id, bg, dot, title, sub, rows, detail = false, ...pick }: {
  id: string; bg: string; dot: string; title: string; sub: string; rows: LukStock[]; detail?: boolean; config: LukStrategyConfig;
} & PickProps) {
  return (
    <div className={`flex flex-col gap-2.5 rounded-xl p-4 ${bg}`} data-bucket={id}>
      <div>
        <h3 className="text-[17px] font-bold"><span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${dot}`} />{title}</h3>
        <div className={`text-[14px] ${SOFT}`}>{sub}</div>
      </div>
      {rows.length ? rows.map(r => <StockButton key={r.symbol} r={r} detail={detail} {...pick} />) : <div className={MUTED}>วันนี้ไม่มี</div>}
    </div>
  );
}

function StockButton({ r, config, symbol, onPick, detail = false }: { r: LukStock; config: LukStrategyConfig; detail?: boolean } & PickProps) {
  const on = r.symbol === symbol;
  return (
    <button
      type="button"
      aria-pressed={on}
      data-symbol={r.symbol}
      onClick={() => onPick(r.symbol)}
      className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-lg border-2 bg-[#0f131b] px-3.5 py-1.5 text-left ${FOCUS} ${on ? 'border-[#7cb8f7]' : 'border-transparent hover:border-white/20'}`}
    >
      <span>
        <b className="text-[17px]">{r.symbol}</b>
        {detail && <span className={`block text-[13px] ${MUTED}`}>{verdict(r, config).short}</span>}
      </span>
      <span className="whitespace-nowrap text-right">
        <b className={`tabular-nums ${signColor(r.perf_1m)}`}>{r.perf_1m == null ? NONE : `${fmtSigned(r.perf_1m)}%`}</b>
        {detail && <span className={`block text-[13px] ${MUTED}`}>1 เดือน</span>}
      </span>
    </button>
  );
}

// ── 5. สัญญาณอื่นวันนี้ ──────────────────────────────────────────────────────
function SignalSection({ data, s }: { data: LukData; s: LukStrategy }) {
  const clusters = leadingClusters(s.stocks, s.config.cluster_min);
  return (
    <section className="space-y-3" data-testid="luk-signals">
      <h2 className={H2}>5. สัญญาณอื่นวันนี้</h2>
      <div className="grid gap-x-8 gap-y-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))]">
        <Signal title="กระโดดแรงพร้อมวอลุ่ม" sub="หุ้นใหม่ที่ควรเก็บเข้ารายชื่อ" rows={data.gappers} />
        <Signal title="เด้งอ่อนเข้าหาเส้น" sub="ถืออยู่ให้ลด ไม่มีของให้รอดูก่อน" rows={data.weakBounce} />
        <Signal title="พุ่งชันเกินไป" sub="อย่าไล่ราคา" rows={data.parabolic} />
        <div data-signal="cluster">
          <b>หุ้นถังแข็งกระจุกกลุ่มเดียว{clusters.length ? '' : ': ไม่มี'}</b>
          {clusters.map(c => <div key={c.name} className={BAD}>{c.name} {c.symbols.length} ตัว: {c.symbols.join(', ')}</div>)}
          <div className={`text-[14px] ${SOFT}`}>เตือนเมื่อมี {s.config.cluster_min} ตัวขึ้นไป</div>
        </div>
      </div>
      <div className={`text-[14px] ${SOFT}`}>
        หน้านี้ไม่แสดง Long Pullback ดูได้ที่ <Link href="/report-card/luk" className={`${LINK} ${FOCUS}`}>Report Card ของ Martin Luk</Link>
      </div>
    </section>
  );
}

function Signal({ title, sub, rows }: { title: string; sub: ReactNode; rows: LukSignal[] }) {
  return (
    <div data-signal={title}>
      <b>{title}{rows.length ? `: ${rows.length} ตัว` : ': ไม่มี'}</b>
      <div className={`text-[14px] ${SOFT}`}>{sub}</div>
      {rows.map(r => (
        <div key={r.symbol} className="mt-1.5 text-[14px]">
          <Link href={stockHref(r.symbol)} className={`text-[15px] font-bold ${LINK} ${FOCUS}`}>{r.symbol}</Link>
          {r.note && <span className={SOFT}> {r.note}</span>}
        </div>
      ))}
    </div>
  );
}
