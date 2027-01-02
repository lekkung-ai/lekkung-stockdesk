'use client';
// หน้าหุ้น: ตัวชี้วัดเทคนิค ณ แท่งวันล่าสุด (lib/technicals.ts · ราคา URL เดียวกับกราฟจึงใช้ cache ร่วมกัน)
import { useEffect, useState } from 'react';
import { cleanBars } from '@/lib/backtest';
import { chartUrl } from '@/lib/chartUrl';
import { readAdx, readBb, readMacd, readRsi, readStoch, technicals, type Technicals } from '@/lib/technicals';

const MUTED = 'text-[#a3aabb]';
const sign = (v: number, d = 1) => `${v > 0 ? '+' : ''}${v.toFixed(d)}`;

export default function StockTechnicals({ ticker }: { ticker: string }) {
  const [t, setT] = useState<Technicals | null>(null);
  useEffect(() => {
    let live = true;
    fetch(chartUrl(ticker, true)).then(r => (r.ok ? r.json() : null)).then(j => { if (live) setT(technicals(cleanBars(j?.data))); }).catch(() => {});
    return () => { live = false; };
  }, [ticker]);
  if (!t) return null;
  const tiles: [string, string, string][] = [
    ['RSI (14)', t.rsi.toFixed(1), readRsi(t.rsi)],
    ['MACD hist (12,26,9)', sign(t.macdHist, 2), readMacd(t)],
    ['Stochastic (14,3,3)', `${t.k.toFixed(0)} / ${t.d.toFixed(0)}`, readStoch(t.k)],
    ['ADX (14)', t.adx.toFixed(1), readAdx(t)],
    ['Bollinger (20,2)', `${t.bbLow.toFixed(2)}–${t.bbUp.toFixed(2)}`, readBb(t.bbPos)],
    ['ATR (14)', `${t.atrPct.toFixed(1)}%`, `แกว่งวันละราว ${t.atr.toFixed(2)} บาท`],
  ];
  return (
    <div className="@container rounded-xl border border-white/[0.07] bg-[#13161e] p-4" data-testid="technicals">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="text-[17px] font-semibold text-[#eceef3]">ตัวชี้วัดเทคนิค</h3>
        <span className={`text-[14px] ${MUTED}`}>แท่งวัน {new Date(t.date).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' })}{t.relVol != null && ` · วอลุ่ม ${t.relVol.toFixed(1)} เท่าของเฉลี่ย 20 วัน`}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 @lg:grid-cols-3">
        {tiles.map(([label, value, read]) => (
          <div key={label} className="min-w-0 rounded-lg bg-white/[0.035] px-3 py-2.5">
            <div className={`text-[14px] font-medium ${MUTED}`}>{label}</div>
            <div className="mt-0.5 text-[18px] font-semibold leading-snug text-[#eceef3]">{value}</div>
            <div className="mt-0.5 text-[14px] text-[#b4bac8]">{read}</div>
          </div>
        ))}
      </div>
      <h4 className={`mb-1.5 mt-3 text-[14px] font-medium ${MUTED}`}>ราคาห่างจากเส้นค่าเฉลี่ย</h4>
      <div className="grid grid-cols-3 gap-x-1 gap-y-3 text-center @md:grid-cols-5">
        {t.ma.map(m => (
          <div key={m.label} className="min-w-0">
            <div className={`text-[14px] ${MUTED}`}>{m.label}</div>
            <div className={`text-[15px] font-semibold ${m.dist == null ? MUTED : m.dist >= 0 ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}`}>{m.dist == null ? '—' : `${sign(m.dist)}%`}</div>
            <div className={`text-[14px] ${MUTED}`}>{m.value?.toFixed(2) ?? ''}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
