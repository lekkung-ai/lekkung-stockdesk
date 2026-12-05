'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries, createChart, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle,
  type IChartApi, type ISeriesApi, type SeriesType, type Time,
} from 'lightweight-charts';
import { formatShortThaiDate } from '@/lib/utils';
import {
  CHART_RANGES, DEFAULT_CHART_RANGE, PHASE_BAND, PHASE_INFO, seriesNote, SECTOR_BAR, SECTOR_CLUSTER_MIN, SERIES_COLORS, chartBars,
  hasSectorSeries, seriesPhaseKey,
  type ChartRange, type Rs7SeriesRow,
} from '@/lib/rs7';

// 2–3 ชั้น แกนเวลาเดียวกัน (ไม่ใช่กราฟ 2 แกน y): บน = เส้น SET + พื้นหลังช่วง A/B · กลาง = แท่งซ้อน n1/n2/n3 ·
// ล่าง (ถ้าไฟล์มี n_sectors_123) = "มาจากกี่กลุ่ม" (ข้อมูลประกอบ ไม่ใช่สัญญาณ) — ไม่มีฟิลด์ = ไม่แสดงชั้นนี้
// lightweight-charts ไม่มีแท่งซ้อน/พื้นหลังสำเร็จรูป → ใช้ histogram ซ้อนกัน (ยอดรวม → n1+n2 → n1 วาดทับกัน)
const TOP_H = 230;
const BOTTOM_H = 150;
const SECTOR_H = 110;
const PRICE_SCALE_W = 56;

interface Hover { date: string; x: number; w: number }

const baseOptions = (height: number) => ({
  height,
  layout: { background: { type: ColorType.Solid, color: '#13161e' }, textColor: '#9ca3af', fontSize: 12 },
  grid: { vertLines: { color: 'rgba(255,255,255,0.04)' }, horzLines: { color: 'rgba(255,255,255,0.04)' } },
  rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)', minimumWidth: PRICE_SCALE_W },
  crosshair: {
    mode: CrosshairMode.Normal,
    vertLine: { color: 'rgba(255,255,255,0.25)', labelVisible: false },
    horzLine: { color: 'rgba(255,255,255,0.15)', labelVisible: false },
  },
  handleScroll: false,
  handleScale: false,
});

