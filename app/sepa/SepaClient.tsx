'use client';

import React, { useState, useMemo, useCallback, Suspense } from 'react';
import { DEFAULT_MIN_ADTV_MB, adtvCounts, inMinAdtv, parseAdtv } from '@/lib/liquidity';
import AdtvFilter from '@/components/AdtvFilter';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, X } from 'lucide-react';
import { sepaData, type SepaEntry } from '@/lib/strategyData/sepa';
import { daysInScan } from '@/lib/scanDays';
import { getScanGeneratedAt } from '@/lib/scanGeneratedAt';
import StaleDataBanner from '@/components/StaleDataBanner';
import ScanWarningBanner from '@/components/ScanWarningBanner';
import { formatThaiDate } from '@/lib/utils';
import { useLivePrices } from '@/lib/useLivePrices';
import { livePriceTitle } from '@/lib/priceSource';
import { useInfiniteRows } from '@/lib/useInfiniteRows';
import MobileScanProgress from '@/components/MobileScanProgress';
import ScrollToTopButton from '@/components/ScrollToTopButton';
import {
  rsColor, SectorChip, Th, Td, TableWrap, FilterBar, Divider, PageHeader, LivePriceCell, SortableTh, SortConfig,
  ExportCSVButton, AddMyStockButton,
} from '@/components/StrategyTable';
import StockChart from '@/components/StockChart';
import ScanHistoryView from '@/components/ScanHistoryView';
import ModeToggle from '@/components/ModeToggle';
import TrendSparkline from '@/components/TrendSparkline';
import { sparklineMap } from '@/lib/sparklineData';
import ScanDiffChips, { DiffFilter } from '@/components/ScanDiffChips';
import DroppedTickersList from '@/components/DroppedTickersList';
import NewBadge from '@/components/NewBadge';
import { getScanDiff } from '@/lib/scanDiff';
import { sepaHistory } from '@/lib/scanHistoryData/sepa';
import { pctFromFirstDay, displayedPrice, compareFirstDayPct } from '@/lib/firstDay';
import FirstDayCell, { FIRST_DAY_TIP, buildFirstDayMap } from '@/components/FirstDayCell';
import { markersFromSetupStarts } from '@/lib/scanMarkers';
import ReportCardBar from '@/components/ReportCardBar';
import type { ReportBarData } from '@/lib/reportCardBar';
import ReportCardButton from '@/components/ReportCardButton';
import { sepaCompositeScore } from '@/lib/compositeScore';
import { badgeNote, badgeText, badgeTitle, readBearLeaders, sortBadgeFirst } from '@/lib/rs7BearLeaders';
import NewsFlagBadges from '@/components/NewsFlagBadges';
import {
  tierOf, inTier, parseTierFilter, vcpFootprint, vcpTooltip, isVolumeDry, toNum, compareNullLast, fmtOrDash,
  TIER_FILTERS, READY_MIN_T, READY_MAX_TO_PIVOT, WATCH_MIN_RS, WATCH_MAX_FROM_HIGH,
  type Tier, type TierFilter, type SepaTierFields,
} from '@/lib/sepaTier';

// Trend Template — 8 เงื่อนไขตาม Minervini (Trade Like a Stock Market Wizard, p.79)
const TREND_TEMPLATE_CONDITIONS: { key: keyof SepaEntry; label: string }[] = [
  { key: 'T1_Price_Above_150_200', label: 'T1: ราคา > SMA150 และ SMA200' },
  { key: 'T2_SMA50_Above_150_200', label: 'T2: SMA50 > SMA150 และ SMA200' },
  { key: 'T3_SMA150_Above_SMA200', label: 'T3: SMA150 > SMA200' },
  { key: 'T4_SMA200_Trending_Up', label: 'T4: SMA200 เทรนด์ขึ้น ≥ 1 เดือน' },
  { key: 'T5_Price_Above_SMA50', label: 'T5: ราคา > SMA50' },
  { key: 'T6_Above_52wLow_30pct', label: 'T6: ราคา ≥ 52w Low × 1.30' },
  { key: 'T7_Within_52wHigh_25pct', label: 'T7: ราคา ≥ 52w High × 0.75' },
  { key: 'T8_RS_At_Least_70', label: 'T8: RS Rating ≥ 70' },
];

