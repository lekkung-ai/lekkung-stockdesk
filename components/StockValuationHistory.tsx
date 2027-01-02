'use client';
// หน้าหุ้น: P/E และ P/BV เทียบกับอดีตของตัวเอง + ปันผลต่อหุ้นรายปี (lib/valuationHistory.ts)
// useValuationHistory() โหลด/คำนวณครั้งเดียว → การ์ดสรุป การ์ดมูลค่า และส่วนงบใช้ค่าเดียวกัน
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { basisStale, dividend12m, dividendYears, ratioSeries, stats, type Basis, type Dividend, type ValPoint, type ValStats } from '@/lib/valuationHistory';

const MUTED = 'text-[#a3aabb]';
const W = 1000, H = 200;
const monthTh = (d: string) => new Date(d).toLocaleDateString('th-TH', { month: 'short', year: '2-digit', timeZone: 'UTC' });

function Line({ points, median, label }: { points: ValPoint[]; median: number; label: string }) {
  // ช่วงกำไรใกล้ศูนย์ทำให้ค่าพุ่งสุดโต่ง → เพดานแกน = เปอร์เซ็นไทล์ 98
  const sorted = points.map(p => p.value).sort((a, b) => a - b);
  const lo = sorted[0] * 0.95, hi = Math.max(sorted[Math.floor((sorted.length - 1) * 0.98)], median) * 1.05;
  const x = (i: number) => (i / (points.length - 1)) * W, y = (v: number) => H - ((Math.min(v, hi) - lo) / (hi - lo || 1)) * H;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[150px] w-full" role="img" aria-label={label}>
        <line x1="0" x2={W} y1={y(median)} y2={y(median)} stroke="#a3aabb" strokeDasharray="6 6" vectorEffect="non-scaling-stroke" />
        <polyline fill="none" stroke="#8b9cff" strokeWidth="2" vectorEffect="non-scaling-stroke" points={points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')} />
      </svg>
      <div className={`mt-1 flex justify-between text-[14px] ${MUTED}`}><span>{monthTh(points[0].time)}</span><span>เส้นประ = ค่ากลาง</span><span>{monthTh(points[points.length - 1].time)}</span></div>
    </div>
  );
}

type Key = 'eps' | 'bvps';
export interface ValuationHistory { pe: { points: ValPoint[]; s: ValStats } | null; pb: { points: ValPoint[]; s: ValStats } | null; years: ReturnType<typeof dividendYears>; div12: ReturnType<typeof dividend12m>; stale: boolean; lastFrom: string | null }

