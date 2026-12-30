'use client';

import { useEffect, useState } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import type { SectorImpact as SectorImpactItem, StockImpact } from '@/app/api/index-impact/route';
import { signedNum } from '@/lib/homeEvents';
import type { ImpactSnapshot } from '@/lib/impactSnapshot';
import { thaiShortDate } from '@/lib/overviewData';

const COMPACT_ROWS = 5; // ตอนย่อ: หนุน 5 ตัว กด 5 ตัว

interface ImpactData {
  setIndex: { current: number; prevClose: number; change: number; changePercent: number };
  /** รวมทุกตัว (gainers / losers มีแค่ 10 ตัวแรก) */
  netImpact: number;
  gainers: StockImpact[];
  losers: StockImpact[];
  sectorImpacts: SectorImpactItem[];
}

function fmt(n: number, decimals = 2): string {
  return n.toFixed(decimals);
}

const GREEN = '#1D9E75', RED = '#E24B4A';

/** แถวแบบย่อ: ชื่อ · % · impact */
function MiniRow({ item }: { item: StockImpact }) {
  const color = item.impact >= 0 ? GREEN : RED;
  return (
    <div className="flex items-baseline gap-2 py-1.5 border-b border-white/[0.04] last:border-0" data-testid="impact-row">
      <span className="text-[14px] font-bold text-white">{item.ticker}</span>
      <span className="text-[13px] tabular-nums text-white/50">{signedNum(item.pctChange, 1)}%</span>
      <span className="ml-auto whitespace-nowrap text-[14px] font-semibold tabular-nums" style={{ color }}>
        {signedNum(item.impact)} <span className="text-[13px] font-normal text-white/40">จุด</span>
      </span>
    </div>
  );
}

function MiniList({ title, items, color }: { title: string; items: StockImpact[]; color: string }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[13px] font-semibold" style={{ color }}>{title}</p>
      {items.length === 0 ? <p className="py-1.5 text-[13px] text-white/45">ไม่มี</p> : items.slice(0, COMPACT_ROWS).map(x => <MiniRow key={x.ticker} item={x} />)}
    </div>
  );
}

function StockRow({ item, positive }: { item: StockImpact; positive: boolean }) {
  const color = positive ? '#1D9E75' : '#E24B4A';

  return (
    <div className="flex items-center gap-1 py-[6px] border-b border-white/[0.04] last:border-0">
      <span className="text-[14px] font-bold text-white w-[58px] shrink-0">{item.ticker}</span>
      <span className="text-[13px] tabular-nums text-white/50 w-[46px] text-right shrink-0">
        {fmt(item.price, 2)}
      </span>
      <span className="text-[13px] tabular-nums w-[44px] text-right shrink-0" style={{ color }}>
        {signedNum(item.priceChange)}
      </span>
      <span className="text-[13px] tabular-nums w-[46px] text-right shrink-0" style={{ color }}>
        {signedNum(item.pctChange, 1)}%
      </span>
      <span className="text-[14px] font-semibold tabular-nums flex-1 text-right" style={{ color }}>
        {signedNum(item.impact)}
        <span className="text-[13px] font-normal text-white/45 ml-0.5">จุด</span>
      </span>
    </div>
  );
}

function SectorRow({ item, positive }: { item: SectorImpactItem; positive: boolean }) {
  const color = positive ? '#1D9E75' : '#E24B4A';
  return (
    <div className="flex items-center gap-2 py-[4px] border-b border-white/[0.04] last:border-0">
      <span className="text-[13px] font-bold text-white/75 w-[68px] shrink-0">{item.sector}</span>
      <span className="text-[13px] tabular-nums text-white/45 w-[30px] text-right shrink-0">
        {item.stockCount}
      </span>
      <span className="text-[13px] font-semibold tabular-nums flex-1 text-right" style={{ color }}>
        {signedNum(item.impact, 4)}
        <span className="text-[13px] font-normal text-white/45 ml-0.5">pt</span>
      </span>
    </div>
  );
}

