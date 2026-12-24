'use client';

// กราฟราคาปิดแบบเส้นจากข้อมูลในหน้า — ใช้เมื่อโหลดกราฟหลัก (components/StockChart) ไม่ได้
import { useState } from 'react';
import type { ChartPriceLine } from '@/components/StockChart';
import { extent, fmt, linePath, monthMarks, yTicks } from '@/lib/scanDesk';
import type { SeenInfo } from '@/lib/firstSeen';
import type { ScanStock } from '@/lib/scanPages';
import { formatShortThaiDate } from '@/lib/utils';

export const PRICE_COLOR = '#e8eaed';
export const EMA_COLOR = '#f0c04f';
/** สีเดียวกับลูกศรในกราฟหลัก (StockChart) */
export const SEEN_COLOR = { first: '#f59e0b', again: '#22c55e', since: '#9ca3af' };
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const H = 380;        // หน่วยของ viewBox · ราคาอยู่ 4–348
const LABEL_GAP = 24; // ป้าย 2 เส้นห่างน้อยกว่านี้ = ขยับลง
const pct = (y: number) => `${((y / H) * 100).toFixed(2)}%`;

/** ระดับราคาที่วาดในกราฟ: จุดเข้า / คัท ของทุกกลยุทธ์ที่ติด + สูงสุด 52 สัปดาห์ · ไกลจากช่วงราคามาก = ไม่วาด */
export function priceLevels(s: ScanStock, name: (key: string) => string): ChartPriceLine[] {
  const r = extent(s.closes);
  if (!r) return [];
  const room = (r[1] - r[0] || r[1] * 0.1) * 0.35;
  return [
    ...s.chips.flatMap(c => [
      ...(c.entry != null ? [{ price: c.entry, color: '#f6d57a', title: `จุดเข้า ${name(c.key)}` }] : []),
      ...(c.stop != null ? [{ price: c.stop, color: '#fb7185', title: `คัท ${name(c.key)}` }] : []),
    ]),
    ...(s.high52 != null ? [{ price: s.high52, color: '#9aa0ab', title: `สูงสุด 52 สัปดาห์${s.high52Adj ? ' (ปรับปันผล)' : ''}` }] : []),
  ].filter(l => l.price >= r[0] - room && l.price <= r[1] + room);
}

export default function PriceChart({ stock, dates, days, height, seen, levels }: {
  stock: ScanStock; dates: string[]; days: number; height: number; seen: SeenInfo | null; levels: ChartPriceLine[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const full = stock.chart === 'full', style = { height };
  const n = full ? Math.min(days, dates.length) : stock.closes.length, off = stock.closes.length - n;
  const p = stock.closes.slice(off), e = stock.ema50.slice(off), ds = full ? dates.slice(off) : [];
  const ext = extent(p, e);
  if (!ext) return <div style={style} className="flex items-center justify-center text-body text-meta">ไม่มีข้อมูลราคาของหุ้นตัวนี้</div>;

  let lo = Math.min(ext[0], ...levels.map(l => l.price)), hi = Math.max(ext[1], ...levels.map(l => l.price));
  const pad = (hi - lo) * 0.07 || hi * 0.05 || 1;
  lo -= pad; hi += pad;
  const x = (i: number) => 4 + (i * 992) / Math.max(1, n - 1), y = (v: number) => 348 - ((v - lo) / (hi - lo)) * 344;
  const ticks = yTicks(lo, hi);
  const labels = [...levels].sort((a, b) => b.price - a.price).reduce<(ChartPriceLine & { y: number })[]>((out, l) => [...out, { ...l, y: Math.max(y(l.price), (out.at(-1)?.y ?? -99) + LABEL_GAP) }], []);
  const marks = (full ? seen?.rounds ?? [] : []).flatMap((r, i) => {
    const at = r.date < ds[0] ? -1 : ds.findIndex(d => d >= r.date);
    return at >= 0 && p[at] != null ? [{ at, y: y(p[at]!), color: i ? SEEN_COLOR.again : seen?.since ? SEEN_COLOR.since : SEEN_COLOR.first }] : [];
  });
  const line = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none' };
  const ago = hover == null ? 0 : n - 1 - hover;
  const hoverText = hover != null && hover < n && p[hover] != null
    ? `${full ? formatShortThaiDate(ds[hover]) : ago ? `ย้อนหลัง ${ago} วัน` : 'วันล่าสุด'} ปิด ${fmt(p[hover])}${e[hover] != null ? ` · EMA50 ${fmt(e[hover])}` : ''}` : '';
  return (
    <div data-testid="line-fallback" data-arrows={marks.length}>
      <p className="min-h-5 text-label text-white/80">{hoverText || <>{full ? 'ราคาปิด (ขาว) · EMA50 (เหลือง)' : `กราฟย่อ · ราคาปิด ${n} วัน ไม่มีวันที่กำกับ จึงไม่แสดงจุดเจอ`}</>}</p>
      <div className="flex">
        <div className="relative min-w-0 flex-1" style={style} onPointerLeave={() => setHover(null)}
          onPointerMove={ev => { const b = ev.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(n - 1, Math.round(((ev.clientX - b.left) / b.width) * (n - 1))))); }}>
          <svg role="img" aria-label={`กราฟราคาปิด ${stock.ticker}`} viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
            <path d={ticks.values.map(v => `M0 ${y(v).toFixed(1)}H1000`).join('')} stroke="rgba(255,255,255,0.09)" {...line} />
            {levels.map(l => <path key={l.title} d={`M0 ${y(l.price).toFixed(1)}H1000`} stroke={l.color} strokeDasharray="6 5" {...line} />)}
            <path d={linePath(e, x, y)} stroke={EMA_COLOR} strokeWidth={1.8} {...line} />
            <path d={linePath(p, x, y)} stroke={PRICE_COLOR} strokeWidth={2.2} strokeLinejoin="round" {...line} />
            {hoverText && <path d={`M${x(hover!).toFixed(1)} 0V356`} stroke="rgba(255,255,255,0.5)" {...line} />}
          </svg>
          {marks.map(m => <span key={m.at} aria-hidden="true" className="absolute -translate-x-1/2 text-label leading-4" style={{ left: `${(x(m.at) / 10).toFixed(2)}%`, top: pct(m.y + 8), color: m.color }}>▲</span>)}
          {labels.map(l => <span key={l.title} className="absolute left-0 -translate-y-1/2 whitespace-nowrap bg-[#13161e] pr-1.5 text-label" style={{ top: pct(l.y), color: l.color }}>{l.title} {fmt(l.price)}</span>)}
        </div>
        <div className="relative w-14 flex-none text-label tabular-nums text-meta" style={style} aria-hidden="true">
          {ticks.values.map(v => <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: pct(y(v)) }}>{fmt(v, ticks.digits)}</span>)}
        </div>
      </div>
      <div className="relative mr-14 h-6 text-label text-meta" aria-hidden="true">
        {monthMarks(ds).map(m => <span key={m.i} className="absolute" style={{ left: `${(x(m.i) / 10).toFixed(2)}%` }}>{MONTHS[m.month - 1]}</span>)}
      </div>
    </div>
  );
}
