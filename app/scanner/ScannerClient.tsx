'use client';

// /scanner (Quant Scanner) — รวมผล 6 กลยุทธ์ · กติกาทั้งหมดอยู่ใน lib/quantScanner (หน้านี้แค่แสดง + ตัวกรอง)
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { tabFromParam } from '@/lib/tabParam';
import { parseAdtv, parseNeed, parseStages } from '@/lib/scannerQuery';
import type { QuantScannerData, QsReportCard } from '@/lib/quantScannerData';
import {
  filterRows, tabCounts, QS_DEFAULT_STAGES, QS_MIN_PRICE, STRATEGY_ORDER, STRATEGY_LABEL, STRATEGY_HREF,
  type ChipColor, type QsChip, type QsTab, type StrategyKey,
} from '@/lib/quantScanner';
import { DEFAULT_MIN_ADTV_MB } from '@/lib/liquidity';
import { useLivePrices } from '@/lib/useLivePrices';
import { livePriceTitle } from '@/lib/priceSource';
import { formatThaiDate } from '@/lib/utils';
import StaleDataBanner from '@/components/StaleDataBanner';
import TrendSparkline from '@/components/TrendSparkline';
import ReportCardButton from '@/components/ReportCardButton';
import { fmtRcRange, isSmallN, RS7_MEASURE_NOTE } from '@/lib/reportCardMeta';
import StrategyPlanTable, { CHIP_CLS, StrategyChip } from '@/components/StrategyPlanTable';
import { AddMyStockButton, ExportCSVButton, rsColor, stageCls } from '@/components/StrategyTable';

const ADTV_OPTS = [0, 2, DEFAULT_MIN_ADTV_MB, 10].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
const ALL_STAGES = ['S.Bull', 'Bull', 'Accumulation', 'Recovery', 'Warning', 'Distribution', 'Bear'];
const TABS: { key: QsTab | 'all'; label: string; title: string }[] = [
  { key: 'today', label: 'เข้าวันนี้', title: 'มีป้ายเขียวอย่างน้อย 1 กลยุทธ์' },
  { key: 'near', label: 'ใกล้', title: 'ไม่มีป้ายเขียว แต่มีป้ายเหลือง' },
  { key: 'watch', label: 'เฝ้าดู', title: 'มีแต่ป้ายเทา / น้ำเงิน' },
  { key: 'all', label: 'ทั้งหมด', title: 'ทุกตัวที่ผ่านตัวกรอง' },
];

const COLOR_RANK: Record<ChipColor, number> = { green: 0, yellow: 1, gray: 2, blue: 2 };
const LIGHT_CLS: Record<string, string> = { red: 'bg-[#e5484d]', yellow: 'bg-[#e9b93a]', green: 'bg-[#00a888]' };
const LIGHT_BORDER: Record<string, string> = { red: 'border-l-[#e5484d]', yellow: 'border-l-[#e9b93a]', green: 'border-l-[#00a888]' };

