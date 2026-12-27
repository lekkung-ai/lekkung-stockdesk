'use client';

// แท็บ "เพิ่งเปลี่ยน" ของ /market-stage — หุ้นที่เปลี่ยน Stage ใน N วันทำการล่าสุด
// กฎอยู่ใน lib/stageTransitions.ts (recentChanges) · ป้ายกลยุทธ์ / สูตรคัดหุ้นมาจาก server (ชุดเดียวกับ /scanner, /scan-desk)
// ข้อมูลทั้งหมดตัดมาตอน build (lib/marketStageRecentData.ts) — แสดงอย่างเดียว ไม่มีคำแนะนำใหม่

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DEFAULT_MIN_ADTV_MB } from '@/lib/liquidity';
import { countByAssetType, type AssetType } from '@/lib/fundFilter';
import { tickerToSector } from '@/lib/sectorData';
import { sparklineMap } from '@/lib/sparklineData';
import { formatShortThaiDate } from '@/lib/utils';
import {
  DEFAULT_RECENT_DAYS, FLICKER_DAYS, RECENT_DAY_OPTIONS, filterRecent, flickerInRows, flickerMap, recentChanges, type ChangeKind, type KindFilter, type RecentChange,
} from '@/lib/stageTransitions';
import type { MarketStageRecentData } from '@/lib/marketStageRecentData';
import type { StagePending } from '@/lib/stageConfirm';
import { StagePendingBadge } from '@/components/StagePendingBadge';
import { FormulaTag, PlanTag } from '@/components/scan/parts';
import { AddMyStockButton, rsColor, stageCls, Td, Th, TableWrap } from '@/components/StrategyTable';
import AssetTypeToggle from '@/components/AssetTypeToggle';
import TrendSparkline from '@/components/TrendSparkline';

const ADTV_OPTS = [0, 2, DEFAULT_MIN_ADTV_MB, 10].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);

const KIND_LABEL: Record<ChangeKind, string> = { up: 'เข้าขาขึ้น', down: 'ตกเป็นอ่อน', other: 'เปลี่ยนแบบอื่น' };
const KIND_CLS: Record<ChangeKind, string> = {
  up: 'text-[#00a888]',
  down: 'text-[#e76624]',
  other: 'text-white/45',
};

