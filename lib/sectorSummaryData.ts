// Binds the scan JSON files to computeSectorSummary so every page feeds it the same data.
import rawSectorRS from '@/data/scans/sector_rs.json';
import rawSectorFlow from '@/data/scans/sector_flow.json';
import rawStages from '@/data/scans/market_stage.json';
import { stockSectorEntries } from './sectorData';
import { shownStage, type StageConfirmFields } from './stageConfirm';
import { computeSectorSummary, type QuoteInput, type SectorMarket, type SectorSummaryInputs, type SectorSummaryRow } from './sectorSummary';

const base: Omit<SectorSummaryInputs, 'quotes'> = {
  sectors: stockSectorEntries, // funds / REITs never counted in a sector (sectorData.isFundTicker)
  rs: (rawSectorRS as { sectors?: SectorSummaryInputs['rs'] }).sectors ?? null,
  flow: (rawSectorFlow as { sectors?: SectorSummaryInputs['flow'] }).sectors ?? null,
  // Stage ยืนยัน (แบบ D) ในสัดส่วน Stage ของกลุ่ม · ไม่มีฟิลด์ = ค่าดิบ (ชุดเดียวกับ lib/sectorRankData.ts)
  stages: (rawStages as unknown as (NonNullable<SectorSummaryInputs['stages']>[number] & StageConfirmFields)[])
    .map(s => ({ ...s, Stage: shownStage(s) ?? s.Stage })),
};

/** quotes = live quotes from /api/market-quotes, or null when they are unavailable. */
export function sectorSummary(market: SectorMarket, quotes: Record<string, QuoteInput> | null): SectorSummaryRow[] {
  return computeSectorSummary(market, { ...base, quotes });
}
