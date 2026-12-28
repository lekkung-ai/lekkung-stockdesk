'use client';

// มุมมองรายสัปดาห์ของ /market-stage (เนื้อหาเดิมของ /stage-analysis) · โหลดเป็น chunk แยกพร้อม weinstein.json ตอนกดรายสัปดาห์
import { useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { weinsteinData } from '@/lib/strategyData/weinstein';
import { getScanGeneratedAt, hasScanKey } from '@/lib/scanGeneratedAt';
import StaleDataBanner from '@/components/StaleDataBanner';
import { formatThaiDate } from '@/lib/utils';
import { useLivePrices } from '@/lib/useLivePrices';
import { livePriceTitle } from '@/lib/priceSource';
import { useInfiniteRows } from '@/lib/useInfiniteRows';
import MobileScanProgress from '@/components/MobileScanProgress';
import ScrollToTopButton from '@/components/ScrollToTopButton';
import {
  SectorChip, Th, Td, TableWrap, FilterBar, SliderField, Divider, PageHeader, LivePriceCell, SortableTh, SortConfig,
  formatPE, ExportCSVButton, AddMyStockButton,
} from '@/components/StrategyTable';
import StockChart from '@/components/StockChart';
import dynamic from 'next/dynamic';
import ScanHistoryLoading from '@/components/ScanHistoryLoading';
import ModeToggle from '@/components/ModeToggle';
import TrendSparkline from '@/components/TrendSparkline';
import { sparklineMap } from '@/lib/sparklineData';
import ScanDiffChips, { DiffFilter } from '@/components/ScanDiffChips';
import DroppedTickersList from '@/components/DroppedTickersList';
import NewBadge from '@/components/NewBadge';
import { getScanDiff } from '@/lib/scanDiff';
import AssetTypeToggle from '@/components/AssetTypeToggle';
import { parseAssetType, matchesAssetType, countByAssetType, DEFAULT_ASSET_TYPE, type AssetType } from '@/lib/fundFilter';
import { compareNullLast } from '@/lib/sepaTier';
import NewListingBadge from '@/components/NewListingBadge';
import { stageData } from '@/lib/strategyData/stage';
import { shownStage } from '@/lib/stageConfirm';
import { stageCls } from '@/components/StrategyTable';
import { isBothUp } from '@/lib/stageCompare';
import { BothUpButton, TimeframeSwitch } from './StageSwitches';
import React from 'react';

// Stage-change history (data/scans/*_transitions.json) is only needed by the "ย้อนหลัง" tab: it lives in
// its own chunk, fetched on demand (and warmed up when the pointer reaches the toggle).
const StageAnalysisHistoryView = dynamic(() => import('@/components/StageAnalysisHistoryView'), { loading: () => <ScanHistoryLoading /> });
const preloadHistoryView = () => { void import('@/components/StageAnalysisHistoryView'); };

const DAILY = new Map(stageData.map(s => [s.Ticker, shownStage(s) ?? s.Stage]));

export default function WeeklyStageView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // ?type=stock|fund|all (default stock = ไม่แสดงกองทุน/REIT) — อยู่ใน URL ให้ refresh / แชร์ลิงก์แล้วยังอยู่
  const assetType = parseAssetType(searchParams.get('type'));
  const bothUp = searchParams.get('up') === '1';
  const replace = (params: URLSearchParams) => router.replace(`/market-stage?${params.toString()}`, { scroll: false });
  const toggleBothUp = () => {
    const params = new URLSearchParams(searchParams.toString());
    if (bothUp) params.delete('up');
    else params.set('up', '1');
    replace(params);
  };
  const setAssetType = (t: AssetType) => {
    const params = new URLSearchParams(searchParams.toString());
    if (t === DEFAULT_ASSET_TYPE) params.delete('type');
    else params.set('type', t);
    replace(params);
  };
  const [stageFilter, setStageFilter] = useState<string>('All');
  const [rsMin, setRsMin] = useState(0);
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);
  const [mode, setMode] = useState<'today' | 'history'>('today');
  const [diffFilter, setDiffFilter] = useState<DiffFilter>('all');
  const newSet = useMemo(() => new Set(getScanDiff('stage-analysis')?.newTickers ?? []), []);
  const { priceMap, fetchDone, fetchedAt: pricesAt } = useLivePrices(weinsteinData.map(s => s.Ticker));

  const handleSort = (key: string) => {
    setSortConfig(prev => prev?.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' });
  };

  // ตัวกรองอื่นของหน้า (stage / RS / เข้าใหม่) ก่อน → นับ หุ้น/กองทุน/ทั้งหมด → แล้วค่อยกรองประเภท
  // RS: ค่าเริ่มต้น (0) แสดงทุกแถว · ตั้งค่ามากกว่า 0 แล้ว RS null (กองทุน) ไม่ผ่าน
  const preFiltered = useMemo(() => weinsteinData
    .filter(s => stageFilter === 'All' || s.Stage.includes(stageFilter))
    .filter(s => rsMin === 0 || (s.RS_Rating != null && s.RS_Rating >= rsMin))
    .filter(s => diffFilter !== 'new' || newSet.has(s.Ticker)),
  [stageFilter, rsMin, diffFilter, newSet]);
  const upOnly = useMemo(() => preFiltered.filter(s => isBothUp(DAILY.get(s.Ticker), s.Stage)), [preFiltered]);
  const base = bothUp ? upOnly : preFiltered;
  const bothUpCount = upOnly.filter(s => matchesAssetType(s.Ticker, assetType)).length;
  const typeCounts = useMemo(() => countByAssetType(base.map(s => s.Ticker)), [base]);

  const filtered = useMemo(() => {
    let result = base.filter(s => matchesAssetType(s.Ticker, assetType));

    if (sortConfig?.key === 'RS_Rating') {
      // RS null (กองทุน/REIT) อยู่ท้ายเสมอทั้ง asc/desc
      result = result.sort((a, b) => compareNullLast(a.RS_Rating, b.RS_Rating, sortConfig.dir));
    } else if (sortConfig) {
      result = result.sort((a, b) => {
        const aVal = (a as any)[sortConfig.key];
        const bVal = (b as any)[sortConfig.key];
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortConfig.dir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        // null (MA30 / Slope ของหุ้น IPO) อยู่ท้ายเสมอ ทั้ง asc / desc
        return compareNullLast(aVal, bVal, sortConfig.dir);
      });
    } else {
      // Default sort by Stage Rank (Breakout first, then 2), then RS
      result = result.sort((a, b) => {
        const getRank = (s: string) => {
            if (s.includes('Stage 2A')) return 1;
            if (s.includes('Stage 2')) return 2;
            if (s.includes('Stage 1')) return 3;
            if (s.includes('Stage 3')) return 4;
            return 5;
        }
        const rankA = getRank(a.Stage);
        const rankB = getRank(b.Stage);
        if (rankA !== rankB) return rankA - rankB;
        return compareNullLast(a.RS_Rating, b.RS_Rating, 'desc');
      });
    }
    return result;
  }, [base, assetType, sortConfig]);

  const { isMobile, visibleRows, visibleCount, totalCount, sentinelRef } = useInfiniteRows(
    filtered,
    [stageFilter, rsMin, sortConfig, diffFilter, newSet, assetType, bothUp]
  );
  const displayRows = isMobile ? visibleRows : filtered;

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <PageHeader
          title="Market Stage"
          subtitle="Stan Weinstein's Market Stages (Weekly 30-MA & 10-MA)"
          count={filtered.length}
          updatedAt={formatThaiDate(getScanGeneratedAt('weinstein'))}
          total={weinsteinData.length}
        />
        <div className="flex items-center gap-3">
          <ExportCSVButton data={filtered.map(s => ({ ...s, Daily_Stage: DAILY.get(s.Ticker) ?? '' }))} filename="stage_analysis.csv" />
          <ModeToggle mode={mode} onChange={setMode} onHistoryIntent={preloadHistoryView} todayLabel="ทั้งหมด" />
        </div>
      </div>
      <TimeframeSwitch tf="week" />
      <StaleDataBanner generatedAt={getScanGeneratedAt('weinstein')} missing={!hasScanKey('weinstein')} />

      {mode === 'history' ? (
        <StageAnalysisHistoryView />
      ) : (
      <>
      <FilterBar>
        <AssetTypeToggle value={assetType} counts={typeCounts} onChange={setAssetType} />
        <BothUpButton n={bothUpCount} on={bothUp} onToggle={toggleBothUp} />
        <Divider />
        <div className="flex flex-col gap-1.5 min-w-[120px]">
          <span className="text-label text-white/40 font-medium tracking-wide uppercase">Stage</span>
          <select
            value={stageFilter}
            onChange={e => setStageFilter(e.target.value)}
            className="bg-white/5 border border-white/10 rounded-md px-2 py-1 text-label text-white outline-none focus:border-white/20"
          >
            <option value="All" className="bg-[#13161e]">All Stages</option>
            <option value="Stage 2A" className="bg-[#13161e]">Stage 2A (Breakout)</option>
            <option value="Stage 2" className="bg-[#13161e]">Stage 2 (Advancing)</option>
            <option value="Stage 1" className="bg-[#13161e]">Stage 1 (Basing)</option>
            <option value="Stage 3" className="bg-[#13161e]">Stage 3 (Topping)</option>
            <option value="Stage 4" className="bg-[#13161e]">Stage 4 (Declining)</option>
          </select>
        </div>
        <Divider />
        <SliderField label="Min RS Rating" min={0} max={99} value={rsMin} onChange={setRsMin} />
        <Divider />
        <ScanDiffChips scanName="stage-analysis" filter={diffFilter} onChange={setDiffFilter} />
      </FilterBar>

      {diffFilter === 'dropped' ? (
        <DroppedTickersList scanName="stage-analysis" />
      ) : (
      <>
      <MobileScanProgress shown={visibleCount} total={totalCount} />
      <TableWrap>
        <thead className="border-b border-white/[0.06] bg-white/[0.015]">
          {/* responsive: # รวมเข้า Symbol (sticky) · 30-W MA/10-W Vol/ROE/52w H/L ซ่อน ≤1200
              (ครอบ iPad Air) เก็บ Stage + Slope% + RS ที่เป็นหัวใจ Weinstein · strip ใน expand */}
          <tr>
            <SortableTh sortKey="Ticker" currentSort={sortConfig} onSort={handleSort}>Symbol</SortableTh>
            <SortableTh right sortKey="Close" currentSort={sortConfig} onSort={handleSort} title={livePriceTitle(pricesAt)}>Price</SortableTh>
            <Th right>Trend</Th>
            <SortableTh right sortKey="Stage" currentSort={sortConfig} onSort={handleSort}>Stage</SortableTh>
            <Th right>รายวัน</Th>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="MA30" currentSort={sortConfig} onSort={handleSort}>30-W MA</SortableTh>
            <SortableTh right sortKey="Slope_4W_%" currentSort={sortConfig} onSort={handleSort}>Slope %</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="Vol10" currentSort={sortConfig} onSort={handleSort}>10-W Vol Avg</SortableTh>
            <SortableTh right sortKey="PE_Ratio" currentSort={sortConfig} onSort={handleSort}>P/E</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="ROE" currentSort={sortConfig} onSort={handleSort}>ROE</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="52W_High" currentSort={sortConfig} onSort={handleSort}>52w H/L</SortableTh>
            <SortableTh right sortKey="RS_Rating" currentSort={sortConfig} onSort={handleSort}>RS</SortableTh>
          </tr>
        </thead>
        <tbody>
          {displayRows.map((s, i) => (
            <React.Fragment key={s.Ticker}>
            <tr
              onClick={() => setSelectedTicker(selectedTicker === s.Ticker ? null : s.Ticker)}
              className={`border-b border-white/[0.04] transition-colors cursor-pointer ${
                selectedTicker === s.Ticker ? 'bg-white/[0.08]' : 'hover:bg-white/[0.02]'
              }`}
            >
              <Td>
                <div className="flex items-center gap-2 font-bold text-white">
                  <span className="text-white/25 tabular-nums text-[11px] font-normal shrink-0">{i + 1}</span>
                  {s.Ticker}
                  <AddMyStockButton ticker={s.Ticker} />
                  {newSet.has(s.Ticker) && <NewBadge />}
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
              <Td right mono>
                <span className={s.Stage.includes('2A') ? 'text-[#00BFFF] font-bold' : s.Stage.includes('Stage 2') ? 'text-[#1D9E75]' : s.Stage.includes('Stage 4') ? 'text-[#E24B4A]' : 'text-white/60'}>
                  {s.Stage}
                </span>
              </Td>
              <Td right>
                {DAILY.has(s.Ticker)
                  ? <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[13px] font-semibold ${stageCls(DAILY.get(s.Ticker)!)}`} data-col="other-tf">{DAILY.get(s.Ticker)}</span>
                  : <span className="text-white/40" data-col="other-tf">—</span>}
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">{s.MA30?.toFixed(2) || '-'}</Td>
              <Td right mono>
                {s['Slope_4W_%'] == null ? (
                  <span className="text-white/30">—</span>
                ) : (
                  <span className={s['Slope_4W_%'] > 1.0 ? 'text-[#1D9E75]' : s['Slope_4W_%'] < -1.0 ? 'text-[#E24B4A]' : 'text-white/60'}>
                    {s['Slope_4W_%'] > 0 ? '+' : ''}{s['Slope_4W_%'].toFixed(1)}%
                  </span>
                )}
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">
                <span className="text-white/70">
                  {s.Vol10 ? (s.Vol10).toLocaleString(undefined, { maximumFractionDigits: 0 }) : '-'}
                </span>
              </Td>
              <Td right mono>{formatPE(s.PE_Ratio)}</Td>
              <Td right mono className="hidden min-[1201px]:table-cell">
                <span className={(s.ROE ?? 0) > 0.15 ? 'text-[#1D9E75]' : 'text-white'}>
                  {s.ROE ? (s.ROE * 100).toFixed(1) + '%' : '-'}
                </span>
              </Td>
              <Td right mono className="hidden min-[1201px]:table-cell">
                <div className="flex flex-col items-end leading-tight text-label">
                  <span className="text-[#E24B4A]">{s['52W_High']?.toFixed(2) || '-'}</span>
                  <span className="text-[#1D9E75]">{s['52W_Low']?.toFixed(2) || '-'}</span>
                </div>
              </Td>
              <Td right mono>
                {s.RS_Rating == null ? (
                  <span className="text-white/25" title="กองทุน/REIT ไม่จัดอันดับ RS">—</span>
                ) : (
                <span className={s.RS_Rating >= 80 ? 'text-[#00BFFF] font-bold' : s.RS_Rating >= 70 ? 'text-[#1D9E75]' : 'text-white/70'}>
                  {s.RS_Rating}
                </span>
                )}
              </Td>
            </tr>
            {selectedTicker === s.Ticker && (
              <tr key={`${s.Ticker}-chart`} className="bg-black/20 border-b border-white/[0.04]">
                <td colSpan={12} className="p-4">
                  <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-4 shadow-lg relative">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-baseline gap-2">
                        <h2 className="text-[16px] font-bold text-white tracking-wide">{s.Ticker}</h2>
                        <span className="text-label text-white/40">Daily Chart - Stage Analysis (SMA50, SMA150)</span>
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
                      <span className="text-white/40">30-W MA: <span className="tabular-nums font-semibold text-white/80">{s.MA30 != null ? s.MA30.toFixed(2) : '-'}</span></span>
                      <span className="text-white/40">10-W Vol: <span className="tabular-nums font-semibold text-white/80">{s.Vol10 != null ? s.Vol10.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '-'}</span></span>
                      <span className="text-white/40">ROE: <span className={`tabular-nums font-semibold ${(s.ROE ?? 0) > 0.15 ? 'text-[#1D9E75]' : 'text-white/80'}`}>{s.ROE != null ? (s.ROE * 100).toFixed(1) + '%' : '-'}</span></span>
                      <span className="text-white/40">52w H/L: <span className="tabular-nums font-semibold"><span className="text-[#E24B4A]">{s['52W_High'] != null ? s['52W_High'].toFixed(2) : '-'}</span> / <span className="text-[#1D9E75]">{s['52W_Low'] != null ? s['52W_Low'].toFixed(2) : '-'}</span></span></span>
                    </div>
                    <StockChart ticker={s.Ticker} height={350} showSma50={true} showSma150={true} />
                  </div>
                </td>
              </tr>
            )}
          </React.Fragment>
          ))}
          {isMobile && visibleCount < totalCount && (
            <tr ref={sentinelRef}>
              <td colSpan={12} className="py-3 text-center text-[11px] text-white/25">
                กำลังโหลดเพิ่ม…
              </td>
            </tr>
          )}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={12} className="py-12 text-center text-[13px] text-white/25">
                ไม่พบหุ้นที่ตรงกับ filter
              </td>
            </tr>
          )}
        </tbody>
      </TableWrap>
      </>
      )}
      </>
      )}
      <ScrollToTopButton />
    </div>
  );
}
