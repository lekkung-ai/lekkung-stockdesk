// server: ค่าที่ /kell ต้องใช้จาก combined.json และประวัติสแกน เฉพาะหุ้นในตาราง
import { scanData } from './scanData';
import { kellData } from './strategyData/kell';
import { kellHistory } from './scanHistoryData/kell';
import { buildFirstDayMap } from './firstDayMap';
import { markersFromSetupStarts, type ScanMarkers } from './scanMarkers';
import type { FirstDay } from './firstDay';

export interface KellPageData {
  rs: Record<string, number>;
  /** RS ต่ำสุดในตาราง (ปัดลง) = ค่าเริ่มต้นของ slider · ไม่มี RS เลย → 0 */
  rsFloor: number;
  firstDay: Record<string, FirstDay>;
  markers: Record<string, ScanMarkers>;
}

export function loadKellPageData(): KellPageData {
  const rs = new Map(scanData.map(s => [s.ticker, s.rs_score]));
  const first = buildFirstDayMap(kellHistory);
  const history = new Map(kellHistory.tickers.map(t => [t.ticker, t]));
  const out: KellPageData = { rs: {}, rsFloor: 0, firstDay: {}, markers: {} };
  for (const { Ticker } of kellData) {
    const r = rs.get(Ticker);
    if (r != null) out.rs[Ticker] = r;
    const f = first.get(Ticker);
    if (f) out.firstDay[Ticker] = f;
    out.markers[Ticker] = markersFromSetupStarts(history.get(Ticker));
  }
  const values = Object.values(out.rs).filter(Number.isFinite);
  out.rsFloor = values.length ? Math.floor(Math.min(...values)) : 0;
  return out;
}
