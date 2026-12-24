// server: ตัด combined / market_stage / weinstein เหลือเฉพาะป้าย stage + สแกน และ 52W ของแต่ละหุ้น
import { scanData } from './scanData';
import rawStage from '../data/scans/market_stage.json';
import rawWeinstein from '../data/scans/weinstein.json';
import { shownStage } from './stageConfirm';

/** bit: 1 = SEPA · 2 = Kell · 4 = Breakout */
export type MoverSignals = Record<string, [stage: string, flags: number]>;
export type MoverWeek52 = Record<string, [high: number, low: number]>;

export function loadTopMoversData(): { signals: MoverSignals; week52: MoverWeek52 } {
  const stageMap = new Map(
    (rawStage as { Ticker: string; Stage: string }[]).map(e => [e.Ticker.toUpperCase(), shownStage(e) ?? e.Stage]),
  );
  const signals: MoverSignals = {};
  for (const [key, stage] of stageMap) signals[key] = [stage || '', 0];
  for (const e of scanData) {
    const key = e.ticker.toUpperCase();
    signals[key] = [shownStage(e) || stageMap.get(key) || '', (e.sepa ? 1 : 0) | (e.kell ? 2 : 0) | (e.breakout ? 4 : 0)];
  }
  // หน้านี้ใช้ 52W ทุกค่าที่ไม่เป็น null (รวม 0) เหมือนเดิม ต่างจาก loadWeek52 ของ /market-stage
  const week52: MoverWeek52 = {};
  for (const w of rawWeinstein as { Ticker: string; '52W_High': number | null; '52W_Low': number | null }[]) {
    if (w?.Ticker && w['52W_High'] != null && w['52W_Low'] != null) week52[w.Ticker.toUpperCase()] = [w['52W_High'], w['52W_Low']];
  }
  return { signals, week52 };
}
