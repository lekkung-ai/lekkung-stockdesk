// แยกไฟล์ละสแกน: หน้าไหนใช้ชุดไหน import ชุดนั้น (ไฟล์รวมเดิมพาทั้ง 7 ไฟล์เข้า browser ทุกหน้า)
import raw from '@/data/scans/breakout.json';
import { pct } from './pct';

export interface BreakoutEntry {
  Ticker: string;
  Price: number;
  Box_Low: number;
  'Box_High(Break)': number;
  To_Break: number;
  'ADTV(MB)': number;
  Box_Width: number;
  SMA150_Chg: number;
}

function parseBreakout(raw: unknown[]): BreakoutEntry[] {
  return raw.map(r => {
    const e = r as Record<string, unknown>;
    return { ...e, To_Break: pct(e['To_Break']), Box_Width: pct(e['Box_Width']) } as BreakoutEntry;
  });
}

export const breakoutData: BreakoutEntry[] = parseBreakout(raw as unknown[]);
