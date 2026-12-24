import { firstDayOfCurrentSetup, type FirstDay } from './firstDay';
import type { ScanHistoryData } from '@/lib/scanHistory';

export function buildFirstDayMap(history: ScanHistoryData): Map<string, FirstDay | null> {
  return new Map(history.tickers.map(t => [t.ticker, firstDayOfCurrentSetup(t)]));
}