const Badge = ({ stage }: { stage: string }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[12px] font-semibold ${stageCls(stage)}`}>{stage}</span>
);

const FLICKER_NOTE = 'นับเฉพาะการเปลี่ยนระดับ: S.Bull/Bull → Accumulation → Recovery → Warning/Distribution/Bear · Bull ↔ S.Bull และ Warning ↔ Distribution ↔ Bear ไม่นับ';

const whenText =(r: RecentChange) => (r.daysAgo === 0 ? 'วันล่าสุด' : `${r.daysAgo} วันทำการก่อน`);

export default function StageRecentView({
  data, stageOf,
}: {
  data: MarketStageRecentData;
  /** แถว market_stage ของวันนี้: วันใน Stage ปัจจุบัน (ค่ายืนยัน · ไม่มี = Bar_Count) + ADTV + Stage ที่รอยืนยัน */
  stageOf: (ticker: string) => { days: number | null; adtv: number | null; pending?: StagePending | null } | null;
}) {
  const [days, setDays] = useState<number>(DEFAULT_RECENT_DAYS);
  const [kind, setKind] = useState<KindFilter>('updown');
  const [assetType, setAssetType] = useState<AssetType>('stock');
  const [minAdtv, setMinAdtv] = useState<number>(DEFAULT_MIN_ADTV_MB);

  // สลับบ่อย = เปลี่ยนระดับ Stage ยืนยัน (STAGE_LEVEL) ≥ 2 ครั้งใน 5 วันทำการ · ไม่มี confirmedRuns → ไม่มีป้าย ไม่มีตัวเลือก (ไม่นับจากค่าดิบ)
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const hideFlicker = data.hasConfirmed && sp.get('hideflip') === '1';
  const setHideFlicker = (on: boolean) => {
    const p = new URLSearchParams(sp.toString());
    if (on) p.set('hideflip', '1'); else p.delete('hideflip');
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const flickerOf = useMemo(() => (data.hasConfirmed ? flickerMap(data.tickers, data.dates) : new Map<string, number>()), [data]);
  const changes = useMemo(() => {
    const all = recentChanges(data.tickers, data.dates, days);
    return hideFlicker ? all.filter(r => !flickerOf.has(r.ticker)) : all;
  }, [data, days, hideFlicker, flickerOf]);
  const base = useMemo(() => {
    const listed = (t: string) => stageOf(t) != null;
    const adtvOf = (t: string) => stageOf(t)?.adtv ?? null;
    return { listed, adtvOf };
  }, [stageOf]);
  // ตัวนับ + ปุ่มหุ้น/กองทุน: หลังตัวกรอง ADTV (ตัวนับขาขึ้น/อ่อน ยังตามหุ้น/กองทุนที่เลือก)
  const byFilters = useMemo(
    () => filterRecent(changes, { kind: 'all', assetType, minAdtv, ...base }),
    [changes, assetType, minAdtv, base],
  );
  const typeCounts = useMemo(
    () => countByAssetType(filterRecent(changes, { kind, assetType: 'all', minAdtv, ...base }).map(r => r.ticker)),
    [changes, kind, minAdtv, base],
  );
  const up = byFilters.filter(r => r.kind === 'up').length;
  const down = byFilters.filter(r => r.kind === 'down').length;
  const rows = useMemo(() => filterRecent(changes, { kind, assetType, minAdtv, ...base }), [changes, kind, assetType, minAdtv, base]);
  // สรุปใต้ตัวกรอง = จำนวนแถวที่เห็นอยู่ซึ่งติดป้าย "สลับบ่อย" (นิยามเดียวกับช่องติ๊ก · ช่องติ๊กนับทั้งตลาด)
  const flip = flickerInRows(rows, flickerOf);

  const pill = (on: boolean) => `px-2.5 py-1 rounded-lg text-[12px] font-medium border transition-colors whitespace-nowrap ${
    on ? 'bg-[#338ced]/15 text-[#9cc8f7] border-[#338ced]/40' : 'bg-white/[0.04] text-white/50 border-white/[0.06] hover:text-white/75'}`;
  const lastDate = data.dates[data.dates.length - 1];

  if (!data.dates.length) {
    return <div className="rounded-xl border border-white/[0.07] bg-[#13161e] p-6 text-center text-[13px] text-white/45">ยังไม่มีข้อมูลการเปลี่ยน Stage</div>;
  }

  const counter = (k: 'up' | 'down', n: number) => (
    <button onClick={() => setKind(kind === k ? 'updown' : k)} data-testid={`ms-count-${k}`}
      className={`flex-1 min-w-[150px] rounded-xl border px-4 py-3 text-left transition-colors ${
        kind === k ? 'border-white/25 bg-white/[0.06]' : 'border-white/[0.07] bg-[#13161e] hover:bg-white/[0.03]'}`}>
      <div className={`text-[13px] font-semibold ${KIND_CLS[k]}`}>{KIND_LABEL[k]} {days} วันล่าสุด</div>
      <div className="mt-0.5 text-[24px] font-bold tabular-nums text-white" data-count={n}>{n}</div>
      <div className="text-[12px] text-white/40">{k === 'up' ? 'จาก Stage อื่นเข้า Bull / S.Bull' : 'จาก Stage อื่นเข้า Warning / Distribution'}</div>
    </button>
  );

  return (
    <div className="space-y-3" data-testid="ms-recent">
      <div className="flex flex-wrap gap-3">
        {counter('up', up)}
        {counter('down', down)}
      </div>

      <div className="rounded-xl border border-white/[0.07] bg-[#13161e] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2" data-testid="ms-days">
          <span className="text-[12px] text-white/45 w-[86px] shrink-0">ช่วงเวลา</span>
          {RECENT_DAY_OPTIONS.map(n => (
            <button key={n} onClick={() => setDays(n)} className={pill(days === n)} data-days={n}>{n} วันทำการ</button>
          ))}
          <span className="text-[12px] text-white/35">ถึง {lastDate ? formatShortThaiDate(lastDate) : '—'} · นับวันที่มีสแกน ไม่นับวันหยุด</span>
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="ms-kind">
          <span className="text-[12px] text-white/45 w-[86px] shrink-0">การเปลี่ยน</span>
          <button onClick={() => setKind('updown')} className={pill(kind === 'updown')}>เข้าขาขึ้น + ตกเป็นอ่อน</button>
          <button onClick={() => setKind('up')} className={pill(kind === 'up')}>เข้าขาขึ้น</button>
          <button onClick={() => setKind('down')} className={pill(kind === 'down')}>ตกเป็นอ่อน</button>
          <button onClick={() => setKind('all')} className={pill(kind === 'all')}>ทั้งหมด (ทุกการเปลี่ยน)</button>
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="ms-adtv">
          <span className="text-[12px] text-white/45 w-[86px] shrink-0">ADTV ขั้นต่ำ</span>
          {ADTV_OPTS.map(v => (
            <button key={v} onClick={() => setMinAdtv(v)} className={pill(minAdtv === v)}>{v === 0 ? 'ทั้งหมด' : `${v} ลบ.`}</button>
          ))}
          <span className="ml-auto"><AssetTypeToggle value={assetType} counts={typeCounts} onChange={setAssetType} /></span>
        </div>
        {data.hasConfirmed && (
          <label className="flex cursor-pointer items-center gap-2 text-[12px] text-white/60" data-testid="ms-hide-flicker">
            <input type="checkbox" checked={hideFlicker} onChange={e => setHideFlicker(e.target.checked)} className="h-3.5 w-3.5 accent-[#338ced]" />
            <span title={FLICKER_NOTE}>ซ่อนหุ้นสลับบ่อย (เปลี่ยนระดับ Stage ยืนยัน ≥ 2 ครั้งใน {FLICKER_DAYS} วันทำการ)</span>
            <span className="tabular-nums text-white/40">· {flickerOf.size} ตัว</span>
          </label>
        )}
        <p className="text-[12px] text-white/40">
          Bull ↔ S.Bull และ Warning ↔ Distribution ไม่นับเป็นการเข้าใหม่ · หุ้นที่เปลี่ยนหลายครั้งแสดงแถวเดียว (ครั้งล่าสุด)
          {data.hasConfirmed && (
            <> · สลับบ่อยในรายการนี้ <b className="text-white/70 tabular-nums" data-testid="ms-flip">{flip}</b> ตัว</>
          )}
        </p>
      </div>

      <TableWrap>
        <thead className="border-b border-white/[0.06] bg-white/[0.015]">
          <tr>
            <Th>หุ้น</Th>
            <Th>จาก → เป็น</Th>
            <Th>เมื่อ</Th>
            <Th right>วันใน Stage</Th>
            <Th right>RS</Th>
            <Th right>Trend</Th>
            <Th>กลยุทธ์ · สูตรคัดหุ้น</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const st = stageOf(r.ticker);
            const rs = data.rs[r.ticker];
            const chips = data.chips[r.ticker] ?? [];
            const formulas = data.formulas[r.ticker] ?? [];
            const sub = tickerToSector[r.ticker]?.subsector || tickerToSector[r.ticker]?.sector;
            return (
              <tr key={r.ticker} className="border-b border-white/[0.04] hover:bg-white/[0.025]" data-recent={r.ticker} data-kind={r.kind}>
                <Td>
                  <div className="flex items-center gap-2 font-bold text-white">
                    <Link href={`/stock/${r.ticker}`} className="hover:underline">{r.ticker}</Link>
                    <AddMyStockButton ticker={r.ticker} />
                  </div>
                  {sub && <span className="mt-0.5 block max-w-[150px] truncate text-[12px] text-white/40">{sub}</span>}
                </Td>
                <Td>
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <Badge stage={r.from} /><span className="text-white/35">→</span><Badge stage={r.to} />
                    <StagePendingBadge pending={st?.pending ?? null} />
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 whitespace-nowrap text-[12px]">
                    <span className={KIND_CLS[r.kind]}>{KIND_LABEL[r.kind]}</span>
                    {flickerOf.has(r.ticker) && (
                      <span className="rounded border border-[#e76624]/50 bg-[#e76624]/15 px-1.5 text-[#f4a261]" data-flicker={flickerOf.get(r.ticker)}
                        title={`เปลี่ยนระดับ Stage ยืนยัน ${flickerOf.get(r.ticker)} ครั้งใน ${FLICKER_DAYS} วันทำการ · ${FLICKER_NOTE}`}>สลับบ่อย · {flickerOf.get(r.ticker)} ครั้ง</span>
                    )}
                  </div>
                </Td>
                <Td>
                  <div className="whitespace-nowrap text-[13px] text-white/80">{whenText(r)}</div>
                  <div className="whitespace-nowrap text-[12px] text-white/40">{formatShortThaiDate(r.date)}</div>
                </Td>
                <Td right mono><span className="text-white/70">{st?.days != null ? `${st.days} วัน` : '—'}</span></Td>
                <Td right mono>{rs != null ? <span style={{ color: rsColor(rs) }}>{rs}</span> : <span className="text-white/30">—</span>}</Td>
                <Td right><div className="flex justify-end"><TrendSparkline data={sparklineMap[r.ticker]} /></div></Td>
                <Td>
                  <div className="flex min-w-[220px] flex-wrap gap-1">
                    {chips.map(c => <PlanTag key={c.key} c={c} />)}
                    {formulas.map(f => <FormulaTag key={f.key} label={f.label} />)}
                    {!chips.length && !formulas.length && <span className="text-[13px] text-white/30">—</span>}
                  </div>
                </Td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr><td colSpan={7} className="py-12 text-center text-[13px] text-white/35">ไม่มีหุ้นที่เปลี่ยน Stage ตามตัวกรองนี้</td></tr>
          )}
        </tbody>
      </TableWrap>
      <p className="text-[13px] text-white/45">
        วันใน Stage = Bar_Count ของสแกนวันนี้ (นับวันที่อยู่ใน Stage ปัจจุบัน) · ป้ายกลยุทธ์ = กฎเดียวกับหน้า{' '}
        <Link href="/scanner" className="text-[#338ced] hover:underline">Quant Scanner</Link> · ป้ายเส้นประ = สูตรคัดหุ้นของ{' '}
        <Link href="/scan-desk" className="text-[#338ced] hover:underline">Lekkung Stock Scanner</Link>
      </p>
    </div>
  );
}
