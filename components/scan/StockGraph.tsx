'use client';

// กราฟของหุ้น 1 ตัวใน /scanner และ /scan-desk (components/StockChart ดึง /api/chart) + ลูกศรทุกรอบที่เจอ
// แบบกราฟและช่วงเวลาจำไว้ใน lib/chartPrefs · ระหว่างรอ = โครงกราฟ · โหลดไม่ได้ → เส้นราคาปิดพร้อมบอกเหตุ
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import type { ChartPriceLine, ChartStatus } from '@/components/StockChart';
import { chartUrl } from '@/lib/chartUrl';
import { DEFAULT_PREFS, readPrefs, savePrefs, TIMEFRAMES, watchPrefs } from '@/lib/chartPrefs';
import { pctFromFirstDay, shortThaiDate } from '@/lib/firstDay';
import { currentRound, type SeenInfo } from '@/lib/firstSeen';
import { fmt, signed } from '@/lib/scanDesk';
import type { ScanStock } from '@/lib/scanPages';
import { upDown } from './parts';
import PriceChart, { SEEN_COLOR } from './PriceChart';

const StockChart = dynamic(() => import('@/components/StockChart'), { ssr: false });
/** เลื่อนหุ้นรัว ๆ: รอให้หยุดที่ตัวหนึ่งก่อนค่อยดึงกราฟ */
const WAIT_MS = 250;

const wide = () => window.matchMedia('(min-width: 768px)');
const watchWide = (cb: () => void) => { const m = wide(); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };

export function SeenLine({ label, info, price }: { label: string; info: SeenInfo | null; price: number | null }) {
  if (!info) return <p className="text-body text-meta" data-testid="qs-seen"><b className="text-ink">{label}</b> · ยังไม่มีข้อมูลวันที่เจอครั้งแรก</p>;
  const first = info.rounds[0], now = currentRound(info), many = info.rounds.length > 1;
  const pct = now.price != null ? pctFromFirstDay(price, { date: now.date, price: now.price }) : null;
  // ไฟล์เก็บราคาย้อนหลังจำกัด → รอบเก่าไม่มีราคา ไม่เขียน
  const at = (v: number | null) => v != null && <> ที่ <b className="text-ink">{fmt(v)}</b></>;
  return (
    <p className="text-body text-meta" data-testid="qs-seen" data-rounds={info.rounds.length}>
      <b className="text-ink">{label}</b> · {info.since
        ? <span className="text-white/75">ติดตั้งแต่เริ่มเก็บข้อมูล {shortThaiDate(first.date)}</span>
        : <span style={{ color: SEEN_COLOR.first }}>เจอครั้งแรก {shortThaiDate(first.date)}</span>}{at(first.price)}
      {many && <> · <span style={{ color: SEEN_COLOR.again }}>รอบนี้เริ่ม {shortThaiDate(now.date)}</span>{at(now.price)}</>}
      {' '}· ตอนนี้ <b className={upDown(pct)}>{signed(pct, 1)}</b> · เจอมาแล้ว {info.atLeast && 'อย่างน้อย '}{now.days} วัน{many && 'ในรอบนี้'}
    </p>
  );
}

/** วันแรกของช่วงเวลาที่เลือก (วันปฏิทินเดียวกับ StockChart) */
function rangeStart(tf: string): string {
  const d = new Date();
  if (tf === '1Y') d.setFullYear(d.getFullYear() - 1); else d.setMonth(d.getMonth() - Number(tf[0]));
  return d.toISOString().slice(0, 10);
}

const seg = (on: boolean) => `min-h-11 whitespace-nowrap rounded-lg px-3 text-body transition-colors ${on ? 'bg-white/[0.13] font-semibold text-white' : 'text-meta hover:text-white'}`;

