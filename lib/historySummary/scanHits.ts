// data/generated/scan_hits.json - days + close of every VCP / RS-7 / PPBP hit in data/history/<date>/
// (lib/firstSeen: จุดเจอครั้งแรกและป้าย "ใหม่วันนี้" ของสแกนที่ไม่มี *_history.json)
import path from 'path';
import { isSetTradingDay } from '../setHolidays';
import { asObject, objectField, readJsonFile } from './shared';

export interface ScanHits {
  /** วันทำการที่สแกนนี้มีผล (เก่า → ใหม่) */
  dates: string[];
  hits: Map<string, { date: string; price: number | null }[]>;
}

/** อ่านทีละฟิลด์ · ผิดรูป / ไม่มีวันเลย = null · ตัด snapshot เสาร์–อาทิตย์และวันหยุด (ผลซ้ำของวันก่อน) */
export function parseScanHits(raw: unknown): Record<string, ScanHits> {
  const out: Record<string, ScanHits> = {};
  for (const [id, v] of Object.entries(objectField(asObject(raw), 'scans'))) {
    const s = asObject(v);
    const all = s && Array.isArray(s.dates) ? s.dates.map(d => (typeof d === 'string' ? d : '')) : [];
    const dates = all.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && isSetTradingDay(d));
    if (!dates.length) continue;
    const ok = new Set(dates);
    out[id] = {
      dates,
      hits: new Map(Object.entries(objectField(s, 'hits')).map(([t, rows]) => [t, (Array.isArray(rows) ? rows : []).flatMap(r => {
        const date = Array.isArray(r) ? all[r[0]] : undefined;
        return date && ok.has(date) ? [{ date, price: typeof r[1] === 'number' ? r[1] : null }] : [];
      })])),
    };
  }
  return out;
}

export function readScanHits(): Record<string, ScanHits> {
  return parseScanHits(readJsonFile(path.join(process.cwd(), 'data', 'generated', 'scan_hits.json')));
}
