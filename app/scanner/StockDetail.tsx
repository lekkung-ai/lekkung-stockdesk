'use client';

// รายละเอียดหุ้น 1 ตัวของ /scanner: หัว + กราฟ + แผนตามกลยุทธ์ + ติดเพราะอะไร + ตัวเลข (จอใหญ่ = ช่องขวา · มือถือ = ทั้งหน้า)
import type { ReactNode } from 'react';
import Link from 'next/link';
import { nearestStrategy, nearestText, STRATEGY_HREF, STRATEGY_LABEL, type StrategyKey } from '@/lib/quantScanner';
import type { QsReportCard, QuantScannerData } from '@/lib/quantScannerData';
import { fmtRcRange, isSmallN, RS7_MEASURE_NOTE } from '@/lib/reportCardMeta';
import { fmt, relativeToSet, signed, type DeskScan } from '@/lib/scanDesk';
import { pickSeen } from '@/lib/firstSeen';
import type { ScannerStock } from '@/lib/scannerStocks';
import type { ScannerView } from '@/lib/scannerView';
import { pendingLabel } from '@/lib/stageConfirm';
import { formatShortThaiDate } from '@/lib/utils';
import StrategyPlanTable from '@/components/StrategyPlanTable';
import { CARD, New, NO_ENTRY, StageBadge, StatusChips, upDown, type LivePrice } from './parts';
import StockGraph, { SeenLine } from './StockGraph';

const RC_HREF: Record<StrategyKey, string> = {
  sepa: '/report-card/sepa', kell: '/report-card/kell', rs7: '/report-card/rs7', breakout: '/report-card/breakout',
  lekkung: '/report-card/lekkung_growth', ppbp: '/report-card/ppbp',
};
const link = 'whitespace-nowrap text-[#6fb1f5] hover:underline';

/** Report Card D+10 + "ช่วงที่วัด" + n เสมอ · n < 30 = ตัวอย่างน้อย · RS-7 บอกว่าวัดคนละแบบ (นับเฉพาะวัน ⭐) */
function ReportCardCell({ k, rc }: { k: StrategyKey; rc: QsReportCard | undefined }) {
  const range = rc ? fmtRcRange(rc.from, rc.to) : null;
  return (
    <span className="block text-white/60">
      {rc ? (
        <span data-testid="qs-rc">
          D+10 ชนะ <b className="text-white/85">{fmt(rc.winPct, 0)}%</b>
          {rc.avgPct != null && <> · เฉลี่ย <b className="text-white/85">{signed(rc.avgPct)}</b></>}
          <span className="block">
            {range ? `${range} · ` : ''}n={rc.n.toLocaleString('en-US')}
            {isSmallN(rc.n) && <span className="ml-1 rounded border border-[#EF9F27]/40 bg-[#EF9F27]/10 px-1 text-[#EF9F27]">ตัวอย่างน้อย</span>}
          </span>
          {rc.kind === 'event' && <span className="block text-[#e76624]">{RS7_MEASURE_NOTE}</span>}
        </span>
      ) : '—'}
      <span className="block"><Link href={RC_HREF[k]} className={link}>Report Card</Link> · <Link href={STRATEGY_HREF[k]} className={link}>หน้ากลยุทธ์</Link></span>
    </span>
  );
}

export function Plan({ s, rc }: { s: ScannerStock; rc: QuantScannerData['reportCard'] }) {
  return (
    <div className={`${CARD} px-4 py-3.5 md:px-5 md:py-4`} data-testid="qs-plan">
      <h3 className="mb-2 text-section font-semibold text-white">แผนตามกลยุทธ์</h3>
      {s.chips.length > 0 ? <StrategyPlanTable chips={s.chips} extra={k => <ReportCardCell k={k} rc={rc[k]} />} /> : (
        <>
          <p className="text-body text-meta"><b className="text-ink">{NO_ENTRY}</b> หุ้นตัวนี้ติดเฉพาะสูตรคัดหุ้น ซึ่งไม่ได้กำหนดจุดเข้าหรือจุดคัท</p>
          {s.excluded.length > 0 && <p className="mt-1 text-label text-meta">ผ่าน {s.excluded.map(k => STRATEGY_LABEL[k]).join(', ')} ด้วย แต่ไม่เข้าเกณฑ์ขึ้นรายชื่อกลยุทธ์ (ราคาต่ำกว่า 2 บาท หรือเป็นกองทุน)</p>}
        </>
      )}
    </div>
  );
}

