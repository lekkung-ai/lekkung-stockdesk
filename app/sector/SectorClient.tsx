'use client';

import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getSectorsGrouped, sectorToSlug, listedFundTickers, FUND_GROUP_LABEL, FUND_GROUP_SHORT_LABEL } from '@/lib/sectorData';
import WarrantTable from '@/components/WarrantTable';
import DataUpdatedBadge from '@/components/DataUpdatedBadge';
import MarketHeatmap, { HeatmapLegend, type HeatGroup } from '@/components/MarketHeatmap';
import { useMarketQuotes } from '@/lib/useMarketQuotes';
import { weightedChange, formatPct } from '@/lib/sectorChange';
import { topNWithOther } from '@/lib/heatmapGroups';
import { getRS, getStage } from '@/lib/tickerMeta';
import { heatTextColor } from '@/lib/heatColor';
import FullWidthPage from '@/components/FullWidthPage';
import SectorMembersTable from '@/components/SectorMembersTable';
import TipTh from '@/components/TipTh';
import { TS } from '@/lib/typeScale';
import { useHeatmapHeight } from '@/lib/heatmapHeight';
import { tabFromParam } from '@/lib/tabParam';
import { MAI_RANK_MIN_ADTV_MB, maiRuleText, rankGroups, type RankGroup, type RankSectorHead, type RankSortKey, type SectorRankData } from '@/lib/sectorRank';
import type { StageSplit } from '@/lib/sectorSummary';

