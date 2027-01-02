import type { Metadata } from 'next';
import rawStage from '@/data/scans/market_stage.json';
import { pendingOf, shownDays, shownStage, type StageConfirmFields } from '@/lib/stageConfirm';
import rawSepa from '@/data/scans/sepa.json';
import rawKell from '@/data/scans/oliver_kell.json';
import rawBreakout from '@/data/scans/breakout.json';
import rawCombined from '@/data/scans/combined.json';
import rawSectorMap from '@/data/scans/sector_map.json';
import rawPpbp from '@/data/scans/ppbp.json';
import rawWeinstein from '@/data/scans/weinstein.json';
import StockDetailPage from '@/components/StockDetailPage';
import { listingStatusWithTrading } from '@/lib/listingStatusData';
import { sepaChecklistFor } from '@/lib/sepaChecklistData';
import { kellChecklistFor } from '@/lib/kellChecklistData';
import { isFundTicker } from '@/lib/sectorData';
import { rsRankInGroup } from '@/lib/stockSummary';
import { stockInsightsFor } from '@/lib/stockInsightsData';
import { hasRsLineFile } from '@/lib/rsLineManifest';
import { hasTimelineFile } from '@/lib/timelineManifest';
import { buildPeerGroup, type PeerCombined, type PeerWeinstein } from '@/lib/peerGroup';
import { valuationSnapshot } from '@/lib/valuation';
import { macroCommoditiesForTicker } from '@/lib/macroData';
import { toMacroFactors } from '@/lib/macroFactors';
import { buildNewListingMap, type NewListingFields } from '@/lib/newListing';

interface SectorMap {
  sectors: { sector: string; subsector: string; market: string; tickers: string[] }[];
  ticker_to_sector: Record<string, { sector: string; subsector: string }>;
}

const sectorMap = rawSectorMap as SectorMap;

// Everything this page renders is baked into the deployment (data/scans/*.json, listing history),
// so the HTML is cached per ticker and regenerated at most every 5 min instead of on every request.
// A new deploy starts with an empty cache, so a fresh data commit is never hidden behind it.
// (The live parts - quote, news, chart - are fetched client-side by StockDetailPage.)
export const revalidate = 300;

// No tickers at build time: each one is rendered on its first visit, then served from the cache
// (this empty list is what lets a dynamic-segment page use revalidate at runtime).
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ ticker: string }>;
}): Promise<Metadata> {
  const { ticker } = await params;
  return { title: ticker.toUpperCase() };
}

