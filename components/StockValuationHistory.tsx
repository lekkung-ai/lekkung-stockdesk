'use client';
// หน้าหุ้น: P/E และ P/BV เทียบกับอดีตของตัวเอง + ปันผลต่อหุ้นรายปี (lib/valuationHistory.ts)
import { useEffect, useMemo, useState } from 'react';
import { dividendYears, ratioSeries, stats, type Basis, type Dividend, type ValPoint } from '@/lib/valuationHistory';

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
      <div className={`mt-1 flex justify-between text-[13px] ${MUTED}`}><span>{monthTh(points[0].time)}</span><span>เส้นประ = ค่ากลาง</span><span>{monthTh(points[points.length - 1].time)}</span></div>
    </div>
  );
}

export default function StockValuationHistory({ ticker, basis }: { ticker: string; basis: Basis[] }) {
  const [got, setGot] = useState<{ bars: { time: string; close: number }[]; dividends: Dividend[] } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/chart/${encodeURIComponent(ticker)}?interval=1wk&range=5y&events=div&soft=1`).then(r => (r.ok ? r.json() : null))
      .then(j => { if (live && Array.isArray(j?.data)) setGot({ bars: j.data, dividends: j.dividends ?? [] }); }).catch(() => {});
    return () => { live = false; };
  }, [ticker]);
  const blocks = useMemo(() => {
    if (!got) return [];
    const last = got.bars[got.bars.length - 1]?.time;
    return ([['P/E', 'eps'], ['P/BV', 'bvps']] as const).flatMap(([name, key]) => {
      const points = ratioSeries(got.bars, basis, key), s = stats(points, last);
      return s ? [{ name, points, s }] : [];
    });
  }, [got, basis]);
  const years = useMemo(() => dividendYears(got?.dividends ?? []).slice(0, 6), [got]);
  if (!got || (!blocks.length && !years.length)) return null;
  return (
    <section data-testid="valuation-history">
      <h2 className="mb-3 flex items-center gap-2.5 text-[18px] font-semibold text-[#eceef3]">
        <span className="inline-block h-4 w-[3px] rounded bg-[#fbbf24]" />ถูกหรือแพงเทียบกับอดีต
      </h2>
      <div className="space-y-5 rounded-xl border border-white/[0.07] bg-[#13161e] p-4">
        {blocks.length > 0 && (
          <div className={`grid gap-6 ${blocks.length > 1 ? 'md:grid-cols-2' : ''}`}>
            {blocks.map(({ name, points, s }) => (
              <div key={name} className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <h3 className="text-[16px] font-semibold text-[#eceef3]">{name}</h3>
                  <span className="text-[22px] font-semibold text-[#eceef3]">{s.now.toFixed(name === 'P/E' ? 1 : 2)}</span>
                  <span className={`text-[15px] ${MUTED}`}>ค่ากลาง {s.median.toFixed(name === 'P/E' ? 1 : 2)}</span>
                </div>
                <p className="mb-2 text-[15px] text-[#b4bac8]">
                  {s.below < 50 ? `ถูกกว่า ${Math.round(100 - s.below)}% ของช่วงที่ผ่านมา` : `แพงกว่า ${Math.round(s.below)}% ของช่วงที่ผ่านมา`} (ต่ำสุด {s.min.toFixed(1)} · สูงสุด {s.max.toFixed(1)})
                </p>
                <Line points={points} median={s.median} label={`${name} ย้อนหลังของ ${ticker}`} />
              </div>
            ))}
          </div>
        )}
        {got.bars.length > 0 && blocks.every(b => b.name !== 'P/E') && basis.length > 0 && <p className={`text-[15px] ${MUTED}`}>ไม่แสดง P/E: กำไร 12 เดือนล่าสุดติดลบ หรือข้อมูลย้อนหลังไม่ถึง 1 ปี</p>}
        {years.length > 0 && (
          <div>
            <h3 className="mb-2 text-[16px] font-semibold text-[#eceef3]">ปันผลต่อหุ้นย้อนหลัง</h3>
            <dl className="flex flex-wrap gap-2">
              {years.map(y => (
                <div key={y.year} className="min-w-[92px] rounded-lg bg-white/[0.035] px-3 py-2.5">
                  <dt className={`text-[13px] ${MUTED}`}>{y.year + 543}</dt>
                  <dd className="text-[18px] font-semibold text-[#eceef3]">{Number(y.total.toFixed(4))}</dd>
                  <dd className={`text-[13px] ${MUTED}`}>{y.times} ครั้ง</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        <p className={`text-[13px] ${MUTED}`}>คำนวณจากราคารายสัปดาห์และงบของ Yahoo Finance · ใช้ตัวเลขงบหลังวันที่ควรประกาศแล้วเท่านั้น{years.length > 0 && ' · ปันผลเป็นบาท นับตามปีของวัน XD ย้อนหลัง 5 ปี'}</p>
      </div>
    </section>
  );
}
