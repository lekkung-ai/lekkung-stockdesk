// สูตร / กลยุทธ์ที่มีตารางของตัวเองใน /scan-desk และ /scanner (แทนหน้าแยกเดิม) · คอลัมน์อยู่ใน components/scan/formulaTables
import type { ScanStock } from './scanPages';

export const TABLE_IDS = ['lekkung', 'lekkung_daytrade', 'breakout', 'sepa', 'kell', 'oneil'] as const;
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
  /** คำอธิบายป้ายในตาราง (เช่น ผู้นำตอนตลาดลง) · ไม่มีป้าย = ไม่มี */
  note?: string | null;
}

/** ตารางที่อยู่ใน /scanner (ที่เหลืออยู่ใน /scan-desk) */
const IN_SCANNER: ReadonlySet<TableId> = new Set(['sepa', 'kell', 'oneil']);
/** ตารางที่มี "อีก N ตัว" (หุ้นในไฟล์ที่ไม่ขึ้นปุ่ม) */
export const HAS_OTHERS: ReadonlySet<string> = new Set(['breakout', 'sepa', 'kell', 'oneil']);
/** ลิงก์เข้าตาราง (ใช้แทนหน้าแยกเดิม · redirect ใน next.config.ts ชี้ที่เดียวกัน) */
export const tableHref = (id: TableId) => `${IN_SCANNER.has(id) ? '/scanner?strategy=' : '/scan-desk?filter='}${id}&view=table`;
const MOVED: Record<string, TableId> = { '/lekkung': 'lekkung', '/lekkung-daytrade': 'lekkung_daytrade', '/breakout': 'breakout', '/kell': 'kell', '/oneil': 'oneil', '/sepa': 'sepa' };
/** ลิงก์หน้าเดิมที่ยังอยู่ในข้อมูล (เช่น daily_report) → ที่ใหม่ · อย่างอื่นคงเดิม */
export const currentHref = (href: string) => (MOVED[href] ? tableHref(MOVED[href]) : href);
