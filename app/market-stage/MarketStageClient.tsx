'use client';

import { useState, useMemo, useEffect, useRef, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { stageData, type StageEntry } from '@/lib/strategyData/stage';
import type { Week52 } from '@/lib/week52Data';
import { pendingOf, shownDays, shownStage } from '@/lib/stageConfirm';
import { StagePendingBadge } from '@/components/StagePendingBadge';
import { getScanGeneratedAt, hasScanKey } from '@/lib/scanGeneratedAt';
import StaleDataBanner from '@/components/StaleDataBanner';
import { formatThaiDate } from '@/lib/utils';
import { useLivePrices } from '@/lib/useLivePrices';
import { livePriceTitle } from '@/lib/priceSource';
import { useInfiniteRows } from '@/lib/useInfiniteRows';
import MobileScanProgress from '@/components/MobileScanProgress';
import ScrollToTopButton from '@/components/ScrollToTopButton';
import {
  stageCls, SectorChip, Th, Td, TableWrap, FilterBar, PageHeader, LivePriceCell, SortableTh, SortConfig,
  ExportCSVButton, AddMyStockButton,
} from '@/components/StrategyTable';
import StageSelect, { STAGE_ALL } from '@/components/StageSelect';
import Pagination from '@/components/Pagination';
import StockChart from '@/components/StockChart';
import dynamic from 'next/dynamic';
import ScanHistoryLoading from '@/components/ScanHistoryLoading';
import TrendSparkline from '@/components/TrendSparkline';
import { sparklineMap } from '@/lib/sparklineData';
import NewListingBadge from '@/components/NewListingBadge';
import StageRecentView from '@/components/StageRecentView';
import type { MarketStageRecentData } from '@/lib/marketStageRecentData';
import AssetTypeToggle from '@/components/AssetTypeToggle';
import { compareNullLast } from '@/lib/sepaTier';
import { parseAssetType, matchesAssetType, countByAssetType, DEFAULT_ASSET_TYPE, type AssetType } from '@/lib/fundFilter';
import React from 'react';
import { isBothUp } from '@/lib/stageCompare';
import { BothUpButton, parseTf, TimeframeSwitch } from './StageSwitches';

// รายสัปดาห์ (และ weinstein.json) โหลดเมื่อกดเท่านั้น
const WeeklyStageView = dynamic(() => import('./WeeklyStageView'), { loading: () => <ScanHistoryLoading /> });

// IPO = ข้อมูลยังไม่พอคำนวณ stage (หุ้นจดทะเบียนใหม่) · ท้ายสุด
// Stage-change history (data/scans/*_transitions.json) is only needed by the "ย้อนหลัง" tab: it lives in
// its own chunk, fetched on demand (and warmed up when the pointer reaches the toggle).
const MarketStageHistoryView = dynamic(() => import('@/components/MarketStageHistoryView'), { loading: () => <ScanHistoryLoading /> });
const preloadHistoryView = () => { void import('@/components/MarketStageHistoryView'); };

const ALL_STAGES = ['S.Bull', 'Bull', 'Accumulation', 'Recovery', 'Warning', 'Distribution', 'Bear', 'UNKNOWN', 'IPO'];

const STAGE_ORDER: Record<string, number> = {
  'S.Bull': 0,
  'Bull': 1,
  'Accumulation': 2,
  'Recovery': 3,
  'Warning': 4,
  'Bear': 5,
  'Distribution': 6,
  'UNKNOWN': 7,
  'IPO': 8,
};

const PAGE_SIZE = 20;
const SORT_KEYS = ['Ticker', 'Price', 'Stage', 'Bar_Count', 'EMA50', 'EMA200', '52W_FromHigh', 'ADTV(MB)'];

// 52W H/L comes from the same weinstein.json the weekly view reads (engine: rolling 252-day
// max High / min Low) · the server cuts it to [high, low] per ticker (lib/week52Data.ts)
const WEEK52_SORT_KEY = '52W_FromHigh';
const pctFromHigh = (week52: Week52, ticker: string, price: number): number | null => {
  const w = week52[ticker];
  return w && price > 0 ? ((price - w[0]) / w[0]) * 100 : null;
};

// Tabs: เพิ่งเปลี่ยน (default · market_stage_transitions.json ตัดตอน build) · ทั้งหมด (รายชื่อเต็มแบบเดิม) · ย้อนหลัง (เดิม)
// ตัวนับ "เข้าใหม่วันนี้ / หลุดวันนี้" เดิม (market_stage_diff.json) ขึ้น 0 เสมอ เพราะลิสต์มีหุ้นทุกตัว → เลิกใช้ในหน้านี้
// (ไฟล์ + lib/scanDiff ยังอยู่ ไม่ลบ)
type MsMode = 'recent' | 'today' | 'history';
const MODE_LABEL: Record<MsMode, string> = { recent: 'เพิ่งเปลี่ยน', today: 'ทั้งหมด', history: 'ย้อนหลัง' };

function ModeTabs({ mode, onChange }: { mode: MsMode; onChange: (m: MsMode) => void }) {
  return (
    <div className="flex items-center gap-0.5 bg-[#13161e] border border-white/[0.07] rounded-xl p-0.5" data-testid="ms-tabs">
      {(Object.keys(MODE_LABEL) as MsMode[]).map(m => (
        <button
          key={m}
          data-mode={m}
          onClick={() => onChange(m)}
          {...(m === 'history' ? { onPointerEnter: preloadHistoryView, onFocus: preloadHistoryView, onTouchStart: preloadHistoryView } : {})}
          className={`px-3 py-1.5 rounded-lg text-label font-medium transition-colors whitespace-nowrap ${
            mode === m ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70'
          }`}
        >
          {MODE_LABEL[m]}
        </button>
      ))}
    </div>
  );
}

interface Props { recent: MarketStageRecentData; week52: Week52; weekly: Record<string, string> }

export default function MarketStageClient(props: Props) {
  return (
    <Suspense fallback={null}>
      <TimeframeView {...props} />
    </Suspense>
  );
}

function TimeframeView(props: Props) {
  return parseTf(useSearchParams().get('tf')) === 'week' ? <WeeklyStageView /> : <MarketStageContent {...props} />;
}

// Same layout/colors as the 52w H/L cell of the weekly view: High (red) over Low (green).
function Week52Cell({ week52, ticker, price }: { week52: Week52; ticker: string; price: number }) {
  const w = week52[ticker];
  if (!w) return <span className="text-white/40">—</span>;
  const pct = pctFromHigh(week52, ticker, price);
  return (
    <div
      className="flex flex-col items-end leading-tight text-label"
      title={pct != null ? `ห่างจาก 52W High ${pct.toFixed(1)}%` : undefined}
    >
      <span className="text-[#E24B4A]">{w[0].toFixed(2)}</span>
      <span className="text-[#1D9E75]">{w[1].toFixed(2)}</span>
    </div>
  );
}

function MarketStageContent({ recent, week52, weekly }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawStage = searchParams.get('stage');
  const stage = rawStage && ALL_STAGES.includes(rawStage) ? rawStage : STAGE_ALL;
  const requestedPage = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  // ?type=stock|fund|all - default stock (กองทุน/REIT ซ่อน) is dropped from the URL like the other defaults.
  const assetType = parseAssetType(searchParams.get('type'));
  // ?sort=<column>&dir=asc|desc - anything invalid/missing = default sort.
  const rawSort = searchParams.get('sort');
  const rawDir = searchParams.get('dir');
  const sortKey = rawSort && SORT_KEYS.includes(rawSort) && (rawDir === 'asc' || rawDir === 'desc') ? rawSort : null;
  const sortDir = rawDir === 'asc' ? 'asc' : 'desc';
  // Memoized on the strings so it stays referentially stable for useInfiniteRows' resetDeps.
  const sortConfig = useMemo<SortConfig>(() => (sortKey ? { key: sortKey, dir: sortDir } : null), [sortKey, sortDir]);

  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [mode, setMode] = useState<MsMode>('recent');
  const { priceMap, fetchDone, fetchedAt: pricesAt } = useLivePrices(stageData.map(s => s.Ticker));
  // Stage ที่แสดง / กรอง / เรียง = ค่ายืนยัน (แบบ D) · ไม่มีฟิลด์ = ค่าดิบ · Stage_Raw เก็บค่าดิบไว้ใน CSV
  const msRows = useMemo(() => stageData.map(s => ({
    ...s, Stage: shownStage(s) ?? s.Stage, Bar_Count: shownDays(s) ?? s.Bar_Count, Stage_Raw: s.Stage,
  })), []);
  const stageByTicker = useMemo(() => new Map(stageData.map(s => [s.Ticker, s])), []);
  const stageOf = useCallback((t: string) => {
    const s = stageByTicker.get(t);
    return s ? { days: shownDays(s), adtv: s['ADTV(MB)'] ?? null, pending: pendingOf(s) } : null;
  }, [stageByTicker]);
  const tableTopRef = useRef<HTMLDivElement>(null);

  // stage + page live in the URL (?stage=&page=) so a refresh / shared link
  // lands on the same view; defaults are dropped to keep the URL clean.
  function setParams(next: { stage?: string; page?: number; sort?: SortConfig; type?: AssetType; up?: boolean }) {
    const params = new URLSearchParams(searchParams.toString());
    if (next.sort !== undefined) {
      if (next.sort) {
        params.set('sort', next.sort.key);
        params.set('dir', next.sort.dir);
      } else {
        params.delete('sort');
        params.delete('dir');
      }
    }
    if (next.stage !== undefined) {
      if (next.stage === STAGE_ALL) params.delete('stage');
      else params.set('stage', next.stage);
    }
    if (next.type !== undefined) {
      if (next.type === DEFAULT_ASSET_TYPE) params.delete('type');
      else params.set('type', next.type);
    }
    if (next.up !== undefined) {
      if (next.up) params.set('up', '1');
      else params.delete('up');
    }
    if (next.page !== undefined) {
      if (next.page <= 1) params.delete('page');
      else params.set('page', String(next.page));
    }
    const qs = params.toString();
    router.replace(qs ? `/market-stage?${qs}` : '/market-stage', { scroll: false });
  }

  // Any change to what's listed or its order goes back to page 1.
  const handleSort = (key: string) => {
    const prev = sortConfig;
    const next: SortConfig = prev?.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' };
    setParams({ sort: next, page: 1 });
  };
  const handleStage = (s: string) => setParams({ stage: s, page: 1 });
  const handleAssetType = (t: AssetType) => setParams({ type: t, page: 1 });

  const bothUp = searchParams.get('up') === '1';
  const upRows = useMemo(() => msRows.filter(s => isBothUp(s.Stage, weekly[s.Ticker])), [msRows, weekly]);
  const diffRows = bothUp ? upRows : msRows;
  // N นับหลังตัวกรองอื่น (ประเภท + Stage)
  const bothUpCount = upRows.filter(s => matchesAssetType(s.Ticker, assetType) && (stage === STAGE_ALL || s.Stage === stage)).length;
  // หุ้น / กองทุน & REIT / ทั้งหมด: counts after the both-up + stage filters;
  // stage counts after both-up + type, so both dropdowns match what they'd show.
  const typeRows = useMemo(() => diffRows.filter(s => matchesAssetType(s.Ticker, assetType)), [diffRows, assetType]);
  const typeCounts = useMemo(
    () => countByAssetType(diffRows.filter(s => stage === STAGE_ALL || s.Stage === stage).map(s => s.Ticker)),
    [diffRows, stage]
  );
  const stageCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const s of typeRows) c[s.Stage] = (c[s.Stage] ?? 0) + 1;
    return c;
  }, [typeRows]);

  const filtered = useMemo(() => {
    let result = typeRows.filter(s => stage === STAGE_ALL || s.Stage === stage);
    if (sortConfig?.key === WEEK52_SORT_KEY) {
      // % from 52W High - tickers without 52W data stay last in both directions.
      result = result.sort((a, b) => {
        const aVal = pctFromHigh(week52, a.Ticker, a.Price);
        const bVal = pctFromHigh(week52, b.Ticker, b.Price);
        if (aVal == null && bVal == null) return 0;
        if (aVal == null) return 1;
        if (bVal == null) return -1;
        return sortConfig.dir === 'asc' ? aVal - bVal : bVal - aVal;
      });
    } else if (sortConfig) {
      result = result.sort((a, b) => {
        const aVal = (a as any)[sortConfig.key] || 0;
        const bVal = (b as any)[sortConfig.key] || 0;
        if (sortConfig.key === 'Stage') {
          const soA = STAGE_ORDER[a.Stage] ?? 99;
          const soB = STAGE_ORDER[b.Stage] ?? 99;
          return sortConfig.dir === 'asc' ? soA - soB : soB - soA;
        }
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortConfig.dir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        // null (เช่น EMA200 ของหุ้น IPO) อยู่ท้ายเสมอ ทั้ง asc / desc
        const num = (r: StageEntry) => {
          const v = (r as unknown as Record<string, unknown>)[sortConfig.key];
          return typeof v === 'number' ? v : null;
        };
        return compareNullLast(num(a), num(b), sortConfig.dir);
      });
    } else {
      result = result.sort((a, b) => {
        const so = (STAGE_ORDER[a.Stage] ?? 99) - (STAGE_ORDER[b.Stage] ?? 99);
        if (so !== 0) return so;
        return b.Bar_Count - a.Bar_Count;
      });
    }
    return result;
  }, [typeRows, stage, sortConfig, week52]);

  // Desktop: pages of 20 over the full filtered+sorted list (an out-of-range
  // ?page= shows the last page). Mobile keeps its infinite-scroll batches.
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const pageStart = (page - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(pageStart, pageStart + PAGE_SIZE);

  useEffect(() => {
    if (requestedPage !== page) setParams({ page });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedPage, page]);

  const goToPage = (p: number) => {
    setParams({ page: p });
    tableTopRef.current?.scrollIntoView({ block: 'start' });
  };

  const { isMobile, visibleRows, visibleCount, totalCount, sentinelRef } = useInfiniteRows(
    filtered,
    [stage, sortConfig, assetType, bothUp]
  );
  const displayRows = isMobile ? visibleRows : pageRows;
  const rowOffset = isMobile ? 0 : pageStart;

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <PageHeader
          title="Market Stage"
          subtitle="Wyckoff/Weinstein Stage Analysis"
          count={filtered.length}
          updatedAt={formatThaiDate(getScanGeneratedAt('market_stage'))}
          total={stageData.length}
        />
        <div className="flex items-center gap-3">
          {mode === 'today' && <ExportCSVButton data={filtered.map(s => ({ ...s, Weekly_Stage: weekly[s.Ticker] ?? '' }))} filename="market_stage.csv" />}
          <ModeTabs mode={mode} onChange={setMode} />
        </div>
      </div>
      <TimeframeSwitch tf="day" />
      <StaleDataBanner generatedAt={getScanGeneratedAt('market_stage')} missing={!hasScanKey('market_stage')} />

      {mode === 'history' ? (
        <MarketStageHistoryView />
      ) : mode === 'recent' ? (
        <StageRecentView data={recent} stageOf={stageOf} />
      ) : (
      <>
      <FilterBar>
        <AssetTypeToggle value={assetType} counts={typeCounts} onChange={handleAssetType} />
        <BothUpButton n={bothUpCount} on={bothUp} onToggle={() => setParams({ up: !bothUp, page: 1 })} />
        <span className="text-[10px] text-white/20 uppercase tracking-wider flex-shrink-0">Stage</span>
        <StageSelect
          stages={ALL_STAGES}
          counts={stageCounts}
          totalCount={typeRows.length}
          value={stage}
          onChange={handleStage}
        />
        {stage !== STAGE_ALL && (
          <button
            onClick={() => handleStage(STAGE_ALL)}
            className="text-label text-white/25 hover:text-white/60 transition-colors"
          >
            ล้างทั้งหมด
          </button>
        )}
      </FilterBar>

      <MobileScanProgress shown={visibleCount} total={totalCount} />
      <div ref={tableTopRef} className="scroll-mt-4" />
      <TableWrap>
        <thead className="border-b border-white/[0.06] bg-white/[0.015]">
          {/* responsive: # รวมเข้า Symbol (sticky) · EMA50/EMA200 ซ่อน ≤1200 (ครอบ iPad Air)
              เก็บ Stage + Days In Stage ที่เป็นหัวใจของหน้านี้ · strip ใน expand */}
          <tr>
            <SortableTh sortKey="Ticker" currentSort={sortConfig} onSort={handleSort}>Symbol</SortableTh>
            <SortableTh right sortKey="Price" currentSort={sortConfig} onSort={handleSort} title={livePriceTitle(pricesAt)}>Price</SortableTh>
            <Th right>Trend</Th>
            <SortableTh sortKey="Stage" currentSort={sortConfig} onSort={handleSort}>Stage</SortableTh>
            <Th>รายสัปดาห์</Th>
            <SortableTh right sortKey="Bar_Count" currentSort={sortConfig} onSort={handleSort}>Days In Stage</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="EMA50" currentSort={sortConfig} onSort={handleSort}>EMA50</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="EMA200" currentSort={sortConfig} onSort={handleSort}>EMA200</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey={WEEK52_SORT_KEY} currentSort={sortConfig} onSort={handleSort}>52w H/L</SortableTh>
            <SortableTh right sortKey="ADTV(MB)" currentSort={sortConfig} onSort={handleSort}>ADTV (MB)</SortableTh>
          </tr>
        </thead>
        <tbody>
          {displayRows.map((s, i) => (
            <React.Fragment key={s.Ticker}>
            <tr
              onClick={() => setSelectedTicker(selectedTicker === s.Ticker ? null : s.Ticker)}
              className={`border-b border-white/[0.04] transition-colors cursor-pointer ${
                selectedTicker === s.Ticker ? 'bg-white/[0.08]' : 'hover:bg-white/[0.025]'
              }`}
            >
              <Td>
                <div className="flex items-center gap-2 font-bold text-white">
                  <span className="text-white/25 tabular-nums text-[11px] font-normal shrink-0">{rowOffset + i + 1}</span>
                  {s.Ticker}
                  <AddMyStockButton ticker={s.Ticker} />
                  <NewListingBadge ticker={s.Ticker} />
                </div>
                <SectorChip ticker={s.Ticker} />
              </Td>
              <Td right mono>
                <LivePriceCell jsonPrice={s.Price} livePrice={priceMap[s.Ticker]} fetchDone={fetchDone} />
              </Td>
              <Td right>
                <div className="flex justify-end"><TrendSparkline data={sparklineMap[s.Ticker]} /></div>
              </Td>
              <Td>
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${stageCls(s.Stage)}`}>
                  {s.Stage}
                </span>
                <StagePendingBadge pending={pendingOf(s)} className="ml-1" />
              </Td>
              <Td>
                <span className="text-[13px] text-white/70 whitespace-nowrap" data-col="other-tf">{weekly[s.Ticker] ?? '—'}</span>
              </Td>
              <Td right mono>
                <span className="text-white/60">{s.Bar_Count != null ? s.Bar_Count : '-'} วัน</span>
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">
                <span className={s.Price > (s.EMA50 || 0) ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}>
                  {s.EMA50 != null ? s.EMA50.toFixed(2) : '-'}
                </span>
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">
                <span className={s.Price > (s.EMA200 || 0) ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}>
                  {s.EMA200 != null ? s.EMA200.toFixed(2) : '-'}
                </span>
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">
                <Week52Cell week52={week52} ticker={s.Ticker} price={s.Price} />
              </Td>
              <Td right mono>{s['ADTV(MB)'] != null ? s['ADTV(MB)'].toFixed(0) : '-'}</Td>
            </tr>
            {selectedTicker === s.Ticker && (
              <tr key={`${s.Ticker}-chart`} className="bg-black/20 border-b border-white/[0.04]">
                <td colSpan={10} className="p-4">
                  <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-4 shadow-lg relative">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-baseline gap-2">
                        <h2 className="text-[16px] font-bold text-white tracking-wide">{s.Ticker}</h2>
                        <span className="text-label text-white/40">EMA10 / EMA50 / EMA200</span>
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); setSelectedTicker(null); }}
                        className="text-label text-white/40 hover:text-white px-2 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors"
                      >
                        ปิดกราฟ
                      </button>
                    </div>
                    {/* คอลัมน์รองที่ซ่อน ≤1200 (iPad Air) — โชว์ตรงนี้แทน */}
                    <div className="min-[1201px]:hidden flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] border-b border-white/[0.06] pb-3 mb-3">
                      <span className="text-white/40">EMA50: <span className={`tabular-nums font-semibold ${s.EMA50 != null && s.Price > s.EMA50 ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}`}>{s.EMA50 != null ? s.EMA50.toFixed(2) : '-'}</span></span>
                      <span className="text-white/40">EMA200: <span className={`tabular-nums font-semibold ${s.EMA200 != null && s.Price > s.EMA200 ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}`}>{s.EMA200 != null ? s.EMA200.toFixed(2) : '-'}</span></span>
                      <span className="text-white/40">52w H/L: <span className="tabular-nums font-semibold">{week52[s.Ticker] ? <><span className="text-[#E24B4A]">{week52[s.Ticker][0].toFixed(2)}</span> / <span className="text-[#1D9E75]">{week52[s.Ticker][1].toFixed(2)}</span></> : <span className="text-white/40">—</span>}</span></span>
                    </div>
                    <StockChart ticker={s.Ticker} height={350} showEma10={true} stageMarker={true} defaultTimeframe="1Y" />
                    <p className="text-[10px] text-white/25 mt-2 leading-relaxed">
                      📍 หมุดสีชมพู = วันแรกที่ status เปลี่ยนมาเป็น {s.Stage} (คำนวณจากราคาย้อนหลังทีละแท่ง)
                      {s.Stage === 'Bull' && (
                        <> · หมายเหตุ: ตัวเลข {s.Bar_Count} วันในตารางนับรวมช่วง S.Bull ก่อนหน้าด้วย หมุดจึงอาจไม่ตรงกัน</>
                      )}
                    </p>
                  </div>
                </td>
              </tr>
            )}
            </React.Fragment>
          ))}
          {isMobile && visibleCount < totalCount && (
            <tr ref={sentinelRef}>
              <td colSpan={10} className="py-3 text-center text-[11px] text-white/25">
                กำลังโหลดเพิ่ม…
              </td>
            </tr>
          )}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={10} className="py-12 text-center text-[13px] text-white/25">
                ไม่พบหุ้นที่ตรงกับ filter
              </td>
            </tr>
          )}
        </tbody>
      </TableWrap>
      {!isMobile && totalPages > 1 && (
        <div className="flex flex-col items-center gap-1">
          <Pagination page={page} totalPages={totalPages} onChange={goToPage} />
          <span className="text-[11px] text-white/35 tabular-nums">
            แสดง {pageStart + 1}–{pageStart + pageRows.length} จาก {filtered.length}
          </span>
        </div>
      )}
      </>
      )}
      <ScrollToTopButton />
    </div>
  );
}
