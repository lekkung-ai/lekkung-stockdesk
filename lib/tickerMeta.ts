import rsRaw from '@/data/scans/rs_ranking.json';
import stageRaw from '@/data/scans/stage_all.json';
import { shownStageMap } from './stageConfirm';

const rsMap = new Map<string, number>(
  (rsRaw as { Ticker: string; RS_Rating: number }[]).map(r => [r.Ticker, r.RS_Rating]),
);
// Stage ที่แสดง = ค่ายืนยัน (stage_all.json Stage_Confirmed · แบบ D) · ไม่มีฟิลด์ = Stage ดิบ
const stageMap = shownStageMap(stageRaw);

export const getRS = (ticker: string): number | null => rsMap.get(ticker) ?? null;
export const getStage = (ticker: string): string | null => stageMap.get(ticker) ?? null;