function TrendTemplateChecks({ entry }: { entry: SepaEntry }) {
  return (
    <div className="flex items-center gap-[3px]" title="Trend Template 8 เงื่อนไข (Minervini)">
      {TREND_TEMPLATE_CONDITIONS.map(({ key, label }) => {
        const pass = entry[key];
        return (
          <span
            key={key}
            title={label}
            className={`flex items-center justify-center w-4 h-4 rounded-sm ${
              pass ? 'bg-[#1D9E75]/20 text-[#1D9E75]' : 'bg-white/[0.05] text-white/20'
            }`}
          >
            {pass ? <Check size={10} strokeWidth={3} /> : <X size={10} strokeWidth={3} />}
          </span>
        );
      })}
    </div>
  );
}

function RSBar({ score }: { score: number }) {
  const pct = Math.max(0, Math.min(100, (score / 99) * 100));
  const color = rsColor(score);
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="w-12 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <span className="font-bold text-[14px] tabular-nums w-6 text-right" style={{ color }}>
        {score}
      </span>
    </div>
  );
}

function FundamentalBadge({ pass }: { pass: boolean | null | undefined }) {
  if (pass !== true) return null;
  return (
    <span
      title="ผ่าน Fundamental Filter: EPS YoY > 20%, Revenue YoY > 15%, EPS Accelerating"
      className="inline-flex items-center px-1 py-0 rounded text-[9px] font-bold bg-[#7F77DD]/20 text-[#7F77DD] ml-1.5 align-middle"
    >
      F+
    </span>
  );
}

// ADTV ของหุ้นเป็นตัวเลขจางใต้ชื่อ แทนป้าย "ADTV ต่ำ" (floor 10 ลบ./วัน ของ pipeline) — ป้ายนั้น
// ขัดกับตัวเลือก ADTV ของหน้านี้ · ไม่มีค่า → ไม่แสดง
function AdtvCaption({ adtvMb }: { adtvMb: number | null | undefined }) {
  if (adtvMb == null) return null;
  return (
    <div className="text-[10px] text-white/30 tabular-nums" title="ADTV เฉลี่ย 50 วัน (ล้านบาท/วัน)">
      ADTV {adtvMb.toFixed(1)} MB
    </div>
  );
}

// Composite score คำนวณครั้งเดียวต่อ row (sepaData คงที่ตลอด session) — ไม่ persist ลง JSON
const SCORES = new Map(sepaData.map(s => [s.Ticker, sepaCompositeScore(s)]));

// ตัวเลือก ADTV ขั้นต่ำ (?adtv=) — ค่าคงที่ร่วมกับ /scanner /kell /sepa /breakout ใน lib/liquidity
const FUND_PASS_COUNT = sepaData.filter(s => s.Fundamental_Pass === true).length;

// ชั้น Shortlist (lib/sepaTier) — ผูกกับ ?tier= · ค่าเริ่มต้น all ไม่ใส่ใน URL · เกณฑ์อยู่ใน lib/sepaTier
const TIER_LABELS: Record<TierFilter, string> = { all: 'ทั้งหมด', ready: '🎯 พร้อมยิง', watch: '👀 เฝ้าดู' };
const TIER_TITLES: Record<TierFilter, string> = {
  all: 'ไม่กรองตามชั้น',
  ready: `VCP กำลังหดตัว · หดตัว ≥ ${READY_MIN_T} ครั้ง · ราคาต่ำกว่า pivot 0–${READY_MAX_TO_PIVOT}%`,
  watch: `ยังไม่พร้อมยิง แต่ RS ≥ ${WATCH_MIN_RS} และห่าง 52W High ไม่เกิน ${WATCH_MAX_FROM_HIGH}%`,
};
const vcp = (s: SepaEntry) => s as SepaEntry & SepaTierFields;
const TIERS = new Map(sepaData.map(s => [s.Ticker, tierOf(vcp(s))]));

function TierBadge({ tier }: { tier: Tier | undefined }) {
  if (tier === 'ready') return <span title={`พร้อมยิง — ${TIER_TITLES.ready}`} className="ml-1.5 text-[11px] align-middle">🎯</span>;
  if (tier === 'watch') return <span title={`เฝ้าดู — ${TIER_TITLES.watch}`} className="ml-1.5 text-[11px] align-middle">👀</span>;
  return null;
}

function VcpCell({ entry }: { entry: SepaEntry }) {
  const fp = vcpFootprint(vcp(entry));
  if (!fp) return <span className="text-white/20">—</span>;
  return (
    <span className="whitespace-nowrap" title={vcpTooltip(vcp(entry)) ?? undefined}>
      <span className="text-white/75 tabular-nums">{fp}</span>
      {isVolumeDry(vcp(entry)) && <span className="ml-1.5 text-[10px] text-[#1D9E75]">✓ วอลุ่มแห้ง</span>}
    </span>
  );
}