const fmt = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d));
const sgn = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`;


/** Report Card D+10 + "ช่วงที่วัด" + n เสมอ · n < 30 = ตัวอย่างน้อย · RS-7 บอกว่าวัดคนละแบบ (นับเฉพาะวัน ⭐) */
function rcText(rc: QsReportCard | undefined) {
  if (!rc) return <span className="text-white/30">—</span>;
  const range = fmtRcRange(rc.from, rc.to);
  return (
    <span className="text-white/60" data-testid="qs-rc">
      D+10 ชนะ <b className="text-white/85 tabular-nums">{fmt(rc.winPct, 0)}%</b>
      {rc.avgPct != null && <> · เฉลี่ย <b className="text-white/85 tabular-nums">{sgn(rc.avgPct)}%</b></>}
      <span className="block text-[12px] text-white/45 tabular-nums">
        {range ? `${range} · ` : ''}n={rc.n.toLocaleString('en-US')}
        {isSmallN(rc.n) && <span className="ml-1 rounded border border-[#EF9F27]/40 bg-[#EF9F27]/10 px-1 text-[#EF9F27]">ตัวอย่างน้อย</span>}
      </span>
      {rc.kind === 'event' && <span className="block text-[12px] text-[#e76624]/90">{RS7_MEASURE_NOTE}</span>}
    </span>
  );
}

function PlanRow({ chips, rc }: { chips: QsChip[]; rc: QuantScannerData['reportCard'] }) {
  return (
    <div className="space-y-2">
      <div className="text-[13px] font-semibold text-white">แผนตามกลยุทธ์ <span className="font-normal text-white/45">— ตัวเลขมาจากไฟล์สแกนของกลยุทธ์นั้น · ไม่มีข้อมูล = —</span></div>
      <StrategyPlanTable chips={chips} extra={k => (
        <>{rcText(rc[k])}{' '}<Link href={STRATEGY_HREF[k]} className="whitespace-nowrap text-[#338ced] hover:underline">ดูหน้ากลยุทธ์ →</Link></>
      )} />
    </div>
  );
}

function Banner({ data }: { data: QuantScannerData }) {
  const L = data.light;
  if (!L) return null;
  return (
    <div className={`rounded-xl border border-white/[0.07] border-l-4 bg-[#13161e] px-4 py-3 ${LIGHT_BORDER[L.color] ?? ''}`} data-testid="qs-market">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        <span className={`inline-block h-3 w-3 shrink-0 rounded-full ${LIGHT_CLS[L.color] ?? 'bg-white/30'}`} />
        <span className="font-semibold text-white">สภาพตลาด</span>
        {L.sizeLabel && <span className="text-white/70">ใช้เงิน <b className="tabular-nums text-white">{L.sizeLabel}</b></span>}
        {L.nPass != null && <span className="text-white/70">ผ่าน <b className="tabular-nums text-white">{L.nPass}/{L.checks.length}</b></span>}
        {L.sentence && <span className="text-white/55">{L.sentence}</span>}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {L.checks.map(c => c.hint && (
          <span key={c.key} className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2 text-[12px] text-white/55">
            <span className={c.pass ? 'text-[#00a888]' : 'text-[#e5484d]'}>{c.pass ? '✓' : '✕'}</span> {c.hint}
          </span>
        ))}
      </div>
      <div className="mt-1 text-[12px] text-white/35">overview.json{data.overviewAsOf ? ` · ${data.overviewAsOf}` : ''} · สภาวะตลาดไม่ตัดหุ้นออกจากลิสต์</div>
    </div>
  );
}

const btn = (on: boolean) => `px-2.5 py-1 text-[12px] font-semibold transition-colors ${on ? 'bg-[#338ced]/25 text-white' : 'text-white/45 hover:text-white/75'}`;

