// สูตรที่มีตารางของตัวเองใน /scan-desk (แทนหน้าแยกเดิม) · คอลัมน์อยู่ใน components/scan/formulaTables
export const TABLE_IDS = ['lekkung', 'lekkung_daytrade'] as const;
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
}

/** ลิงก์เข้าตารางของสูตร (ใช้แทนหน้า /lekkung และ /lekkung-daytrade เดิม · redirect ใน next.config.ts ชี้ที่เดียวกัน) */
export const tableHref = (id: TableId) => `/scan-desk?filter=${id}&view=table`;
/** ลิงก์หน้าเดิมที่ยังอยู่ในข้อมูล (เช่น daily_report) → ที่ใหม่ · อย่างอื่นคงเดิม */
export const currentHref = (href: string) => (href === '/lekkung' ? tableHref('lekkung') : href === '/lekkung-daytrade' ? tableHref('lekkung_daytrade') : href);
