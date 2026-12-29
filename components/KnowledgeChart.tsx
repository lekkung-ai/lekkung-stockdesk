'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, CandlestickSeries, LineSeries, HistogramSeries, ColorType, createSeriesMarkers } from 'lightweight-charts';
import type { Time } from 'lightweight-charts';
import type { MaLine } from '@/lib/knowledge/patterns';
import { generateSeries, calcEMA, calcSMA } from '@/lib/knowledge/syntheticData';
import type { ShapeConfig, MarkerConfig, ZoneConfig } from '@/lib/knowledge/syntheticData';

interface ZoneRect { left: number; width: number; color: string; label: string }

/** กราฟจำลองของหน้า Knowledge · จุดที่ชี้เป็นเลข 1 2 3 แล้วอธิบายใต้กราฟ (ป้ายยาวทับกันและโดนตัดขอบบนมือถือ) */
export default function KnowledgeChart({ shape, markers, zones, maLines, lines, legend }: {
  shape: ShapeConfig;
  markers: MarkerConfig[];
  zones?: ZoneConfig[];
  maLines?: MaLine[];
  // เส้นซ้อนบนแกนราคาเดียวกัน (เช่น SET เป็น index 100 เทียบหุ้น) · data = ค่าต่อแท่ง
  lines?: { color: string; data: number[]; dashed?: boolean }[];
  legend?: { color: string; label: string; dashed?: boolean }[];
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [zoneRects, setZoneRects] = useState<ZoneRect[]>([]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const { bars } = generateSeries(shape);
    const start = shape.warmup ?? 0;
    const shown = bars.slice(start);

    const chart = createChart(el, {
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#a3aabb', fontSize: 14, fontFamily: getComputedStyle(el).fontFamily },
      grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(255,255,255,0.04)' } },
      width: el.clientWidth,
      height: el.clientHeight,
      timeScale: { visible: false, fixLeftEdge: true, fixRightEdge: true }, // วันที่เป็นของจำลอง ไม่แสดง
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)', scaleMargins: { top: 0.12, bottom: 0.28 } },
      crosshair: { vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } },
      handleScroll: false,
      handleScale: false,
    });

    const candles = chart.addSeries(CandlestickSeries, { upColor: '#1D9E75', downColor: '#E24B4A', borderVisible: false, wickUpColor: '#1D9E75', wickDownColor: '#E24B4A', lastValueVisible: false, priceLineVisible: false });
    candles.setData(shown);

    const quiet = { lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false };
    for (const m of maLines ?? []) {
      const from = shown[0]?.time ?? '';
      chart.addSeries(LineSeries, { color: m.color, lineWidth: 2, ...quiet })
        .setData((m.kind === 'EMA' ? calcEMA : calcSMA)(bars, m.period).filter(x => x.time >= from));
    }
    for (const ln of lines ?? []) {
      chart.addSeries(LineSeries, { color: ln.color, lineWidth: 2, lineStyle: ln.dashed ? 2 : 0, ...quiet })
        .setData(ln.data.flatMap((v, i) => (bars[i] ? [{ time: bars[i].time, value: v }] : [])));
    }

    createSeriesMarkers(candles, markers.flatMap((m, i) => (bars[m.atBar] && m.atBar >= start ? [{
      time: bars[m.atBar].time,
      position: m.position,
      shape: (m.position === 'aboveBar' ? 'arrowDown' : 'arrowUp') as 'arrowDown' | 'arrowUp',
      color: m.color,
      text: String(i + 1),
    }] : [])));

    const vol = chart.addSeries(HistogramSeries, { priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
    vol.setData(shown.map(d => ({ time: d.time, value: d.volume, color: d.close >= d.open ? 'rgba(29, 158, 117, 0.55)' : 'rgba(226, 75, 74, 0.55)' })));
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.78, bottom: 0.01 } });
    chart.timeScale().fitContent();

    function updateZones() {
      const ts = chart.timeScale();
      setZoneRects((zones ?? []).flatMap(z => {
        const a = bars[Math.max(z.fromBar, start)], b = bars[Math.min(z.toBar, bars.length - 1)];
        const x1 = a && ts.timeToCoordinate(a.time as Time), x2 = b && ts.timeToCoordinate(b.time as Time);
        return x1 == null || x2 == null ? [] : [{ left: Math.min(x1, x2), width: Math.max(1, Math.abs(x2 - x1)), color: z.color, label: z.label }];
      }));
    }
    updateZones();
    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth, height: el.clientHeight });
      chart.timeScale().fitContent();
      updateZones();
    });
    ro.observe(el);
    return () => { ro.disconnect(); chart.remove(); };
  }, [shape, markers, zones, maLines, lines]);

  const keys = [...(maLines ?? []).map(m => ({ color: m.color, label: `${m.kind}${m.period}`, dashed: false })), ...(legend ?? [])];
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#13161e]" data-testid="kb-chart">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-white/[0.06] px-4 py-3 text-[14px] text-white/75">
        {keys.map(l => (
          <span key={l.label} className="flex items-center gap-2">
            <span className="w-5 border-t-2" style={{ borderColor: l.color, borderStyle: l.dashed ? 'dashed' : 'solid' }} />{l.label}
          </span>
        ))}
        <span className="text-white/60 sm:ml-auto">กราฟจำลอง ไม่ใช่ราคาจริง</span>
      </div>
      <div className="relative h-[320px] min-[1180px]:h-[440px]">
        {zoneRects.map((r, i) => (
          <div key={i} className="pointer-events-none absolute top-0 h-[76%]" style={{ left: r.left, width: r.width, background: r.color }}>
            {/* ชื่อช่วงในกราฟเฉพาะที่พอ · รายการเต็มอยู่ใต้กราฟ */}
            {r.width > r.label.length * 8 + 12 && <span className="absolute left-1.5 top-1 whitespace-nowrap text-[13px] font-medium text-white/65">{r.label}</span>}
          </div>
        ))}
        <div ref={boxRef} className="absolute inset-0" />
      </div>
      {(markers.length > 0 || !!zones?.length) && (
        <div className="space-y-3 border-t border-white/[0.06] px-4 py-4">
          {markers.length > 0 && (
            <ol className="space-y-2.5" data-testid="kb-markers">
              {markers.map((m, i) => (
                <li key={i} className="flex items-start gap-3 text-[16px] leading-relaxed text-white/75">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[14px] font-bold tabular-nums" style={{ borderColor: m.color, color: m.color }}>{i + 1}</span>
                  <span><b className="font-semibold text-white">{m.label}</b>{m.note && <> · {m.note}</>}</span>
                </li>
              ))}
            </ol>
          )}
          {!!zones?.length && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px] text-white/70" aria-label="ช่วงในกราฟ">
              {zones.map((z, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm border border-white/25" style={{ background: z.color.replace(/[\d.]+\)$/, '0.55)') }} />{z.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
