'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import NewListingBadge from '@/components/NewListingBadge';
import type { ScanEntry } from '@/lib/scanData';
import rsRaw from '@/data/scans/rs_ranking.json';
import stageRaw from '@/data/scans/stage_all.json';
import { shownStage, shownStageMap } from '@/lib/stageConfirm';
import { tvPriceNote } from '@/lib/priceSource';

type LivePrice = { price: number; changePercent: number };
type TickerWithScan = { ticker: string; scan: ScanEntry | null };
type SubsectorData = { subsector: string; tickers: TickerWithScan[] };

const rsMap = new Map<string, number>(
  (rsRaw as { Ticker: string; RS_Rating: number }[]).map(r => [r.Ticker, r.RS_Rating])
);
const stageAllMap = new Map<string, string>(
  (stageRaw as { Ticker: string; Stage: string }[]).map(r => [r.Ticker, r.Stage])
);
// Stage ยืนยัน (stage_all.json Stage_Confirmed · แบบ D) มาก่อน · ไม่มีฟิลด์ = combined.stage / stage_all ดิบเหมือนเดิม
const stageAllConfirmed = shownStageMap(stageRaw, { confirmedOnly: true });

interface Bar { time: string; open: number; high: number; low: number; close: number; }

function stageCls(stage: string | null): string {
  if (!stage) return 'bg-white/[0.07] text-white/30';
  if (stage === 'S.Bull') return 'bg-[#1b5e20] text-white';
  if (stage === 'Bull') return 'bg-[#4caf50] text-black font-bold';
  if (stage === 'Accumulation') return 'bg-[#00bcd4] text-black font-bold';
  if (stage === 'Recovery') return 'bg-[#9e9e9e] text-black font-bold';
  if (stage === 'Warning') return 'bg-[#FFEB3B] text-black font-bold';
  if (stage === 'Distribution') return 'bg-[#ff9800] text-black font-bold';
  if (stage === 'UNKNOWN' || stage === 'Unknown') return 'bg-[#424242] text-white font-bold';
  if (stage === 'IPO') return 'bg-white/[0.08] text-white/60 border border-white/20 font-bold'; // ข้อมูลยังไม่พอคำนวณ stage
  if (stage === 'Bear') return 'bg-[#ef5350] text-white font-bold';
  return 'bg-[#FCEBEB] text-[#791F1F]';
}

function rsBarColor(score: number): string {
  if (score >= 70) return '#2dd4a0';
  if (score >= 40) return '#fbbf24';
  return '#f87171';
}

// ── Canvas drawing ──────────────────────────────────────────────────────────

function drawCandlestick(canvas: HTMLCanvasElement, bars: Bar[]): void {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  if (!W || !H || !bars.length) return;

  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const maxH = Math.max(...bars.map(b => b.high));
  const minL = Math.min(...bars.map(b => b.low));
  const span = maxH - minL || 1;
  const PAD = 2;
  const n = bars.length;
  const slotW = W / n;
  const bw = Math.max(1, slotW * 0.6);
  const toY = (v: number) => PAD + ((maxH - v) / span) * (H - PAD * 2);

  bars.forEach((bar, i) => {
    const cx = i * slotW + slotW / 2;
    const bull = bar.close >= bar.open;
    const color = bull ? '#26a69a' : '#ef5350';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(cx, toY(bar.high));
    ctx.lineTo(cx, toY(bar.low));
    ctx.stroke();

    const top = toY(Math.max(bar.open, bar.close));
    const bot = toY(Math.min(bar.open, bar.close));
    ctx.fillRect(cx - bw / 2, top, bw, Math.max(1, bot - top));
  });
}

// ── Throttled fetch queue — max 5 concurrent, 300 ms between batches ────────

type QueueEntry = {
  ticker: string;
  resolve: (bars: Bar[]) => void;
  reject: (err: unknown) => void;
};
const _queue: QueueEntry[] = [];
let _running = false;

async function _processQueue() {
  if (_running) return;
  _running = true;
  while (_queue.length > 0) {
    const batch = _queue.splice(0, 5);
    await Promise.all(
      batch.map(({ ticker, resolve, reject }) =>
        fetch(`/api/chart/${encodeURIComponent(ticker)}?interval=1d&range=2mo`)
          .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
          .then(({ data = [] }: { data: Bar[] }) => resolve(data))
          .catch(reject)
      )
    );
    if (_queue.length > 0) await new Promise(r => setTimeout(r, 300));
  }
  _running = false;
}

