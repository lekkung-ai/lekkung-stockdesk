'use client';

import React, { useState, useMemo, useCallback, Suspense } from 'react';
import { BREAKOUT_BOX_WIDTH_MAX_DEFAULT, BREAKOUT_TO_BREAK_MAX_DEFAULT, isBreakoutBroke } from '@/lib/breakoutRules';
import { useRouter, useSearchParams } from 'next/navigation';
import { DEFAULT_MIN_ADTV_MB, adtvCounts, inMinAdtv, parseAdtv } from '@/lib/liquidity';
import AdtvFilter from '@/components/AdtvFilter';
import { breakoutData } from '@/lib/strategyData/breakout';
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
  SectorChip, Th, Td, TableWrap, FilterBar, SliderField, Divider, PageHeader, LivePriceCell, SortableTh, SortConfig,
  ExportCSVButton, AddMyStockButton,
} from '@/components/StrategyTable';
import ScanHistoryView from '@/components/ScanHistoryView';
import ModeToggle from '@/components/ModeToggle';
import TrendSparkline from '@/components/TrendSparkline';
import { sparklineMap } from '@/lib/sparklineData';
import ScanDiffChips, { DiffFilter } from '@/components/ScanDiffChips';
import DroppedTickersList from '@/components/DroppedTickersList';
import NewBadge from '@/components/NewBadge';
import { getScanDiff } from '@/lib/scanDiff';
import { breakoutHistory } from '@/lib/scanHistoryData/breakout';
import { pctFromFirstDay, displayedPrice, compareFirstDayPct } from '@/lib/firstDay';
import FirstDayCell, { FIRST_DAY_TIP, buildFirstDayMap } from '@/components/FirstDayCell';
import { markersFromSetupStarts } from '@/lib/scanMarkers';
import StockChart from '@/components/StockChart';
import ReportCardBar from '@/components/ReportCardBar';
import type { ReportBarData } from '@/lib/reportCardBar';
import ReportCardButton from '@/components/ReportCardButton';
import NewsFlagBadges from '@/components/NewsFlagBadges';

// ADTV ของหุ้นเป็นตัวเลขจางใต้ชื่อ (แบบ /kell /sepa) — คอลัมน์ ADTV ซ่อนที่จอ ≤1200px
// Breakout คำนวณ ADTV เฉลี่ย 50 วัน (scan_weinstein_breakout.py)
function AdtvCaption({ adtvMb }: { adtvMb: number | null | undefined }) {
  if (adtvMb == null) return null;
  return (
    <div className="text-[10px] text-white/30 tabular-nums" title="ADTV เฉลี่ย 50 วัน (ล้านบาท/วัน)">
      ADTV {adtvMb.toFixed(1)} MB
    </div>
  );
}

// useSearchParams (?adtv=) ต้องอยู่ใน Suspense ตอน prerender — แบบเดียวกับ /kell
export default function BreakoutClient({ reportBar }: { reportBar: ReportBarData | null }) {
  return (
    <Suspense fallback={null}>
      <BreakoutContent reportBar={reportBar} />
    </Suspense>
  );
}

// ราคาปิด + วันที่เริ่มไม้ปัจจุบัน (จาก setupStarts ใน history ที่หน้านี้โหลดอยู่แล้ว) — คิดครั้งเดียว
const firstDayByTicker = buildFirstDayMap(breakoutHistory);

