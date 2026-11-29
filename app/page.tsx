import Link from 'next/link'; // Trigger Vercel Build
import rawSectorMap from '@/data/scans/sector_map.json';
import rawStageDefault from '@/data/scans/market_stage.json';
import rawCombinedDefault from '@/data/scans/combined.json';
import rawSepaDefault from '@/data/scans/sepa.json';
import rawKellDefault from '@/data/scans/oliver_kell.json';
import rawBreakoutDefault from '@/data/scans/breakout.json';
import rawBreadth from '@/data/scans/breadth.json';
import rawOverview from '@/data/scans/overview.json';
import TopRSTable from '@/components/TopRSTable';
import SetIndexCard from '@/components/SetIndexCard';
import CapitalEventsCard from '@/components/CapitalEventsCard';
import VolumeCard from '@/components/VolumeCard';
import InvestorTypeSection from '@/components/InvestorTypeSection';
import MarketSummaryBar from '@/components/MarketSummaryBar';
import StrengthWeaknessCard from '@/components/StrengthWeaknessCard';
import { readOverview, thaiShortDate, volumeRatioText, type ScannerKey } from '@/lib/overviewData';
import IndexImpactSection from '@/components/IndexImpactSection';
import { getNewSepaTickers } from '@/lib/newSepaTickers';
import { rankTopRS } from '@/lib/fundFilter';

interface StageEntry {
  Ticker: string;
  Stage: string;
  Price: number;
  EMA50: number | null;
  EMA200: number | null;
  Bar_Count: number;
  'ADTV(MB)': number;
}
interface ScanEntry {
  ticker: string;
  price: number;
  stage: string | null;
  rs_score: number | null; // null = กองทุน/REIT (ไม่จัดอันดับ RS)
  RS_Raw?: number | null;
  Is_Fund?: boolean;
  combo_score: number;
  sepa: boolean;
  kell: boolean;
  breakout: boolean;
}
interface SectorMap {
  sectors: unknown[];
  ticker_to_sector: Record<string, { sector: string; subsector: string }>;
}

const sectorMap = rawSectorMap as SectorMap;

// Overview v2: ไฟสัญญาณ / Strength-Weakness / ผู้นำ / volume ratio / scanner Δ (overview.json จาก data_engine
// build_overview.py) · อ่านแบบไม่เชื่อ shape — ส่วนไหนเป็น null หน้าแสดง "ยังไม่มีข้อมูล…" (lib/overviewData.ts)
const OV = readOverview(rawOverview as unknown);
const OV_AS_OF = thaiShortDate(OV.asOf);
const OV_VOLUME_LINE = (() => {
  const t = volumeRatioText(OV.volume?.ratio ?? null);
  return t ? `${t} · คิดจากหุ้นที่ติดตาม${OV_AS_OF ? ` · ณ ปิด ${OV_AS_OF}` : ''}` : null;
})();

// % หุ้นเหนือ SMA 50/200: แถวล่าสุดของ breadth.json (สูตรและตัวหารเดียวกับหน้า /breadth)
interface BreadthMaRow {
  date?: string;
  pct_above_ma50?: number | null;
  denom_ma50?: number | null;
  pct_above_ma200?: number | null;
  denom_ma200?: number | null;
}
const breadthRowsRaw = (rawBreadth as { breadth?: BreadthMaRow[] }).breadth ?? [];
const LATEST_BREADTH: BreadthMaRow | null = breadthRowsRaw[breadthRowsRaw.length - 1] ?? null;

const STAGE_ORDER = ['S.Bull', 'Bull', 'Accumulation', 'Recovery', 'Warning', 'Distribution', 'Bear', 'IPO'];
const STAGE_COLORS: Record<string, string> = {
  'S.Bull': '#1b5e20',
  'Bull': '#4caf50',
  'Accumulation': '#00bcd4',
  'Recovery': '#9e9e9e',
  'Warning': '#FFEB3B',
  'Distribution': '#ff9800',
  'Bear': '#ef5350',
  'IPO': '#6b7280', // หุ้นจดทะเบียนใหม่ ข้อมูลยังไม่พอคำนวณ stage
};