function Why({ scan, on, isNew }: { scan: DeskScan; on: boolean; isNew: boolean }) {
  return (
    <li className={`grid grid-cols-[20px_128px_minmax(0,1fr)] items-baseline gap-2 py-1.5 text-body ${on ? 'text-ink' : 'text-meta'}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" className="self-center" role="img" aria-label={!scan.ok ? 'ดึงไม่สำเร็จ' : on ? 'ติด' : 'ไม่ติด'}>
        {scan.ok
          ? <path d={on ? 'M3 8.5L6.5 12L13 4.5' : 'M4 8H12'} stroke={on ? '#34d399' : 'rgba(255,255,255,0.35)'} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          : <path d="M8 3V9M8 12V12.5" stroke="#fbbf24" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
      </svg>
      <span className="font-semibold">{scan.label} {isNew && <New />}</span>
      <span className={scan.ok ? '' : 'text-amber-400'}>{scan.ok ? scan.rule : 'ดึงไม่สำเร็จในรอบนี้'}</span>
    </li>
  );
}

const mb = (v: number | null) => (v == null ? '—' : `${fmt(v, 1)} ลบ.`);

export default function StockDetail({ data, s, v, live, phone = false, actions }: {
  data: QuantScannerData; v: ScannerView; s: ScannerStock; live: LivePrice; phone?: boolean; actions: ReactNode;
}) {
  const f = data.formula;
  const seen = pickSeen(s.seen, v, f?.scans ?? []);
  const day = f ? formatShortThaiDate(f.tradeDate) : null;
  const facts: [string, ReactNode][] = [
    ['RS Rating', s.rs ?? '—'],
    ['Stage', s.stage ? <>{s.stage}{s.stageDays != null && ` (${s.stageDays} วัน)`}{s.pending && <span className="block text-label font-normal text-meta">{pendingLabel(s.pending)}</span>}</> : '—'],
    ['ADTV', mb(s.adtv)],
    ['P/E', fmt(s.pe, 1)],
    ['ห่างจากสูงสุด 52 สัปดาห์', s.price != null && s.high52 ? signed((s.price / s.high52 - 1) * 100, 1) : '—'],
    [`มูลค่าซื้อขาย${day ? ` (${day})` : ''}`, s.valueMb != null && s.adtv ? `${mb(s.valueMb)} (${fmt(s.valueMb / s.adtv, 1)} เท่าของเฉลี่ย)` : mb(s.valueMb)],
    ['เทียบ SET ใน 3 เดือน', s.chart === 'full' && f ? signed(relativeToSet(s, f.setClose), 1) : '—'],
    ['ติดสูตร eFin ใน 6 เดือน', !f ? '—' : s.efinDays ? `${s.efinDays} วัน` : 'ไม่เคย'],
    ['CAN SLIM', s.canslim ? 'ผ่าน' : 'ไม่ผ่าน'],
    ['Subsector', s.subsector ?? '—'],
  ];
  return (
    <section aria-label="รายละเอียดหุ้น" className="@container flex min-w-0 flex-col gap-4" data-testid="qs-detail" data-ticker={s.ticker}>
      <div className={phone ? 'space-y-3' : `${CARD} px-5 py-4`}>
        <div className="flex flex-wrap items-start gap-x-7 gap-y-3">
          <div className={phone ? 'min-w-0 flex-1' : 'min-w-0'}>
            <h2 className="flex flex-wrap items-center gap-x-2 text-stat-lg font-bold text-white">
              <Link href={`/stock/${encodeURIComponent(s.ticker)}`} title="เปิดหน้าหุ้น" className="hover:underline">{s.ticker}</Link>
              {phone && <StageBadge stage={s.stage} />}
            </h2>
            <div className="text-label text-meta">{s.name || s.subsector}</div>
          </div>
          <div className={phone ? 'text-right' : ''}>
            <div className={`text-stat-lg font-semibold ${live.faded ? 'text-[#7dd3fc]/60' : 'text-[#7dd3fc]'}`} title={live.title} data-testid="qs-price">{fmt(live.price)}</div>
            <div className={`text-label ${upDown(live.chg)}`}>{signed(live.chg)}</div>
          </div>
          <div className={phone ? 'w-full' : ''}>
            <div className="text-body text-ink">{s.chips.length ? nearestText(s.chips) : NO_ENTRY}</div>
            {!phone && <div className="text-label text-meta">{!s.chips.length ? 'ติดเฉพาะสูตรคัดหุ้น' : nearestStrategy(s.chips) ? 'ระยะถึงจุดเข้า' : 'ตามกลยุทธ์ที่ผ่าน'}</div>}
          </div>
          {!phone && <div className="ml-auto flex flex-wrap gap-2">{actions}</div>}
        </div>
        {!phone && s.chips.length > 0 && <div className="mt-3"><StatusChips chips={s.chips} /></div>}
        <div className={phone ? '' : 'mt-3'}><SeenLine seen={seen} price={live.price} /></div>
        <StockGraph key={s.ticker} stock={s} dates={f?.dates ?? []} phone={phone} seen={seen?.info ?? null} />
        {phone && actions}
      </div>
      <div className="grid gap-4 @2xl:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0 @2xl:col-span-2"><Plan s={s} rc={data.reportCard} /></div>
        <div className={`${CARD} min-w-0 px-5 py-4`} data-testid="qs-why">
          <h3 className="mb-2 text-section font-semibold text-white">{f ? `ติด ${s.scans.length} จาก ${f.scans.length} สูตรคัดหุ้น` : 'สูตรคัดหุ้น'}</h3>
          {f ? <ul>{f.scans.map(x => <Why key={x.id} scan={x} on={s.scans.includes(x.id)} isNew={s.newIn.includes(x.id)} />)}</ul>
            : <p className="text-body text-amber-400">ดึงไม่สำเร็จในรอบนี้</p>}
        </div>
        <div className={`${CARD} min-w-0 px-5 py-4`} data-testid="qs-facts">
          <h3 className="mb-2 text-section font-semibold text-white">ตัวเลขที่ใช้ตัดสินใจ</h3>
          <dl>
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-1.5 text-body"><dt className="text-meta">{k}</dt><dd className="text-right font-medium text-ink">{v}</dd></div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
