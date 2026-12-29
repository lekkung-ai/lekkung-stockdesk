'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, LineSeries, type Time } from 'lightweight-charts';
import type { BreadthRow } from '@/lib/breadthData';
import { formatThaiDay } from '@/lib/sectorFlow';
import { HALF, type MaKey } from '@/lib/breadthView';
import { autosize, baseOptions, CHART_H, TIP, tipSide } from './chartBase';

export type MaRow = Pick<BreadthRow, 'date' | MaKey>;
export interface BreadthSeriesSpec { key: MaKey; label: string; color: string }

/** % หุ้นเหนือเส้น MA · แกน 0–100 คงที่ + เส้น 50% */
export default function BreadthLineChart({ rows, series }: { rows: MaRow[]; series: BreadthSeriesSpec[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ side: string; row: MaRow } | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || !rows.length) return;
    const chart = createChart(el, baseOptions(el));
    const range = { autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) };
    const fmt = { priceFormat: { type: 'custom' as const, minMove: 1, formatter: (v: number) => `${Math.round(v)}%` } };
    const half = chart.addSeries(LineSeries, { ...range, ...fmt, color: 'rgba(255,255,255,0.55)', lineWidth: 1, lineStyle: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
    half.setData(rows.map(r => ({ time: r.date as Time, value: HALF })));
    for (const s of series) {
      chart.addSeries(LineSeries, { ...range, ...fmt, color: s.color, lineWidth: 2, lastValueVisible: false, priceLineVisible: false })
        .setData(rows.map(r => (r[s.key] == null ? { time: r.date as Time } : { time: r.date as Time, value: r[s.key] as number })));
    }
    chart.timeScale().fitContent();
    const at = new Map(rows.map(r => [r.date, r]));
    chart.subscribeCrosshairMove(p => {
      const row = p.point && p.time ? at.get(p.time as string) : undefined;
      setTip(row ? { side: tipSide(p.point!.x, el.clientWidth), row } : null);
    });
    const stop = autosize(chart, el);
    return () => { stop(); chart.remove(); };
  }, [rows, series]);

  return (
    <div className="relative w-full">
      <div ref={boxRef} className={`w-full ${CHART_H}`} data-testid="chart-ma" />
      {tip && (
        <div className={`${TIP} ${tip.side}`}>
          <p className="text-white/70">{formatThaiDay(tip.row.date)}</p>
          {series.map(s => (
            <p key={s.key} className="flex items-center gap-2 tabular-nums text-white/85">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.label}
              <b className="ml-auto pl-3 text-white">{tip.row[s.key] == null ? '—' : `${tip.row[s.key]!.toFixed(1)}%`}</b>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
