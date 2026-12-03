// data/generated/sepa_tickers.json - Ticker list of every data/history/<date>/sepa.json
// (lib/newSepaTickers, home page NEW badge).
import path from 'path';
import { asObject, objectField, readJsonFile } from './shared';

/** Tickers in data/history/<date>/sepa.json, null when that snapshot is missing. */
export function readSepaTickersOn(date: string): string[] | null {
  const days = objectField(asObject(readJsonFile(path.join(process.cwd(), 'data', 'generated', 'sepa_tickers.json'))), 'days');
  const v = days[date];
  return Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string' && t !== '') : null;
}
