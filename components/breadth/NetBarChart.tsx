'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, HistogramSeries } from 'lightweight-charts';
import type { NetRow } from '@/lib/breadthView';
import { formatThaiDay } from '@/lib/sectorFlow';
import { autosize, baseOptions, TIP, tipSide } from './chartBase';

const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/** แท่งสุทธิรายวัน (จำนวนตัว) = up − down · เหนือศูนย์เขียว ใต้ศูนย์แดง · ใช้กับ High/Low และหุ้นขึ้น/ลง */
export default function NetBarChart({ rows, upLabel, downLabel, flatLabel, height, testId }: {
  rows: NetRow[]; upLabel: string; downLabel: string; flatLabel?: string; height: string; testId: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ side: string; row: NetRow } | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || !rows.length) return;
    const chart = createChart(el, baseOptions(el));
    chart.addSeries(HistogramSeries, { base: 0, lastValueVisible: false, priceLineVisible: false, priceFormat: { type: 'custom', minMove: 1, formatter: (v: number) => signed(Math.round(v)) } })
      .setData(rows.map(r => {
        if (r.up == null || r.down == null) return { time: r.date };
        const net = r.up - r.down;
        return { time: r.date, value: net, color: net >= 0 ? '#1D9E75' : '#E24B4A' };
      }));
    chart.timeScale().fitContent();
    const at = new Map(rows.map(r => [r.date, r]));
    chart.subscribeCrosshairMove(p => {
      const row = p.point && p.time ? at.get(p.time as string) : undefined;
      setTip(row ? { side: tipSide(p.point!.x, el.clientWidth), row } : null);
    });
    const stop = autosize(chart, el);
    return () => { stop(); chart.remove(); };
  }, [rows]);

  const net = tip && tip.row.up != null && tip.row.down != null ? tip.row.up - tip.row.down : null;
  return (
    <div className="relative w-full">
      <div ref={boxRef} className={`${height} w-full`} data-testid={testId} />
      {tip && (
        <div className={`${TIP} ${tip.side}`}>
          <p className="text-white/70">{formatThaiDay(tip.row.date)}</p>
          <p className="tabular-nums text-white">
            {upLabel} {tip.row.up ?? '—'} · {downLabel} {tip.row.down ?? '—'}{flatLabel && ` · ${flatLabel} ${tip.row.flat ?? '—'}`} · สุทธิ{' '}
            <b className={net == null ? '' : net >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{net == null ? '—' : signed(net)}</b>
          </p>
        </div>
      )}
    </div>
  );
}
