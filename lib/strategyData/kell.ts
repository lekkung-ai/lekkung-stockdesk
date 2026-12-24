// แยกไฟล์ละสแกน: หน้าไหนใช้ชุดไหน import ชุดนั้น (ไฟล์รวมเดิมพาทั้ง 7 ไฟล์เข้า browser ทุกหน้า)
import raw from '@/data/scans/oliver_kell.json';

export interface KellEntry {
  Ticker: string;
  Signal: 'EMAC Buy' | 'Trend Riding';
  Price: number;
  EMA10: number;
  'Dist_EMA10_%': number;
  'ADTV(MB)': number;
  Status: string;
  Low_Liquidity?: boolean;
}

export const kellData: KellEntry[] = raw as KellEntry[];
