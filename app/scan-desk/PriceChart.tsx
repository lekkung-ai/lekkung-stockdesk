'use client';

import { useState } from 'react';
import { extent, fmt, linePath, monthMarks, yTicks, type DeskStock } from '@/lib/scanDesk';
import { formatShortThaiDate } from '@/lib/utils';

export const PRICE_COLOR = '#e8eaed';
export const EMA_COLOR = '#8e90ff';
const EFIN_COLOR = '#f0b35a';
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const RANGES: [number, string][] = [[21, '1 เดือน'], [63, '3 เดือน'], [126, '6 เดือน']];
const H = 380;       // สูงรวม · ราคาอยู่ 4–348 · แถบวันที่ติด eFin 364–376
const pct = (y: number) => `${((y / H) * 100).toFixed(2)}%`;

/** กราฟราคาปิด + EMA50 (แกน y เดียว) + ขีดวันที่ติดสูตร eFin */
export default function PriceChart({ stock, dates }: { stock: DeskStock; dates: string[] }) {
  const [range, setRange] = useState(126);
  const [hover, setHover] = useState<number | null>(null);

  const n = Math.min(range, dates.length), off = dates.length - n;
  const p = stock.closes.slice(off), e = stock.ema50.slice(off), ds = dates.slice(off);
  const ext = extent(p, e);

  let body = <div className="flex h-[380px] items-center justify-center text-body text-meta">ไม่มีข้อมูลราคาของหุ้นตัวนี้</div>;
  let hoverText = '';
  if (ext) {
    let [lo, hi] = ext;
    const high52 = stock.high52 != null && stock.high52 <= hi * 1.12 ? stock.high52 : null;
    if (high52 != null) hi = Math.max(hi, high52);
    const pad = (hi - lo) * 0.07 || hi * 0.05 || 1;
    lo -= pad; hi += pad;
    const x = (i: number) => 4 + (i * 992) / Math.max(1, n - 1);
    const y = (v: number) => 348 - ((v - lo) / (hi - lo)) * 344;
    const ticks = yTicks(lo, hi);
    const line = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none' };
    if (hover != null && hover < n && p[hover] != null) {
      hoverText = `${formatShortThaiDate(ds[hover])} ปิด ${fmt(p[hover])}${e[hover] != null ? ` · EMA50 ${fmt(e[hover])}` : ''}`;
    }
    body = (
      <>
        <div className="flex">
          <div
            className="relative h-[380px] min-w-0 flex-1"
            onPointerMove={ev => {
              const b = ev.currentTarget.getBoundingClientRect();
              setHover(Math.max(0, Math.min(n - 1, Math.round(((ev.clientX - b.left) / b.width) * (n - 1)))));
            }}
            onPointerLeave={() => setHover(null)}
          >
            <svg role="img" aria-label={`กราฟราคาปิด ${stock.ticker} กับ EMA50`} viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <path d={ticks.values.map(v => `M0 ${y(v).toFixed(1)}H1000`).join('')} stroke="rgba(255,255,255,0.09)" {...line} />
              {high52 != null && <path d={`M0 ${y(high52).toFixed(1)}H1000`} stroke="rgba(255,255,255,0.4)" strokeDasharray="5 5" {...line} />}
              <path d={linePath(e, x, y)} stroke={EMA_COLOR} strokeWidth={1.8} {...line} />
              <path d={linePath(p, x, y)} stroke={PRICE_COLOR} strokeWidth={2.4} strokeLinejoin="round" {...line} />
              <path d={stock.efinDays.filter(i => i >= off).map(i => `M${x(i - off).toFixed(1)} 364V376`).join('')} stroke={EFIN_COLOR} strokeWidth={Math.min(8, (992 / Math.max(1, n - 1)) * 0.6)} fill="none" data-testid="desk-efin-days" />
              {hoverText && <path d={`M${x(hover!).toFixed(1)} 0V356`} stroke="rgba(255,255,255,0.5)" {...line} />}
            </svg>
            {high52 != null && (
              <span className="absolute left-0 -translate-y-1/2 bg-[#13161e] pr-1.5 text-label text-meta" style={{ top: pct(y(high52)) }}>
                สูงสุด 52 สัปดาห์ {fmt(high52)}
              </span>
            )}
          </div>
          <div className="relative h-[380px] w-14 flex-none text-label tabular-nums text-meta" aria-hidden="true">
            {ticks.values.map(v => (
              <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: pct(y(v)) }}>{fmt(v, ticks.digits)}</span>
            ))}
          </div>
        </div>
        <div className="relative mr-14 h-6 text-label text-meta" aria-hidden="true">
          {monthMarks(ds).map(m => (
            <span key={m.i} className="absolute" style={{ left: `${(x(m.i) / 10).toFixed(2)}%` }}>{MONTHS[m.month - 1]}</span>
          ))}
        </div>
      </>
    );
  }

  return (
    <div>
      <div className="mb-2 mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-label text-white/80">
        <Key color={PRICE_COLOR} label="ราคาปิด" />
        <Key color={EMA_COLOR} label="EMA50" />
        <span className="flex items-center gap-2">
          <svg width="22" height="10" aria-hidden="true"><path d="M2 0V10M8 0V10M14 0V10M20 0V10" stroke={EFIN_COLOR} strokeWidth="3" /></svg>
          วันที่ติดสูตร eFin
        </span>
        <span className="tabular-nums text-ink" data-testid="desk-hover">{hoverText}</span>
        <span className="ml-auto flex gap-1">
          {RANGES.map(([k, label]) => (
            <button
              key={k} type="button" aria-pressed={range === k} onClick={() => { setRange(k); setHover(null); }}
              className={`h-11 rounded-lg px-3.5 text-body transition-colors ${range === k ? 'bg-white/10 text-white' : 'text-meta hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </span>
      </div>
      {body}
    </div>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-[3px] w-[22px]" style={{ background: color }} />{label}
    </span>
  );
}
