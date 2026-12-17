'use client';

import { useState, useMemo, useCallback } from 'react';
import { lekkungData } from '@/lib/strategyData';
import { daysInScan } from '@/lib/scanDays';
import { getScanGeneratedAt } from '@/lib/scanGeneratedAt';
import { formatThaiDate } from '@/lib/utils';
import { useLivePrices } from '@/lib/useLivePrices';
import { livePriceTitle } from '@/lib/priceSource';
import { useInfiniteRows } from '@/lib/useInfiniteRows';
import MobileScanProgress from '@/components/MobileScanProgress';
import ScrollToTopButton from '@/components/ScrollToTopButton';
import {
  SectorChip, Th, Td, TableWrap, FilterBar, PageHeader, LivePriceCell, SortableTh, SortConfig,
  formatPE, ExportCSVButton, AddMyStockButton,
} from '@/components/StrategyTable';
import StockChart from '@/components/StockChart';
import ScanHistoryView from '@/components/ScanHistoryView';
import ModeToggle from '@/components/ModeToggle';
import StaleDataBanner from '@/components/StaleDataBanner';
import ScanWarningBanner from '@/components/ScanWarningBanner';
import IncompletePopover from '@/components/IncompletePopover';
import ScanDiffChips, { DiffFilter } from '@/components/ScanDiffChips';
import DroppedTickersList from '@/components/DroppedTickersList';
import NewBadge from '@/components/NewBadge';
import ReportCardBar from '@/components/ReportCardBar';
import ReportCardButton from '@/components/ReportCardButton';
import { getScanDiff } from '@/lib/scanDiff';
import { lekkungHistory } from '@/lib/scanHistoryData/lekkung';
import { markersFromSetupStarts } from '@/lib/scanMarkers';
import {
  firstDayOfCurrentSetup, pctFromFirstDay, displayedPrice, shortThaiDate, compareFirstDayPct, type FirstDay,
} from '@/lib/firstDay';
import { quarterShort, fyShort } from '@/lib/growthPeriod';
import rawIncomplete from '@/data/scans/lekkung_incomplete.json';
import React from 'react';

const incompleteItems = Array.isArray(rawIncomplete) ? rawIncomplete : [];

// ราคาปิด + วันที่เริ่มไม้ปัจจุบัน (จาก setupStarts ใน history ที่หน้านี้โหลดอยู่แล้ว) — คิดครั้งเดียว
const firstDayByTicker = new Map<string, FirstDay | null>(
  lekkungHistory.tickers.map(t => [t.ticker, firstDayOfCurrentSetup(t)]),
);

const FIRST_DAY_TIP =
  'เทียบราคาปิดวันแรกที่ติดสแกนในไม้นี้ · Report Card วัดจากราคาปิดวันถัดไป (ซื้อได้จริงหลังเห็นสแกน) ตัวเลขจึงต่างกันเล็กน้อย';

