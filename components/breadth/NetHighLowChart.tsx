'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, HistogramSeries } from 'lightweight-charts';
import type { netHighLow } from '@/lib/breadthView';
import { formatThaiDay } from '@/lib/sectorFlow';
import { autosize, baseOptions, TIP, tipSide } from './chartBase';

type Row = ReturnType<typeof netHighLow>[number];
const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/** แท่งสุทธิ High − Low (จำนวนตัว) · เหนือศูนย์เขียว ใต้ศูนย์แดง */
export default function NetHighLowChart({ rows }: { rows: Row[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ side: string; row: Row } | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || !rows.length) return;
    const chart = createChart(el, baseOptions(el));
    chart.addSeries(HistogramSeries, { base: 0, lastValueVisible: false, priceLineVisible: false, priceFormat: { type: 'custom', minMove: 1, formatter: (v: number) => signed(Math.round(v)) } })
      .setData(rows.map(r => ({ time: r.date, value: r.net, color: r.net >= 0 ? '#1D9E75' : '#E24B4A' })));
    chart.timeScale().fitContent();
    const at = new Map(rows.map(r => [r.date, r]));
    chart.subscribeCrosshairMove(p => {
      const row = p.point && p.time ? at.get(p.time as string) : undefined;
      setTip(row ? { side: tipSide(p.point!.x, el.clientWidth), row } : null);
    });
    const stop = autosize(chart, el);
    return () => { stop(); chart.remove(); };
  }, [rows]);

  return (
    <div className="relative w-full">
      <div ref={boxRef} className="h-[190px] w-full" data-testid="chart-hl" />
      {tip && (
        <div className={`${TIP} ${tip.side}`}>
          <p className="text-white/70">{formatThaiDay(tip.row.date)}</p>
          <p className="tabular-nums text-white">High {tip.row.high} · Low {tip.row.low} · สุทธิ <b className={tip.row.net >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{signed(tip.row.net)}</b></p>
        </div>
      )}
    </div>
  );
}