export default function ScannerClient({ data }: { data: QuantScannerData }) {
  const sp0 = useSearchParams();
  // ค่าเริ่มต้นของตัวกรองรับจาก URL: ?adtv=0|2|5|10 · ?stage=all (ปุ่มในหน้ายังกดเปลี่ยนต่อได้)
  const [minAdtv, setMinAdtv] = useState(() => parseAdtv(sp0.get('adtv'), DEFAULT_MIN_ADTV_MB, ADTV_OPTS));
  const [stages, setStages] = useState<Set<string>>(() => parseStages(sp0.get('stage')));
  const [strategies, setStrategies] = useState<Set<StrategyKey>>(() => new Set());
  const [subsector, setSubsector] = useState<string | null>(null);
  const sp = useSearchParams();
  const router = useRouter();
  // แท็บจำผ่าน URL (?tab=today|near|watch|all) · ค่าที่ไม่รู้จัก → "เข้าวันนี้"
  const tab = tabFromParam<QsTab | 'all'>(sp.get('tab'), ['today', 'near', 'watch', 'all'], 'today');
  // ?need=sepa,kell → แสดงเฉพาะหุ้นที่ผ่านทุกกลยุทธ์ที่ระบุ (AND) · ปุ่ม "ล้าง" ลบ need ออกจาก URL
  const needRaw = sp.get('need');
  const need = useMemo(() => parseNeed(needRaw), [needRaw]);
  const clearNeed = () => {
    const params = new URLSearchParams(sp.toString());
    params.delete('need');
    const qs = params.toString();
    router.replace(qs ? `/scanner?${qs}` : '/scanner', { scroll: false });
  };
  const setTab = (t: QsTab | 'all') => {
    const params = new URLSearchParams(sp.toString());
    if (t === 'today') params.delete('tab'); else params.set('tab', t);
    const qs = params.toString();
    router.replace(qs ? `/scanner?${qs}` : '/scanner', { scroll: false });
  };
  const [open, setOpen] = useState<string | null>(null);

  const subsectors = useMemo(
    () => [...new Set(data.rows.map(r => r.subsector).filter((s): s is string => s != null))].sort(),
    [data.rows],
  );
  const filtered = useMemo(
    () => filterRows(data.rows, { minAdtv, stages, strategies, need: new Set(need), subsector }),
    [data.rows, minAdtv, stages, strategies, need, subsector],
  );
  const counts = tabCounts(filtered);
  const shown = tab === 'all' ? filtered : filtered.filter(r => r.tab === tab);
  const { priceMap, fetchDone, fetchedAt } = useLivePrices(useMemo(() => data.rows.map(r => r.ticker), [data.rows]));

  const toggle = <T,>(set: Set<T>, v: T) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); return n; };
  const csv = shown.map(r => ({
    ticker: r.ticker, stage: r.stage, price: r.price, rs: r.rs, adtv_mb: r.adtv, tab: r.tab,
    strategies: r.chips.map(c => `${STRATEGY_LABEL[c.key]}:${c.status}`).join(' | '),
  }));

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold text-white">Quant Scanner</h1>
          <div className="text-[13px] text-white/50">
            หุ้นที่ผ่าน ≥ 1 กลยุทธ์: SEPA · Kell · RS-7 · Breakout · Lekkung Growth (PPBP นับเมื่อผ่านกลยุทธ์อื่นด้วย) · หุ้นสามัญ ราคา ≥ {QS_MIN_PRICE} บาท
            {data.generatedAt && <> · อัปเดต {formatThaiDate(data.generatedAt)}</>}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ReportCardButton scanKey="ppbp" />
          <ExportCSVButton data={csv} filename="quant_scanner.csv" />
        </div>
      </div>
      <StaleDataBanner generatedAt={data.generatedAt} />
      <Banner data={data} />

      {need.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#338ced]/40 bg-[#338ced]/10 px-3 py-2 text-[14px] text-white" data-testid="qs-need-banner">
          <span>กำลังกรอง: เฉพาะหุ้นที่ผ่านทั้ง <b>{need.map(k => STRATEGY_LABEL[k]).join(' + ')}</b></span>
          <button onClick={clearNeed} className="rounded-md border border-white/20 px-2 py-0.5 text-[13px] font-semibold text-white/85 hover:bg-white/10" data-testid="qs-need-clear">ล้าง</button>
        </div>
      )}

      {/* ตัวกรอง */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-white/40">ADTV ≥</span>
          <div className="inline-flex overflow-hidden rounded-lg border border-white/[0.08]" data-testid="qs-adtv">
            {ADTV_OPTS.map(v => (
              <button key={v} onClick={() => setMinAdtv(v)} className={btn(minAdtv === v)}>{v === 0 ? 'ทั้งหมด' : `${v} ลบ.`}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" data-testid="qs-strategy">
          <span className="text-[12px] text-white/40">กลยุทธ์</span>
          {STRATEGY_ORDER.map(k => (
            <button key={k} onClick={() => setStrategies(s => toggle(s, k))}
              className={`rounded-md border px-2 py-0.5 text-[12px] font-semibold ${strategies.has(k) ? 'border-[#338ced]/60 bg-[#338ced]/20 text-white' : 'border-white/10 text-white/45 hover:text-white/75'}`}>
              {STRATEGY_LABEL[k]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" data-testid="qs-stage">
          <span className="text-[12px] text-white/40">Stage</span>
          {ALL_STAGES.map(s => (
            <button key={s} onClick={() => setStages(st => toggle(st, s))}
              className={`rounded px-2 py-0.5 text-[12px] font-semibold ${stages.has(s) ? stageCls(s) : 'bg-white/[0.04] text-white/30 hover:text-white/55'}`}>
              {s}
            </button>
          ))}
          <button onClick={() => setStages(st => (st.size === 0 ? new Set(QS_DEFAULT_STAGES) : new Set()))} className="text-[12px] text-[#338ced] hover:underline">
            {stages.size === 0 ? 'กรองขาขึ้น' : 'ทุก Stage'}
          </button>
        </div>
        <label className="flex items-center gap-2 text-[12px] text-white/40">
          Subsector
          <select value={subsector ?? ''} onChange={e => setSubsector(e.target.value || null)}
            className="max-w-[180px] rounded-md border border-white/10 bg-[#13161e] px-2 py-1 text-[12px] text-white/80">
            <option value="">ทั้งหมด</option>
            {subsectors.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>

      {/* แท็บ */}
      <div className="flex flex-wrap gap-1 border-b border-white/[0.07]" data-testid="qs-tabs">
        {TABS.map(t => (
          <button key={t.key} title={t.title} onClick={() => setTab(t.key)} data-tab={t.key}
            className={`border-b-2 px-3 py-2 text-[14px] ${tab === t.key ? 'border-[#338ced] font-semibold text-white' : 'border-transparent text-white/50 hover:text-white/80'}`}>
            {t.label}
            <span className={`ml-1.5 rounded-full bg-white/[0.06] px-2 text-[13px] font-semibold tabular-nums ${t.key === 'today' ? 'text-[#00a888]' : t.key === 'near' ? 'text-[#e9b93a]' : 'text-white/70'}`}>
              {counts[t.key]}
            </span>
          </button>
        ))}
      </div>

      {/* มือถือ: การ์ดทีละตัว (ไม่มีเลื่อนซ้ายขวา) */}
      <div className="space-y-2 md:hidden" data-testid="qs-cards">
        {shown.map(r => {
          const isOpen = open === r.ticker;
          const live = priceMap[r.ticker];
          return (
            <div key={r.ticker} data-card={r.ticker} className={`rounded-xl border border-white/[0.07] ${isOpen ? 'bg-[#338ced]/[0.07]' : 'bg-[#13161e]'}`}>
              <button onClick={() => setOpen(isOpen ? null : r.ticker)} className="w-full px-3 py-2.5 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-[15px] font-bold text-white">{r.ticker}</span>
                    {r.stage && <span className={`rounded px-1.5 text-[12px] font-semibold ${stageCls(r.stage)}`}>{r.stage}</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-[13px] tabular-nums">
                    <span className={`text-[15px] font-semibold ${fetchDone && live == null ? 'text-[#7dd3fc]/60' : 'text-[#7dd3fc]'}`}>{fmt(live ?? r.price)}</span>
                    <span className="text-white/45">RS <b style={{ color: r.rs != null ? rsColor(r.rs) : undefined }}>{r.rs ?? '—'}</b></span>
                    <span className="text-[12px] text-white/35">{isOpen ? '▲' : '▼'}</span>
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {[...r.chips].sort((a, b) => COLOR_RANK[a.color] - COLOR_RANK[b.color]).map(c => <StrategyChip key={c.key} c={c} />)}
                </div>
                <div className="mt-1 text-[12px] text-white/35">ADTV {fmt(r.adtv, 1)} ลบ.</div>
              </button>
              {isOpen && (
                <div className="border-t border-white/[0.06] px-3 py-2.5">
                  <PlanRow chips={r.chips} rc={data.reportCard} />
                  <Link href={`/stock/${r.ticker}`} className="mt-1 inline-block text-[13px] text-[#338ced] hover:underline">ดูหน้าหุ้น {r.ticker} →</Link>
                </div>
              )}
            </div>
          );
        })}
        {shown.length === 0 && <div className="py-10 text-center text-[13px] text-white/35">ไม่มีหุ้นในแท็บนี้ตามตัวกรองปัจจุบัน</div>}
      </div>

      <div className="hidden rounded-xl border border-white/[0.07] bg-[#13161e] md:block">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-white/[0.06] text-left text-[12px] font-medium text-white/40">
              <th className="px-3 py-2">หุ้น</th>
              <th className="px-2 py-2 text-right" title={livePriceTitle(fetchedAt)}>ราคา</th>
              <th className="px-2 py-2 text-right">RS</th>
              <th className="px-2 py-2 text-right">ADTV</th>
              <th className="px-2 py-2">กลยุทธ์ที่ผ่าน</th>
              <th className="hidden px-2 py-2 min-[1201px]:table-cell">Trend</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {shown.map(r => {
              const isOpen = open === r.ticker;
              const live = priceMap[r.ticker];
              const price = live ?? r.price;
              return (
                <Fragment key={r.ticker}>
                  <tr onClick={() => setOpen(isOpen ? null : r.ticker)} data-row={r.ticker}
                    className={`cursor-pointer border-b border-white/[0.04] ${isOpen ? 'bg-[#338ced]/[0.07]' : 'hover:bg-white/[0.025]'}`}>
                    <td className="px-3 py-2 align-middle">
                      <div className="flex items-center gap-1">
                        <Link href={`/stock/${r.ticker}`} onClick={e => e.stopPropagation()} className="text-[14px] font-bold text-white hover:text-[#338ced]">{r.ticker}</Link>
                        <span onClick={e => e.stopPropagation()}><AddMyStockButton ticker={r.ticker} /></span>
                      </div>
                      {r.stage && <span className={`mt-0.5 inline-block rounded px-1.5 text-[12px] font-semibold ${stageCls(r.stage)}`}>{r.stage}</span>}
                    </td>
                    <td className={`px-2 py-2 text-right align-middle text-[14px] font-semibold tabular-nums ${fetchDone && live == null ? 'text-[#7dd3fc]/60' : 'text-[#7dd3fc]'}`}>
                      {fmt(price)}
                    </td>
                    <td className="px-2 py-2 text-right align-middle text-[14px] font-bold tabular-nums" style={{ color: r.rs != null ? rsColor(r.rs) : undefined }}>{r.rs ?? '—'}</td>
                    <td className="px-2 py-2 text-right align-middle text-[13px] tabular-nums text-white/60">{fmt(r.adtv, 1)}</td>
                    <td className="px-2 py-2 align-middle">
                      <div className="flex flex-wrap gap-1">
                        {[...r.chips].sort((a, b) => COLOR_RANK[a.color] - COLOR_RANK[b.color]).map(c => <StrategyChip key={c.key} c={c} />)}
                      </div>
                    </td>
                    <td className="hidden px-2 py-2 align-middle min-[1201px]:table-cell"><TrendSparkline data={r.spark ?? undefined} width={72} height={20} /></td>
                    <td className="px-2 py-2 text-center align-middle text-[12px] text-white/35">{isOpen ? '▲' : '▼'}</td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-white/[0.04] bg-black/25" data-plan={r.ticker}>
                      <td colSpan={7} className="px-3 py-3"><PlanRow chips={r.chips} rc={data.reportCard} /></td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {shown.length === 0 && (
              <tr><td colSpan={7} className="py-10 text-center text-[13px] text-white/35">ไม่มีหุ้นในแท็บนี้ตามตัวกรองปัจจุบัน</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="grid gap-2 text-[12px] text-white/50 md:grid-cols-2">
        <div>
          <span className={`mr-1 rounded border px-1.5 font-semibold ${CHIP_CLS.green}`}>เขียว</span> เข้าได้วันนี้ (Breakout BROKE · RS-7 ⭐ · PPBP)
          {' '}<span className={`mx-1 rounded border px-1.5 font-semibold ${CHIP_CLS.yellow}`}>เหลือง</span> ใกล้ (SEPA 🎯 พร้อมยิง · RS-7 ฐานพร้อม)
        </div>
        <div>
          <span className={`mr-1 rounded border px-1.5 font-semibold ${CHIP_CLS.gray}`}>เทา</span> ผ่าน แต่เลยจุด / ยังไม่มีจุดเข้า
          {' '}<span className={`mx-1 rounded border px-1.5 font-semibold ${CHIP_CLS.blue}`}>น้ำเงิน</span> Lekkung Growth คุณภาพ ✓
          {' '}· เรียง: ระยะถึงจุดเข้า → จำนวนกลยุทธ์ → RS · กดแถวเพื่อดูแผน
        </div>
      </div>
    </div>
  );
}