export default function LekkungPage() {
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);
  const [mode, setMode] = useState<'today' | 'history'>('today');
  const [historyInitialTicker, setHistoryInitialTicker] = useState<string | null>(null);
  const [diffFilter, setDiffFilter] = useState<DiffFilter>('all');
  const { priceMap, fetchDone, fetchedAt: pricesAt } = useLivePrices(lekkungData.map(s => s.Ticker));
  const newSet = useMemo(() => new Set(getScanDiff('lekkung')?.newTickers ?? []), []);

  const goToHistory = (ticker: string) => {
    setHistoryInitialTicker(ticker);
    setMode('history');
  };

  const handleSort = (key: string) => {
    setSortConfig(prev => prev?.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' });
  };

  // % จากราคาปิดวันแรกของไม้ · ใช้ราคาตัวเดียวกับที่คอลัมน์ Price แสดง (สดถ้ามี)
  const firstDayPct = useCallback((s: { Ticker: string; Close: number }) => pctFromFirstDay(
    displayedPrice(s.Close, priceMap[s.Ticker], fetchDone),
    firstDayByTicker.get(s.Ticker) ?? null,
  ), [priceMap, fetchDone]);

  const filtered = useMemo(() => {
    let result = lekkungData
      .filter(s => diffFilter !== 'new' || newSet.has(s.Ticker));

    if (sortConfig) {
      result = result.sort((a, b) => {
        if (sortConfig.key === '__days') {
          const aVal = daysInScan('lekkung', a.Ticker) ?? -1;
          const bVal = daysInScan('lekkung', b.Ticker) ?? -1;
          return sortConfig.dir === 'asc' ? aVal - bVal : bVal - aVal;
        }
        if (sortConfig.key === '__firstday') {
          return compareFirstDayPct(firstDayPct(a), firstDayPct(b), sortConfig.dir);
        }
        if (sortConfig.key === '__ema10diff') {
          const aVal = (a.Close != null && a.EMA_10 != null) ? (a.Close - a.EMA_10) : -Infinity;
          const bVal = (b.Close != null && b.EMA_10 != null) ? (b.Close - b.EMA_10) : -Infinity;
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
      result = result.sort((a, b) => (b.NetProfit_Growth_QoQY ?? -Infinity) - (a.NetProfit_Growth_QoQY ?? -Infinity));
    }
    return result;
  }, [sortConfig, diffFilter, newSet, firstDayPct]);

  const { isMobile, visibleRows, visibleCount, totalCount, sentinelRef } = useInfiniteRows(
    filtered,
    [sortConfig, diffFilter, newSet, firstDayPct]
  );
  const displayRows = isMobile ? visibleRows : filtered;
  // No chart until a row is clicked — the top chart used to default to the
  // first row, which read as "this stock matters most" when it only meant
  // "this one sorted first".
  const activeTicker = selectedTicker;
  const scanMarkers = useMemo(() => {
    if (!activeTicker) return { firstSeen: null, reentries: [] };
    const match = lekkungHistory.tickers.find(t => t.ticker === activeTicker);
    return markersFromSetupStarts(match);
  }, [activeTicker]);

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <PageHeader
          title="Lekkung Growth"
          subtitle="Growth Stocks Focus Strategy"
          count={filtered.length}
          updatedAt={formatThaiDate(getScanGeneratedAt('lekkung'))}
          total={lekkungData.length}
        />
        <div className="flex items-center gap-3">
          <ReportCardButton scanKey="lekkung_growth" />
          <ExportCSVButton data={filtered} filename="lekkung_growth.csv" />
          <IncompletePopover items={incompleteItems} />
          <ModeToggle mode={mode} onChange={setMode} />
        </div>
      </div>

      <StaleDataBanner generatedAt={getScanGeneratedAt('lekkung')} />
      <ScanWarningBanner scanKey="lekkung" label="Lekkung Growth" />
      <ReportCardBar scanKey="lekkung_growth" />

      {mode === 'history' ? (
        <ScanHistoryView data={lekkungHistory} initialTicker={historyInitialTicker} />
      ) : (
      <>
      <FilterBar>
        <ScanDiffChips scanName="lekkung" filter={diffFilter} onChange={setDiffFilter} />
      </FilterBar>

      {diffFilter === 'dropped' ? (
        <DroppedTickersList scanName="lekkung" />
      ) : (
      <div className="space-y-4">
      <MobileScanProgress shown={visibleCount} total={totalCount} />
      <TableWrap>
        <thead className="border-b border-white/[0.06] bg-white/[0.015]">
          {/* # index รวมเข้าคอลัมน์ Symbol แล้ว เพื่อให้ Symbol เป็น first-child →
              sticky ตอนเลื่อนแนวนอน (TableWrap ปักหมุด first-child ให้อัตโนมัติ)
              คอลัมน์รอง (Rev/Profit/MktCap/ADTV) hidden ที่ ≤1200px (ครอบ iPad Air
              1180 landscape ทุก orientation) โผล่เฉพาะ desktop จริง ≥1201 — บน iPad
              เหลือ 7 คอลัมน์หลักพอดีจอ, แตะแถวดูค่าเต็มใน strip เหนือ chart */}
          <tr>
            <SortableTh sortKey="Ticker" currentSort={sortConfig} onSort={handleSort}>Symbol</SortableTh>
            <SortableTh right sortKey="Close" currentSort={sortConfig} onSort={handleSort} title={livePriceTitle(pricesAt)}>Price</SortableTh>
            <SortableTh right sortKey="__days" currentSort={sortConfig} onSort={handleSort} title="วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ">Days</SortableTh>
            <SortableTh right sortKey="__firstday" currentSort={sortConfig} onSort={handleSort} title={FIRST_DAY_TIP}>จากวันแรก</SortableTh>
            <SortableTh right sortKey="PE_Ratio" currentSort={sortConfig} onSort={handleSort}>P/E</SortableTh>
            <SortableTh right sortKey="ROE" currentSort={sortConfig} onSort={handleSort}>ROE</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="Revenue_Growth_YoY" currentSort={sortConfig} onSort={handleSort}>Rev Gr (YoY)</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="NetProfit_Growth_QoQY" currentSort={sortConfig} onSort={handleSort}>Profit Gr (QoQY)</SortableTh>
            <SortableTh right sortKey="52W_High" currentSort={sortConfig} onSort={handleSort}>52w H/L</SortableTh>
            <SortableTh right sortKey="__ema10diff" currentSort={sortConfig} onSort={handleSort}>vs EMA10</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="Market_Cap" currentSort={sortConfig} onSort={handleSort}>Market Cap (MB)</SortableTh>
            <SortableTh right className="hidden min-[1201px]:table-cell" sortKey="ADTV_MB" currentSort={sortConfig} onSort={handleSort}>ADTV (MB)</SortableTh>
          </tr>
        </thead>
        <tbody>
          {displayRows.map((s, i) => {
            const isActive = activeTicker === s.Ticker;
            const isLowLiquidity = (s.ADTV_MB || 0) < 5;
            return (
              <React.Fragment key={s.Ticker}>
              <tr
                onClick={() => setSelectedTicker(activeTicker === s.Ticker ? null : s.Ticker)}
                className={`border-b border-white/[0.04] transition-colors cursor-pointer group ${
                  isActive ? 'bg-emerald-500/10 border-l-4 border-l-emerald-500 font-medium' : 'hover:bg-white/[0.02]'
                }`}
              >
                <Td>
                  <div className="flex items-center gap-2">
                    <span className="text-white/25 tabular-nums text-[11px] shrink-0">{i + 1}</span>
                    <div className={`font-bold flex items-center gap-1.5 ${isActive ? 'text-emerald-400' : 'text-white'}`}>
                      {s.Ticker}
                      {newSet.has(s.Ticker) && <NewBadge />}
                    </div>
                    <AddMyStockButton ticker={s.Ticker} />
                    {isActive && <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">กำลังดูอยู่</span>}
                  </div>
                  <SectorChip ticker={s.Ticker} />
                </Td>
                <Td right mono>
                  <LivePriceCell jsonPrice={s.Close} livePrice={priceMap[s.Ticker]} fetchDone={fetchDone} />
                </Td>
                <Td right mono>
                  <span
                    onClick={(e) => { e.stopPropagation(); goToHistory(s.Ticker); }}
                    title="ดูประวัติการติด scan ย้อนหลัง"
                    className="text-white/60 hover:text-white underline decoration-dotted underline-offset-2 cursor-pointer"
                  >
                    {daysInScan('lekkung', s.Ticker) ?? '—'}
                  </span>
                </Td>
                <Td right mono>
                  <FirstDayCell first={firstDayByTicker.get(s.Ticker) ?? null} pct={firstDayPct(s)} />
                </Td>
                <Td right mono>{formatPE(s.PE_Ratio)}</Td>
                <Td right mono>
                  <span className={(s.ROE ?? 0) > 0.15 ? 'text-[#1D9E75]' : 'text-white'}>
                    {s.ROE ? (s.ROE * 100).toFixed(1) + '%' : '-'}
                  </span>
                </Td>
                <Td right mono className="hidden min-[1201px]:table-cell">
                  <span className={(s.Revenue_Growth_YoY ?? 0) > 20 ? 'text-[#1D9E75]' : 'text-white'}>
                    {s.Revenue_Growth_YoY?.toFixed(1) || '-'}%
                  </span>
                  {fyShort(s.Rev_Growth_Period_End) && <span className="text-white/35 text-[10.5px] ml-1" title="งวดงบที่ใช้คำนวณ">· {fyShort(s.Rev_Growth_Period_End)}</span>}
                </Td>
                <Td right mono className="hidden min-[1201px]:table-cell">
                  <span className={(s.NetProfit_Growth_QoQY ?? 0) > 20 ? 'text-[#1D9E75]' : 'text-white'}>
                    {s.NetProfit_Growth_QoQY != null ? s.NetProfit_Growth_QoQY.toFixed(1) + '%' : '-'}
                  </span>
                  {quarterShort(s.Growth_Quarter_End) && <span className="text-white/35 text-[10.5px] ml-1" title={`ไตรมาสที่ใช้คำนวณ (เทียบไตรมาสเดียวกันปีก่อน)${s.growth_source ? ' · แหล่ง ' + s.growth_source : ''}`}>· {quarterShort(s.Growth_Quarter_End)}</span>}
                </Td>
                <Td right mono>
                  <div className="flex flex-col items-end leading-tight text-label">
                    <span className="text-[#E24B4A]">{s['52W_High']?.toFixed(2) || '-'}</span>
                    <span className="text-[#1D9E75]">{s['52W_Low']?.toFixed(2) || '-'}</span>
                  </div>
                </Td>
                <Td right mono>
                  {(s.EMA_10 != null && s.Close != null) ? (
                    <div className="flex flex-col items-end leading-tight text-label">
                      <span className={s.Close >= s.EMA_10 ? 'text-[#1D9E75]' : 'text-[#3B9EFF]'}>
                        {(s.Close - s.EMA_10 >= 0 ? '+' : '') + (s.Close - s.EMA_10).toFixed(2)}
                      </span>
                      <span className={s.Close >= s.EMA_10 ? 'text-[#1D9E75]' : 'text-[#3B9EFF]'}>
                        {(((s.Close - s.EMA_10) / s.EMA_10) * 100 >= 0 ? '+' : '') + (((s.Close - s.EMA_10) / s.EMA_10) * 100).toFixed(1) + '%'}
                      </span>
                    </div>
                  ) : <span className="text-white/30">—</span>}
                </Td>
                <Td right mono className="hidden min-[1201px]:table-cell">
                  <span className="text-white/70">
                    {s.Market_Cap ? (s.Market_Cap / 1e6).toLocaleString(undefined, { maximumFractionDigits: 0 }) : '-'}
                  </span>
                </Td>
                <Td right mono className="hidden min-[1201px]:table-cell">
                  <span className={isLowLiquidity ? 'text-amber-400 font-semibold' : 'text-white/70'} title={isLowLiquidity ? 'สภาพคล่องต่ำกว่า 5 ลบ./วัน' : undefined}>
                    {s.ADTV_MB?.toFixed(0) || '-'} {isLowLiquidity && '⚠️'}
                  </span>
                </Td>
              </tr>
              {activeTicker === s.Ticker && (
                <tr key={`${s.Ticker}-chart`} className="bg-black/20 border-b border-white/[0.04]">
                  <td colSpan={13} className="p-4">
                    <div className="bg-[#13161e] border border-emerald-500/25 rounded-xl p-4 shadow-xl space-y-3">
                      <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/[0.06] pb-3">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h2 className="text-[18px] font-extrabold text-white tracking-wide">{s.Ticker}</h2>
                          <span className="text-[11.5px] text-white/40">Technical Chart (Lekkung Strategy)</span>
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
                      {/* ข้อมูลรองที่ซ่อนคอลัมน์บนจอ ≤1200 (ครอบ iPad Air 1180) — โชว์ตรงนี้แทน
                          (desktop ≥1201 เห็นในแถวแล้ว จึง min-[1201px]:hidden) ให้ตรงกับคอลัมน์ */}
                      <div className="min-[1201px]:hidden flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] border-b border-white/[0.06] pb-3">
                        <span className="text-white/40">Rev Gr (YoY): <span className={`tabular-nums font-semibold ${(s.Revenue_Growth_YoY ?? 0) > 20 ? 'text-[#1D9E75]' : 'text-white/80'}`}>{s.Revenue_Growth_YoY != null ? s.Revenue_Growth_YoY.toFixed(1) + '%' : '-'}</span>{fyShort(s.Rev_Growth_Period_End) && <span className="text-white/35"> · {fyShort(s.Rev_Growth_Period_End)}</span>}</span>
                        <span className="text-white/40">Profit Gr (QoQY): <span className={`tabular-nums font-semibold ${(s.NetProfit_Growth_QoQY ?? 0) > 20 ? 'text-[#1D9E75]' : 'text-white/80'}`}>{s.NetProfit_Growth_QoQY != null ? s.NetProfit_Growth_QoQY.toFixed(1) + '%' : '-'}</span>{quarterShort(s.Growth_Quarter_End) && <span className="text-white/35"> · {quarterShort(s.Growth_Quarter_End)}</span>}</span>
                        <span className="text-white/40">Mkt Cap: <span className="tabular-nums font-semibold text-white/80">{s.Market_Cap != null ? (s.Market_Cap / 1e6).toLocaleString(undefined, { maximumFractionDigits: 0 }) + ' MB' : '-'}</span></span>
                        <span className="text-white/40">ADTV: <span className={`tabular-nums font-semibold ${isLowLiquidity ? 'text-amber-400' : 'text-white/80'}`}>{s.ADTV_MB != null ? s.ADTV_MB.toFixed(0) + ' ลบ.' : '-'}{isLowLiquidity && ' ⚠️'}</span></span>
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
              <td colSpan={13} className="py-3 text-center text-[11px] text-white/25">
                กำลังโหลดเพิ่ม…
              </td>
            </tr>
          )}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={13} className="py-12 text-center text-[13px] text-white/25">
                ไม่พบหุ้นที่ตรงกับ filter
              </td>
            </tr>
          )}
        </tbody>
      </TableWrap>
      </div>
      )}
      </>
      )}
      <ScrollToTopButton />
    </div>
  );
}

function FirstDayCell({ first, pct }: { first: FirstDay | null; pct: number | null }) {
  if (first == null || pct == null) {
    return <span className="text-white/30" title="ไม้นี้เริ่มก่อนช่วงข้อมูลย้อนหลัง 90 วัน หรือไม่มีราคาวันแรก">—</span>;
  }
  const color = pct > 0 ? 'text-[#00a888]' : pct < 0 ? 'text-[#e76624]' : 'text-white/60';
  return (
    <div className="flex flex-col items-end leading-tight">
      <span className={`font-semibold ${color}`}>{(pct > 0 ? '+' : '') + pct.toFixed(1) + '%'}</span>
      <span className="text-label text-white/40">เจอ {shortThaiDate(first.date)} · {first.price.toFixed(2)}</span>
    </div>
  );
}
