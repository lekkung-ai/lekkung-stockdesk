'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import FullWidthPage from '@/components/FullWidthPage';
import { DEFAULT_FEE, MIN_TRADES, STRATEGIES, cleanBars, paramError, runBacktest, runDca, type Bar, type Params, type Point, type StrategyId, type Trade } from '@/lib/backtest';

const CARD = 'min-w-0 rounded-xl border border-white/[0.07] bg-[#13161e]';
const INPUT = 'min-h-11 w-full rounded-xl border border-white/[0.12] bg-white/[0.05] px-3 text-[16px] text-white outline-none focus:border-white/40';
const IDS = Object.keys(STRATEGIES) as StrategyId[];
const RANGES = [['2y', '2 ปี'], ['5y', '5 ปี'], ['10y', '10 ปี']] as const;
const SHOW = 15;
const pct = (v: number | null, d = 1) => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)}%`);
const tone = (v: number | null) => (v == null || Math.abs(v) < 0.05 ? 'text-white/80' : v > 0 ? 'text-emerald-400' : 'text-rose-400');
const num = (v: number, d = 2) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const thDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
const clean = (t: string | null) => { const s = (t ?? '').trim().toUpperCase(); return /^[A-Z0-9][A-Z0-9&.\-]{0,11}$/.test(s) ? s : null; };
const REASON: Record<Trade['reason'], string> = { signal: 'ตามสัญญาณ', stop: 'ตัดขาดทุน', open: 'ยังถืออยู่' };

function Stat({ label, value, sub, cls = 'text-white' }: { label: string; value: string; sub?: string; cls?: string }) {
  return (
    <div className={`${CARD} px-4 py-3`}>
      <div className="text-[14px] text-white/60">{label}</div>
      <div className={`text-[22px] font-bold tabular-nums ${cls}`}>{value}</div>
      {sub && <div className="text-[14px] text-white/60">{sub}</div>}
    </div>
  );
}

function Curve({ points, a, b }: { points: Point[]; a: string; b: string }) {
  const W = 1000, H = 260, step = Math.max(1, Math.ceil(points.length / 500));
  const pts = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const all = pts.flatMap(p => [p.value, p.hold]), lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const line = (k: 'value' | 'hold') => pts.map((p, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, pts.length - 1)) * W).toFixed(1)},${(H - 8 - ((p[k] - lo) / span) * (H - 16)).toFixed(1)}`).join('');
  return (
    <section className={`${CARD} p-4`}>
      <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-white/75">
        <span><i className="mr-2 inline-block h-[3px] w-5 rounded bg-[#338ced] align-middle" />{a}</span>
        <span><i className="mr-2 inline-block h-[3px] w-5 rounded bg-white/45 align-middle" />{b}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[220px] w-full md:h-[280px]" role="img" aria-label={`กราฟเทียบ ${a} กับ ${b}`}>
        <path d={line('hold')} fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <path d={line('value')} fill="none" stroke="#338ced" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between text-[14px] text-white/60"><span>{thDate(points[0].time)}</span><span>{thDate(points[points.length - 1].time)}</span></div>
    </section>
  );
}

function Trades({ trades }: { trades: Trade[] }) {
  const [all, setAll] = useState(false);
  const rows = [...trades].reverse();
  return (
    <section className={CARD}>
      <h2 className="px-4 pt-4 text-[17px] font-bold text-white">รายการซื้อขาย <span className="text-[15px] font-medium text-white/60">{rows.length} ไม้</span></h2>
      <table className="mt-1 w-full text-[15px]">
        <thead><tr className="border-b border-white/[0.08] text-[14px] text-white/60">
          <th className="px-3 py-2 pl-4 text-left font-medium">ซื้อ</th><th className="px-3 py-2 text-left font-medium">ขาย</th>
          <th className="hidden px-3 py-2 text-right font-medium md:table-cell">ถือ (วัน)</th><th className="hidden px-3 py-2 text-left font-medium md:table-cell">ออกเพราะ</th><th className="px-3 py-2 pr-4 text-right font-medium">ผล</th>
        </tr></thead>
        <tbody>{(all ? rows : rows.slice(0, SHOW)).map(t => (
          <tr key={t.entryDate} className="border-b border-white/[0.05] text-white/85 last:border-0" data-testid="bt-trade">
            <td className="px-3 py-2 pl-4"><b className="tabular-nums">{num(t.entry)}</b><div className="text-[14px] text-white/60">{thDate(t.entryDate)}</div></td>
            <td className="px-3 py-2"><b className="tabular-nums">{num(t.exit)}</b><div className="text-[14px] text-white/60">{t.exitDate ? thDate(t.exitDate) : 'ยังถืออยู่'}</div></td>
            <td className="hidden px-3 text-right tabular-nums md:table-cell">{t.days}</td>
            <td className="hidden px-3 md:table-cell">{REASON[t.reason]}</td>
            <td className={`px-3 pr-4 text-right font-bold tabular-nums ${tone(t.retPct)}`}>{pct(t.retPct)}</td>
          </tr>
        ))}</tbody>
      </table>
      {rows.length > SHOW && <button type="button" onClick={() => setAll(v => !v)} className="min-h-12 w-full text-[15px] text-[#7dd3fc] hover:underline">{all ? 'ย่อ' : `ดูทั้งหมด ${rows.length} ไม้`}</button>}
    </section>
  );
}

