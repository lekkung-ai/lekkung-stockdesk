import rows from '@/data/scans/weinstein.json';
import { shortWeekly } from './stageCompare';

/** หุ้น → Stage รายสัปดาห์แบบสั้น · import ได้เฉพาะฝั่ง server (ไม่พา weinstein.json เข้าแท็บรายวัน) */
export function loadWeeklyStages(): Record<string, string> {
  return Object.fromEntries((rows as { Ticker: string; Stage: string }[]).map(r => [r.Ticker, shortWeekly(r.Stage)]));
}
