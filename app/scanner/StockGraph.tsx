'use client';

// กราฟของหุ้น 1 ตัวใน /scanner: แท่งเทียน (components/StockChart ดึง /api/chart) + บรรทัดวันที่เจอครั้งแรก
// ระหว่างรอ / โหลดไม่ได้ / ไม่มีข้อมูล → กราฟเส้นเดิม ช่องกราฟไม่ว่าง
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import type { ChartPriceLine, ChartStatus } from '@/components/StockChart';
import { pctFromFirstDay, shortThaiDate } from '@/lib/firstDay';
import type { SeenInfo, SeenPick } from '@/lib/firstSeen';
import { extent, fmt, signed } from '@/lib/scanDesk';
import type { ScannerStock } from '@/lib/scannerStocks';
import { upDown } from './parts';
import PriceChart, { priceLevels, SEEN_COLOR } from './PriceChart';

const StockChart = dynamic(() => import('@/components/StockChart'), { ssr: false });
/** เลื่อนหุ้นรัว ๆ: รอให้หยุดที่ตัวหนึ่งก่อนค่อยดึงกราฟ */
const WAIT_MS = 250;
const SEEN_WORD: Record<SeenInfo['kind'], string> = { first: 'เจอครั้งแรก', again: 'เจอใหม่', since: 'ติดตั้งแต่เริ่มเก็บข้อมูล' };

const wide = () => window.matchMedia('(min-width: 768px)');
const watchWide = (cb: () => void) => { const m = wide(); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };

export function SeenLine({ seen, price }: { seen: SeenPick | null; price: number | null }) {
  if (!seen) return null;
  const s = seen.info;
  if (!s) return <p className="text-label text-meta" data-testid="qs-seen"><b className="text-ink">{seen.label}</b> · ยังไม่มีข้อมูลวันที่เจอครั้งแรก</p>;
  const pct = s.price != null ? pctFromFirstDay(price, { date: s.date, price: s.price }) : null;
  return (
    <p className="text-body text-meta" data-testid="qs-seen">
      <b className="text-ink">{seen.label}</b> · <span style={{ color: SEEN_COLOR[s.kind] }}>{SEEN_WORD[s.kind]} {shortThaiDate(s.date)}</span> ที่ <b className="text-ink">{fmt(s.price)}</b>
      {' '}· ตอนนี้ <b className={upDown(pct)}>{signed(pct, 1)}</b> · เจอมาแล้ว {s.atLeast && 'อย่างน้อย '}{s.days} วัน
    </p>
  );
}

/** ใส่ key={ticker} เสมอ · phone = ตัวที่ใช้บนจอเล็ก (อีกตัวซ่อนอยู่ใน DOM ต้องไม่ดึงกราฟ) */
export default function StockGraph({ stock, dates, phone, seen }: { stock: ScannerStock; dates: string[]; phone: boolean; seen: SeenInfo | null }) {
  const isWide = useSyncExternalStore<boolean | null>(watchWide, () => wide().matches, () => null);
  const visible = isWide != null && isWide !== phone;
  const [waited, setWaited] = useState(false);
  const [status, setStatus] = useState<ChartStatus>('loading');
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(t);
  }, [visible]);
  const onStatus = useCallback((s: ChartStatus) => setStatus(s), []);

  const lines = useMemo((): ChartPriceLine[] => {
    const r = extent(stock.closes);
    if (!r) return [];
    const { high52, entry, entryName } = priceLevels(stock, r[0], r[1]);
    return [
      ...(high52 != null ? [{ price: high52, color: '#9aa0ab', title: 'สูงสุด 52 สัปดาห์' }] : []),
      ...(entry != null ? [{ price: entry, color: '#f6d57a', title: entryName }] : []),
    ];
  }, [stock]);
  const at = seen && seen.kind !== 'since' ? seen.date : null, again = seen?.kind === 'again';
  const mark = useMemo(() => (at ? [at] : undefined), [at]);

  const failed = status === 'error' || status === 'nodata', ready = status === 'ready';
  return (
    <div className="relative" data-testid="qs-graph" data-chart={ready ? 'candle' : 'line'}>
      {!ready && <PriceChart stock={stock} dates={dates} tall={!phone} seen={seen} />}
      {visible && waited && !failed && (
        <div className={ready ? 'mt-3' : 'invisible absolute inset-x-0 top-0 h-0 overflow-hidden'} aria-hidden={!ready}>
          <StockChart ticker={stock.ticker} height={phone ? 270 : 380} showEma10 soft roomy onStatus={onStatus} priceLines={lines}
            highlightDates={again ? undefined : mark} reentryDates={again ? mark : undefined} />
        </div>
      )}
    </div>
  );
}