export default function Rs7Chart({ series }: { series: Rs7SeriesRow[] }) {
  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const sectorRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const topChart = useRef<IChartApi | null>(null);
  const bottomChart = useRef<IChartApi | null>(null);
  const sectorChart = useRef<IChartApi | null>(null);
  const [range, setRange] = useState<ChartRange>(DEFAULT_CHART_RANGE);
  const [hover, setHover] = useState<Hover | null>(null);
  const byDate = useMemo(() => new Map(series.map(r => [r.date, r])), [series]);
  const withSectors = useMemo(() => hasSectorSeries(series), [series]);

  useEffect(() => {
    if (!topRef.current || !bottomRef.current || !series.length) return;
    const top = createChart(topRef.current, {
      ...baseOptions(TOP_H), width: topRef.current.clientWidth,
      timeScale: { visible: false, borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
    });
    const sectorEl = withSectors ? sectorRef.current : null;
    const bottom = createChart(bottomRef.current, {
      ...baseOptions(BOTTOM_H), width: bottomRef.current.clientWidth,
      // แกนเวลาแสดงที่ชั้นล่างสุดเท่านั้น
      timeScale: { visible: !sectorEl, borderColor: 'rgba(255,255,255,0.08)', fixLeftEdge: true, fixRightEdge: true },
    });
    const sector = sectorEl
      ? createChart(sectorEl, {
          ...baseOptions(SECTOR_H), width: sectorEl.clientWidth,
          timeScale: { borderColor: 'rgba(255,255,255,0.08)', fixLeftEdge: true, fixRightEdge: true },
        })
      : null;
    topChart.current = top;
    bottomChart.current = bottom;

    // บน: พื้นหลังช่วง (histogram เต็มความสูงบน scale ซ่อน) + เส้น SET
    const bands = top.addSeries(AreaSeries, {
      priceScaleId: 'bands', priceLineVisible: false, lastValueVisible: false, lineVisible: false, crosshairMarkerVisible: false,
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 1 } }),
    });
    top.priceScale('bands').applyOptions({ scaleMargins: { top: 0, bottom: 0 }, visible: false });
    bands.setData(series.map(r => {
      const k = seriesPhaseKey(r.phase);
      const c = k === 'A' || k === 'B' ? PHASE_BAND[k] : 'rgba(0,0,0,0)';
      return { time: r.date as Time, value: 1, topColor: c, bottomColor: c, lineColor: c };
    }));
    const line = top.addSeries(LineSeries, {
      color: '#d1d5db', lineWidth: 2, priceLineVisible: false, lastValueVisible: true,
      priceFormat: { type: 'price', precision: 0, minMove: 1 },
    });
    line.setData(series.map(r => ({ time: r.date as Time, value: r.set_close })));
    top.priceScale('right').applyOptions({ scaleMargins: { top: 0.08, bottom: 0.08 } });

    // ล่าง: n1 (ล่าง) → n2 → n3 (บน) ซ้อนกันด้วยยอดสะสม วาดจากสูงสุดไปต่ำสุด
    const maxTotal = Math.max(4, ...series.map(r => r.n1 + r.n2 + r.n3));
    const intFormat = { type: 'custom' as const, minMove: 1, formatter: (v: number) => (Number.isInteger(v) ? String(v) : '') };
    const s3 = bottom.addSeries(HistogramSeries, {
      color: SERIES_COLORS.n3, priceLineVisible: false, lastValueVisible: false, priceFormat: intFormat,
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: maxTotal } }),
    });
    const s2 = bottom.addSeries(HistogramSeries, {
      color: SERIES_COLORS.n2, priceLineVisible: false, lastValueVisible: false, priceFormat: intFormat,
    });
    const s1 = bottom.addSeries(HistogramSeries, {
      color: SERIES_COLORS.n1, priceLineVisible: false, lastValueVisible: false, priceFormat: intFormat,
    });
    s3.setData(series.map(r => ({ time: r.date as Time, value: r.n1 + r.n2 + r.n3 })));
    s2.setData(series.map(r => ({ time: r.date as Time, value: r.n1 + r.n2 })));
    s1.setData(series.map(r => ({ time: r.date as Time, value: r.n1 })));
    bottom.priceScale('right').applyOptions({ scaleMargins: { top: 0.1, bottom: 0 } });

    // ชั้นที่ 3: จำนวนกลุ่ม (แท่ง ≥ SECTOR_CLUSTER_MIN = ส้ม อื่น ๆ เทา · เส้นประที่ SECTOR_CLUSTER_MIN)
    let sectorSeries: ISeriesApi<SeriesType> | null = null;
    if (sector) {
      const maxSec = Math.max(SECTOR_CLUSTER_MIN + 1, ...series.map(r => r.n_sectors_123 ?? 0));
      const hist = sector.addSeries(HistogramSeries, {
        priceLineVisible: false, lastValueVisible: false, priceFormat: intFormat,
        autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: maxSec } }),
      });
      hist.setData(series.flatMap(r => (r.n_sectors_123 == null ? [] : [{
        time: r.date as Time, value: r.n_sectors_123, color: r.n_sectors_123 >= SECTOR_CLUSTER_MIN ? SECTOR_BAR.hot : SECTOR_BAR.base,
      }])));
      hist.createPriceLine({
        price: SECTOR_CLUSTER_MIN, color: 'rgba(255,255,255,0.4)', lineWidth: 1, lineStyle: LineStyle.Dashed,
        axisLabelVisible: false, title: '',
      });
      sector.priceScale('right').applyOptions({ scaleMargins: { top: 0.1, bottom: 0 } });
      sectorSeries = hist;
    }
    sectorChart.current = sector;

    // ซิงก์ช่วงเวลา + crosshair ทุกชั้น (ชั้นละ 1 anchor series)
    const layers: { chart: IChartApi; anchor: ISeriesApi<SeriesType>; value: (r: Rs7SeriesRow) => number }[] = [
      { chart: top, anchor: line, value: r => r.set_close },
      { chart: bottom, anchor: s3, value: r => r.n1 + r.n2 + r.n3 },
    ];
    if (sector && sectorSeries) layers.push({ chart: sector, anchor: sectorSeries, value: r => r.n_sectors_123 ?? 0 });
    let lock = false;
    for (const L of layers) {
      L.chart.timeScale().subscribeVisibleLogicalRangeChange(r => {
        if (!r || lock) return;
        lock = true;
        for (const O of layers) if (O !== L) O.chart.timeScale().setVisibleLogicalRange(r);
        lock = false;
      });
    }

    const totals = new Map(series.map(r => [r.date, r]));
    const onMove = (source: (typeof layers)[number]) => (param: { time?: Time; point?: { x: number; y: number } }) => {
      if (lock) return;
      if (!param.time || !param.point) {
        lock = true;
        for (const O of layers) if (O !== source) O.chart.clearCrosshairPosition();
        lock = false;
        setHover(null);
        return;
      }
      const date = String(param.time);
      const row = totals.get(date);
      if (!row) return;
      lock = true;
      for (const O of layers) if (O !== source) O.chart.setCrosshairPosition(O.value(row), param.time, O.anchor);
      lock = false;
      setHover({ date, x: param.point.x, w: wrapRef.current?.clientWidth ?? 0 });
    };
    for (const L of layers) L.chart.subscribeCrosshairMove(onMove(L));

    const ro = new ResizeObserver(() => {
      if (topRef.current) top.applyOptions({ width: topRef.current.clientWidth });
      if (bottomRef.current) bottom.applyOptions({ width: bottomRef.current.clientWidth });
      if (sectorEl && sector) sector.applyOptions({ width: sectorEl.clientWidth });
    });
    ro.observe(topRef.current);

    return () => {
      ro.disconnect();
      top.remove();
      bottom.remove();
      sector?.remove();
      topChart.current = null;
      bottomChart.current = null;
      sectorChart.current = null;
    };
  }, [series, withSectors]);

  // ปุ่มช่วงเวลา: เลื่อนช่วงที่มองเห็น (ข้อมูลทั้ง 252 วันโหลดไว้แล้ว)
  useEffect(() => {
    const t = topChart.current;
    if (!t || !series.length) return;
    const n = series.length;
    const bars = Math.min(chartBars(range), n);
    t.timeScale().setVisibleLogicalRange({ from: n - bars - 0.5, to: n - 0.5 });
  }, [range, series]);

  const row = hover ? byDate.get(hover.date) : null;
  const tipLeft = hover ? (hover.x > hover.w / 2 ? Math.max(8, hover.x - 214) : hover.x + 18) : 0;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/60">
          <span><i className="inline-block w-3 h-3 rounded-[3px] mr-1.5 align-[-1px]" style={{ background: SERIES_COLORS.n1 }} />1 Predictive</span>
          <span><i className="inline-block w-3 h-3 rounded-[3px] mr-1.5 align-[-1px]" style={{ background: SERIES_COLORS.n2 }} />2 Coincident</span>
          <span><i className="inline-block w-3 h-3 rounded-[3px] mr-1.5 align-[-1px]" style={{ background: SERIES_COLORS.n3 }} />3 Confirming</span>
          <span><i className="inline-block w-3 h-3 rounded-[3px] mr-1.5 align-[-1px] border border-white/10" style={{ background: PHASE_BAND.A }} />พื้นหลัง ช่วง A</span>
          <span><i className="inline-block w-3 h-3 rounded-[3px] mr-1.5 align-[-1px] border border-white/10" style={{ background: PHASE_BAND.B }} />พื้นหลัง ช่วง B</span>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="ช่วงเวลากราฟ">
          {CHART_RANGES.map(r => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              aria-pressed={range === r.key}
              className={`px-3 py-1 rounded-md text-[13px] cursor-pointer transition-colors ${
                range === r.key ? 'bg-white/15 text-white font-semibold' : 'bg-white/[0.06] text-white/60 hover:bg-white/10'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 text-[13px] text-white/50">SET Index · พื้นหลังแสดงช่วงดัชนี (ช่วง C / ไม่อยู่ช่วงไหน ไม่ระบาย)</div>
      <div ref={wrapRef} className="relative mt-1" data-testid="rs7-chart">
        <div ref={topRef} style={{ height: TOP_H }} data-testid="rs7-chart-top" />
        <div className="mt-2 text-[13px] text-white/50">จำนวนหุ้นที่เข้าแบบ 1–3 ต่อวัน (ตัว)</div>
        <div ref={bottomRef} style={{ height: BOTTOM_H }} data-testid="rs7-chart-bottom" />
        {withSectors && (
          <>
            <div className="mt-2 text-[13px] text-white/50" data-testid="rs7-chart-sector-label">
              <i className="inline-block w-3 h-3 rounded-[3px] mr-1.5 align-[-1px]" style={{ background: SECTOR_BAR.hot }} />
              มาจากกี่กลุ่ม (แบบ 1–3) · แท่งส้ม = ตั้งแต่ {SECTOR_CLUSTER_MIN} กลุ่มพร้อมกัน (เส้นประ) · ข้อมูลประกอบ ไม่ใช่สัญญาณ
            </div>
            <div ref={sectorRef} style={{ height: SECTOR_H }} data-testid="rs7-chart-sector" />
          </>
        )}
        {hover && row && (
          <div
            className="absolute top-2 z-10 pointer-events-none rounded-lg border border-white/15 bg-[#0b0d12] px-3 py-2 text-[13px] shadow-xl min-w-[196px]"
            style={{ left: tipLeft }}
            data-testid="rs7-tooltip"
          >
            <div className="font-semibold text-white">{formatShortThaiDate(row.date)} {Number(row.date.slice(0, 4)) + 543}</div>
            <TipRow k="SET" v={row.set_close.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} />
            <TipRow k="ช่วง" v={row.phase === '-' ? (seriesNote(row)?.name ?? 'ไม่อยู่ช่วงไหน') : `${PHASE_INFO[seriesPhaseKey(row.phase)].letter} · ${PHASE_INFO[seriesPhaseKey(row.phase)].name}`} />
            <TipRow k="1 Predictive" v={String(row.n1)} color={SERIES_COLORS.n1} />
            <TipRow k="2 Coincident" v={String(row.n2)} color={SERIES_COLORS.n2} />
            <TipRow k="3 Confirming" v={String(row.n3)} color={SERIES_COLORS.n3} />
            <TipRow k="รวมแบบ 1–3" v={`${row.n1 + row.n2 + row.n3} ตัว`} />
            {row.n_sectors_123 != null && (
              <TipRow k="มาจากกี่กลุ่ม" v={String(row.n_sectors_123)} color={row.n_sectors_123 >= SECTOR_CLUSTER_MIN ? SECTOR_BAR.hot : undefined} />
            )}
            <TipRow k="ทุกแบบรวม" v={String(row.n_all)} />
          </div>
        )}
      </div>
      <p className="mt-3 text-[13px] text-white/50 leading-relaxed">
        ข้อมูลประกอบ ไม่ใช่สัญญาณ — Minervini: setup ผุดขึ้นหลายตัวหลายกลุ่มพร้อมกัน = ตลาดใกล้ฟื้น · ดูจำนวนกลุ่มประกอบเสมอ
      </p>
    </div>
  );
}

function TipRow({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <div className="flex justify-between gap-4 text-white/70">
      <span style={color ? { color } : undefined}>{k}</span>
      <span className="tabular-nums text-white">{v}</span>
    </div>
  );
}
