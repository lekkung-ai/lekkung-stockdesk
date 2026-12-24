'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createChart, CandlestickSeries, LineSeries, HistogramSeries, ColorType, LineStyle, createSeriesMarkers } from 'lightweight-charts';
import type { AutoscaleInfo, IChartApi, Time } from 'lightweight-charts';
import { chartUrl } from '@/lib/chartUrl';
import { yearHigh } from '@/lib/yearHigh';

export type Timeframe = '1M' | '3M' | '6M' | '1Y';

interface OhlcvPoint {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type ChartStatus = 'loading' | 'ready' | 'error' | 'nodata';
export interface ChartPriceLine { price: number; color: string; title: string }

const TF_LABELS: Timeframe[] = ['1M', '3M', '6M', '1Y'];

export function getStartDate(tf: Timeframe): string {
  const d = new Date();
  if (tf === '1M') d.setMonth(d.getMonth() - 1);
  else if (tf === '3M') d.setMonth(d.getMonth() - 3);
  else if (tf === '6M') d.setMonth(d.getMonth() - 6);
  else d.setFullYear(d.getFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

/** roomy: เว้นที่ขวา ~7% ให้ป้าย "เจอครั้งแรก" ของวันล่าสุดไม่โดนตัดขอบ */
function showRange(chart: IChartApi, data: OhlcvPoint[], tf: Timeframe, roomy: boolean) {
  const startDate = getStartDate(tf), last = data.length - 1;
  if (roomy) {
    const from = Math.max(0, data.findIndex(d => d.time >= startDate));
    chart.timeScale().setVisibleLogicalRange({ from, to: last + Math.max(2, (last - from) * 0.07) });
  } else chart.timeScale().setVisibleRange({ from: startDate as Time, to: data[last].time as Time });
}

function calcEMA(data: OhlcvPoint[], period: number): { time: string; value: number }[] {
  if (data.length < period) return [];
  const k = 2 / (period + 1);
  const result: { time: string; value: number }[] = [];
  let ema = data.slice(0, period).reduce((s, d) => s + d.close, 0) / period;
  result.push({ time: data[period - 1].time, value: parseFloat(ema.toFixed(2)) });
  for (let i = period; i < data.length; i++) {
    ema = data[i].close * k + ema * (1 - k);
    result.push({ time: data[i].time, value: parseFloat(ema.toFixed(2)) });
  }
  return result;
}

function calcSMA(data: OhlcvPoint[], period: number): { time: string; value: number }[] {
  if (data.length < period) return [];
  const result: { time: string; value: number }[] = [];
  let sum = 0;
  for (let i = 0; i < period; i++) sum += data[i].close;
  result.push({ time: data[period - 1].time, value: parseFloat((sum / period).toFixed(2)) });
  
  for (let i = period; i < data.length; i++) {
    sum = sum - data[i - period].close + data[i].close;
    result.push({ time: data[i].time, value: parseFloat((sum / period).toFixed(2)) });
  }
  return result;
}

function calcVolSMA(data: OhlcvPoint[], period: number): { time: string; value: number }[] {
  if (data.length < period) return [];
  const result: { time: string; value: number }[] = [];
  for (let i = period - 1; i < data.length; i++) {
    const avg = data.slice(i - period + 1, i + 1).reduce((s, d) => s + d.volume, 0) / period;
    result.push({ time: data[i].time, value: Math.round(avg) });
  }
  return result;
}

// ── Market Stage (opt-in via stageMarker) ────────────────────────────────────
// getStage is a 1:1 port of get_stage() in the pipeline's
// tools/scanner/scan_pine_stages.py, and calcEMA above already matches that
// script's tv_ema (SMA seed, then ewm with adjust=False), so the stage computed
// here is the same label market_stage.json carries — recomputed per bar, which
// the JSON itself cannot give us (it only stores today's stage + Bar_Count).
type Stage =
  | 'S.Bull' | 'Bull' | 'Accumulation' | 'Recovery'
  | 'Warning' | 'Distribution' | 'Bear' | 'UNKNOWN';

function getStage(p: number, e15?: number, e50?: number, e200?: number): Stage {
  if (e200 == null || e50 == null || p == null) return 'UNKNOWN';
  if (p > e50 && p < e200 && e50 < e200) return 'Recovery';
  if (p > e50 && p > e200 && e50 < e200) return 'Accumulation';
  if (p > e50 && p > e200 && e50 > e200) {
    if (e15 != null && p > e15 && e15 > e50) return 'S.Bull';
    return 'Bull';
  }
  if (p < e50 && p > e200 && e50 > e200) return 'Warning';
  if (p < e50 && p < e200 && e50 > e200) return 'Distribution';
  if (p < e50 && p < e200 && e50 < e200) return 'Bear';
  return 'UNKNOWN';
}

// First bar of the current stage run — i.e. the day the status actually flipped
// INTO today's stage. Deliberately stricter than the table's "Days In Stage"
// (Bar_Count), which folds an earlier S.Bull stretch into a current Bull run:
// here a Bull run starts the day it stopped being S.Bull.
// Returns null when the run reaches the oldest bar we can classify — the real
// entry is then older than the ~2y the chart loads, and pinning the first
// classifiable bar would claim a stage change that never happened there.
function findStageRunStart(data: OhlcvPoint[]): { stage: Stage; time: string } | null {
  if (data.length < 200) return null;
  const asMap = (pts: { time: string; value: number }[]) =>
    new Map(pts.map(p => [p.time, p.value]));
  const e15 = asMap(calcEMA(data, 15));
  const e50 = asMap(calcEMA(data, 50));
  const e200 = asMap(calcEMA(data, 200));

  const stageAt = (i: number): Stage => {
    const t = data[i].time;
    return getStage(data[i].close, e15.get(t), e50.get(t), e200.get(t));
  };

  const last = data.length - 1;
  const current = stageAt(last);
  if (current === 'UNKNOWN') return null;

  let firstIdx = last;
  for (let i = last; i >= 0; i--) {
    if (stageAt(i) !== current) break;
    firstIdx = i;
  }
  if (firstIdx === 0 || stageAt(firstIdx - 1) === 'UNKNOWN') return null;
  return { stage: current, time: data[firstIdx].time };
}

function getPpbpTimes(data: OhlcvPoint[]): Set<string> {
  const times = new Set<string>();
  if (data.length <= 50) return times;
  
  for (let i = 50; i < data.length; i++) {
    const current = data[i];
    if (current.close <= current.open) continue;

    let maxDownVol = 0;
    for (let j = i - 10; j < i; j++) {
      if (data[j].close <= data[j].open && data[j].volume > maxDownVol) {
        maxDownVol = data[j].volume;
      }
    }
    if (maxDownVol > 0 && current.volume <= maxDownVol) continue;

    let sum = 0;
    for (let j = i - 50; j < i; j++) {
      sum += data[j].volume;
    }
    const sma50 = sum / 50;
    if (current.volume <= sma50) continue;

    times.add(current.time);
  }
  return times;
}

export default function StockChart({ ticker, height = 350, isPpbp = false, showEma10 = false, showSma50 = false, showSma150 = false, highlightDates, highlightColor = '#f59e0b', reentryDates, reentryColor = '#22c55e', stageMarker = false, stageMarkerColor = '#F472B6', defaultTimeframe = '6M', soft = false, priceLines, onStatus, roomy = false, sinceDates, kind = 'candle', timeframe: controlled, tidyMarkers = false, onYearHigh }: { ticker: string; height?: number; isPpbp?: boolean; showEma10?: boolean; showSma50?: boolean; showSma150?: boolean; highlightDates?: string[]; highlightColor?: string; reentryDates?: string[]; reentryColor?: string; stageMarker?: boolean; stageMarkerColor?: string; defaultTimeframe?: Timeframe; /** stock page: ask /api/chart for ?soft=1 (200 {noData} instead of a 404) */ soft?: boolean; /** เส้นระดับราคา (จุดเข้า / สูงสุด 52 สัปดาห์) · ช่วงแกน y ขยายให้เห็นเส้น */ priceLines?: ChartPriceLine[]; /** แจ้งผู้เรียกเมื่อโหลดเสร็จ / ไม่ได้ */ onStatus?: (s: ChartStatus, lastBar: string | null) => void; /** ตัวหนังสือ ≥ 13px และปุ่มสูง 44px (/scanner) */ roomy?: boolean; /** ลูกศรเทา "เริ่มเก็บ" = ติดตั้งแต่วันแรกที่เก็บข้อมูล */ sinceDates?: string[]; kind?: 'candle' | 'line'; /** ผู้เรียกคุมช่วงเวลาเอง → ซ่อนปุ่มช่วงเวลาในกราฟ */ timeframe?: Timeframe; /** ลูกศรของวันที่ไม่มีแท่ง → แท่งถัดไป · ข้อความใต้ลูกศรไม่ทับกัน (ที่ไม่พอ = เหลือแต่ลูกศร) */ tidyMarkers?: boolean; /** ราคาสูงสุด 1 ปีของแท่งที่โหลดมา (ไม่ครบปี = null) */ onYearHigh?: (high: number | null) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [status, setStatus] = useState<ChartStatus>('loading');
  const [chartData, setChartData] = useState<OhlcvPoint[]>([]);
  const [ownTimeframe, setTimeframe] = useState<Timeframe>(defaultTimeframe);
  const timeframe = controlled ?? ownTimeframe;
  const timeframeRef = useRef<Timeframe>(timeframe);

  // Sync ref so chart creation reads current timeframe without being a dep
  useEffect(() => { timeframeRef.current = timeframe; }, [timeframe]);

  // Memoised so the object identity is stable across renders — it feeds the
  // chart-creation effect's dep array, and a fresh value there would tear the
  // chart down and reset the user's zoom on every render.
  const stageRun = useMemo(
    () => (stageMarker && chartData.length ? findStageRunStart(chartData) : null),
    [stageMarker, chartData]
  );

  // Fetch
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setChartData([]);

    fetch(chartUrl(ticker, soft))
      .then(r => { if (!r.ok) throw new Error('upstream'); return r.json(); })
      .then(json => {
        if (cancelled) return;
        if (json?.noData) { setStatus('nodata'); return; }
        if (!Array.isArray(json.data) || json.data.length === 0) throw new Error('empty');
        setChartData(json.data);
        setStatus('ready');
      })
      .catch(() => { if (!cancelled) setStatus('error'); });

    return () => { cancelled = true; };
  }, [ticker, soft]);

  useEffect(() => { onStatus?.(status, chartData.at(-1)?.time ?? null); }, [status, onStatus, chartData]);
  useEffect(() => { if (status === 'ready') onYearHigh?.(yearHigh(chartData)); }, [status, onYearHigh, chartData]);

  // Create / recreate chart when data arrives
  useEffect(() => {
    if (status !== 'ready' || !containerRef.current || !chartData.length) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#13161e' },
        textColor: roomy ? '#9ca3af' : '#6b7280',
        ...(roomy ? { fontSize: 13, fontFamily: getComputedStyle(containerRef.current).fontFamily } : {}),
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' },
      },
      width: containerRef.current.clientWidth,
      height,
      timeScale: {
        borderColor: 'rgba(255,255,255,0.08)',
        fixLeftEdge: false,
        fixRightEdge: false,
        rightOffset: 5,
      },
      rightPriceScale: {
        borderColor: 'rgba(255,255,255,0.08)',
        scaleMargins: { top: 0.06, bottom: 0.28 },
      },
      crosshair: {
        vertLine: { color: 'rgba(255,255,255,0.15)' },
        horzLine: { color: 'rgba(255,255,255,0.15)' },
      },
    });

    const candles = kind === 'line'
      ? chart.addSeries(LineSeries, { color: '#e8eaed', lineWidth: 2, priceLineVisible: false })
      : chart.addSeries(CandlestickSeries, {
        upColor: '#1D9E75',
        downColor: '#E24B4A',
        borderVisible: false,
        wickUpColor: '#1D9E75',
        wickDownColor: '#E24B4A',
      });
    candles.setData(kind === 'line' ? chartData.map(d => ({ time: d.time, value: d.close })) : chartData);
    if (priceLines?.length) {
      for (const l of priceLines) candles.createPriceLine({ price: l.price, color: l.color, title: '', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
      const levels = priceLines.map(l => l.price);
      candles.applyOptions({
        autoscaleInfoProvider: (base: () => AutoscaleInfo | null) => {
          const r = base();
          return r?.priceRange ? { ...r, priceRange: { minValue: Math.min(r.priceRange.minValue, ...levels), maxValue: Math.max(r.priceRange.maxValue, ...levels) } } : r;
        },
      });
    }

    const hasHighlight = highlightDates && highlightDates.length;
    const hasReentry = reentryDates && reentryDates.length;
    if (hasHighlight || hasReentry || sinceDates?.length || stageRun) {
      const validTimes = new Set(chartData.map(d => d.time));
      // tidyMarkers: วันที่ไม่มีแท่ง (พักการซื้อขาย) → แท่งถัดไป
      const snap = (dates: string[] | undefined) => (tidyMarkers ? dates?.map(d => (validTimes.has(d) ? d : chartData.find(x => x.time > d)?.time ?? d)) : dates);
      const firstSet = new Set(highlightDates || []);
      const allMarkers: { time: Time; position: 'belowBar'; shape: 'arrowUp'; color: string; text?: string }[] = [];

      for (const d of snap(sinceDates) ?? []) {
        if (validTimes.has(d)) allMarkers.push({ time: d as Time, position: 'belowBar', shape: 'arrowUp', color: '#9ca3af', text: 'เริ่มเก็บ' });
      }

      if (highlightDates) {
        snap(highlightDates)!
          .filter(d => validTimes.has(d))
          .forEach(d => {
            allMarkers.push({
              time: d as Time,
              position: 'belowBar',
              shape: 'arrowUp',
              color: highlightColor,
              text: 'เจอครั้งแรก',
            });
          });
      }

      if (reentryDates) {
        snap(reentryDates)!
          .filter(d => validTimes.has(d) && !firstSet.has(d))
          .forEach(d => {
            allMarkers.push({
              time: d as Time,
              position: 'belowBar',
              shape: 'arrowUp',
              color: reentryColor,
              text: 'เจอใหม่',
            });
          });
      }

      if (stageRun && validTimes.has(stageRun.time)) {
        allMarkers.push({
          time: stageRun.time as Time,
          position: 'belowBar',
          shape: 'arrowUp',
          color: stageMarkerColor,
          text: `เข้า ${stageRun.stage}`,
        });
      }

      allMarkers.sort((a, b) => (a.time > b.time ? 1 : -1));
      if (allMarkers.length) {
        const plugin = createSeriesMarkers<Time>(candles, allMarkers);
        if (tidyMarkers) {
          const tidy = () => {
            let left = Infinity;
            plugin.setMarkers([...allMarkers].reverse().map(m => {
              const x = chart.timeScale().timeToCoordinate(m.time), half = (m.text?.length ?? 0) * 4 + 4;
              if (x == null || x + half > left) return { ...m, text: undefined };
              left = x - half;
              return m;
            }).reverse());
          };
          chart.timeScale().subscribeVisibleLogicalRangeChange(tidy);
        }
      }
    }

    const ema10 = calcEMA(chartData, 10);
    if (showEma10 && ema10.length) {
      chart.addSeries(LineSeries, { color: '#00BFFF', lineWidth: 1, lastValueVisible: false, priceLineVisible: false }).setData(ema10);
    }
    const ema50 = calcEMA(chartData, 50);
    if (ema50.length) {
      chart.addSeries(LineSeries, { color: '#F9C942', lineWidth: 1, lastValueVisible: false, priceLineVisible: false }).setData(ema50);
    }
    const ema200 = calcEMA(chartData, 200);
    if (ema200.length && !showSma150) {
      chart.addSeries(LineSeries, { color: '#AA00FF', lineWidth: 1, lastValueVisible: false, priceLineVisible: false }).setData(ema200);
    }
    
    // SMA overrides for Stage Analysis
    const sma50 = calcSMA(chartData, 50);
    if (showSma50 && sma50.length) {
      chart.addSeries(LineSeries, { color: '#FF5722', lineWidth: 2, lastValueVisible: false, priceLineVisible: false }).setData(sma50);
    }
    const sma150 = calcSMA(chartData, 150);
    if (showSma150 && sma150.length) {
      chart.addSeries(LineSeries, { color: '#3F51B5', lineWidth: 2, lastValueVisible: false, priceLineVisible: false }).setData(sma150);
    }

    // ── Volume pane ──────────────────────────────────────────────────────────
    const lastIdx = chartData.length - 1;
    const ppbpTimes = getPpbpTimes(chartData);
    
    const volData = chartData.map((d, i) => {
      const isUp = d.close >= d.open;
      const isPpbpBar = ppbpTimes.has(d.time) || (isPpbp && i === lastIdx);
      return {
        time: d.time,
        value: d.volume,
        color: isPpbpBar
          ? 'rgba(127, 119, 221, 0.95)'
          : isUp
          ? 'rgba(29, 158, 117, 0.55)'
          : 'rgba(226, 75, 74, 0.55)',
      };
    });

    const volSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: 'vol',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volSeries.setData(volData);
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.76, bottom: 0.02 },
    });

