'use client';

import { useState } from 'react';
import { nearestStrategy, STRATEGY_LABEL } from '@/lib/quantScanner';
import { extent, fmt, linePath, monthMarks, yTicks } from '@/lib/scanDesk';
import type { ScannerStock } from '@/lib/scannerStocks';
import { formatShortThaiDate } from '@/lib/utils';

export const PRICE_COLOR = '#e8eaed';
export const EMA_COLOR = '#8e90ff';
const EFIN_COLOR = '#f0b35a';
const ENTRY_COLOR = '#f6d57a';
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const RANGES: [number, string][] = [[21, '1 เดือน'], [63, '3 เดือน'], [126, '6 เดือน']];
const H = 380;       // หน่วยของ viewBox · ราคาอยู่ 4–348 · แถบวันที่ติด eFin 364–376
const LABEL_GAP = 28; // ป้าย 2 เส้นห่างน้อยกว่านี้ (หน่วย viewBox) = จะทับกัน → รวมเป็นป้ายเดียว
const pct = (y: number) => `${((y / H) * 100).toFixed(2)}%`;

/** กราฟราคาปิดแกน y เดียว · มีราคา 6 เดือน = EMA50 + ช่วงเวลา + วันที่ติด eFin · ไม่มี = กราฟย่อ (เขียนกำกับ) */
export default function PriceChart({ stock, dates, tall }: { stock: ScannerStock; dates: string[]; tall: boolean }) {
  const [range, setRange] = useState(126);
  const [hover, setHover] = useState<number | null>(null);
  const full = stock.chart === 'full';
  const height = tall ? 'h-[360px]' : 'h-[210px]';

  const n = full ? Math.min(range, dates.length) : stock.closes.length, off = stock.closes.length - n;
  const p = stock.closes.slice(off), e = stock.ema50.slice(off), ds = full ? dates.slice(off) : [];
  const ext = extent(p, e);

  let body = <div className={`flex ${height} items-center justify-center text-body text-meta`}>ไม่มีข้อมูลราคาของหุ้นตัวนี้</div>;
  let hoverText = '';
  if (ext) {
    let [lo, hi] = ext;
    const high52 = stock.high52 != null && stock.high52 <= hi * 1.12 ? stock.high52 : null;
    // จุดเข้าของกลยุทธ์ที่ใกล้ที่สุด (ตัวเดียวกับ "ระยะถึงจุดเข้า") · ไกลจากช่วงราคามาก = ไม่วาด
    const near = nearestStrategy(stock.chips);
    const entryRaw = near && stock.chips.find(c => c.key === near.key)?.entry;
    const entry = entryRaw != null && entryRaw <= hi * 1.12 && entryRaw >= lo * 0.88 ? entryRaw : null;
    for (const v of [high52, entry]) if (v != null) { hi = Math.max(hi, v); lo = Math.min(lo, v); }
    const pad = (hi - lo) * 0.07 || hi * 0.05 || 1;
    lo -= pad; hi += pad;
    const x = (i: number) => 4 + (i * 992) / Math.max(1, n - 1);
    const y = (v: number) => 348 - ((v - lo) / (hi - lo)) * 344;
    const ticks = yTicks(lo, hi);
    const labels: { y: number; text: string; entry: boolean }[] = [];
    const entryText = entry != null && near ? `จุดเข้า ${STRATEGY_LABEL[near.key]} ${fmt(entry)}` : '';
    const highText = `สูงสุด 52 สัปดาห์${entry != null && high52 === entry ? '' : ` ${fmt(high52)}`}`;
    if (entry != null && high52 != null && Math.abs(y(entry) - y(high52)) < LABEL_GAP * (tall ? 1 : 1.6)) {
      labels.push({ y: Math.min(y(entry), y(high52)), text: `${entryText} · ${highText}`, entry: true });
    } else {
      if (high52 != null) labels.push({ y: y(high52), text: highText, entry: false });
      if (entry != null) labels.push({ y: y(entry), text: entryText, entry: true });
    }
    const line = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none' };
    if (hover != null && hover < n && p[hover] != null) {
      const ago = n - 1 - hover;
      hoverText = `${full ? formatShortThaiDate(ds[hover]) : ago ? `ย้อนหลัง ${ago} วัน` : 'วันล่าสุด'} ปิด ${fmt(p[hover])}${e[hover] != null ? ` · EMA50 ${fmt(e[hover])}` : ''}`;
    }
    body = (
      <>
        <div className="flex">
          <div
            className={`relative ${height} min-w-0 flex-1`} data-testid="chart-area"
            onPointerMove={ev => {
              const b = ev.currentTarget.getBoundingClientRect();
              setHover(Math.max(0, Math.min(n - 1, Math.round(((ev.clientX - b.left) / b.width) * (n - 1)))));
            }}
            onPointerLeave={() => setHover(null)}
          >
            <svg role="img" aria-label={`กราฟราคาปิด ${stock.ticker}${full ? ' กับ EMA50' : ' แบบย่อ'}`} viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <path d={ticks.values.map(v => `M0 ${y(v).toFixed(1)}H1000`).join('')} stroke="rgba(255,255,255,0.09)" {...line} />
              {high52 != null && <path d={`M0 ${y(high52).toFixed(1)}H1000`} stroke="rgba(255,255,255,0.4)" strokeDasharray="5 5" {...line} />}
              {entry != null && <path d={`M0 ${y(entry).toFixed(1)}H1000`} stroke={ENTRY_COLOR} strokeWidth={1.5} strokeDasharray="8 4" {...line} />}
              <path d={linePath(e, x, y)} stroke={EMA_COLOR} strokeWidth={1.8} {...line} />
              <path d={linePath(p, x, y)} stroke={PRICE_COLOR} strokeWidth={2.4} strokeLinejoin="round" {...line} />
              <path d={stock.efinDays.filter(i => i >= off).map(i => `M${x(i - off).toFixed(1)} 364V376`).join('')} stroke={EFIN_COLOR} strokeWidth={Math.min(8, (992 / Math.max(1, n - 1)) * 0.6)} fill="none" data-testid="chart-efin-days" />
              {hoverText && <path d={`M${x(hover!).toFixed(1)} 0V356`} stroke="rgba(255,255,255,0.5)" {...line} />}
            </svg>
            {labels.map(l => (
              <span key={l.text} data-testid="chart-label" className={`absolute left-0 -translate-y-1/2 whitespace-nowrap bg-[#13161e] pr-1.5 text-label ${l.entry ? 'text-[#f6d57a]' : 'text-meta'}`} style={{ top: pct(l.y) }}>
                {l.text}
              </span>
            ))}
          </div>
          <div className={`relative ${height} w-14 flex-none text-label tabular-nums text-meta`} aria-hidden="true">
            {ticks.values.map(v => (
              <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: pct(y(v)) }}>{fmt(v, ticks.digits)}</span>
            ))}
          </div>
        </div>
        <div className="relative mr-14 h-6 text-label text-meta" aria-hidden="true">
          {!full && <span className="absolute left-0">{n} วันที่ซื้อขายล่าสุด</span>}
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
        {full ? (
          <>
            <Key color={PRICE_COLOR} label="ราคาปิด" />
            <Key color={EMA_COLOR} label="EMA50" />
            <span className="flex items-center gap-2">
              <svg width="22" height="10" aria-hidden="true"><path d="M2 0V10M8 0V10M14 0V10M20 0V10" stroke={EFIN_COLOR} strokeWidth="3" /></svg>
              วันที่ติดสูตร eFin
            </span>
          </>
        ) : stock.chart === 'short' && (
          <>
            <span className="rounded-md border border-[#f0b35a]/50 px-2 font-semibold text-[#f6cf94]" data-testid="chart-short">กราฟย่อ</span>
            <span>ราคาปิด {n} วัน · ยังไม่มีราคา 6 เดือน</span>
          </>
        )}
        <span className="tabular-nums text-ink" data-testid="chart-hover">{hoverText}</span>
        {full && <span className="ml-auto flex gap-1">
          {RANGES.map(([k, label]) => (
            <button
              key={k} type="button" aria-pressed={range === k} onClick={() => { setRange(k); setHover(null); }}
              className={`h-11 rounded-lg px-3.5 text-body transition-colors ${range === k ? 'bg-white/10 text-white' : 'text-meta hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </span>}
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
