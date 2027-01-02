'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import FullWidthPage from '@/components/FullWidthPage';
import { MAX_STOCKS, bestOf, parseTickers, relative, type Close, type CompareStock } from '@/lib/compareStocks';
import { formatThaiDay } from '@/lib/sectorFlow';

const CARD = 'min-w-0 rounded-xl border border-white/[0.07] bg-[#13161e]';
const COLORS = ['#4a9bf0', '#fbbf24', '#34d399', '#f472b6'];
const DEFAULT = 'CPALL,CBG';
const PERIODS = [['1mo', '1 เดือน'], ['3mo', '3 เดือน'], ['1y', '1 ปี'], ['5y', '5 ปี']] as const;
const n = (v: number | null, d = 2, tail = '') => (v == null ? '—' : `${v.toLocaleString('en-US', { maximumFractionDigits: d })}${tail}`);
const signed = (v: number | null, d = 1, tail = '%') => (v == null ? '—' : `${v > 0 ? '+' : ''}${n(v, d, tail)}`);
/** ฐานกำไรปีก่อนเล็กมาก → ตัวเลขไม่มีความหมาย */
const growth = (v: number | null) => (v == null ? '—' : v > 1000 ? 'เกิน +1,000%' : v < -1000 ? 'ต่ำกว่า -1,000%' : signed(v));

interface Line { label: string; text: (s: CompareStock) => string; value?: (s: CompareStock) => number | null; dir?: 'high' | 'low' }
const GROUPS: { title: string; lines: Line[] }[] = [
  { title: 'กราฟ', lines: [
    { label: 'ราคา', text: s => n(s.price) },
    { label: 'Stage', text: s => (s.stage ? `${s.stage}${s.stageDays ? ` ${s.stageDays} วัน` : ''}` : '—') },
    { label: 'RS', text: s => n(s.rs, 0), value: s => s.rs, dir: 'high' },
    { label: 'จาก high 52w', text: s => signed(s.fromHigh), value: s => s.fromHigh, dir: 'high' },
    { label: 'เกณฑ์ SEPA', text: s => (s.sepa == null ? '—' : `${s.sepa}/8`), value: s => s.sepa, dir: 'high' },
    { label: 'ติดสแกน', text: s => s.scans.join(', ') || 'ไม่ติด' },
  ] },
  { title: 'พื้นฐาน', lines: [
    { label: 'P/E', text: s => n(s.pe, 1), value: s => s.pe, dir: 'low' },
    { label: 'P/BV', text: s => n(s.pbv), value: s => s.pbv, dir: 'low' },
    { label: 'ROE', text: s => n(s.roe, 1, '%'), value: s => s.roe, dir: 'high' },
    { label: 'ปันผล', text: s => n(s.yld, 2, '%'), value: s => s.yld, dir: 'high' },
    { label: 'กำไรโต YoY', text: s => growth(s.growth), value: s => s.growth, dir: 'high' },
  ] },
  { title: 'เงินและมุมมอง', lines: [
    { label: 'ซื้อขายเฉลี่ย/วัน', text: s => n(s.adtv, 1, ' ลบ.'), value: s => s.adtv, dir: 'high' },
    { label: 'NVDR 5 วัน', text: s => signed(s.nvdr5, 1, ' ลบ.'), value: s => s.nvdr5, dir: 'high' },
    { label: 'โบรก ซื้อ/ถือ/ขาย', text: s => (s.brokers ? s.brokers.join(' / ') : 'ไม่มีบทวิเคราะห์') },
  ] },
];