export default function OverviewPage() {
  const rawStage = rawStageDefault;
  const rawCombined = rawCombinedDefault;
  const rawSepa = rawSepaDefault as { Ticker?: string }[];
  const rawKell = rawKellDefault as { ticker?: string }[];
  const rawBreakout = rawBreakoutDefault as { ticker?: string }[];

  const stageData = rawStage as StageEntry[];
  const _c = rawCombined as ScanEntry[] | { generated_at?: string; data: ScanEntry[] };
  const combinedData: ScanEntry[] = Array.isArray(_c) ? _c : (_c.data ?? []);
  const total = stageData.length;

  // ── Signal counts ─────────────────────────────────────────────────────
  const sepaCount = rawSepa.length;
  const kellCount = rawKell.length;
  const breakoutCount = rawBreakout.length;
  const dualPass = combinedData.filter(s => s.sepa && s.kell).length;
  const stage2Count = stageData.filter(s => s.Stage === 'S.Bull' || s.Stage === 'Bull').length;

  // ── NEW badge (Phase 5) — SEPA passers today that weren't in the most
  // recent saved history snapshot. Empty set (no crash) if there's no prior
  // snapshot to compare against.
  const newSepaTickers = getNewSepaTickers(
    rawSepa.map(r => r.Ticker).filter((t): t is string => !!t)
  );
  const newSepaCount = newSepaTickers.size;

  // ── Market Breadth (breadth.json) ─────────────────────────────────────
  const maBreadth = [
    { period: 50, pct: LATEST_BREADTH?.pct_above_ma50 ?? null, denom: LATEST_BREADTH?.denom_ma50 ?? null, color: '#EF9F27' },
    { period: 200, pct: LATEST_BREADTH?.pct_above_ma200 ?? null, denom: LATEST_BREADTH?.denom_ma200 ?? null, color: '#7F77DD' },
  ];

  // ── Stage Distribution ────────────────────────────────────────────────
  const stageCounts: Record<string, number> = {};
  for (const s of stageData) {
    stageCounts[s.Stage] = (stageCounts[s.Stage] ?? 0) + 1;
  }
  const stageSegments = STAGE_ORDER.filter(st => (stageCounts[st] ?? 0) > 0).map(st => ({
    stage: st,
    count: stageCounts[st] ?? 0,
    pct: ((stageCounts[st] ?? 0) / total) * 100,
    color: STAGE_COLORS[st] ?? '#6b7280',
  }));

  // ── Top RS ────────────────────────────────────────────────────────────
  const stageMap = new Map(stageData.map(s => [s.Ticker, s.Stage]));
  const combinedMap = new Map(combinedData.map(s => [s.ticker, s]));
  // scan closes for the capital-events card (ticker → price; the card computes everything else)
  const capitalPrices: Record<string, number> = {};
  for (const s of combinedData) if (typeof s.price === 'number' && s.price > 0) capitalPrices[s.ticker] = s.price;
  // rs_score มาก→น้อย · เท่ากันใช้ RS_Raw · กองทุนไม่ติดอันดับ (lib/fundFilter.rankTopRS)
  const topRS = rankTopRS(combinedData, 10);

  const topRSMissingSector: string[] = [];
  const topRSRows = topRS.map(entry => {
    const sector = sectorMap.ticker_to_sector[entry.ticker]?.sector ?? null;
    if (!sector) topRSMissingSector.push(entry.ticker);
    return {
      ticker: entry.ticker,
      sector,
      rsScore: entry.rs_score as number, // rankTopRS กรอง null ออกแล้ว
      rsRaw: entry.RS_Raw ?? null,
      stage: stageMap.get(entry.ticker) ?? entry.stage,
      signals: {
        sepa: combinedMap.get(entry.ticker)?.sepa ?? false,
        kell: combinedMap.get(entry.ticker)?.kell ?? false,
        breakout: combinedMap.get(entry.ticker)?.breakout ?? false,
        combo: combinedMap.get(entry.ticker)?.combo_score ?? 0,
        isNew: newSepaTickers.has(entry.ticker),
      },
    };
  });
  if (topRSMissingSector.length > 0) {
    console.warn(
      `[Overview] ${topRSMissingSector.length} Top RS ticker(s) have no sector_map.json mapping: ${topRSMissingSector.join(', ')}`
    );
  }


  const signals = [
    { key: 'sepa' as ScannerKey, label: 'SEPA Pass',      count: sepaCount,     href: '/sepa',         color: '#1D9E75', bg: 'bg-[#1D9E75]/[0.08] border-[#1D9E75]/20 hover:border-[#1D9E75]/40', newCount: newSepaCount },
    { key: 'kell' as ScannerKey, label: 'Oliver Kell',    count: kellCount,     href: '/kell',         color: '#378ADD', bg: 'bg-[#378ADD]/[0.08] border-[#378ADD]/20 hover:border-[#378ADD]/40', newCount: 0 },
    { key: 'breakout' as ScannerKey, label: 'Breakout Setup', count: breakoutCount, href: '/breakout',     color: '#EF9F27', bg: 'bg-[#EF9F27]/[0.08] border-[#EF9F27]/20 hover:border-[#EF9F27]/40', newCount: 0 },
    { key: 'dual' as ScannerKey, label: 'Dual Pass',      count: dualPass,      href: '/scanner',      color: '#7F77DD', bg: 'bg-[#7F77DD]/[0.08] border-[#7F77DD]/20 hover:border-[#7F77DD]/40', newCount: 0 },
    { key: 'stage2' as ScannerKey, label: 'Stage 2 (Bull)', count: stage2Count,   href: '/market-stage', color: '#27AE60', bg: 'bg-[#27AE60]/[0.08] border-[#27AE60]/20 hover:border-[#27AE60]/40', newCount: 0 },
  ];

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div>
        <h1 className="text-[18px] font-bold text-white">Market Overview</h1>
        <p className="text-[12px] text-white/35 mt-0.5">SET · Universe: {total} stocks</p>
      </div>

      {/* ── 0. สรุปตลาด (ไฟสัญญาณ · overview.json) — แทนการ์ด "สภาพตลาด" เดิม ── */}
      <MarketSummaryBar light={OV.light} asOfLabel={OV_AS_OF} />

      {/* ── 1. Top row: SET Index / Volume (primary), SET50/SET100 (secondary) ── */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SetIndexCard large />
          <VolumeCard large subline={OV_VOLUME_LINE} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] gap-3 items-stretch">
          <div className="grid grid-cols-2 gap-3">
            <SetIndexCard label="SET50" symbol="^SET50.BK" href="/set-index/set50" />
            <SetIndexCard label="SET100" symbol="^SET100.BK" href="/set-index/set100" />
          </div>
          <CapitalEventsCard prices={capitalPrices} />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        {/* ── 2. Index Impact (รวม tab รายหุ้น/รายกลุ่ม) ── */}
        <IndexImpactSection />

        {/* ── 3. แรงซื้อ-ขาย ── */}
        <InvestorTypeSection />
      </div>

      {/* ── 4. Strength / Weakness / ผู้นำ (ปิดตลาด · overview.json) — แทน "Sector วันนี้" (แบบสดอยู่ที่ Sector Map) ── */}
      <StrengthWeaknessCard groups={OV.groups} leaders={OV.leaders} asOfLabel={OV_AS_OF} />

      {/* ── 5. Market Structure (SMA Breadth + Stage Distribution + Sector Breadth) ── */}
      <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-5 space-y-6">
        <h2 className="text-[13px] font-semibold text-white">Market Structure</h2>

        <div className="space-y-4">
          {maBreadth.map(m => (
            <div key={m.period} data-testid={`home-pct-above-sma${m.period}`}>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ background: m.color }} />
                  <span className="text-[12px] text-white/60">% หุ้นเหนือ SMA {m.period}</span>
                </div>
                <div className="text-right">
                  <span className="text-[20px] font-bold tabular-nums" style={{ color: m.color }}>
                    {m.pct != null ? `${m.pct.toFixed(1)}%` : '—'}
                  </span>
                  {m.denom != null && (
                    <span
                      className="text-[11px] text-white/30 ml-2 tabular-nums"
                      title={`ตัวหาร = หุ้นที่มีราคาย้อนหลังพอคำนวณ SMA ${m.period} (breadth.json · ค่าเดียวกับหน้า Breadth)`}
                    >
                      จาก {m.denom} ตัว
                    </span>
                  )}
                </div>
              </div>
              <div className="h-3 bg-white/[0.06] rounded-full overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${m.pct ?? 0}%`, background: m.color }} />
              </div>
            </div>
          ))}
        </div>

        <div>
          <h3
            className="text-[12px] font-semibold text-white/60 mb-3 w-fit cursor-help"
            title="Bull = S.Bull + Bull · Accum = Accumulation + Recovery · Warn = Warning + Distribution + Bear"
          >
            Stage Distribution
          </h3>
          <div className="flex h-8 rounded-lg overflow-hidden gap-0.5 mb-4">
            {stageSegments.map(s => (
              <div
                key={s.stage}
                className="h-full"
                style={{ width: `${s.pct}%`, background: s.color }}
                title={`${s.stage}: ${s.count} (${s.pct.toFixed(1)}%)`}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {stageSegments.map(s => (
              <div key={s.stage} className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: s.color }} />
                <span className="text-[11px] text-white/50">{s.stage}</span>
                <span className="text-[11px] font-semibold text-white/70 tabular-nums">{s.count}</span>
                <span className="text-[10px] text-white/25 tabular-nums">({s.pct.toFixed(0)}%)</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── 6. Scanner Signal Summary ── */}
      <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-4">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-white/25 mb-3">
          Scanner Signals
          {Object.values(OV.scannerDelta).some(v => v != null) && (
            <span className="normal-case tracking-normal font-normal text-[12px] text-white/35"> · เทียบสแกนวันทำการก่อนหน้า</span>
          )}
        </p>
        <div className="flex flex-wrap gap-2 md:flex-nowrap md:overflow-x-auto md:pb-1 md:-mx-4 md:px-4 lg:mx-0 lg:px-0 md:scrollbar-none">
          {signals.map(sig => (
            <Link
              key={sig.label}
              href={sig.href}
              className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border transition-all flex-shrink-0 ${sig.bg}`}
            >
              <span className="flex flex-col items-start">
                <span className="text-[22px] font-bold tabular-nums leading-none" style={{ color: sig.color }}>
                  {sig.count}
                </span>
                {OV.scannerDelta[sig.key] != null && (
                  <span
                    className={`text-[12px] font-semibold tabular-nums mt-0.5 ${(OV.scannerDelta[sig.key] ?? 0) > 0 ? 'text-[#86efac]' : (OV.scannerDelta[sig.key] ?? 0) < 0 ? 'text-[#fca5a5]' : 'text-white/35'}`}
                    data-testid={`home-signal-delta-${sig.key}`}
                  >
                    {(OV.scannerDelta[sig.key] ?? 0) > 0 ? '+' : (OV.scannerDelta[sig.key] ?? 0) < 0 ? '−' : ''}{Math.abs(OV.scannerDelta[sig.key] ?? 0)}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-medium text-white/55 whitespace-nowrap">
                {sig.label}
                {sig.newCount > 0 && (
                  <span className="text-[#7F77DD] font-semibold"> (+{sig.newCount} ใหม่)</span>
                )}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* ── 7. Top RS Leaders ── */}
      <div className="bg-[#13161e] border border-white/[0.07] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.06]">
          <h2 className="text-[13px] font-semibold text-white">Top RS Leaders</h2>
          <p className="text-[11px] text-white/30 mt-0.5">10 หุ้น RS Score สูงสุด</p>
        </div>
        <TopRSTable rows={topRSRows} />
      </div>
    </div>
  );
}
