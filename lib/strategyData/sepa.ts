// แยกไฟล์ละสแกน: หน้าไหนใช้ชุดไหน import ชุดนั้น (ไฟล์รวมเดิมพาทั้ง 7 ไฟล์เข้า browser ทุกหน้า)
import raw from '@/data/scans/sepa.json';
import { pct } from './pct';

export interface SepaEntry {
  Ticker: string;
  Price: number;
  RS_Rating: number;
  SMA_50: number;
  SMA_200: number;
  '52W_High': number;
  '%_From_High': number;
  // Minervini Trend Template — 8 เงื่อนไข (Trade Like a Stock Market Wizard, p.79)
  T1_Price_Above_150_200?: boolean;
  T2_SMA50_Above_150_200?: boolean;
  T3_SMA150_Above_SMA200?: boolean;
  T4_SMA200_Trending_Up?: boolean;
  T5_Price_Above_SMA50?: boolean;
  T6_Above_52wLow_30pct?: boolean;
  T7_Within_52wHigh_25pct?: boolean;
  T8_RS_At_Least_70?: boolean;
  // null = ไม่มีข้อมูลพอตัดสิน, true/false = ผ่าน/ไม่ผ่าน fundamental filter
  Fundamental_Pass?: boolean | null;
  // ADTV(MB) ไม่ใช่ส่วนหนึ่งของ Trend Template 8 ข้อ — เป็น liquidity gate ที่
  // เราใส่เอง (floor 10 ลบ./วัน) หุ้นที่ผ่าน 8/8 แต่ ADTV ต่ำกว่า floor ยังโผล่
  // ในลิสต์พร้อม Low_Liquidity=true แทนที่จะถูกตัดทิ้งเงียบๆ — optional เพราะ
  // JSON เก่าก่อน deploy ไม่มี field นี้
  'ADTV(MB)'?: number;
  Low_Liquidity?: boolean;
}

function parseSepa(raw: unknown[]): SepaEntry[] {
  return raw.map(r => {
    const e = r as Record<string, unknown>;
    return { ...e, '%_From_High': pct(e['%_From_High']) } as SepaEntry;
  });
}

export const sepaData: SepaEntry[] = parseSepa(raw as unknown[]);