function queueChartFetch(ticker: string): Promise<Bar[]> {
  return new Promise((resolve, reject) => {
    _queue.push({ ticker, resolve, reject });
    _processQueue();
  });
}

// ── Lazy-load candlestick per ticker ────────────────────────────────────────

type ChartStatus = 'idle' | 'loading' | 'ok' | 'insufficient' | 'error';

function TickerCandleChart({ ticker }: { ticker: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [bars, setBars] = useState<Bar[]>([]);
  const [status, setStatus] = useState<ChartStatus>('idle');
  const fetchedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const el = wrapRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || fetchedRef.current) return;
        fetchedRef.current = true;
        obs.disconnect();
        setStatus('loading');
        queueChartFetch(ticker)
          .then((data: Bar[]) => {
            if (cancelled) return;
            if (data.length < 5) {
              setStatus('insufficient');
            } else {
              setBars(data);
              setStatus('ok');
            }
          })
          .catch(() => { if (!cancelled) setStatus('error'); });
      },
      { rootMargin: '120px' }
    );
    obs.observe(el);
    return () => { cancelled = true; obs.disconnect(); };
  }, [ticker]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !bars.length) return;
    const raf = requestAnimationFrame(() => drawCandlestick(c, bars));
    return () => cancelAnimationFrame(raf);
  }, [bars, ticker]);

  return (
    <div ref={wrapRef} className="relative w-full my-1.5" style={{ height: 55 }}>
      {status === 'loading' && (
        <div className="absolute inset-0 rounded bg-white/[0.03] animate-pulse" />
      )}
      {status === 'insufficient' && (
        <div className="absolute inset-0 rounded bg-white/[0.03] flex items-center justify-center">
          <span className="text-[9px] text-white/20">ไม่มีข้อมูลเพียงพอ</span>
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 rounded bg-white/[0.04] flex items-center justify-center">
          <span className="text-[9px] text-white/25">N/A</span>
        </div>
      )}
      {status === 'idle' && (
        <div className="absolute inset-0 rounded bg-white/[0.02]" />
      )}
      {/* canvas transparent until drawn; sits on top of overlay divs */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ opacity: status === 'ok' ? 1 : 0 }}
      />
    </div>
  );
}

function renderGrowthChip(growth: number | null | undefined) {
  if (growth == null) {
    return (
      <span className="text-[9px] px-[6px] py-[2px] rounded-md font-medium leading-none tabular-nums bg-white/5 text-white/30 flex-shrink-0">
        Gr —
      </span>
    );
  }
  const isHigh = growth >= 20;
  const isPositive = growth >= 0;
  const cls = isHigh
    ? 'bg-emerald-500/12 text-emerald-400'
    : isPositive
    ? 'bg-white/5 text-white/40'
    : 'bg-red-500/10 text-red-400';
  const sign = growth > 0 ? '+' : '';
  const text = `${sign}${growth.toFixed(0)}%`;

  return (
    <span
      className={`text-[9px] px-[6px] py-[2px] rounded-md font-medium leading-none tabular-nums flex-shrink-0 ${cls}`}
      title={`Revenue Growth: ${growth.toFixed(1)}%`}
    >
      Gr {text}
    </span>
  );
}

// ── Main grid ────────────────────────────────────────────────────────────────