const TABS = ['รายหุ้น', 'รายกลุ่ม'] as const;
type Tab = (typeof TABS)[number];

/** snapshot = ค่าหลังปิดตลาดล่าสุด ใช้เมื่อดึงข้อมูลสดไม่ได้ (บอกวันที่ไว้เสมอ) */
export default function IndexImpactSection({ snapshot = null }: { snapshot?: ImpactSnapshot | null }) {
  const [data, setData] = useState<ImpactData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [closeOf, setCloseOf] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('รายหุ้น');
  const [full, setFull] = useState(false);

  useEffect(() => {
    const failed = () => {
      if (snapshot) { setData(snapshot); setCloseOf(snapshot.date); } else setError(true);
      setLoading(false);
    };
    fetch('/api/index-impact')
      .then(r => r.json())
      .then(d => {
        if (d.error) { failed(); return; }
        setData(d);
        setLoading(false);
      })
      .catch(failed);
  }, [snapshot]);

  const totalGain = data?.gainers.reduce((s, x) => s + x.impact, 0) ?? 0;
  const totalLoss = data?.losers.reduce((s, x) => s + x.impact, 0) ?? 0;
  const netImpact = data?.netImpact ?? 0;
  const setIdx = data?.setIndex;
  const idxUp = (setIdx?.changePercent ?? 0) >= 0;

  const sectorGainers = (data?.sectorImpacts.filter(x => x.impact > 0) ?? []).slice(0, 8);
  const sectorLosers = [...(data?.sectorImpacts.filter(x => x.impact < 0) ?? [])].reverse().slice(0, 8);
  const sectorTotalGain = sectorGainers.reduce((s, x) => s + x.impact, 0);
  const sectorTotalLoss = sectorLosers.reduce((s, x) => s + x.impact, 0);

  return (
    <div className="@container bg-[#13161e] border border-white/[0.07] rounded-xl p-4" data-testid="home-index-impact">
      {/* Header */}
      <div className="flex items-start justify-between mb-3 flex-wrap gap-2">
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-wider text-white/45 mb-0.5">
            Index Impact {closeOf ? thaiShortDate(closeOf) : 'วันนี้'}
          </p>
          <p className="text-[13px] text-white/45">
            <span className="md:hidden">SET100</span>
            <span className="hidden md:inline">SET100 · คำนวณจาก market-cap weighted</span>
          </p>
          {closeOf && <p className="text-[13px] text-[#f0c04f]" data-testid="impact-close">ดึงข้อมูลสดไม่ได้ · แสดงค่าปิดตลาด {thaiShortDate(closeOf)}</p>}
        </div>
        {setIdx && setIdx.current > 0 && (
          <div className="text-right">
            <p className="text-[16px] font-bold text-white tabular-nums">
              {setIdx.current.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[13px] font-medium tabular-nums" style={{ color: idxUp ? '#1D9E75' : '#E24B4A' }}>
              {signedNum(setIdx.change)}{' '}
              <span className="text-[13px]">({signedNum(setIdx.changePercent)}%)</span>
            </p>
          </div>
        )}
      </div>

      {/* แท็บรายหุ้น / รายกลุ่ม — เฉพาะตอนกางดูครบ */}
      {full && data && <div className="flex gap-1.5 mb-3">
        {TABS.map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={`px-3 py-1.5 max-md:min-h-11 rounded-lg text-[13px] font-semibold transition-all ${
              tab === t ? 'bg-white/10 text-white' : 'bg-white/[0.03] text-white/35 hover:text-white/60'
            }`}
          >
            {t}
          </button>
        ))}
      </div>}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[0, 1].map(i => (
            <div key={i} className="space-y-2">
              {Array.from({ length: 6 }).map((_, j) => (
                <div key={j} className="h-7 bg-white/[0.05] rounded animate-pulse" />
              ))}
            </div>
          ))}
        </div>
      ) : error ? (
        <p className="text-[13px] text-white/45 py-4 text-center">โหลดข้อมูลไม่สำเร็จ</p>
      ) : !data ? (
        <p className="text-[13px] text-white/45 py-4 text-center">ไม่มีข้อมูล</p>
      ) : !full ? (
        <div data-testid="impact-compact">
          <p className="mb-2 text-[14px] text-white/60">รวมทุกตัวใน SET100 <b className="tabular-nums" style={{ color: netImpact >= 0 ? GREEN : RED }}>{signedNum(netImpact)} จุด</b></p>
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 min-[420px]:grid-cols-2">
            <MiniList title="หนุน SET" items={data.gainers} color={GREEN} />
            <MiniList title="กด SET" items={data.losers} color={RED} />
          </div>
        </div>
      ) : tab === 'รายหุ้น' ? (
        <>
          {(data.gainers.length > 0 || data.losers.length > 0) && (
            <div className="mb-3 flex items-center gap-2">
              <div
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-semibold"
                style={
                  netImpact >= 0
                    ? { background: 'rgba(29,158,117,.12)', color: '#1D9E75', border: '1px solid rgba(29,158,117,.25)' }
                    : { background: 'rgba(226,75,74,.12)', color: '#E24B4A', border: '1px solid rgba(226,75,74,.25)' }
                }
              >
                {netImpact >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                รวมทุกตัวใน SET100: {signedNum(netImpact)} จุด
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 @min-[540px]:grid-cols-2 gap-x-5 gap-y-4">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <TrendingUp size={13} style={{ color: '#1D9E75' }} />
                <span className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: '#1D9E75' }}>
                  หนุน SET
                </span>
              </div>
              <div className="flex items-center gap-1 py-1 border-b border-white/[0.07] mb-0.5">
                <span className="text-[13px] text-white/45 w-[58px] shrink-0">หุ้น</span>
                <span className="text-[13px] text-white/45 w-[46px] text-right shrink-0">ราคา</span>
                <span className="text-[13px] text-white/45 w-[44px] text-right shrink-0">เปลี่ยน</span>
                <span className="text-[13px] text-white/45 w-[46px] text-right shrink-0">%</span>
                <span className="text-[13px] text-white/45 flex-1 text-right">impact</span>
              </div>
              {data.gainers.length === 0 ? (
                <p className="text-[13px] text-white/45 py-3 text-center">ไม่มีหุ้นหนุน</p>
              ) : (
                data.gainers.map(item => <StockRow key={item.ticker} item={item} positive />)
              )}
              <div className="flex items-center justify-between pt-2 mt-1 border-t border-white/[0.06]">
                <span className="text-[13px] text-white/35">รวม {data.gainers.length} ตัวนี้</span>
                <span className="text-[15px] font-bold tabular-nums" style={{ color: '#1D9E75' }}>
                  {signedNum(totalGain)} จุด
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <TrendingDown size={13} style={{ color: '#E24B4A' }} />
                <span className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: '#E24B4A' }}>
                  กด SET
                </span>
              </div>
              <div className="flex items-center gap-1 py-1 border-b border-white/[0.07] mb-0.5">
                <span className="text-[13px] text-white/45 w-[58px] shrink-0">หุ้น</span>
                <span className="text-[13px] text-white/45 w-[46px] text-right shrink-0">ราคา</span>
                <span className="text-[13px] text-white/45 w-[44px] text-right shrink-0">เปลี่ยน</span>
                <span className="text-[13px] text-white/45 w-[46px] text-right shrink-0">%</span>
                <span className="text-[13px] text-white/45 flex-1 text-right">impact</span>
              </div>
              {data.losers.length === 0 ? (
                <p className="text-[13px] text-white/45 py-3 text-center">ไม่มีหุ้นกด</p>
              ) : (
                data.losers.map(item => <StockRow key={item.ticker} item={item} positive={false} />)
              )}
              <div className="flex items-center justify-between pt-2 mt-1 border-t border-white/[0.06]">
                <span className="text-[13px] text-white/35">รวม {data.losers.length} ตัวนี้</span>
                <span className="text-[15px] font-bold tabular-nums" style={{ color: '#E24B4A' }}>
                  {signedNum(totalLoss)} จุด
                </span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {data.sectorImpacts.length === 0 ? (
            <p className="text-[13px] text-white/45 py-4 text-center">ไม่มีข้อมูล</p>
          ) : (
            <>
              <div className="mb-2.5 flex items-center gap-2">
                <div
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-semibold"
                  style={
                    netImpact >= 0
                      ? { background: 'rgba(29,158,117,.12)', color: '#1D9E75', border: '1px solid rgba(29,158,117,.25)' }
                      : { background: 'rgba(226,75,74,.12)', color: '#E24B4A', border: '1px solid rgba(226,75,74,.25)' }
                  }
                >
                  {netImpact >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                  รวมทุกตัวใน SET100: {signedNum(netImpact)} จุด
                </div>
              </div>
              <div className="grid grid-cols-1 @min-[420px]:grid-cols-2 gap-x-4 gap-y-4">
                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <TrendingUp size={11} style={{ color: '#1D9E75' }} />
                    <span className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: '#1D9E75' }}>
                      หนุน SET
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pb-1 border-b border-white/[0.07] mb-0.5">
                    <span className="text-[13px] text-white/45 w-[68px] shrink-0">กลุ่ม</span>
                    <span className="text-[13px] text-white/45 w-[30px] text-right shrink-0">N</span>
                    <span className="text-[13px] text-white/45 flex-1 text-right">impact</span>
                  </div>
                  {sectorGainers.length === 0 ? (
                    <p className="text-[13px] text-white/45 py-3 text-center">ไม่มี</p>
                  ) : (
                    sectorGainers.map(item => <SectorRow key={item.sector} item={item} positive />)
                  )}
                  {sectorGainers.length > 0 && (
                    <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-white/[0.06]">
                      <span className="text-[13px] text-white/45">รวม {sectorGainers.length} กลุ่มนี้</span>
                      <span className="text-[13px] font-bold tabular-nums" style={{ color: '#1D9E75' }}>
                        {signedNum(sectorTotalGain)} pt
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <TrendingDown size={11} style={{ color: '#E24B4A' }} />
                    <span className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: '#E24B4A' }}>
                      กด SET
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pb-1 border-b border-white/[0.07] mb-0.5">
                    <span className="text-[13px] text-white/45 w-[68px] shrink-0">กลุ่ม</span>
                    <span className="text-[13px] text-white/45 w-[30px] text-right shrink-0">N</span>
                    <span className="text-[13px] text-white/45 flex-1 text-right">impact</span>
                  </div>
                  {sectorLosers.length === 0 ? (
                    <p className="text-[13px] text-white/45 py-3 text-center">ไม่มี</p>
                  ) : (
                    sectorLosers.map(item => <SectorRow key={item.sector} item={item} positive={false} />)
                  )}
                  {sectorLosers.length > 0 && (
                    <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-white/[0.06]">
                      <span className="text-[13px] text-white/45">รวม {sectorLosers.length} กลุ่มนี้</span>
                      <span className="text-[13px] font-bold tabular-nums" style={{ color: '#E24B4A' }}>
                        {signedNum(sectorTotalLoss)} pt
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}
      {data && !loading && !error && (
        <button type="button" onClick={() => setFull(v => !v)} aria-expanded={full} className="mt-2 min-h-9 max-md:min-h-11 max-md:min-w-11 text-left text-[13px] text-[#7dd3fc] hover:underline" data-testid="impact-toggle">
          {full ? '▴ ย่อ' : 'ดูครบ / รายกลุ่ม ▾'}
        </button>
      )}
    </div>
  );
}
