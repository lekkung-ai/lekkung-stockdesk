// server: ป้ายสแกน / RS / stage / ADTV ของทุกหุ้น (องค์ประกอบดัชนีมาตอนเปิดหน้า จึงเลือกล่วงหน้าไม่ได้)
import { scanData } from './scanData';
import { shownStage } from './stageConfirm';
import { stageData } from './strategyData/stage';

export interface IndexScan { sepa: boolean; kell: boolean; breakout: boolean; rs_score: number | null }
export interface IndexLookup {
  scan: Record<string, IndexScan>;
  stage: Record<string, string>;
  adtv: Record<string, number>;
}

export function loadIndexLookup(): IndexLookup {
  const out: IndexLookup = { scan: {}, stage: {}, adtv: {} };
  for (const e of stageData) {
    const key = e.Ticker.toUpperCase();
    const stage = shownStage(e);
    if (stage) out.stage[key] = stage;
    if (typeof e['ADTV(MB)'] === 'number') out.adtv[key] = e['ADTV(MB)'];
  }
  for (const e of scanData) {
    const key = e.ticker.toUpperCase();
    out.scan[key] = { sepa: e.sepa, kell: e.kell, breakout: e.breakout, rs_score: e.rs_score };
    const stage = shownStage(e);
    if (stage) out.stage[key] = stage;
  }
  return out;
}