export default async function StockPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  const t = ticker.toUpperCase();

  const stageRow =
    (rawStage as ({ Ticker: string; Stage: string; Price: number; EMA50: number | null; EMA200: number | null; Bar_Count: number; 'ADTV(MB)': number | null } & StageConfirmFields)[])
      .find(s => s.Ticker === t) ?? null;
  // Stage ที่แสดง = ค่ายืนยัน (แบบ D) + วันนับจากวันที่ Stage ดิบนั้นเริ่ม · ไม่มีฟิลด์ = ค่าดิบ · pending → ป้าย "รอยืนยัน"
  const stageEntry = stageRow ? {
    Ticker: stageRow.Ticker, Price: stageRow.Price, EMA50: stageRow.EMA50, EMA200: stageRow.EMA200, 'ADTV(MB)': stageRow['ADTV(MB)'],
    Stage: shownStage(stageRow) ?? stageRow.Stage, Bar_Count: shownDays(stageRow) ?? stageRow.Bar_Count, pending: pendingOf(stageRow),
  } : null;

  const sepaEntry = (() => {
    const raw = (rawSepa as { Ticker: string; Price: number; RS_Rating: number; SMA_50: number; SMA_200: number; '52W_High': number; '%_From_High': string | number }[])
      .find(s => s.Ticker === t);
    if (!raw) return null;
    const v = raw['%_From_High'];
    return { ...raw, '%_From_High': typeof v === 'string' ? parseFloat(v.replace('%', '')) : v } as
      { Ticker: string; Price: number; RS_Rating: number; SMA_50: number; SMA_200: number; '52W_High': number; '%_From_High': number };
  })();

  const kellEntry =
    (rawKell as { Ticker: string; Signal: string; Price: number; EMA10: number; 'Dist_EMA10_%': number; 'ADTV(MB)': number; Status: string }[])
      .find(s => s.Ticker === t) ?? null;

  const breakoutEntry = (() => {
    const raw = (rawBreakout as { Ticker: string; Price: number; Box_Low: number; 'Box_High(Break)': number; To_Break: string | number; 'ADTV(MB)': number; Box_Width: string | number; SMA150_Chg: number }[])
      .find(s => s.Ticker === t);
    if (!raw) return null;
    const pct = (v: string | number) => typeof v === 'string' ? parseFloat(v.replace('%', '')) : v;
    return { ...raw, To_Break: pct(raw.To_Break), Box_Width: pct(raw.Box_Width) } as
      { Ticker: string; Price: number; Box_Low: number; 'Box_High(Break)': number; To_Break: number; 'ADTV(MB)': number; Box_Width: number; SMA150_Chg: number };
  })();

  type CombinedEntry = { ticker: string; price: number; stage: string | null; rs_score: number; combo_score: number; sepa: boolean; kell: boolean; breakout: boolean; Low_Liquidity?: boolean };
  const _rawC = rawCombined as unknown as CombinedEntry[] | { generated_at?: string; data: CombinedEntry[] };
  const combinedArr: CombinedEntry[] = Array.isArray(_rawC) ? _rawC : _rawC.data;
  const combinedEntry = combinedArr.find(s => s.ticker === t) ?? null;

  const sectorInfo = sectorMap.ticker_to_sector[t] ?? null;
  // อันดับ RS ในกลุ่ม: กลุ่มเดียวกับตาราง "เทียบกลุ่ม" (PeerComparisonTable — subsector, < 3 ตัว → sector)
  const rsRank = (() => {
    if (!sectorInfo) return null;
    let peers = [...new Set(sectorMap.sectors.filter(s => s.sector === sectorInfo.sector && s.subsector === sectorInfo.subsector).flatMap(s => s.tickers))];
    let group = sectorInfo.subsector || sectorInfo.sector;
    if (peers.length < 3) {
      peers = [...new Set(sectorMap.sectors.filter(s => s.sector === sectorInfo.sector).flatMap(s => s.tickers))];
      group = sectorInfo.sector;
    }
    const rsOf = new Map(combinedArr.map(c => [c.ticker, c.rs_score]));
    const r = rsRankInGroup(t, peers.map(p => ({ ticker: p, rs: rsOf.get(p) ?? null })));
    return r ? { ...r, group } : null;
  })();
  const isPpbp = (rawPpbp as { Ticker: string }[]).some(r => r.Ticker === t);
  const listingStatus = await listingStatusWithTrading(t);
  // SEPA 8 ข้อของทุกหุ้น (sepa_checklist.json) · ไฟล์ยังไม่มี → loaded=false → การ์ดแบบเดิม
  const sepaChecklist = sepaChecklistFor(t);
  // Kell 7 ข้อของทุกหุ้น (kell_checklist.json) · ไฟล์ยังไม่มี → loaded=false → การ์ดแบบเดิม
  const kellChecklist = kellChecklistFor(t);
  // การ์ด จุดเข้า / ประวัติในสแกน / แรงเงิน & กลุ่ม — ตัดเฉพาะส่วนของหุ้นนี้ฝั่ง server
  const fund = isFundTicker(t);
  const market = sectorInfo ? (sectorMap.sectors.find(s => s.sector === sectorInfo.sector && s.subsector === sectorInfo.subsector && s.tickers.includes(t))?.market ?? null) : null;
  const insights = stockInsightsFor(t, { market, sector: sectorInfo?.sector ?? null, subsector: sectorInfo?.subsector || null }, { isFund: fund });

  // ตารางเทียบกลุ่ม / ราคาเหมาะสม / Macro / ป้าย IPO — client เคย import ไฟล์เต็ม (~0.9 MB) · ตอนนี้ส่งเฉพาะของหุ้นนี้
  const peerGroup = buildPeerGroup(
    { sectors: sectorMap.sectors, combined: combinedArr as unknown as PeerCombined[], weinstein: rawWeinstein as unknown as PeerWeinstein[] },
    sectorInfo?.sector ?? null,
    sectorInfo?.subsector ?? null,
  );
  const newListingDays = buildNewListingMap(combinedArr as unknown as NewListingFields[]).get(t) ?? null;

  return (
    <StockDetailPage
      ticker={t}
      stageEntry={stageEntry}
      sepaEntry={sepaEntry}
      kellEntry={kellEntry}
      breakoutEntry={breakoutEntry}
      combinedEntry={combinedEntry}
      sectorInfo={sectorInfo}
      isPpbp={isPpbp}
      listingStatus={listingStatus}
      sepaChecklist={sepaChecklist.row}
      sepaChecklistLoaded={sepaChecklist.loaded}
      kellChecklist={kellChecklist.row}
      kellChecklistLoaded={kellChecklist.loaded}
      isFund={fund}
      rsRank={rsRank}
      insights={insights}
      hasRsLine={hasRsLineFile(t)}
      hasTimeline={hasTimelineFile(t)}
      peerGroup={peerGroup}
      valuation={valuationSnapshot(t)}
      macroFactors={toMacroFactors(macroCommoditiesForTicker(t), t)}
      newListingDays={newListingDays}
    />
  );
}