export default function SectorTickerGrid({
  subsectors,
  priceMap: initialPriceMap,
}: {
  subsectors: SubsectorData[];
  priceMap?: Record<string, LivePrice>;
}) {
  const [internalPriceMap, setInternalPriceMap] = useState<Record<string, LivePrice>>({});

  useEffect(() => {
    if (initialPriceMap && Object.keys(initialPriceMap).length > 0) return;
    const allTickers = subsectors.flatMap(s => s.tickers.map(t => t.ticker));
    if (allTickers.length === 0) return;
    fetch(`/api/prices?symbols=${allTickers.map(t => encodeURIComponent(t)).join(',')}`)
      .then(r => r.json())
      .then(json => { if (json.prices) setInternalPriceMap(json.prices); })
      .catch(() => {});
  }, [subsectors, initialPriceMap]);

  const priceMap = initialPriceMap && Object.keys(initialPriceMap).length > 0 ? initialPriceMap : internalPriceMap;

  return (
    <div className="space-y-5">
      {subsectors.map(sub => (
        <div key={sub.subsector} className="bg-[#13161e] border border-white/[0.07] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between">
            <p className="text-[13px] font-semibold text-white">{sub.subsector}</p>
            <span className="text-[11px] text-white/40">{sub.tickers.length} หุ้น</span>
          </div>
          <div className="p-3 grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {sub.tickers.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-white/40 col-span-full">
                ไม่มีหุ้นผ่านตัวกรอง — ลองปิด filter บางตัว
              </div>
            ) : (
              sub.tickers.map(({ ticker, scan }) => {
                const live = priceMap[ticker];
                const rs = scan?.rs_score ?? rsMap.get(ticker) ?? null;
                const stage = stageAllConfirmed.get(ticker) ?? shownStage(scan) ?? stageAllMap.get(ticker) ?? null;
                const isLeader = rs !== null && rs >= 80 && (stage === 'S.Bull' || stage === 'Bull');

                return (
                  <Link
                    key={ticker}
                    href={`/stock/${ticker}`}
                    className={`bg-white/[0.04] hover:bg-white/[0.07] rounded-lg p-3 transition-colors block border ${
                      isLeader
                        ? 'border-emerald-500/35 ring-1 ring-emerald-500/10'
                        : 'border-transparent'
                    }`}
                  >
                    {/* Header: ticker + price */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[13px] font-bold text-white leading-tight">
                        {ticker}
                        <NewListingBadge ticker={ticker} className="ml-1.5" />
                      </span>
                      <div className="text-right flex-shrink-0">
                        {live ? (
                          <>
                            <div className="text-[17px] font-medium text-white tabular-nums leading-tight" title={tvPriceNote()}>
                              {live.price.toFixed(2)}
                            </div>
                            <div className={`text-[12px] font-medium tabular-nums leading-tight ${live.changePercent >= 0 ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}`}>
                              {live.changePercent >= 0 ? '+' : ''}{live.changePercent.toFixed(2)}%
                            </div>
                          </>
                        ) : scan ? (
                          <span className="text-[17px] font-medium text-white/40 tabular-nums" title="ราคาปิด ณ วันสแกน (ดึงราคาสดไม่ได้)">
                            {scan.price.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-[17px] font-medium text-white/40 tabular-nums">—</span>
                        )}
                      </div>
                    </div>

                    {/* Stage + signal badges */}
                    <div className="flex flex-wrap gap-1 mb-1">
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${stageCls(stage || 'UNKNOWN')}`}>
                        {stage || 'UNKNOWN'}
                      </span>
                      {scan?.sepa && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#EAF3DE] text-[#27500A]">SEPA</span>
                      )}
                      {scan?.kell && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#E6F1FB] text-[#0C447C]">Kell</span>
                      )}
                      {scan?.breakout && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#E6F1FB] text-[#0C447C]">BO</span>
                      )}
                      {/* ADTV floor ไม่ใช่ confluence axis เดียวกับ combo_score — หุ้นที่
                          ผ่าน SEPA/Kell แต่สภาพคล่องต่ำกว่า floor ยังนับคะแนนปกติ
                          (โผล่ + ติด flag เหมือนหน้า /sepa /kell) ค่า ADTV จริงไม่ได้
                          ส่งมาถึง combined.json — ดูตัวเลขที่หน้าสแกนต้นทาง */}
                      {scan?.Low_Liquidity && (scan?.sepa || scan?.kell) && (
                        <span
                          title="ADTV ต่ำกว่า floor (10 ลบ./วัน) ในอย่างน้อย 1 สแกนที่ผ่าน — ดูค่าจริงที่หน้า SEPA/Kell"
                          className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-500"
                        >
                          ADTV ต่ำ
                        </span>
                      )}
                    </div>

                    {/* Candlestick chart */}
                    <TickerCandleChart ticker={ticker} />

                    {/* RS bar + metrics */}
                    <div className="flex items-center gap-1.5 mt-auto pt-1">
                      {rs !== null ? (
                        <>
                          <div className="flex-1 h-[5px] bg-white/[0.07] rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, rs))}%`, backgroundColor: rsBarColor(rs) }}
                            />
                          </div>
                          <span
                            className="text-[11px] font-bold tabular-nums flex-shrink-0"
                            style={{ color: rsBarColor(rs) }}
                          >
                            RS {rs}
                          </span>
                        </>
                      ) : (
                        <span className="text-[10px] text-white/25 flex-1">RS —</span>
                      )}
                      {renderGrowthChip(scan?.growth_qoq ?? scan?.growth_yoy ?? null)}
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
