'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, CandlestickSeries, createSeriesMarkers } from 'lightweight-charts';
import type { SetIndexBar } from '@/lib/breadthData';
import { formatThaiDay } from '@/lib/sectorFlow';
import { autosize, baseOptions, CHART_H, TIP, tipSide } from './chartBase';

const n2 = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SetIndexChart({ bars }: { bars: SetIndexBar[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ side: string; bar: SetIndexBar; pct: number | null } | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || !bars.length) return;
    const chart = createChart(el, baseOptions(el));
    const candles = chart.addSeries(CandlestickSeries, { upColor: '#1D9E75', downColor: '#E24B4A', borderVisible: false, wickUpColor: '#1D9E75', wickDownColor: '#E24B4A', priceLineVisible: false });
    candles.setData(bars.map(b => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close })));
    createSeriesMarkers(candles, bars.filter(b => b.marker).map(b => ({
      time: b.date,
      position: b.marker === 'FTD' ? 'belowBar' as const : 'aboveBar' as const,
      shape: b.marker === 'FTD' ? 'arrowUp' as const : 'arrowDown' as const,
      color: b.marker === 'FTD' ? '#34d399' : '#fb7185',
      text: b.marker === 'FTD' ? 'FTD' : '', // DD ถี่มาก ป้ายทับกัน → ลูกศรอย่างเดียว คำอธิบายอยู่เหนือกราฟและใน tooltip
    })));
    chart.timeScale().fitContent();
    const at = new Map(bars.map((b, i) => [b.date, i]));
    chart.subscribeCrosshairMove(p => {
      const i = p.point && p.time ? at.get(p.time as string) : undefined;
      if (i == null) return setTip(null);
      setTip({ side: tipSide(p.point!.x, el.clientWidth), bar: bars[i], pct: i > 0 ? (bars[i].close / bars[i - 1].close - 1) * 100 : null });
    });
    const stop = autosize(chart, el);
    return () => { stop(); chart.remove(); };
  }, [bars]);

  return (
    <div className="relative w-full">
      <div ref={boxRef} className={`w-full ${CHART_H}`} data-testid="chart-set" />
      {tip && (
        <div className={`${TIP} ${tip.side}`}>
          <p className="text-white/70">{formatThaiDay(tip.bar.date)}</p>
          <p className="font-semibold tabular-nums text-white">SET {n2(tip.bar.close)}
            {tip.pct != null && <span className={tip.pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}> {tip.pct >= 0 ? '+' : '−'}{Math.abs(tip.pct).toFixed(2)}%</span>}</p>
          {tip.bar.marker && <p className={tip.bar.marker === 'FTD' ? 'text-emerald-400' : 'text-rose-400'}>{tip.bar.marker === 'FTD' ? 'FTD · วันยืนยันการกลับตัว' : 'DD · วันขายหนัก'}</p>}
        </div>
      )}
    </div>
  );
}
