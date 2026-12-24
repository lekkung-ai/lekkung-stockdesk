// แยกไฟล์ละสแกน: หน้าไหนใช้ชุดไหน import ชุดนั้น (ไฟล์รวมเดิมพาทั้ง 7 ไฟล์เข้า browser ทุกหน้า)
import raw from '@/data/scans/weinstein.json';

export interface WeinsteinEntry {
  Ticker: string;
  Stage: string;
  Price: number;
  // null = หุ้น IPO / ประวัติสั้น (stage "IPO" — ยังไม่มี 30-week MA)
  MA30: number | null;
  MA10: number | null;
  Vol10: number | null;
  'Slope_4W_%': number | null;
  RS_Rating: number | null; // null = กองทุน/REIT (ไม่จัดอันดับ RS)
  'ADTV(MB)': number;
  // fundamental/52w — เป็น null ได้ (งบยังไม่มา / หุ้นใหม่ไม่มีประวัติ 52 สัปดาห์)
  PE_Ratio: number | null;
  ROE: number | null;
  '52W_High': number | null;
  '52W_Low': number | null;
}

export const weinsteinData: WeinsteinEntry[] = raw as WeinsteinEntry[];