function ToPivotCell({ value }: { value: unknown }) {
  const v = toNum(value);
  if (v == null) return <span className="text-white/20">—</span>;
  if (v < 0) return <span className="text-[#EF9F27]" title="ราคาผ่าน pivot แล้ว">{v.toFixed(1)}%</span>;
  return (
    <span className={v <= READY_MAX_TO_PIVOT ? 'text-[#1D9E75]' : 'text-white/50'} title={`ราคาต่ำกว่า pivot ${v.toFixed(1)}%`}>
      {v.toFixed(1)}%
    </span>
  );
}

// แถบสภาพตลาดของหน้านี้ = MarketLightBarServer ใน app/sepa/layout.tsx (overview.json) แหล่งเดียว — ไม่มีแถบจาก breadth.json แล้ว

// Export CSV: คอลัมน์เดิมทั้งหมด แล้วต่อท้ายด้วย Tier, VCP_Footprint, VCP_ToPivot (null → ช่องว่าง)
function withTierColumns(rows: SepaEntry[]) {
  return rows.map(s => {
    const { VCP_Footprint, VCP_ToPivot, ...rest } = vcp(s);
    return { ...rest, Tier: TIERS.get(s.Ticker) ?? 'rest', VCP_Footprint: VCP_Footprint ?? '', VCP_ToPivot: toNum(VCP_ToPivot) ?? '' };
  });
}

type SortMode = 'composite' | 'rs' | 'adtv' | 'proximity';
// เรียงเริ่มต้น = RS Rating · Composite ให้หุ้นไม่มีงบ (ตัด Fundamental แล้วเกลี่ยน้ำหนัก) ได้คะแนนสูงกว่าหุ้นมีงบแต่ไม่ผ่าน — รอ refactor
// ยังเลือกเรียงตาม Composite ได้ (ลำดับ: ผู้นำตอนตลาดลงขึ้นก่อน)
const DEFAULT_SORT: SortMode = 'rs';
const SORT_LABELS: Record<SortMode, string> = {
  rs: 'RS Rating',
  composite: 'Composite Score',
  adtv: 'ADTV (สภาพคล่อง)',
  proximity: 'ใกล้ 52W High',
};

function scoreColor(total: number): string {
  if (total >= 80) return '#1D9E75';
  if (total >= 60) return '#EF9F27';
  return 'rgba(255,255,255,0.5)';
}

function ScoreCell({ ticker }: { ticker: string }) {
  const sc = SCORES.get(ticker);
  if (!sc) return <span className="text-white/20">—</span>;
  return (
    <span
      className="font-bold text-[14px] tabular-nums"
      style={{ color: scoreColor(sc.total) }}
      title={
        sc.renormalized
          ? `ไม่มีข้อมูลงบ → ตัด Fundamental ออก · RS ${sc.rs.toFixed(0)} ×62.5% · ใกล้ 52W High ${sc.proximity.toFixed(0)} ×37.5%`
          : `RS ${sc.rs.toFixed(0)} ×50% · Fundamental ${(sc.fundamental as number).toFixed(0)} ×20% · ใกล้ 52W High ${sc.proximity.toFixed(0)} ×30%`
      }
    >
      {Math.round(sc.total)}
    </span>
  );
}

export default function SepaClient({ bearRaw, reportBar }: { bearRaw: unknown; reportBar: ReportBarData | null }) {
  return (
    <Suspense fallback={null}>
      <SepaContent bearRaw={bearRaw} reportBar={reportBar} />
    </Suspense>
  );
}

// ราคาปิด + วันที่เริ่มไม้ปัจจุบัน (จาก setupStarts ใน history ที่หน้านี้โหลดอยู่แล้ว) — คิดครั้งเดียว
const firstDayByTicker = buildFirstDayMap(sepaHistory);