function Chart({ tickers }: { tickers: string[] }) {
  const [range, setRange] = useState<string>('1y');
  const key = `${tickers.join(',')}|${range}`;
  const [got, setGot] = useState<{ key: string; series: Close[][] } | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all(tickers.map(t => fetch(`/api/chart/${encodeURIComponent(t)}?interval=1d&range=${range}&soft=1`).then(r => (r.ok ? r.json() : null)).then(j => (Array.isArray(j?.data) ? j.data as Close[] : [])).catch(() => [] as Close[])))
      .then(series => { if (live) setGot({ key, series }); });
    return () => { live = false; };
    // key = tickers + range
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const ready = got?.key === key ? got.series : null;
  const ok = useMemo(() => (ready ? tickers.map((t, i) => ({ t, i, s: ready[i] })).filter(x => x.s.length > 1) : []), [ready, tickers]);
  const { dates, lines } = useMemo(() => relative(ok.map(x => x.s)), [ok]);
  const W = 1000, H = 260, all = lines.flat(), lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = hi - lo || 1;
  const y = (v: number) => H - 8 - ((v - lo) / span) * (H - 16);
  const step = Math.max(1, Math.ceil(dates.length / 500));
  const missing = ready ? tickers.filter(t => !ok.some(x => x.t === t)) : [];
  return (
    <section className={`${CARD} p-4`} data-testid="cmp-chart">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold text-white">ผลตอบแทนเทียบกัน</h2>
        <div className="flex rounded-xl border border-white/[0.1] bg-white/[0.04] p-1" role="group" aria-label="ช่วงเวลา">
          {PERIODS.map(([v, l]) => <button key={v} type="button" aria-pressed={range === v} onClick={() => setRange(v)} className={`min-h-11 rounded-lg px-3 text-[15px] font-semibold ${range === v ? 'bg-[#338ced] text-white' : 'text-white/65 hover:text-white'}`}>{l}</button>)}
        </div>
      </div>
      {!ready ? <p className="flex h-[260px] items-center justify-center text-[16px] text-white/60">กำลังโหลดราคา...</p> : dates.length < 2 ? <p className="py-10 text-center text-[16px] text-white/70">โหลดราคาไม่ได้ ลองใหม่อีกครั้ง</p> : (
        <>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[16px]">
            {ok.map((x, j) => <span key={x.t} className="text-white"><i className="mr-2 inline-block h-[3px] w-5 rounded align-middle" style={{ background: COLORS[x.i] }} /><b>{x.t}</b> <span className="tabular-nums">{signed(lines[j][lines[j].length - 1])}</span></span>)}
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-2 h-[220px] w-full md:h-[280px]" role="img" aria-label={`ผลตอบแทนของ ${ok.map(x => x.t).join(' ')}`}>
            <path d={`M0,${y(0)}H${W}`} stroke="rgba(255,255,255,.25)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
            {ok.map((x, j) => <path key={x.t} fill="none" stroke={COLORS[x.i]} strokeWidth="2" vectorEffect="non-scaling-stroke" d={lines[j].flatMap((v, i) => (i % step === 0 || i === dates.length - 1 ? [`${((i / (dates.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`] : [])).map((q, i) => `${i ? 'L' : 'M'}${q}`).join('')} />)}
          </svg>
          <div className="mt-1 flex justify-between text-[14px] text-white/60"><span>{formatThaiDay(dates[0])}</span><span>{formatThaiDay(dates[dates.length - 1])}</span></div>
        </>
      )}
      {missing.length > 0 && dates.length > 1 && <p className="mt-2 text-[15px] text-amber-300">ไม่พบราคาของ {missing.join(', ')}</p>}
    </section>
  );
}