type Market = 'SET' | 'MAI' | 'WARRANT';
const TABS = ['rank', 'today'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { rank: 'อันดับ', today: 'วันนี้' };

/** ?market=mai|MAI|warrant → ตลาด (ไม่สนตัวพิมพ์) · อย่างอื่น → SET */
function marketFromParam(raw: string | null): Market {
  const v = raw?.toUpperCase();
  return v === 'MAI' ? 'MAI' : v === 'WARRANT' ? 'WARRANT' : 'SET';
}

const SECTOR_COLORS: Record<string, string> = {
  'Agro':             '#5D9E4A',
  'Consump':          '#E24B4A',
  'Consumer':         '#E24B4A',
  'Financials':       '#378ADD',
  'Industrials':      '#E67E22',
  'Property':         '#27AE60',
  'Resources':        '#EF9F27',
  'Services':         '#7F77DD',
  'Technology':       '#1D9E75',
};

function sectorColor(sector: string): string {
  return SECTOR_COLORS[sector] ?? '#6b7280';
}

const GREEN = '#00a888';
const RED = '#e76624';
const BLUE = '#338ced';
const GRAY = 'rgba(255,255,255,0.3)';
const BAR_MAX = 25; // RS เปลี่ยน 20 วัน: แท่งเต็มครึ่งที่ ±25

const TH_MONTH = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function fmtDay(iso: string | null): string {
  const m = iso ? /^\d{4}-(\d{2})-(\d{2})/.exec(iso) : null;
  return m ? `${Number(m[2])} ${TH_MONTH[Number(m[1])]}` : '—';
}
const fmtSigned = (v: number | null) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace(/\.0$/, '')}`);
const signColor = (v: number | null) => (v == null || v === 0 ? GRAY : v > 0 ? GREEN : RED);
const fmtNum = (v: number | null) => (v == null ? '—' : Number.isInteger(v) ? String(v) : v.toFixed(1));

const STAGE_SEGS: { key: keyof StageSplit; label: string; color: string }[] = [
  { key: 'bull', label: 'Bull', color: '#4caf50' },
  { key: 'accum', label: 'Accum', color: '#00bcd4' },
  { key: 'warning', label: 'Warning', color: '#FFEB3B' },
  { key: 'distribution', label: 'Dist', color: '#ff9800' },
  { key: 'bear', label: 'Bear', color: '#ef5350' },
  { key: 'unknown', label: 'Unknown', color: '#6b7280' },
];
const STAGE_TIP = 'Bull = S.Bull + Bull · Accum = Accumulation + Recovery · Unknown = ไม่มีข้อมูล stage · % ของหุ้นทั้งหมดในกลุ่ม · ราคาปิดวันสแกน';

function StageBar({ split }: { split: StageSplit | null }) {
  if (!split) return null;
  const segs = STAGE_SEGS.filter(x => x.key !== 'unknown' || split.unknown > 0);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5" title={STAGE_TIP} data-testid="stage-bar">
      <span className="text-white/35">Stage</span>
      <span className="inline-flex h-2.5 w-24 max-[560px]:w-14 rounded-full overflow-hidden gap-px">
        {segs.map(x => <span key={x.key} style={{ width: `${split[x.key]}%`, background: x.color }} title={`${x.label} ${split[x.key].toFixed(0)}%`} />)}
      </span>
      <span className="tabular-nums" style={{ color: '#4caf50' }}>Bull {split.bull.toFixed(0)}%</span>
    </span>
  );
}

function DeltaBar({ v }: { v: number | null }) {
  if (v == null) return <span className="text-white/30">—</span>;
  const w = (Math.min(Math.abs(v), BAR_MAX) / BAR_MAX) * 50;
  const left = v >= 0 ? 50 : 50 - w;
  const color = signColor(v);
  return (
    <span className="inline-flex items-center justify-end gap-2" data-testid="rs20-bar">
      <span className="relative inline-block h-3.5 w-24 min-[1500px]:w-40 max-[1199px]:w-16 max-[700px]:hidden rounded-sm bg-white/[0.05] flex-shrink-0">
        <span className="absolute -top-0.5 -bottom-0.5 left-1/2 w-px bg-white/25" />
        <span className="absolute top-0.5 bottom-0.5 rounded-sm" style={{ left: `${left}%`, width: `${Math.max(w, v === 0 ? 0.8 : 0)}%`, background: color }} />
      </span>
      <span className="tabular-nums w-12 max-[700px]:w-auto text-right" style={{ color }}>{fmtSigned(v)}</span>
    </span>
  );
}

function EmaCell({ pct, above, denom }: { pct: number | null; above: number; denom: number }) {
  return (
    <span className="inline-flex items-center justify-end gap-2" title={`${above}/${denom} หุ้นราคาเหนือ EMA50`}>
      <span className="relative inline-block h-2.5 w-12 min-[1500px]:w-20 max-[1199px]:w-9 max-[700px]:hidden rounded-sm bg-white/[0.06] overflow-hidden flex-shrink-0">
        <span className="absolute inset-y-0 left-0" style={{ width: `${pct ?? 0}%`, background: BLUE }} />
      </span>
      <span className="tabular-nums text-white/80 w-24 max-[700px]:w-auto text-right">{pct == null ? '—' : `${pct.toFixed(0)}%`} <span className="text-white/35 text-[13px]">{above}/{denom}</span></span>
    </span>
  );
}

const SORT_LABEL: Record<RankSortKey, string> = { rs20: 'RS เปลี่ยน 20 วัน', rs5: 'RS เปลี่ยน 5 วัน', rs: 'RS', ema: '% เหนือ EMA50', leaders: 'ผู้นำ', name: 'ชื่อกลุ่ม' };

export default function SectorClient({ rank, generatedAt, leaderCriteria }: { rank: SectorRankData; generatedAt: string | null; leaderCriteria: string | null }) {
  const router = useRouter();
  const sp = useSearchParams();
  const market = marketFromParam(sp.get('market'));
  const tab: Tab = tabFromParam(sp.get('tab'), TABS, 'rank');
  const isWarrantTab = market === 'WARRANT';
  const rankMarket = market === 'MAI' ? 'MAI' : 'SET';

  const setParams = (mut: (p: URLSearchParams) => void) => {
    const p = new URLSearchParams(sp.toString());
    mut(p);
    const qs = p.toString();
    router.replace(qs ? `/sector?${qs}` : '/sector', { scroll: false });
  };
  const selectMarket = (m: Market) => setParams(p => (m === 'SET' ? p.delete('market') : p.set('market', m.toLowerCase())));
  // อันดับ SET: ค่าเริ่มต้น = เรียงรวมทุกกลุ่ม · ?view=sector = จัดตาม sector
  const flat = sp.get('view') !== 'sector';
  const setFlat = (f: boolean) => setParams(p => (f ? p.delete('view') : p.set('view', 'sector')));
  const selectTab = (t: Tab) => setParams(p => (t === 'rank' ? p.delete('tab') : p.set('tab', t)));

  const sectors = isWarrantTab ? [] : getSectorsGrouped(market);
  const totalTickers = sectors.reduce((s, g) => s + g.totalCount, 0);

  const { status: quotesStatus, quotes, fetchedAt } = useMarketQuotes();
  const quotesOk = quotesStatus === 'ok';
  const heatWrapRef = useRef<HTMLDivElement>(null);
  const heatHeight = useHeatmapHeight(heatWrapRef);

  // Today's market-cap-weighted % per sector + heatmap groups (SET / MAI only)
  const sectorToday = useMemo(() => {
    const out: Record<string, ReturnType<typeof weightedChange>> = {};
    for (const { sector, subsectors } of sectors) {
      const tickers = subsectors.flatMap(s => s.tickers);
      out[sector] = weightedChange(tickers.map(t => ({ mcap: quotes[t]?.mcap, chg: quotes[t]?.chg })));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, quotes]);

  const heatGroups: HeatGroup[] = useMemo(() => {
    // 15 biggest by market cap + one aggregated "อื่นๆ" box linking to the group page
    const heatStocks = (tickers: string[], href: string) =>
      topNWithOther(
        tickers
          .filter(t => (quotes[t]?.mcap ?? 0) > 0)
          .map(t => ({
            ticker: t,
            mcap: quotes[t].mcap as number,
            chg: quotes[t].chg,
            price: quotes[t].price,
            rs: getRS(t),
            stage: getStage(t),
          })),
        15,
        href,
      );
    const groups: HeatGroup[] = sectors.map(({ sector, subsectors }) => ({
      key: sector,
      label: sector,
      href: `/sector/${sectorToSlug(sector)}?market=${market}`,
      stocks: heatStocks(subsectors.flatMap(s => s.tickers), `/sector/${sectorToSlug(sector)}?market=${market}`),
    }));
    // Funds / REITs: own group, never under Property (sectors above are stocks only) · count = /funds header
    if (!isWarrantTab) {
      const listed = listedFundTickers(quotes, market);
      const funds = heatStocks(listed, '/funds');
      if (funds.length > 0) {
        groups.push({
          key: 'funds',
          label: `${FUND_GROUP_LABEL} (${listed.length})`,
          shortLabel: `${FUND_GROUP_SHORT_LABEL} (${listed.length})`,
          href: '/funds',
          stocks: funds,
        });
      }
    }
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, quotes]);

  return (
    <FullWidthPage className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#13161e] border border-white/[0.08] rounded-2xl p-5 shadow-sm">
        <div>
          <h1 className={`${TS.pageTitle} text-white tracking-tight`}>Sector Map & Relative Strength</h1>
          <p className="text-[13px] text-white/40 mt-1">
            {isWarrantTab ? 'Warrant ที่ยัง trade อยู่ทั้งหมด' : `${sectors.length} sectors · ${totalTickers} tickers (ไม่รวม${FUND_GROUP_LABEL}) · จัดอันดับระดับกลุ่มย่อย แยกตามตลาด`}
          </p>
        </div>

        {/* Market tab switcher */}
        <div className="flex gap-2" data-testid="sector-market">
          {(['SET', 'MAI', 'WARRANT'] as Market[]).map(m => (
            <button
              key={m}
              onClick={() => selectMarket(m)}
              className={[
                `px-4 py-2 rounded-xl ${TS.body} font-bold uppercase tracking-wider transition-all border shadow-sm`,
                market === m
                  ? 'bg-white text-black border-white'
                  : 'bg-white/[0.04] border-white/[0.08] text-white/50 hover:bg-white/[0.08] hover:text-white',
              ].join(' ')}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {isWarrantTab ? (
        <WarrantTable />
      ) : (
        <>
          <div className="flex gap-1 border-b border-white/[0.07]" role="tablist" data-testid="sector-tabs">
            {TABS.map(t => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                data-tab={t}
                onClick={() => selectTab(t)}
                className={`border-b-2 px-4 py-2 text-[14px] ${tab === t ? 'border-[#338ced] font-semibold text-white' : 'border-transparent text-white/50 hover:text-white/80'}`}
              >
                {TAB_LABEL[t]}
              </button>
            ))}
          </div>

          {tab === 'rank' ? (
            <RankTable rank={rank} generatedAt={generatedAt} leaderCriteria={leaderCriteria} market={rankMarket} flat={flat} onFlat={setFlat} sectorToday={quotesOk ? sectorToday : null} />
          ) : (
<div className="bg-[#13161e] border border-white/[0.08] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className={`${TS.sectionTitle} text-white`}>Market Heatmap ({market}) · % เปลี่ยนแปลงวันนี้</span>
          </div>
          <div ref={heatWrapRef} className="space-y-3">
          {quotesStatus === 'loading' ? (
            <div className="flex items-center justify-center text-[13px] text-white/40" style={{ height: heatHeight }}>กำลังโหลดข้อมูลราคา...</div>
          ) : quotesOk ? (
            <>
              <MarketHeatmap groups={heatGroups} height={heatHeight} large />
              <HeatmapLegend fetchedAt={fetchedAt} large />
            </>
          ) : (
            <div className="h-24 flex items-center justify-center rounded-xl bg-white/[0.03] text-[13px] text-amber-300/80">
              ไม่มีข้อมูลราคาสด
            </div>
          )}
          </div>
        </div>
          )}
        </>
      )}
    </FullWidthPage>
  );
}

// หัวตารางกลุ่ม: ติดบน (sticky top-0) · พื้นทึบ + เงาใต้หัว · บรรทัดย่อยใต้ชื่อคอลัมน์แสดงเมื่อจอ ≥1536px (แคบกว่านี้ตารางกว้างเกินจอ · คำอธิบายเดิมอยู่ใน tooltip) · มือถือ (≤560px) ใช้คำย่อ → ไม่เกิน 2 บรรทัด
const GTH = 'sticky top-0 z-20 bg-[#171b25] px-2 py-2 text-[14px] font-semibold text-white/75 align-bottom cursor-pointer select-none shadow-[0_1px_0_rgba(255,255,255,0.08),0_6px_10px_-6px_rgba(0,0,0,0.6)] max-[560px]:px-1 max-[420px]:px-0.5 max-[560px]:align-middle max-[560px]:leading-[1.3]';

function SortTh({ k, children, short, sub, tip, left, hide, sortKey, dir, onSort }: {
  k: RankSortKey; children: React.ReactNode; short?: string; sub: string; tip: string; left?: boolean; hide?: string; sortKey: RankSortKey; dir: 'asc' | 'desc'; onSort: (k: RankSortKey) => void;
}) {
  const active = sortKey === k;
  return (
    <TipTh tip={tip} align={left ? 'left' : 'right'} className={`${GTH} ${left ? 'text-left' : 'text-right'} ${hide ?? ''}`} onClick={() => onSort(k)} data-sort={k} aria-sort={active ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
      <span className={active ? 'text-white' : ''}>
        <span className={short ? 'max-[560px]:hidden' : undefined}>{children}</span>
        {short && <span className="hidden min-[380px]:whitespace-nowrap max-[560px]:inline">{short}{active ? (dir === 'desc' ? ' ▼' : ' ▲') : ''}</span>}
        <span className={short ? 'max-[560px]:hidden' : undefined}>{active ? (dir === 'desc' ? ' ▼' : ' ▲') : ''}</span>
      </span>
      <span className="block whitespace-nowrap text-[13px] font-medium text-white/45 max-[1535px]:hidden">{sub}</span>
    </TipTh>
  );
}

function RankTable({ rank, generatedAt, leaderCriteria, market, flat: flatSet, onFlat, sectorToday }: {
  rank: SectorRankData;
  generatedAt: string | null;
  leaderCriteria: string | null;
  market: 'SET' | 'MAI';
  flat: boolean;
  onFlat: (f: boolean) => void;
  sectorToday: Record<string, { pct: number | null; n: number; total: number }> | null;
}) {
  const data = rank.markets[market];
  const [sortKey, setSortKey] = useState<RankSortKey>('rs20');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const flat = market === 'SET' && flatSet;   // mai ไม่มีปุ่มสลับ → จัดตาม sector เหมือนเดิม
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Set<string>>(new Set());

  const toggle = (set: Set<string>, k: string, apply: (s: Set<string>) => void) => {
    const n = new Set(set);
    if (n.has(k)) n.delete(k); else n.add(k);
    apply(n);
  };
  const onSort = (k: RankSortKey) => {
    if (k === sortKey) setDir(d => (d === 'desc' ? 'asc' : 'desc'));
    else { setSortKey(k); setDir(k === 'name' ? 'asc' : 'desc'); }
  };

  const ranked = useMemo(() => rankGroups(data.groups, sortKey, dir), [data.groups, sortKey, dir]);
  const rankOf = useMemo(() => new Map(ranked.map(r => [r.g.key, r.rank])), [ranked]);
  const orderOf = useMemo(() => new Map(ranked.map((r, i) => [r.g.key, i])), [ranked]);
  const headByKey = useMemo(() => new Map(data.heads.flatMap(h => h.groupKeys.map(k => [k, h] as const))), [data.heads]);

  const headLeaders = (h: RankSectorHead) => data.groups.filter(g => h.groupKeys.includes(g.key)).reduce((s, g) => s + g.leaders, 0);
  const heads = useMemo(() => {
    const val = (h: RankSectorHead): number | string | null =>
      sortKey === 'rs20' ? h.d20 : sortKey === 'rs5' ? h.d5 : sortKey === 'rs' ? h.rs : sortKey === 'ema' ? h.emaPct
        : sortKey === 'leaders' ? data.groups.filter(g => h.groupKeys.includes(g.key)).reduce((s, g) => s + g.leaders, 0) : h.sector;
    const mul = dir === 'asc' ? 1 : -1;
    return [...data.heads].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return typeof x === 'string' || typeof y === 'string' ? mul * String(x).localeCompare(String(y)) : mul * (x - y);
    });
  }, [data.heads, data.groups, sortKey, dir]);

  const asOf = fmtDay(rank.asOf);
  const COLS = 7;

  // หัวตารางกลุ่มติดบน → ส่งความสูงให้หัวตารางรายชื่อ (ติดต่อใต้กัน) ผ่านตัวแปร CSS --gth บนตาราง
  const tableRef = useRef<HTMLTableElement>(null);
  const theadRef = useRef<HTMLTableSectionElement>(null);
  useLayoutEffect(() => {
    const tbl = tableRef.current, head = theadRef.current;
    if (!tbl || !head) return;
    const sync = () => tbl.style.setProperty('--gth', `${head.getBoundingClientRect().height}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(head);
    return () => ro.disconnect();
  }, [market]);

  const groupRow = (g: RankGroup, ind: boolean) => {
    const r = rankOf.get(g.key) ?? null;
    const isOpen = open.has(g.key);
    const dim = !g.ranked;
    const head = headByKey.get(g.key);
    const today = market === 'MAI' ? sectorToday?.[g.sector] : undefined;
    return (
      <Fragment key={g.key}>
        <tr className={`border-b border-white/[0.04] hover:bg-white/[0.02] cursor-pointer ${dim ? 'opacity-45' : ''}`} onClick={() => toggle(open, g.key, setOpen)} data-testid="group-row" data-group={g.key} data-ranked={g.ranked ? '1' : '0'}>
          <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-white/45 tabular-nums w-10 max-[560px]:w-6 max-[560px]:px-1 max-[420px]:px-0.5" data-testid="group-rank">{r ?? '—'}</td>
          <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5">
            <span className="text-white/90 font-medium" style={ind ? { paddingLeft: 0 } : undefined}>{g.name}</span>
            <span className="ml-2 min-[1100px]:whitespace-nowrap text-[13px] text-white/40" title={market === 'MAI' ? `หุ้น ADTV ≥ ${MAI_RANK_MIN_ADTV_MB} ลบ.` : undefined}>{g.total} หุ้น{g.liquid != null ? ` · สภาพคล่อง ${g.liquid}` : ''}</span>
            {dim && <span className="ml-2 text-[13px] px-1.5 py-0.5 rounded-full border border-white/10 text-white/50">ไม่จัดอันดับ</span>}
            <span className="ml-2 whitespace-nowrap text-[13px] text-white/30">{isOpen ? '▾' : '▸'}<span className="max-[1535px]:hidden">{isOpen ? ' ซ่อนรายชื่อ' : ' ดูรายชื่อ'}</span></span>
            {market === 'MAI' && head && (
              <span className="block text-[13px] text-white/40 mt-0.5 space-x-3">
                <span>PE {head.pe.median != null ? `${head.pe.median.toFixed(1)}x` : '—'} <span className="text-white/25">n={head.pe.n}</span></span>
                <span>PBV {head.pbv.median != null ? `${head.pbv.median.toFixed(2)}x` : '—'} <span className="text-white/25">n={head.pbv.n}</span></span>
                {today && <span>วันนี้ (สด) <span style={{ color: heatTextColor(today.pct) ?? undefined }}>{formatPct(today.pct)}</span> <span className="text-white/25">· {today.n} หุ้น</span></span>}
                <StageBar split={head.stageSplit} />
              </span>
            )}
          </td>
          <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right tabular-nums text-white/85">{fmtNum(g.rs)}</td>
          <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right tabular-nums max-[1199px]:hidden" style={{ color: signColor(g.d5) }}>{fmtSigned(g.d5)}</td>
          <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right"><DeltaBar v={g.d20} /></td>
          <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right"><EmaCell pct={g.emaPct} above={g.emaAbove} denom={g.emaDenom} /></td>
          <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right tabular-nums text-white/85 max-[560px]:hidden">{g.leaders}</td>
        </tr>
        {isOpen && (
          <tr className="border-b border-white/[0.04] bg-[#338ced]/[0.04]">
            <td colSpan={COLS} className="py-2 pl-11 pr-2 max-[900px]:pl-2 max-[560px]:px-0"><SectorMembersTable g={g} asOf={asOf} /></td>
          </tr>
        )}
      </Fragment>
    );
  };

  return (
    <div className="bg-[#13161e] border border-white/[0.08] rounded-2xl p-4 space-y-3" data-testid="rank-panel">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[14px] text-white/50">
          {market === 'SET' ? 'SET' : 'mai (ไม่มีกลุ่มย่อย ใช้ sector เป็นหน่วย)'} · จัดอันดับเฉพาะในตลาดนี้ · เรียงตาม <b className="text-white/80">{SORT_LABEL[sortKey]}</b> · ทุกค่าวัด ณ ปิด {asOf} · กลุ่มที่ไม่ผ่านเกณฑ์ แสดงจาง ไม่จัดอันดับ
        </p>
        <div className="flex items-center gap-3">
          <DataUpdatedBadge generatedAt={generatedAt ?? undefined} />
          {market === 'SET' && (
            <div className="flex gap-1" data-testid="rank-view">
              {([false, true] as const).map(f => (
                <button key={String(f)} onClick={() => onFlat(f)} aria-pressed={flat === f}
                  className={`px-3 py-1 rounded-lg text-[14px] border ${flat === f ? 'bg-[#338ced]/15 text-[#338ced] border-[#338ced]/40' : 'bg-white/[0.04] text-white/40 border-white/[0.06] hover:text-white/70'}`}>
                  {f ? 'เรียงรวมทุกกลุ่ม' : 'จัดตาม sector'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div>
        <table ref={tableRef} className="w-full text-[16px] max-[560px]:text-[15px] max-[420px]:text-[14px]" data-testid="rank-table">
          <thead ref={theadRef}>
            <tr>
              <TipTh tip={`อันดับของกลุ่มตามคอลัมน์ที่เรียงอยู่ · เฉพาะกลุ่มที่ผ่านเกณฑ์จัดอันดับ · กลุ่มที่ไม่ผ่านแสดงจาง ไม่มีอันดับ`} align="left" className={`${GTH} w-10 text-left !text-white/45 max-[560px]:w-6`}>#</TipTh>
              <SortTh sortKey={sortKey} dir={dir} onSort={onSort} k="name" left short={market === 'SET' ? undefined : 'กลุ่ม'} sub="จำนวนหุ้น · หุ้นสภาพคล่อง" tip={market === 'SET' ? `หุ้นสภาพคล่อง นับแบบการ์ด Strength ใน Overview · กลุ่มต้องมีหุ้นสภาพคล่องอย่างน้อย ${rank.minLiquid} ตัวจึงถูกจัดอันดับ · แถวหัว sector แสดง PE / PBV ค่ากลาง (n = จำนวนหุ้นที่ใช้คิด) และสัดส่วน Stage ของทั้ง sector` : `mai ไม่มีกลุ่มย่อย ใช้ sector เป็นหน่วย · ${maiRuleText()}`}>{market === 'SET' ? 'กลุ่มย่อย' : 'กลุ่ม (sector ของ mai)'}</SortTh>
              <SortTh sortKey={sortKey} dir={dir} onSort={onSort} k="rs" short="RS" sub={`ค่ากลาง ณ ${asOf}`} tip={`ค่ากลางของ RS หุ้น (คะแนน 1–99 จากผลตอบแทน 3–12 เดือนเทียบทั้งตลาด) ของหุ้นในกลุ่ม ณ ${asOf} · แถวหัว sector ใช้ RS แบบการ์ดเดิม`}>RS กลุ่ม</SortTh>
              <SortTh sortKey={sortKey} dir={dir} onSort={onSort} k="rs5" hide="max-[1199px]:hidden" sub={`${fmtDay(rank.d5Date)} → ${asOf}`} tip={`RS กลุ่มล่าสุด ลบ RS กลุ่มเมื่อ 5 วันทำการก่อน (${fmtDay(rank.d5Date)} → ${asOf}) · บวก = กลุ่มแข็งขึ้น`}>RS เปลี่ยน 5 วัน</SortTh>
              <SortTh sortKey={sortKey} dir={dir} onSort={onSort} k="rs20" short={'RS\u00a020ว'} sub={`${fmtDay(rank.d20Date)} → ${asOf}`} tip={`RS กลุ่มล่าสุด ลบ RS กลุ่มเมื่อ 20 วันทำการก่อน (${fmtDay(rank.d20Date)} → ${asOf}) · แท่ง: เขียว = ขึ้น · ส้ม = ลง · เทา = ใกล้ 0 · เต็มครึ่งที่ ±${BAR_MAX}`}>RS เปลี่ยน 20 วัน</SortTh>
              <SortTh sortKey={sortKey} dir={dir} onSort={onSort} k="ema" short="EMA50" sub={`ราคาปิด ${asOf}`} tip="สัดส่วนหุ้นในกลุ่มที่ราคาปิดสูงกว่า EMA50 · ตัวเลขเล็ก = จำนวนหุ้นเหนือ EMA50 / จำนวนหุ้นที่มีข้อมูล">% หุ้นเหนือ EMA50</SortTh>
              <SortTh sortKey={sortKey} dir={dir} onSort={onSort} k="leaders" hide="max-[560px]:hidden" sub="นิยามการ์ด Overview" tip={`ผู้นำ = หุ้นที่ผ่านนิยามผู้นำของการ์ด Overview${leaderCriteria ? `: ${leaderCriteria}` : ''} · คอลัมน์นี้ = จำนวนผู้นำในกลุ่ม · ชื่อผู้นำ (★) ดูได้ในรายชื่อของแต่ละกลุ่ม`}>ผู้นำ</SortTh>
            </tr>
          </thead>
          <tbody>
            {market === 'MAI' || flat
              ? ranked.map(r => groupRow(r.g, false))
              : heads.map(h => {
                  const isFolded = folded.has(h.sector);
                  const today = sectorToday?.[h.sector];
                  const kids = data.groups.filter(g => g.sector === h.sector).sort((a, b) => (orderOf.get(a.key) ?? 0) - (orderOf.get(b.key) ?? 0));
                  return (
                    <Fragment key={h.sector}>
                      <tr className="bg-white/[0.03] border-y border-white/[0.08] cursor-pointer" onClick={() => toggle(folded, h.sector, setFolded)} data-testid="sector-head" data-sector={h.sector} aria-expanded={!isFolded}>
                        <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-white/45">{isFolded ? '▸' : '▾'}</td>
                        <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5">
                          <span className="inline-block w-1.5 h-4 rounded-full align-middle mr-2" style={{ background: sectorColor(h.sector) }} />
                          <span className="font-bold text-white">{h.sector}</span>
                          <span className="ml-2 text-[13px] text-white/40">{h.total} หุ้น · {kids.length} กลุ่มย่อย</span>
                          <span className="block text-[13px] text-white/40 mt-0.5 space-x-3">
                            <span>PE {h.pe.median != null ? `${h.pe.median.toFixed(1)}x` : '—'} <span className="text-white/25">n={h.pe.n}</span></span>
                            <span>PBV {h.pbv.median != null ? `${h.pbv.median.toFixed(2)}x` : '—'} <span className="text-white/25">n={h.pbv.n}</span></span>
                            {today && <span title={`คำนวณจาก ${today.n}/${today.total} หุ้นที่มีราคาและ market cap`}>วันนี้ (สด) <span style={{ color: heatTextColor(today.pct) ?? undefined }}>{formatPct(today.pct)}</span> <span className="text-white/25">· {today.n} หุ้น</span></span>}
                            <StageBar split={h.stageSplit} />
                          </span>
                        </td>
                        <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right tabular-nums font-bold text-white" data-testid="head-rs">{fmtNum(h.rs)}</td>
                        <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right tabular-nums font-semibold max-[1199px]:hidden" style={{ color: signColor(h.d5) }}>{fmtSigned(h.d5)}</td>
                        <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right"><DeltaBar v={h.d20} /></td>
                        <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right"><EmaCell pct={h.emaPct} above={h.emaAbove} denom={h.emaDenom} /></td>
                        <td className="px-2 py-2.5 max-[560px]:px-1 max-[420px]:px-0.5 text-right tabular-nums text-white/85 max-[560px]:hidden">{headLeaders(h)}</td>
                      </tr>
                      {!isFolded && kids.map(g => groupRow(g, true))}
                    </Fragment>
                  );
                })}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-white/50 leading-relaxed" data-testid="rank-rule">
        {market === 'MAI' ? maiRuleText() : `SET จัดอันดับตามเกณฑ์การ์ด Strength (หุ้นสภาพคล่องตามการ์ดอย่างน้อย ${rank.minLiquid} ตัว) · mai ใช้เกณฑ์แยก`}
      </p>
      <p className="text-[13px] text-white/40 leading-relaxed">
        RS หุ้น = คะแนน 1–99 จากผลตอบแทน 3–12 เดือนเทียบทั้งตลาด · RS กลุ่ม = ค่ากลางของหุ้นในกลุ่ม · แถวหัวข้อ sector ใช้ RS แบบการ์ดเดิม · แท่ง RS เปลี่ยน 20 วัน: เขียว = ขึ้น · ส้ม = ลง · เทา = ใกล้ 0 (เต็มครึ่งที่ ±{BAR_MAX}) · “วันนี้ (สด)” = ราคาสดถ่วง market cap ไม่ใช่ช่วงเดียวกับคอลัมน์อื่น
      </p>
    </div>
  );
}