function BreakoutContent({ reportBar }: { reportBar: ReportBarData | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const minAdtv = parseAdtv(searchParams.get('adtv'), DEFAULT_MIN_ADTV_MB);
  const [toBreakMax, setToBreakMax] = useState(BREAKOUT_TO_BREAK_MAX_DEFAULT);
  const [boxWidthMax, setBoxWidthMax] = useState(BREAKOUT_BOX_WIDTH_MAX_DEFAULT);
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);
  const [mode, setMode] = useState<'today' | 'history'>('today');
  const [diffFilter, setDiffFilter] = useState<DiffFilter>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;
  const { priceMap, fetchDone, fetchedAt: pricesAt } = useLivePrices(breakoutData.map(s => s.Ticker));
  const newSet = useMemo(() => new Set(getScanDiff('breakout')?.newTickers ?? []), []);

  const handleSort = (key: string) => {
    setCurrentPage(1);
    setSortConfig(prev => prev?.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' });
  };

  const handleToBreakChange = (val: number) => {
    setCurrentPage(1);
    setToBreakMax(val);
  };

  const handleBoxWidthChange = (val: number) => {
    setCurrentPage(1);
    setBoxWidthMax(val);
  };

  // ?adtv= ใน URL ให้ refresh / แชร์ลิงก์แล้วได้ค่าเดิม · ค่าเริ่มต้น (DEFAULT_MIN_ADTV_MB) ไม่ใส่ใน URL
  const handleAdtvChange = (val: number) => {
    setCurrentPage(1);
    const params = new URLSearchParams(searchParams.toString());
    if (val === DEFAULT_MIN_ADTV_MB) params.delete('adtv');
    else params.set('adtv', String(val));
    const qs = params.toString();
    router.replace(qs ? `/breakout?${qs}` : '/breakout', { scroll: false });
  };

  const handleDiffFilterChange = (val: DiffFilter) => {
    setCurrentPage(1);
    setDiffFilter(val);
  };

  // ตัวกรองอื่นก่อนตัวเลือก ADTV — จำนวนบนปุ่มแต่ละค่านับจากตรงนี้
  const preLiq = useMemo(
    () => breakoutData
      .filter(s => s['To_Break'] <= toBreakMax)
      .filter(s => s['Box_Width'] <= boxWidthMax)
      .filter(s => diffFilter !== 'new' || newSet.has(s.Ticker)),
    [toBreakMax, boxWidthMax, diffFilter, newSet],
  );
  const liqCounts = useMemo(() => {
    return adtvCounts(preLiq.map(s => s['ADTV(MB)']));
  }, [preLiq]);

  // % จากราคาปิดวันแรกของไม้ · ใช้ราคาตัวเดียวกับที่คอลัมน์ Price แสดง (สดถ้ามี)
  const firstDayPct = useCallback((s: { Ticker: string; Price: number | null }) => pctFromFirstDay(
    displayedPrice(s.Price, priceMap[s.Ticker], fetchDone),
    firstDayByTicker.get(s.Ticker) ?? null,
  ), [priceMap, fetchDone]);

  const filtered = useMemo(() => {
    let result = preLiq.filter(s => inMinAdtv(s['ADTV(MB)'], minAdtv));

    if (sortConfig) {
      result = result.sort((a, b) => {
        if (sortConfig.key === '__firstday') {
          return compareFirstDayPct(firstDayPct(a), firstDayPct(b), sortConfig.dir);
        }
        if (sortConfig.key === '__days') {
          const aVal = daysInScan('breakout', a.Ticker) ?? -1;
          const bVal = daysInScan('breakout', b.Ticker) ?? -1;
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
      result = result.sort((a, b) => a['To_Break'] - b['To_Break']);
    }
    return result;
  }, [preLiq, minAdtv, sortConfig, firstDayPct]);

  const { isMobile, visibleRows, visibleCount, totalCount, sentinelRef } = useInfiniteRows(
    filtered,
    [toBreakMax, boxWidthMax, minAdtv, sortConfig, diffFilter, newSet, firstDayPct]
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
    const match = breakoutHistory.tickers.find(t => t.ticker === activeTicker);
    return markersFromSetupStarts(match);
  }, [activeTicker]);

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <PageHeader
          title="Breakout Setup"
          subtitle="VDU / Box Pattern — ยิ่ง To_Break น้อย ยิ่งจ่อ break"
          count={filtered.length}
          updatedAt={formatThaiDate(getScanGeneratedAt('breakout'))}
          total={breakoutData.length}
        />
        <div className="flex items-center gap-3">
          <ReportCardButton scanKey="breakout" />
          <ExportCSVButton data={filtered} filename="breakout_setup.csv" />
          <ModeToggle mode={mode} onChange={setMode} />
        </div>
      </div>
      <StaleDataBanner generatedAt={getScanGeneratedAt('breakout')} />
      <ScanWarningBanner scanKey="breakout" label="Breakout Setup" />
      <ReportCardBar scanKey="breakout" data={reportBar} />

      {mode === 'history' ? (
        <ScanHistoryView data={breakoutHistory} />
      ) : (
      <>
      <FilterBar>
        <SliderField
          label="To Break"
          min={-10}
          max={20}
          value={toBreakMax}
          onChange={handleToBreakChange}
          unit="%"
          dir="lte"
        />
        <Divider />
        <SliderField
          label="Box Width"
          min={3}
          max={30}
          value={boxWidthMax}
          onChange={handleBoxWidthChange}
          unit="%"
          dir="lte"
        />
        <Divider />
        <AdtvFilter value={minAdtv} counts={liqCounts} onChange={handleAdtvChange} windowDays={50} />
        <span className="text-label text-white/25 ml-auto">
          ค่าติดลบ = broke แล้ว
        </span>
        <Divider />
        <ScanDiffChips scanName="breakout" filter={diffFilter} onChange={handleDiffFilterChange} />
      </FilterBar>

      {diffFilter === 'dropped' ? (
        <DroppedTickersList scanName="breakout" />
      ) : (
      <div className="space-y-4">
      <MobileScanProgress shown={visibleCount} total={totalCount} />
      <TableWrap>
        <thead className="border-b border-white/[0.06] bg-white/[0.015]">
          {/* responsive: # รวมเข้า Symbol (sticky) · ADTV/SMA150 Chg ซ่อน ≤1200 (ครอบ iPad Air)
              เก็บ Break Price + %To Break + Box Width ที่เป็นหัวใจ Breakout · strip ใน expand */}
          <tr>
            <SortableTh sortKey="Ticker" currentSort={sortConfig} onSort={handleSort}>Symbol</SortableTh>
            <SortableTh right sortKey="Price" currentSort={sortConfig} onSort={handleSort} title={livePriceTitle(pricesAt)}>Price</SortableTh>
            <Th right>Trend</Th>
            <SortableTh right sortKey="__days" currentSort={sortConfig} onSort={handleSort} title="วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ">Days</SortableTh>
            <SortableTh right sortKey="__firstday" currentSort={sortConfig} onSort={handleSort} title={FIRST_DAY_TIP}>จากวันแรก</SortableTh>
            <SortableTh right sortKey="Box_High(Break)" currentSort={sortConfig} onSort={handleSort}>Break Price</SortableTh>
            <SortableTh right sortKey="To_Break" currentSort={sortConfig} onSort={handleSort}>% To Break</SortableTh>
            <SortableTh right sortKey="Box_Width" currentSort={sortConfig} onSort={handleSort}>Box Width</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="ADTV(MB)" currentSort={sortConfig} onSort={handleSort}>ADTV (MB)</SortableTh>
            <Th right className="hidden min-[1201px]:table-cell">SMA150 Chg</Th>
          </tr>
        </thead>
        <tbody>
          {displayRows.map((s, idx) => {
            const globalIndex = isMobile ? idx : (safePage - 1) * pageSize + idx;
            const toBrk = s['To_Break'];
            const broke = isBreakoutBroke(toBrk);
            const isActive = activeTicker === s.Ticker;
            return (
              <React.Fragment key={s.Ticker}>
              <tr
                onClick={() => setSelectedTicker(activeTicker === s.Ticker ? null : s.Ticker)}
                className={`border-b border-white/[0.04] transition-colors cursor-pointer ${
                  isActive ? 'bg-emerald-500/10 border-l-4 border-l-emerald-500 font-medium' : 'hover:bg-white/[0.025]'
                }`}
              >
                <Td>
                  <div className="flex items-center gap-1.5">
                    <span className="text-white/25 tabular-nums text-[11px] shrink-0">{globalIndex + 1}</span>
                    <span className={`font-bold ${isActive ? 'text-emerald-400' : 'text-white'}`}>{s.Ticker}</span>
                    <AddMyStockButton ticker={s.Ticker} />
                    {broke && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#EAF3DE] text-[#27500A] leading-none">
                        BROKE
                      </span>
                    )}
                    {newSet.has(s.Ticker) && <NewBadge />}
                    <NewsFlagBadges ticker={s.Ticker} />
                    {isActive && <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">กำลังดูอยู่</span>}
                  </div>
                  <SectorChip ticker={s.Ticker} />
                  <AdtvCaption adtvMb={s['ADTV(MB)']} />
                </Td>
                <Td right mono>
                  <LivePriceCell jsonPrice={s.Price} livePrice={priceMap[s.Ticker]} fetchDone={fetchDone} />
                </Td>
                <Td right>
                  <div className="flex justify-end"><TrendSparkline data={sparklineMap[s.Ticker]} /></div>
                </Td>
                <Td right mono>
                  <span className="text-white/60">{daysInScan('breakout', s.Ticker) ?? 1}</span>
                </Td>
                <Td right mono>
                  <FirstDayCell first={firstDayByTicker.get(s.Ticker) ?? null} pct={firstDayPct(s)} />
                </Td>
                <Td right mono>
                  <span className="text-white/50">{s['Box_High(Break)'].toFixed(2)}</span>
                </Td>
                <Td right mono>
                  <span className={`font-semibold ${
                    broke ? 'text-[#1D9E75]' : toBrk <= 3 ? 'text-[#EF9F27]' : 'text-white/50'
                  }`}>
                    {toBrk >= 0 ? '+' : ''}{toBrk.toFixed(1)}%
                  </span>
                </Td>
                <Td right mono>
                  <span className={s['Box_Width'] <= 8 ? 'text-[#1D9E75]' : 'text-white/50'}>
                    {s['Box_Width'].toFixed(1)}%
                  </span>
                </Td>
                <Td right mono className="hidden min-[1201px]:table-cell">{s['ADTV(MB)'].toFixed(0)}</Td>
                <Td right mono className="hidden min-[1201px]:table-cell">
                  {/* sign + colour from the value: a negative slope used to render as a green "+-0.02%" */}
                  <span className={s.SMA150_Chg >= 0 ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}>{s.SMA150_Chg >= 0 ? '+' : ''}{s.SMA150_Chg.toFixed(2)}%</span>
                </Td>
              </tr>
              {activeTicker === s.Ticker && (
                <tr key={`${s.Ticker}-chart`} className="bg-black/20 border-b border-white/[0.04]">
                  <td colSpan={11} className="p-4">
                    <div className="bg-[#13161e] border border-emerald-500/25 rounded-xl p-4 shadow-xl space-y-3">
                      <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/[0.06] pb-3">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h2 className="text-[18px] font-extrabold text-white tracking-wide">{s.Ticker}</h2>
                          <span className="text-[11.5px] text-white/40">Technical Chart (Breakout Setup)</span>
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
                        <span className="text-white/40">ADTV: <span className="tabular-nums font-semibold text-white/80">{s['ADTV(MB)'] != null ? s['ADTV(MB)'].toFixed(0) + ' ลบ.' : '-'}</span></span>
                        <span className="text-white/40">SMA150 Chg: <span className="tabular-nums font-semibold text-[#1D9E75]">{s.SMA150_Chg != null ? '+' + s.SMA150_Chg.toFixed(2) + '%' : '-'}</span></span>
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
              <td colSpan={11} className="py-3 text-center text-[11px] text-white/25">
                กำลังโหลดเพิ่ม…
              </td>
            </tr>
          )}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={11} className="py-12 text-center text-[13px] text-white/25">
                ไม่พบหุ้นที่ตรงกับ filter
              </td>
            </tr>
          )}
        </tbody>
      </TableWrap>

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