export default function CompareClient({ stocks, asOf }: { stocks: CompareStock[]; asOf: string | null }) {
  const sp = useSearchParams(), raw = sp.get('t');
  const map = useMemo(() => new Map(stocks.map(s => [s.t, s])), [stocks]);
  const tickers = useMemo(() => parseTickers(raw ?? DEFAULT, new Set(map.keys())), [raw, map]);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const list = tickers.map(t => map.get(t)!);
  const set = (next: string[]) => window.history.replaceState(null, '', `?t=${next.map(encodeURIComponent).join(',')}`);
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const t = draft.trim().toUpperCase();
    if (!t) return;
    if (!map.has(t)) return setErr(`ไม่พบหุ้น ${t}`);
    if (!tickers.includes(t)) set([...tickers, t]);
    setDraft('');
  };

  return (
    <FullWidthPage className="space-y-5">
      <header>
        <h1 className="text-[23px] font-extrabold tracking-tight text-white">เทียบหุ้น</h1>
        <p className="mt-0.5 text-[15px] text-white/65">เลือกได้สูงสุด {MAX_STOCKS} ตัว · ตัวเลขในตาราง ณ {asOf ? formatThaiDay(asOf) : '—'}</p>
      </header>

      <section className="flex flex-wrap items-center gap-2">
        {tickers.map((t, i) => (
          <span key={t} className="flex min-h-11 items-center rounded-xl border border-white/[0.12] bg-white/[0.05] pl-4 text-[16px] font-bold text-white" data-testid="cmp-chip">
            <i className="mr-2 h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i] }} />{t}
            <button type="button" aria-label={`เอา ${t} ออก`} onClick={() => set(tickers.filter(x => x !== t))} className="h-11 w-11 text-white/60 hover:text-white">✕</button>
          </span>
        ))}
        {tickers.length < MAX_STOCKS && (
          <form onSubmit={add} className="flex gap-2">
            <input value={draft} onChange={e => { setDraft(e.target.value.toUpperCase()); setErr(''); }} list="cmp-tickers" autoComplete="off" aria-label="เพิ่มหุ้น" placeholder="เพิ่มหุ้น" className="min-h-11 w-[140px] rounded-xl border border-white/[0.12] bg-white/[0.05] px-3 text-[16px] font-bold text-white outline-none placeholder:font-normal placeholder:text-white/60 focus:border-white/40" />
            <datalist id="cmp-tickers">{draft && stocks.filter(s => s.t.startsWith(draft)).slice(0, 12).map(s => <option key={s.t} value={s.t} />)}</datalist>
            <button type="submit" className="min-h-11 rounded-xl bg-[#338ced] px-5 text-[16px] font-semibold text-white hover:bg-[#4a9bf0]">เพิ่ม</button>
          </form>
        )}
        <span className="text-[15px] text-rose-400" aria-live="polite">{err}</span>
      </section>

      {list.length === 0 ? <p className={`${CARD} p-5 text-[16px] text-white/70`}>ใส่ชื่อหุ้นที่อยากเทียบ</p> : (
        <>
          <Chart tickers={tickers} />
          <section className={`${CARD} overflow-x-auto`}>
            <table className="w-full text-[16px] md:table-fixed" data-testid="cmp-table">
              <thead><tr>
                <th className="sticky left-0 z-10 w-[120px] bg-[#13161e] px-3 py-3 md:w-[220px] md:px-4"><span className="sr-only">หัวข้อ</span></th>
                {list.map((s, i) => (
                  <th key={s.t} className="min-w-[104px] px-3 py-3 text-left align-top">
                    <Link href={`/stock/${s.t}`} prefetch={false} className="text-[18px] font-bold hover:underline" style={{ color: COLORS[i] }}>{s.t}</Link>
                    <div className="text-[14px] font-normal text-white/60">{s.group ?? ''}</div>
                  </th>
                ))}
              </tr></thead>
              {GROUPS.map(g => (
                <tbody key={g.title}>
                  <tr><th colSpan={list.length + 1} className="border-t border-white/[0.08] bg-white/[0.03] px-3 py-2 text-left text-[14px] font-semibold text-white/65 md:px-4"><span className="sticky left-3">{g.title}</span></th></tr>
                  {g.lines.map(l => {
                    const best = l.value && l.dir ? bestOf(list.map(l.value), l.dir) : new Set<number>();
                    return (
                      <tr key={l.label} className="border-t border-white/[0.05]">
                        <th className="sticky left-0 z-10 bg-[#13161e] px-3 py-2.5 text-left text-[15px] font-normal text-white/70 md:px-4">{l.label}</th>
                        {list.map((s, i) => <td key={s.t} className={`px-3 py-2.5 tabular-nums ${best.has(i) ? 'font-bold text-emerald-400' : 'text-white/90'}`}>{l.text(s)}</td>)}
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </section>
          <p className="text-[14px] leading-relaxed text-white/60">สีเขียว = ตัวเลขดีสุดในแถว (P/E และ P/BV นับตัวที่ต่ำกว่า) ไม่ได้แปลว่าน่าซื้อกว่า · หุ้นต่างกลุ่มเทียบ P/E กันตรง ๆ ไม่ได้ · กราฟไม่รวมปันผล</p>
        </>
      )}
    </FullWidthPage>
  );
}