export default function BacktestClient() {
  const sp = useSearchParams();
  const ticker = clean(sp.get('t')) ?? 'CBG';
  const [draft, setDraft] = useState(ticker);
  const [range, setRange] = useState<string>('5y');
  const [id, setId] = useState<StrategyId>('breakout');
  const [form, setForm] = useState({ a: '20', b: '10', stop: '8', fee: String(DEFAULT_FEE) });
  const [loaded, setLoaded] = useState<{ key: string; bars: Bar[]; error: string | null } | null>(null);
  const key = `${ticker}|${range}`;

  useEffect(() => {
    let live = true;
    fetch(`/api/chart/${encodeURIComponent(ticker)}?interval=1d&range=${range}&soft=1`)
      .then(async r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(j => { const bars = cleanBars(j?.data); if (live) setLoaded({ key, bars, error: bars.length ? null : `ไม่พบราคาของ ${ticker}` }); })
      .catch(() => { if (live) setLoaded({ key, bars: [], error: 'โหลดราคาไม่ได้ ลองใหม่อีกครั้ง' }); });
    return () => { live = false; };
  }, [ticker, range, key]);

  const s = STRATEGIES[id];
  const p: Params = useMemo(() => {
    const n = (v: string) => (v.trim() === '' ? NaN : Number(v));
    return { a: n(form.a), b: s.b ? n(form.b) : 0, stopPct: id === 'dca' ? 0 : n(form.stop), feePct: n(form.fee) };
  }, [form, id, s.b]);
  const bad = paramError(id, p);
  const ready = loaded?.key === key ? loaded : null;
  const bars = ready?.bars;
  const res = useMemo(() => (bars?.length && !bad && id !== 'dca' ? runBacktest(bars, id, p) : null), [bars, bad, id, p]);
  const dca = useMemo(() => (bars?.length && !bad && id === 'dca' ? runDca(bars, p) : null), [bars, bad, id, p]);

  const pick = (x: StrategyId) => { setId(x); setForm(f => ({ ...f, a: String(STRATEGIES[x].defaults[0]), b: String(STRATEGIES[x].defaults[1]) })); };
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const t = clean(draft);
    if (t) window.history.replaceState(null, '', `?t=${encodeURIComponent(t)}`);
  };
  const field = (k: keyof typeof form, label: string) => (
    <label className="block min-w-0 text-[14px] text-white/65">{label}
      <input inputMode="decimal" value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} className={`${INPUT} mt-1`} />
    </label>
  );
  const tab = (on: boolean) => `min-h-11 rounded-lg px-3 text-[15px] font-semibold ${on ? 'bg-[#338ced] text-white' : 'text-white/65 hover:text-white'}`;
  const beat = res ? res.totalPct - res.holdPct : 0;

  return (
    <FullWidthPage className="space-y-5">
      <header>
        <h1 className="text-[23px] font-extrabold tracking-tight text-white">Backtest</h1>
        <p className="mt-0.5 text-[15px] text-white/65">ลองกลยุทธ์กับราคาย้อนหลังของหุ้น 1 ตัว เทียบกับซื้อแล้วถือเฉย ๆ</p>
      </header>

      <section className={`${CARD} space-y-4 p-4`}>
        <div className="flex flex-wrap items-end gap-3">
          <form onSubmit={go} className="flex w-full gap-2 md:w-auto">
            <input value={draft} onChange={e => setDraft(e.target.value.toUpperCase())} aria-label="ชื่อหุ้น" placeholder="ชื่อหุ้น เช่น CBG" className={`${INPUT} min-w-0 flex-1 font-bold md:w-[180px]`} />
            <button type="submit" className="min-h-11 shrink-0 rounded-xl bg-[#338ced] px-5 text-[16px] font-semibold text-white hover:bg-[#4a9bf0]">ทดสอบ</button>
          </form>
          <div className="flex rounded-xl border border-white/[0.1] bg-white/[0.04] p-1" role="group" aria-label="ช่วงเวลา">
            {RANGES.map(([v, l]) => <button key={v} type="button" aria-pressed={range === v} onClick={() => setRange(v)} className={tab(range === v)}>{l}</button>)}
          </div>
          <div className="flex flex-wrap rounded-xl border border-white/[0.1] bg-white/[0.04] p-1" role="group" aria-label="กลยุทธ์">
            {IDS.map(x => <button key={x} type="button" aria-pressed={id === x} onClick={() => pick(x)} className={tab(id === x)}>{STRATEGIES[x].label}</button>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:max-w-[760px] md:grid-cols-4">
          {field('a', s.a)}{s.b && field('b', s.b)}{id !== 'dca' && field('stop', 'ตัดขาดทุน % (0 = ไม่ใช้)')}{field('fee', 'ค่าคอมต่อขา %')}
        </div>
        <p className={`text-[15px] ${bad ? 'text-rose-400' : 'text-white/75'}`} aria-live="polite">{bad ?? s.rule(p)}</p>
      </section>

      {!ready && <p className="py-8 text-center text-[16px] text-white/60" aria-live="polite">กำลังโหลดราคา {ticker}...</p>}
      {ready?.error && <p className={`${CARD} p-5 text-[16px] text-white/75`}>{ready.error}</p>}
      {ready && !ready.error && !bad && !res && !dca && <p className={`${CARD} p-5 text-[16px] text-white/75`}>ราคาย้อนหลังของ {ticker} สั้นเกินไปสำหรับค่านี้ ลองเพิ่มช่วงเวลาหรือลดจำนวนวัน</p>}

      {res && (
        <>
          <p className="text-[17px] leading-relaxed text-white" data-testid="bt-verdict">
            <Link href={`/stock/${ticker}`} prefetch={false} className="font-bold hover:text-[#7dd3fc] hover:underline">{ticker}</Link> · {thDate(res.from)} – {thDate(res.to)} · {res.trades.length === 0 ? 'ไม่มีสัญญาณซื้อเลยในช่วงนี้' : Math.abs(beat) < 0.05 ? 'ได้เท่ากับถือเฉย ๆ' : <>{beat > 0 ? 'ดีกว่า' : 'แย่กว่า'}ถือเฉย ๆ <b className={tone(beat)}>{Math.abs(beat).toFixed(1)} จุด</b></>}
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="ผลตอบแทนรวม" value={pct(res.totalPct)} cls={tone(res.totalPct)} sub={`ถือเฉย ๆ ${pct(res.holdPct)}`} />
            <Stat label="เฉลี่ยต่อปี" value={pct(res.cagrPct)} cls={tone(res.cagrPct)} sub={`มีหุ้น ${res.exposurePct.toFixed(0)}% ของเวลา`} />
            <Stat label="พอร์ตเคยลงลึกสุด" value={pct(res.maxDdPct)} cls={tone(res.maxDdPct)} sub={`ถือเฉย ๆ ${pct(res.holdDdPct)}`} />
            <Stat label="ชนะ" value={res.winPct == null ? '—' : `${res.winPct.toFixed(0)}%`} sub={`จาก ${res.closed} ไม้ที่ปิดแล้ว`} />
            <Stat label="กำไร / ขาดทุนเฉลี่ย" value={`${pct(res.avgWinPct)} / ${pct(res.avgLossPct)}`} sub={res.profitFactor == null ? undefined : `ได้ ${res.profitFactor.toFixed(2)} ต่อเสีย 1`} />
          </div>
          {res.closed < MIN_TRADES && <p className="text-[15px] text-amber-300">มีแค่ {res.closed} ไม้ที่ปิดแล้ว ยังน้อยเกินจะสรุปว่ากลยุทธ์นี้ดีหรือไม่ดี</p>}
          <Curve points={res.curve} a={s.label} b="ซื้อแล้วถือเฉย ๆ" />
          {res.trades.length > 0 && <Trades key={`${key}|${id}`} trades={res.trades} />}
        </>
      )}

      {dca && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-testid="bt-dca">
            <Stat label="กำไร / ขาดทุน" value={pct(dca.profitPct)} cls={tone(dca.profitPct)} sub={`ซื้อครั้งเดียวตั้งแต่แรก ${pct(dca.lumpPct)}`} />
            <Stat label="เงินที่ใส่" value={num(dca.invested, 0)} sub={`${dca.rounds} เดือน`} />
            <Stat label="มูลค่าตอนนี้" value={num(dca.value, 0)} sub="บาท" />
            <Stat label="ต้นทุนเฉลี่ย" value={num(dca.avgCost)} sub={bars ? `ราคาล่าสุด ${num(bars[bars.length - 1].close)}` : undefined} />
            <Stat label="เคยขาดทุนหนักสุด" value={pct(dca.worstPct)} cls={tone(dca.worstPct)} sub="เทียบเงินที่ใส่ไปแล้ว" />
          </div>
          <Curve points={dca.curve} a="มูลค่าหุ้น" b="เงินที่ใส่" />
        </>
      )}

      <p className="text-[14px] leading-relaxed text-white/60">ซื้อขายที่ราคาเปิดวันถัดไปหลังเกิดสัญญาณ เต็มพอร์ตทีละไม้ · ไม่รวมปันผลและไม่คิดว่าซื้อได้ครบตามราคาหรือไม่ · ราคาจาก Yahoo Finance · ผลในอดีตไม่รับประกันอนาคต</p>
    </FullWidthPage>
  );
}