export function useValuationHistory(ticker: string, basis: Basis[] | null): ValuationHistory | null {
  const [got, setGot] = useState<{ bars: { time: string; close: number }[]; dividends: Dividend[]; at: number } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/chart/${encodeURIComponent(ticker)}?interval=1wk&range=5y&events=div&soft=1`).then(r => (r.ok ? r.json() : null))
      .then(j => { if (live && Array.isArray(j?.data)) setGot({ bars: j.data, dividends: j.dividends ?? [], at: Date.now() }); }).catch(() => {});
    return () => { live = false; };
  }, [ticker]);
  return useMemo(() => {
    if (!got) return null;
    const last = got.bars[got.bars.length - 1]?.time, b = basis ?? [], stale = basisStale(b, got.at);
    const one = (key: Key) => { const points = ratioSeries(got.bars, b, key), s = stale ? null : stats(points, last); return s ? { points, s } : null; };
    return { pe: one('eps'), pb: one('bvps'), years: dividendYears(got.dividends).slice(0, 6), div12: dividend12m(got.dividends, got.at), stale, lastFrom: b[b.length - 1]?.from ?? null };
  }, [got, basis]);
}

const CARD = 'rounded-xl border border-white/[0.07] bg-[#13161e] p-4';

export default function StockValuationHistory({ ticker, data, hasBasis, children }: { ticker: string; data: ValuationHistory | null; hasBasis: boolean; children?: ReactNode }) {
  const [want, setWant] = useState<'P/E' | 'P/BV'>('P/E');
  const blocks = ([['P/E', data?.pe], ['P/BV', data?.pb]] as const).flatMap(([name, b]) => (b ? [{ name, ...b }] : []));
  const b = blocks.find(x => x.name === want) ?? blocks[0];
  const d = b?.name === 'P/E' ? 1 : 2;
  return (
    <div className={CARD} data-testid="valuation-history">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[17px] font-semibold text-[#eceef3]">เทียบกับอดีตของตัวเอง</h3>
        {blocks.length > 1 && (
          <div role="group" aria-label="เลือกค่า" className="flex rounded-lg border border-white/[0.09] p-0.5">
            {blocks.map(x => <button key={x.name} type="button" aria-pressed={b.name === x.name} onClick={() => setWant(x.name)} className={`min-h-11 rounded-md px-3.5 text-[15px] ${b.name === x.name ? 'bg-white/[0.1] font-semibold text-white' : `${MUTED} hover:text-white`}`}>{x.name}</button>)}
          </div>
        )}
      </div>
      {b ? (
        <>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
            <span className="text-[26px] font-bold leading-tight text-[#eceef3]" data-testid="past-now">{b.s.now.toFixed(d)} เท่า</span>
            <span className={`text-[15px] ${MUTED}`}>ค่ากลาง {b.s.median.toFixed(d)} · ต่ำสุด {b.s.min.toFixed(d)} · สูงสุด {b.s.max.toFixed(d)}</span>
          </div>
          <p className="mb-3 text-[16px] text-[#eceef3]">{b.s.below >= 35 && b.s.below <= 65 ? 'ตอนนี้ใกล้ค่ากลางของช่วงที่ผ่านมา' : b.s.below < 50 ? `ตอนนี้ถูกกว่า ${Math.round(100 - b.s.below)}% ของช่วงที่ผ่านมา` : `ตอนนี้แพงกว่า ${Math.round(b.s.below)}% ของช่วงที่ผ่านมา`}</p>
          <Line points={b.points} median={b.s.median} label={`${b.name} ย้อนหลังของ ${ticker}`} />
          {b.name === 'P/BV' && !data?.pe && <p className={`mt-2 text-[14px] ${MUTED}`}>ไม่มีกราฟ P/E เพราะช่วงที่มีกำไรยังสั้นเกินไป หรืองบใน Yahoo ไม่ครบ</p>}
        </>
      ) : (
        <p className={`py-4 text-[15px] ${data?.stale ? 'text-[#EF9F27]' : MUTED}`} data-testid={data?.stale ? 'past-stale' : undefined}>
          {data?.stale ? 'งบใน Yahoo ยังไม่อัปเดตงวดล่าสุด จึงยังไม่สรุปว่าถูกหรือแพงกว่าอดีต' : data || !hasBasis ? 'ข้อมูลย้อนหลังไม่พอเทียบ (ต้องมีอย่างน้อย 1 ปี และงบเป็นเงินบาท)' : 'กำลังโหลด…'}
        </p>
      )}
      {children}
      {b && <p className={`mt-3 text-[14px] ${MUTED}`}>คิดจากราคารายสัปดาห์และงบของ Yahoo Finance · ใช้ตัวเลขงบหลังวันที่ควรประกาศแล้ว</p>}
    </div>
  );
}

/** ปันผลต่อหุ้นรายปี (ส่วนงบการเงิน) */
export function DividendYears({ years }: { years: ValuationHistory['years'] }) {
  if (!years.length) return null;
  return (
    <div data-testid="dividend-years">
      <h3 className="mb-2 mt-5 text-[17px] font-semibold text-[#eceef3]">ปันผลต่อหุ้น (บาท)</h3>
      <dl className="flex flex-wrap gap-2">
        {years.map(y => (
          <div key={y.year} className="min-w-[88px] rounded-lg bg-white/[0.035] px-3 py-2.5">
            <dt className={`text-[14px] ${MUTED}`}>{y.year + 543}</dt>
            <dd className="text-[18px] font-semibold text-[#eceef3]">{Number(y.total.toFixed(4))}</dd>
            <dd className={`text-[14px] ${MUTED}`}>{y.times} ครั้ง</dd>
          </div>
        ))}
      </dl>
      <p className={`mt-2 text-[14px] ${MUTED}`}>นับตามปีของวัน XD ย้อนหลัง 5 ปี · Yahoo Finance</p>
    </div>
  );
}
