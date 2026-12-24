// แยกไฟล์ละสแกน: หน้าไหนใช้ชุดไหน import ชุดนั้น (ไฟล์รวมเดิมพาทั้ง 7 ไฟล์เข้า browser ทุกหน้า)
import raw from '@/data/scans/oneil.json';

export interface OneilEntry {
  Ticker: string;
  Price: number;
  '52W_High': number | null;
  '52W_Low': number | null;
  '%_From_52W_High': number;
  'ADTV(MB)': number;
  // fundamental จากงบ — เป็น null ได้
  PE_Ratio: number | null;
  ROE: number | null;
  Profit_Growth_YoY: number | null;
  RS_Rating: number;
  Market_Cap: number | null;
}

export const oneilData: OneilEntry[] = raw as OneilEntry[];
