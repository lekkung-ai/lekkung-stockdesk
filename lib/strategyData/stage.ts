// แยกไฟล์ละสแกน: หน้าไหนใช้ชุดไหน import ชุดนั้น (ไฟล์รวมเดิมพาทั้ง 7 ไฟล์เข้า browser ทุกหน้า)
import raw from '@/data/scans/market_stage.json';

export interface StageEntry {
  Ticker: string;
  Stage: string;
  Price: number;
  EMA50: number | null;  // null = ข้อมูลไม่ถึง 50 / 200 วัน (หุ้น IPO, stage "IPO")
  EMA200: number | null;
  Bar_Count: number;
  'ADTV(MB)': number;
}

export const stageData: StageEntry[] = raw as StageEntry[];
