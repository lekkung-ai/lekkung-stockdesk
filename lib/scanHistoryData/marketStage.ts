import raw from '@/data/scans/market_stage_transitions.json';
import type { StageRun, StageTransitionData } from '@/lib/stageTransitions';
import { shownRuns } from '@/lib/stageConfirm';

// One module per scan so a page bundles only its own history (see lib/scanHistory.ts).
// แท็บ "ย้อนหลัง" ใช้ Stage ยืนยัน (confirmedRuns · แบบ D) ถ้ามี · ไฟล์เก่าที่ยังไม่มี = runs ดิบ
type Ticker = StageTransitionData['tickers'][number];
const data = raw as unknown as Omit<StageTransitionData, 'tickers'> & { tickers: (Ticker & { confirmedRuns?: unknown })[] };
export const marketStageTransitions: StageTransitionData = {
  ...data,
  tickers: data.tickers.map(({ confirmedRuns, ...t }) => ({ ...t, runs: shownRuns<StageRun[]>({ runs: t.runs, confirmedRuns }) ?? t.runs })),
};