function SepaContent({ bearRaw, reportBar }: { bearRaw: unknown; reportBar: ReportBarData | null }) {
  // ป้าย "ผู้นำตอนตลาดลง" (rs7_bear_leaders.json จาก server · อ่านแบบตรวจทีละฟิลด์ — window = null / ไม่มีไฟล์ = ไม่มีป้าย)
  const BEAR = useMemo(() => readBearLeaders(bearRaw), [bearRaw]);
  const router = useRouter();
  const searchParams = useSearchParams();
  const minAdtv = parseAdtv(searchParams.get('adtv'), DEFAULT_MIN_ADTV_MB);
  const tier: TierFilter = parseTierFilter(searchParams.get('tier'));
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);
  const [mode, setMode] = useState<'today' | 'history'>('today');
  const [diffFilter, setDiffFilter] = useState<DiffFilter>('all');
  const [fundOnly, setFundOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>(DEFAULT_SORT);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;
  const { priceMap, fetchDone, fetchedAt: pricesAt } = useLivePrices(sepaData.map(s => s.Ticker));
  const newSet = useMemo(() => new Set(getScanDiff('sepa')?.newTickers ?? []), []);

  const handleSort = (key: string) => {
    setCurrentPage(1);
    setSortConfig(prev => prev?.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' });
  };

  const handleDiffFilterChange = (val: DiffFilter) => {
    setCurrentPage(1);
    setDiffFilter(val);
  };

  // ?adtv= ใน URL ให้ refresh / แชร์ลิงก์แล้วได้ค่าเดิม · ค่าเริ่มต้น (DEFAULT_MIN_ADTV_MB) ไม่ใส่ใน URL
  const handleAdtvChange = (val: number) => {
    setCurrentPage(1);
    const params = new URLSearchParams(searchParams.toString());
    if (val === DEFAULT_MIN_ADTV_MB) params.delete('adtv');
    else params.set('adtv', String(val));
    const qs = params.toString();
    router.replace(qs ? `/sepa?${qs}` : '/sepa', { scroll: false });
  };

  // ?tier= เหมือน ?adtv= · ค่าเริ่มต้น (all) ไม่ใส่ใน URL
  const handleTierChange = (val: TierFilter) => {
    setCurrentPage(1);
    const params = new URLSearchParams(searchParams.toString());
    if (val === 'all') params.delete('tier');
    else params.set('tier', val);
    const qs = params.toString();
    router.replace(qs ? `/sepa?${qs}` : '/sepa', { scroll: false });
  };

  const handleFundOnlyToggle = () => {
    setCurrentPage(1);
    setFundOnly(v => !v);
  };

  const handleSortModeChange = (val: SortMode) => {
    setCurrentPage(1);
    setSortConfig(null); // เลือกโหมดจาก dropdown = ยกเลิกการเรียงตามหัวคอลัมน์
    setSortMode(val);
  };

  // ตัวกรองอื่น (F+ / เข้าใหม่) ก่อน → n ของตัวเลือก ADTV นับหลังกรองชั้นแล้ว · n ของชั้นนับหลังกรอง ADTV แล้ว
  // → แล้วค่อยกรองทั้งชุดและชั้นที่เลือก
  const preLiq = useMemo(
    () =>
      sepaData.filter(
        s => (!fundOnly || s.Fundamental_Pass === true) && (diffFilter !== 'new' || newSet.has(s.Ticker))
      ),
    [fundOnly, diffFilter, newSet]
  );
  const liqCounts = useMemo(() => {
    return adtvCounts(preLiq.filter(s => inTier(vcp(s), tier)).map(s => s['ADTV(MB)']));
  }, [preLiq, tier]);
  const tierCounts = useMemo(() => {
    const c: Record<TierFilter, number> = { all: 0, ready: 0, watch: 0 };
    for (const s of preLiq) {
      if (!inMinAdtv(s['ADTV(MB)'], minAdtv)) continue;
      for (const k of TIER_FILTERS) if (inTier(vcp(s), k)) c[k]++;
    }
    return c;
  }, [preLiq, minAdtv]);

  // % จากราคาปิดวันแรกของไม้ · ใช้ราคาตัวเดียวกับที่คอลัมน์ Price แสดง (สดถ้ามี)
  const firstDayPct = useCallback((s: { Ticker: string; Price: number | null }) => pctFromFirstDay(
    displayedPrice(s.Price, priceMap[s.Ticker], fetchDone),
    firstDayByTicker.get(s.Ticker) ?? null,
  ), [priceMap, fetchDone]);

  const filtered = useMemo(() => {
    let result = preLiq.filter(s => inMinAdtv(s['ADTV(MB)'], minAdtv) && inTier(vcp(s), tier));

    if (sortConfig) {
      result = result.sort((a, b) => {
        if (sortConfig.key === '__firstday') {
          return compareFirstDayPct(firstDayPct(a), firstDayPct(b), sortConfig.dir);
        }
        if (sortConfig.key === '__days') {
          const aVal = daysInScan('sepa', a.Ticker) ?? -1;
          const bVal = daysInScan('sepa', b.Ticker) ?? -1;
          return sortConfig.dir === 'asc' ? aVal - bVal : bVal - aVal;
        }
        // คอลัมน์ VCP เรียงตาม VCP_T · ถึง Pivot ตาม VCP_ToPivot · null อยู่ท้ายทั้ง asc/desc
        if (sortConfig.key === '__vcp') return compareNullLast(vcp(a).VCP_T, vcp(b).VCP_T, sortConfig.dir);
        if (sortConfig.key === 'VCP_ToPivot') return compareNullLast(vcp(a).VCP_ToPivot, vcp(b).VCP_ToPivot, sortConfig.dir);
        if (sortConfig.key === '__score') {
          const aVal = SCORES.get(a.Ticker)?.total ?? 0;
          const bVal = SCORES.get(b.Ticker)?.total ?? 0;
          return sortConfig.dir === 'asc' ? aVal - bVal : bVal - aVal;
        }
        const aVal = (a as any)[sortConfig.key];
        const bVal = (b as any)[sortConfig.key];
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortConfig.dir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        return sortConfig.dir === 'asc' ? (aVal || 0) - (bVal || 0) : (bVal || 0) - (aVal || 0);
      });
    } else {
      const total = (t: string) => SCORES.get(t)?.total ?? 0;
      result = result.sort((a, b) => {
        switch (sortMode) {
          case 'rs':
            return b.RS_Rating - a.RS_Rating || total(b.Ticker) - total(a.Ticker);
          case 'adtv':
            return (b['ADTV(MB)'] ?? -1) - (a['ADTV(MB)'] ?? -1) || total(b.Ticker) - total(a.Ticker);
          case 'proximity': // %_From_High ≤ 0 — ยิ่งใกล้ 0 ยิ่งใกล้ High
            return b['%_From_High'] - a['%_From_High'] || total(b.Ticker) - total(a.Ticker);
          default:
            return total(b.Ticker) - total(a.Ticker) || b.RS_Rating - a.RS_Rating;
        }
      });
      // โหมด composite: ผู้นำตอนตลาดลงขึ้นก่อน (days มาก→น้อย) แล้วคงลำดับเดิม · เลือกโหมดอื่น/กดหัวคอลัมน์ = ไม่แตะ
      if (sortMode === 'composite') sortBadgeFirst(result, BEAR, r => r.Ticker);
    }
    return result;
  }, [preLiq, minAdtv, tier, sortConfig, sortMode, BEAR, firstDayPct]);

  const { isMobile, visibleRows, visibleCount, totalCount, sentinelRef } = useInfiniteRows(
    filtered,
    [sortConfig, sortMode, diffFilter, newSet, minAdtv, fundOnly, tier, firstDayPct]
  );

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const displayRows = isMobile
    ? visibleRows
    : filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  // No chart until a row is clicked — the top chart used to default to the
  // first row, which read as "this stock matters most" when it only meant
  // "this one sorted first".
  const activeTicker = selectedTicker;
  const scanMarkers = useMemo(() => {
    if (!activeTicker) return { firstSeen: null, reentries: [] };
    const match = sepaHistory.tickers.find(t => t.ticker === activeTicker);
    return markersFromSetupStarts(match);
  }, [activeTicker]);

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <PageHeader
          title="SEPA Trend Template"
          subtitle="Minervini Trend Template 8 ข้อ"
          count={filtered.length}
          updatedAt={formatThaiDate(getScanGeneratedAt('sepa'))}
          total={sepaData.length}
        />
        <div className="flex items-center gap-3">
          <ReportCardButton scanKey="sepa" />
          <ExportCSVButton data={withTierColumns(filtered)} filename="sepa_trend_template.csv" />
          <ModeToggle mode={mode} onChange={setMode} />
        </div>
      </div>
      <Link href="/vcp-review" className="inline-block text-[13px] text-[#7dd3fc] hover:underline" data-testid="sepa-vcp-link">ตรวจ VCP → VCP Review</Link>
      <StaleDataBanner generatedAt={getScanGeneratedAt('sepa')} />
      <ScanWarningBanner scanKey="sepa" label="SEPA" />
      <ReportCardBar scanKey="sepa" data={reportBar} />

      {mode === 'history' ? (
        <ScanHistoryView data={sepaHistory} />
      ) : (
      <>
      <FilterBar>
        <button
          onClick={handleFundOnlyToggle}
          title="เฉพาะ Fundamental_Pass = true · หุ้นที่ไม่มีข้อมูลงบ (null) จะถูกซ่อนเมื่อเปิด"
          className={`px-2.5 py-1 rounded-lg text-label font-medium transition-all border ${
            fundOnly
              ? 'bg-[#7F77DD]/15 text-[#7F77DD] border-[#7F77DD]/30'
              : 'bg-white/[0.04] text-white/35 border-white/[0.06] hover:text-white/60'
          }`}
        >
          F+ เท่านั้น ({FUND_PASS_COUNT})
        </button>
        <Divider />
        <label className="flex items-center gap-2">
          <span className="text-[10px] text-white/30 uppercase tracking-wider">เรียงตาม</span>
          <select
            value={sortConfig ? 'column' : sortMode}
            onChange={e => handleSortModeChange(e.target.value as SortMode)}
            className="bg-[#13161e] border border-white/[0.09] rounded-lg px-2 py-1 text-[12px] text-white/70 outline-none focus:border-white/25 [color-scheme:dark] cursor-pointer"
          >
            {sortConfig && <option value="column" disabled>เรียงตามหัวคอลัมน์</option>}
            {(Object.keys(SORT_LABELS) as SortMode[]).map(m => (
              <option key={m} value={m}>{SORT_LABELS[m]}</option>
            ))}
          </select>
        </label>
        <Divider />
        <ScanDiffChips scanName="sepa" filter={diffFilter} onChange={handleDiffFilterChange} />
        <Divider />
        <AdtvFilter value={minAdtv} counts={liqCounts} onChange={handleAdtvChange} windowDays={50} />
        <div className="flex items-center gap-1.5 flex-wrap" data-testid="sepa-tier">
          {TIER_FILTERS.map(k => (
            <button
              key={k}
              onClick={() => handleTierChange(k)}
              title={TIER_TITLES[k]}
              className={`px-2.5 py-1 rounded-lg text-label font-medium transition-all border ${
                tier === k
                  ? 'bg-[#7F77DD]/15 text-[#7F77DD] border-[#7F77DD]/30'
                  : 'bg-white/[0.04] text-white/35 border-white/[0.06] hover:text-white/60'
              }`}
            >
              {TIER_LABELS[k]} ({tierCounts[k]})
            </button>
          ))}
        </div>
        <div className="basis-full flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/35">
          <span className="text-white/25">
            Score เฟส 1 = RS 50% + Fundamental 20% + ใกล้ 52W High 30% (ไม่มีข้อมูลงบ → ตัด Fundamental แล้วเกลี่ยเป็น 62.5/37.5) · ไม่รวมสภาพคล่อง · คำนวณในเบราว์เซอร์
          </span>
        </div>
      </FilterBar>

      {diffFilter === 'dropped' ? (
        <DroppedTickersList scanName="sepa" />
      ) : (
      <div className="space-y-4">
      {BEAR && sepaData.some(s => BEAR.badges.has(s.Ticker.toUpperCase())) && (
        <p className="text-[13px] text-white/55" data-testid="sepa-bear-note">{badgeNote(BEAR)}</p>
      )}
      <MobileScanProgress shown={visibleCount} total={totalCount} />
      <TableWrap>
        <thead className="border-b border-white/[0.06] bg-white/[0.015]">
          {/* responsive: # รวมเข้า Symbol (sticky) · SMA50/SMA200/52W High ซ่อน ≤1200
              (ครอบ iPad Air) เก็บ Trend Template + RS ที่เป็นหัวใจ SEPA · strip ใน expand */}
          <tr>
            <SortableTh sortKey="Ticker" currentSort={sortConfig} onSort={handleSort}>Symbol</SortableTh>
            <SortableTh right sortKey="__score" currentSort={sortConfig} onSort={handleSort}>Score</SortableTh>
            <SortableTh right sortKey="Price" currentSort={sortConfig} onSort={handleSort} title={livePriceTitle(pricesAt)}>Price</SortableTh>
            <Th right>Trend</Th>
            <SortableTh right sortKey="__days" currentSort={sortConfig} onSort={handleSort} title="วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ">Days</SortableTh>
            <SortableTh right sortKey="__firstday" currentSort={sortConfig} onSort={handleSort} title={FIRST_DAY_TIP}>จากวันแรก</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="SMA_50" currentSort={sortConfig} onSort={handleSort}>SMA 50</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="SMA_200" currentSort={sortConfig} onSort={handleSort}>SMA 200</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="52W_High" currentSort={sortConfig} onSort={handleSort}>52W High</SortableTh>
            <SortableTh right sortKey="%_From_High" currentSort={sortConfig} onSort={handleSort}>% From High</SortableTh>
            <Th className="hidden min-[1367px]:table-cell">Trend Template</Th>
            <SortableTh sortKey="__vcp" currentSort={sortConfig} onSort={handleSort}>VCP</SortableTh>
            <SortableTh right sortKey="VCP_ToPivot" currentSort={sortConfig} onSort={handleSort}>ถึง Pivot</SortableTh>
            <SortableTh right className="hidden min-[1367px]:table-cell" sortKey="RS_Rating" currentSort={sortConfig} onSort={handleSort}>RS Rating</SortableTh>
          </tr>
        </thead>
        <tbody>
          {displayRows.map((s, idx) => {
            const globalIndex = isMobile ? idx : (safePage - 1) * pageSize + idx;
            const isActive = activeTicker === s.Ticker;
            // ค่าว่าง / NaN → "—" (ไม่ throw · ไม่โชว์ NaN) · สีเทาเมื่อไม่มีค่า
            const sma50 = toNum(s.SMA_50), sma200 = toNum(s.SMA_200), fromHigh = toNum(s['%_From_High']);
            const maCls = (ma: number | null) => (ma == null ? 'text-white/25' : s.Price > ma ? 'text-[#1D9E75]' : 'text-[#E24B4A]');
            return (
              <React.Fragment key={s.Ticker}>
              <tr
                onClick={() => setSelectedTicker(activeTicker === s.Ticker ? null : s.Ticker)}
                className={`border-b border-white/[0.04] transition-colors cursor-pointer ${
                  isActive ? 'bg-emerald-500/10 border-l-4 border-l-emerald-500 font-medium' : 'hover:bg-white/[0.02]'
                }`}
              >
                <Td>
                  <div className="flex items-center gap-2">
                    <span className="text-white/25 tabular-nums text-[11px] shrink-0">{globalIndex + 1}</span>
                    <div className={`font-bold ${isActive ? 'text-emerald-400' : 'text-white'}`}>
                      {s.Ticker}
                      <TierBadge tier={TIERS.get(s.Ticker)} />
                      <FundamentalBadge pass={s.Fundamental_Pass} />
                      {newSet.has(s.Ticker) && <NewBadge />}
                      {BEAR?.badges.has(s.Ticker.toUpperCase()) && (
                        <span
                          className="ml-1.5 inline-block align-middle text-[12px] font-semibold px-1.5 py-0.5 rounded-md bg-[#e76624]/15 text-[#fdba74] border border-[#e76624]/35 whitespace-nowrap"
                          title={badgeTitle(BEAR.badges.get(s.Ticker.toUpperCase())!, BEAR)}
                          data-testid="sepa-bear-badge"
                        >
                          {badgeText(BEAR.badges.get(s.Ticker.toUpperCase())!, BEAR)}
                        </span>
                      )}
                      <NewsFlagBadges ticker={s.Ticker} className="ml-1.5" />
                    </div>
                    <AddMyStockButton ticker={s.Ticker} />
                    {isActive && <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">กำลังดูอยู่</span>}
                  </div>
                  <AdtvCaption adtvMb={s['ADTV(MB)']} />
                  <SectorChip ticker={s.Ticker} />
                </Td>
              <Td right mono><ScoreCell ticker={s.Ticker} /></Td>
              <Td right mono>
                <LivePriceCell jsonPrice={s.Price} livePrice={priceMap[s.Ticker]} fetchDone={fetchDone} />
              </Td>
              <Td right>
                <div className="flex justify-end"><TrendSparkline data={sparklineMap[s.Ticker]} /></div>
              </Td>
              <Td right mono>
                <span className="text-white/60">{daysInScan('sepa', s.Ticker) ?? 1}</span>
              </Td>
              <Td right mono>
                <FirstDayCell first={firstDayByTicker.get(s.Ticker) ?? null} pct={firstDayPct(s)} />
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">
                <span className={maCls(sma50)}>{fmtOrDash(s.SMA_50)}</span>
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">
                <span className={maCls(sma200)}>{fmtOrDash(s.SMA_200)}</span>
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">{fmtOrDash(s['52W_High'])}</Td>
              <Td right mono>
                <span className={fromHigh == null ? 'text-white/25' : fromHigh >= -5 ? 'text-[#1D9E75]' : fromHigh >= -10 ? 'text-[#EF9F27]' : 'text-white/50'}>
                  {fmtOrDash(s['%_From_High'], 1, '%')}
                </span>
              </Td>
              <Td className="hidden min-[1367px]:table-cell"><TrendTemplateChecks entry={s} /></Td>
              <Td><VcpCell entry={s} /></Td>
              <Td right mono><ToPivotCell value={vcp(s).VCP_ToPivot} /></Td>
              <Td right mono className="hidden min-[1367px]:table-cell"><RSBar score={s.RS_Rating} /></Td>
            </tr>
            {activeTicker === s.Ticker && (
              <tr key={`${s.Ticker}-chart`} className="bg-black/20 border-b border-white/[0.04]">
                <td colSpan={14} className="p-4">
                  <div className="bg-[#13161e] border border-emerald-500/25 rounded-xl p-4 shadow-xl space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/[0.06] pb-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h2 className="text-[18px] font-extrabold text-white tracking-wide">{s.Ticker}</h2>
                        <span className="text-[11.5px] text-white/40">Technical Chart (SEPA Trend Template)</span>
                        {scanMarkers.firstSeen && (
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1">
                            <span>📍 เจอครั้งแรก:</span>
                            <span>{formatThaiDate(scanMarkers.firstSeen)}</span>
                          </span>
                        )}
                        {scanMarkers.reentries.length > 0 && (
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 flex items-center gap-1">
                            <span>🔄 เจอใหม่:</span>
                            <span>{formatThaiDate(scanMarkers.reentries[scanMarkers.reentries.length - 1])}</span>
                          </span>
                        )}
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); setSelectedTicker(null); }}
                        className="text-[11px] font-medium text-white/50 hover:text-white px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
                      >
                        ปิดกราฟ
                      </button>
                    </div>
                    {/* คอลัมน์รองที่ซ่อน ≤1200 (iPad Air) — โชว์ตรงนี้แทน */}
                    <div className="min-[1201px]:hidden flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] border-b border-white/[0.06] pb-3">
                      <span className="text-white/40">SMA 50: <span className={`tabular-nums font-semibold ${maCls(sma50)}`}>{fmtOrDash(s.SMA_50)}</span></span>
                      <span className="text-white/40">SMA 200: <span className={`tabular-nums font-semibold ${maCls(sma200)}`}>{fmtOrDash(s.SMA_200)}</span></span>
                      <span className="text-white/40">52W High: <span className="tabular-nums font-semibold text-white/80">{fmtOrDash(s['52W_High'])}</span></span>
                      <span className="text-white/40">RS: <span className="tabular-nums font-semibold" style={{ color: rsColor(s.RS_Rating) }}>{s.RS_Rating}</span></span>
                      <span className="text-white/40 flex items-center gap-1.5">Trend Template: <TrendTemplateChecks entry={s} /></span>
                    </div>
                    <StockChart
                      ticker={s.Ticker}
                      height={340}
                      showEma10={true}
                      highlightDates={scanMarkers.firstSeen ? [scanMarkers.firstSeen] : undefined}
                      reentryDates={scanMarkers.reentries.length ? scanMarkers.reentries : undefined}
                    />
                  </div>
                </td>
              </tr>
            )}
            </React.Fragment>
          );
        })}
          {isMobile && visibleCount < totalCount && (
            <tr ref={sentinelRef}>
              <td colSpan={14} className="py-3 text-center text-[11px] text-white/25">
                กำลังโหลดเพิ่ม…
              </td>
            </tr>
          )}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={14} className="py-12 text-center text-[13px] text-white/25">
                ไม่พบหุ้นที่ตรงกับ filter
              </td>
            </tr>
          )}
        </tbody>
      </TableWrap>
      <p className="text-[10.5px] text-white/30 px-1 -mt-2">
        ป้ายจากข่าวแจ้งตลาด (SET) · งบออก ~X วัน เป็นค่าทำนายจากรอบเดียวกันของปีก่อน
      </p>

      {/* Pagination Controls for Desktop */}
      {!isMobile && filtered.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#13161e] border border-white/[0.08] px-4 py-3 rounded-xl">
          <p className="text-[12px] text-white/40">
            แสดง <span className="font-semibold text-white">{(safePage - 1) * pageSize + 1}</span> -{' '}
            <span className="font-semibold text-white">{Math.min(safePage * pageSize, filtered.length)}</span> จากทั้งหมด{' '}
            <span className="font-semibold text-white">{filtered.length}</span> รายการ
          </p>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                disabled={safePage === 1}
                className="px-3 py-1.5 rounded-lg text-[12px] font-medium bg-white/[0.05] text-white hover:bg-white/[0.1] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                ‹ ก่อนหน้า
              </button>

              <div className="flex items-center gap-1 px-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    className={`w-7 h-7 rounded-lg text-[11px] font-bold transition-all ${
                      p === safePage
                        ? 'bg-emerald-500 text-black shadow-md'
                        : 'bg-white/[0.04] text-white/60 hover:bg-white/[0.09] hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                disabled={safePage >= totalPages}
                className="px-3 py-1.5 rounded-lg text-[12px] font-medium bg-white/[0.05] text-white hover:bg-white/[0.1] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                ถัดไป ›
              </button>
            </div>
          )}
        </div>
      )}
      </div>
      )}
      </>
      )}
      <ScrollToTopButton />
    </div>
  );
}
