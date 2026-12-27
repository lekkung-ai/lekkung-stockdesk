// สูตรที่มีตารางของตัวเองใน /scan-desk (แทนหน้าแยกเดิม) · คอลัมน์อยู่ใน components/scan/formulaTables
import type { ScanStock } from './scanPages';

export const TABLE_IDS = ['lekkung', 'lekkung_daytrade', 'breakout'] as const;
export type TableId = (typeof TABLE_IDS)[number];
export const isTableId = (s: string): s is TableId => (TABLE_IDS as readonly string[]).includes(s);

export interface FormulaData<R = unknown> {
  rows: Record<string, R>;
  generatedAt: string | null;
  incomplete: { Ticker: string; Reason: string }[];
  /** จำนวนที่หลุดจากสแกนวันนี้ (<scan>_diff.json) */
  dropped: number;
  /** จำนวนหุ้นทั้งหมดที่สแกน (เฉพาะสูตรที่ไฟล์บอกมา) */
  universe?: number | null;
  /** หุ้นในไฟล์ของสูตรที่ไม่ขึ้นปุ่ม พร้อมเหตุผล (ตาราง "อีก N ตัว") */
  others?: { stock: ScanStock; why: string }[];
}

/** ลิงก์เข้าตารางของสูตร (ใช้แทนหน้า /lekkung, /lekkung-daytrade และ /breakout เดิม · redirect ใน next.config.ts ชี้ที่เดียวกัน) */
export const tableHref = (id: TableId) => `/scan-desk?filter=${id}&view=table`;
const MOVED: Record<string, TableId> = { '/lekkung': 'lekkung', '/lekkung-daytrade': 'lekkung_daytrade', '/breakout': 'breakout' };
/** ลิงก์หน้าเดิมที่ยังอยู่ในข้อมูล (เช่น daily_report) → ที่ใหม่ · อย่างอื่นคงเดิม */
export const currentHref = (href: string) => (MOVED[href] ? tableHref(MOVED[href]) : href);
