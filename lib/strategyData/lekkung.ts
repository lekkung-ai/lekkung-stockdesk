// แยกไฟล์ละสแกน: หน้าไหนใช้ชุดไหน import ชุดนั้น (ไฟล์รวมเดิมพาทั้ง 7 ไฟล์เข้า browser ทุกหน้า)
import raw from '@/data/scans/lekkung.json';

export interface LekkungEntry {
  Ticker: string;
  EMA_10?: number;
  Close: number;
  // fundamental จากงบ — เป็น null ได้เมื่องบยังไม่มา/คำนวณไม่ได้ (scan push null)
  PE_Ratio: number | null;
  ROE: number | null;
  Revenue_Growth_YoY: number | null;
  Profit_Growth_YoY: number | null;
  NetProfit_Growth_QoQY: number | null;
  // งวดที่ใช้คำนวณ growth (ISO period end) — ไฟล์รุ่นก่อน 2026-10-23 ไม่มี
  Growth_Quarter_End?: string | null;
  Rev_Growth_Period_End?: string | null;
  growth_source?: string | null;
  /** ในไฟล์ = Close × Volume ของวันล่าสุดวันเดียว · ห้ามแสดงตรง ๆ ให้ผ่าน withAvgAdtv (lib/lekkungColumns) ก่อน → ค่าเฉลี่ย 50 วัน */
  ADTV_MB: number | null;
  Market_Cap: number | null;
  '52W_High': number | null;
  '52W_Low': number | null;
}

export const lekkungData: LekkungEntry[] = raw as LekkungEntry[];