/** ใส่ key={ticker} เสมอ */
export default function StockGraph({ stock, dates, label, seen, levels, next }: { stock: ScanStock; dates: string[]; label: string; seen: SeenInfo | null; levels: ChartPriceLine[]; next: string | null }) {
  const isWide = useSyncExternalStore(watchWide, () => wide().matches, () => true);
  const prefs = useSyncExternalStore(watchPrefs, readPrefs, () => DEFAULT_PREFS);
  const [waited, setWaited] = useState(false);
  const [status, setStatus] = useState<ChartStatus>('loading');
  const [lastBar, setLastBar] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(t);
  }, []);
  const onStatus = useCallback((s: ChartStatus, last: string | null) => { setStatus(s); setLastBar(last); }, []);
  // กราฟตัวนี้ขึ้นแล้ว → ดึงของตัวถัดไปเข้า cache ของเบราว์เซอร์ · เปลี่ยนหุ้นก่อนเสร็จ = ยกเลิก
  useEffect(() => {
    if (status !== 'ready' || !next || next === stock.ticker) return;
    const stop = new AbortController();
    fetch(chartUrl(next, true), { signal: stop.signal }).then(r => r.arrayBuffer()).catch(() => {});
    return () => stop.abort();
  }, [status, next, stock.ticker]);
  const marks = useMemo(() => {
    const [first, ...again] = (seen?.rounds ?? []).map(r => r.date);
    const start = first ? [first] : undefined;
    return { first: seen?.since ? undefined : start, since: seen?.since ? start : undefined, again: again.length ? again : undefined };
  }, [seen]);

  const failed = status === 'error' || status === 'nodata', ready = status === 'ready', height = isWide ? 380 : 320;
  const from = rangeStart(prefs.tf), rounds = seen?.rounds ?? [];
  const before = rounds.filter(r => r.date < from).length, late = lastBar && rounds.some(r => r.date > lastBar);
  const notes = [
    failed && `${status === 'nodata' ? 'ไม่มีข้อมูลกราฟแท่งเทียนของหุ้นตัวนี้' : 'โหลดกราฟไม่สำเร็จ'} แสดงราคาปิดเป็นเส้นแทน${stock.chart === 'full' && prefs.tf === '1Y' ? ' (มีข้อมูล 6 เดือน)' : ''}`,
    !seen && `ยังไม่มีข้อมูลวันที่เจอของ ${label} จึงไม่มีลูกศร`,
    before > 0 && (before === rounds.length ? `เจอก่อนช่วงกราฟนี้ (${shortThaiDate(currentRound(seen!).date)}) เลือกช่วงยาวขึ้นเพื่อดูลูกศร` : `มีจุดเจออีก ${before} รอบก่อนช่วงกราฟนี้`),
    late && 'กราฟยังไม่มีแท่งของวันล่าสุด ลูกศรของวันนั้นจะขึ้นเมื่อข้อมูลมา',
  ].filter(Boolean);
  return (
    <div data-testid="qs-graph" data-status={status} data-kind={failed ? 'line' : prefs.kind}>
      <div className="mb-1.5 mt-2.5 flex flex-wrap gap-2">
        <div className="flex rounded-lg border border-white/[0.14]" role="group" aria-label="แบบกราฟ">
          {([['candle', 'แท่งเทียน'], ['line', 'เส้น']] as const).map(([k, name]) => <button key={k} type="button" aria-pressed={prefs.kind === k} onClick={() => savePrefs({ kind: k })} data-kind-btn={k} className={seg(prefs.kind === k)}>{name}</button>)}
        </div>
        <div className="flex rounded-lg border border-white/[0.14]" role="group" aria-label="ช่วงเวลา">
          {TIMEFRAMES.map(([k, name]) => <button key={k} type="button" aria-pressed={prefs.tf === k} onClick={() => savePrefs({ tf: k })} data-tf={k} className={`${seg(prefs.tf === k)} max-md:px-2`}>{name}</button>)}
        </div>
      </div>
      {failed ? <PriceChart stock={stock} dates={dates} days={TIMEFRAMES.find(([k]) => k === prefs.tf)![2]} height={height} seen={seen} levels={levels} /> : (
        <div className="relative">
          {!ready && <Skeleton height={height} />}
          {waited && (
            <div className={ready ? '' : 'invisible absolute inset-x-0 top-0 h-0 overflow-hidden'} aria-hidden={!ready}>
              <StockChart ticker={stock.ticker} height={height} showEma10 soft roomy tidyMarkers kind={prefs.kind} timeframe={prefs.tf} onStatus={onStatus}
                priceLines={levels} highlightDates={marks.first} sinceDates={marks.since} reentryDates={marks.again} />
            </div>
          )}
        </div>
      )}
      <p className="mt-1.5 flex flex-wrap gap-x-3 text-label text-meta" data-testid="qs-graph-note">
        {seen && <span>ลูกศร {label}: {seen.since ? <span style={{ color: SEEN_COLOR.since }}>▲ เริ่มเก็บ</span> : <span style={{ color: SEEN_COLOR.first }}>▲ เจอครั้งแรก</span>}{rounds.length > 1 && <span style={{ color: SEEN_COLOR.again }}> ▲ เจอใหม่</span>}</span>}
        {notes.map(x => <span key={String(x)}>{x}</span>)}
      </p>
    </div>
  );
}

function Skeleton({ height }: { height: number }) {
  return (
    <div style={{ height: height + 46 }} className="flex animate-pulse items-end gap-[1.2%] rounded-xl border border-white/[0.07] px-4 pb-8 motion-reduce:animate-none" role="status" aria-label="กำลังโหลดกราฟ">
      {Array.from({ length: 36 }, (_, i) => <span key={i} className="flex-1 rounded-sm bg-white/10" style={{ height: `${Math.round(35 + 18 * Math.sin(i / 4) + i * 0.6)}%` }} />)}
    </div>
  );
}