    const volSma50 = calcVolSMA(chartData, 50);
    if (volSma50.length) {
      chart.addSeries(LineSeries, {
        priceScaleId: 'vol',
        color: 'rgba(248, 201, 66, 0.7)',
        lineWidth: 1,
        lastValueVisible: false,
        priceLineVisible: false,
      }).setData(volSma50);
    }

    // Set initial visible range
    showRange(chart, chartData, timeframeRef.current, roomy);

    chartRef.current = chart;

    const ro = new ResizeObserver(() => {
      if (containerRef.current) chart.applyOptions({ width: containerRef.current.clientWidth });
    });
    ro.observe(containerRef.current);

    return () => { ro.disconnect(); chart.remove(); chartRef.current = null; };
  }, [status, chartData, height, isPpbp, highlightDates, highlightColor, reentryDates, reentryColor, stageRun, stageMarkerColor, priceLines, roomy, sinceDates, kind, tidyMarkers]);

  // Update visible range when timeframe changes (chart already created)
  useEffect(() => {
    if (!chartRef.current || !chartData.length) return;
    showRange(chartRef.current, chartData, timeframe, roomy);
  }, [timeframe, chartData, roomy]);

  const legend = roomy ? 'text-label text-white/70' : 'text-[10px] text-white/30';
  return (
    <div className="bg-[#13161e] border border-white/[0.07] rounded-xl overflow-hidden">
      <div className={`flex items-center justify-between border-b border-white/[0.06] ${roomy ? 'flex-wrap gap-x-3 px-3 py-1' : 'px-4 py-3'}`}>
        <div className="flex items-center gap-3 flex-wrap">
          {showEma10 && (
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-0.5 rounded-full" style={{ background: '#00BFFF' }} />
              <span className={legend}>EMA10</span>
            </div>
          )}
          {!showSma50 && (
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-0.5 rounded-full" style={{ background: '#F9C942' }} />
              <span className={legend}>EMA50</span>
            </div>
          )}
          {!showSma150 && (
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-0.5 rounded-full" style={{ background: '#AA00FF' }} />
              <span className={legend}>EMA200</span>
            </div>
          )}
          {showSma50 && (
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-0.5 rounded-full" style={{ background: '#FF5722' }} />
              <span className={`${legend} font-bold`}>SMA50 (10-Week)</span>
            </div>
          )}
          {showSma150 && (
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-0.5 rounded-full" style={{ background: '#3F51B5' }} />
              <span className={`${legend} font-bold`}>SMA150 (30-Week)</span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-0.5 rounded-full" style={{ background: 'rgba(248,201,66,0.7)' }} />
            <span className={legend}>Vol SMA50</span>
          </div>
          {stageRun && (
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm" style={{ background: stageMarkerColor }} />
              <span className={legend}>
                เข้า {stageRun.stage} <span className="tabular-nums">{stageRun.time}</span>
              </span>
            </div>
          )}
          {/* ชื่อเส้นอยู่ในคำอธิบายด้านบน — ถ้าติดไว้บนเส้นจะทับแท่งราคาล่าสุด */}
          {priceLines?.map(l => (
            <div key={l.title} className="flex items-center gap-1.5" data-testid="chart-price-line">
              <div className="w-3 border-t border-dashed" style={{ borderColor: l.color }} />
              <span className={legend}>{l.title} <span className="tabular-nums">{l.price.toFixed(2)}</span></span>
            </div>
          ))}
          {isPpbp && (
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm" style={{ background: 'rgba(127,119,221,0.95)' }} />
              <span className="text-[10px] font-semibold" style={{ color: '#7F77DD' }}>PPBP</span>
            </div>
          )}
        </div>
        {!controlled && <div className="flex items-center gap-0.5">
          {TF_LABELS.map(tf => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`rounded-lg font-medium transition-colors ${roomy ? 'min-h-11 min-w-11 px-2.5 text-label' : 'px-2.5 py-1 text-[11px]'} ${
                timeframe === tf
                  ? 'bg-white/10 text-white'
                  : 'text-white/35 hover:text-white/60 hover:bg-white/[0.05]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>}
      </div>

      <div className="relative" style={{ minHeight: height }}>
        {status === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[12px] text-white/30 animate-pulse">กำลังโหลดกราฟ...</span>
          </div>
        )}
        {status === 'nodata' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[12px] text-white/30">ไม่มีข้อมูลราคา</span>
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[12px] text-white/30">ไม่พบข้อมูลราคา</span>
          </div>
        )}
        <div
          ref={containerRef}
          className="w-full"
          style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }}
        />
      </div>
    </div>
  );
}
