// เทียบ Stage รายวัน (EMA · ค่ายืนยัน) กับรายสัปดาห์ (Weinstein) ของหุ้นตัวเดียวกัน — ไม่รวมหรือแก้วิธีคิดของฝั่งไหน
export const isDailyUp = (stage: string | null | undefined): boolean => stage === 'S.Bull' || stage === 'Bull';
export const isWeeklyUp = (stage: string | null | undefined): boolean => !!stage && stage.includes('Stage 2');
export const isBothUp = (daily: string | null | undefined, weekly: string | null | undefined): boolean => isDailyUp(daily) && isWeeklyUp(weekly);

/** ชื่อ Stage รายสัปดาห์แบบสั้น: ตัดคำในวงเล็บ ("Stage 2 (Advancing)" → "Stage 2") */
export const shortWeekly = (stage: string): string => stage.replace(/\s*\(.*\)\s*$/, '');

export const TF_NOTE = {
  day: 'รายวัน: ราคาปิดเทียบ EMA15 / EMA50 / EMA200 · เลื่อนเป็นขาขึ้นต้องยืนยัน 3 วันทำการ',
  week: 'รายสัปดาห์: ราคาเทียบเส้นเฉลี่ย 30 สัปดาห์และความชันของเส้น (Weinstein)',
} as const;
export const BOTH_UP_TIP = 'รายวันเป็น S.Bull หรือ Bull และรายสัปดาห์เป็น Stage 2 ทุกแบบ · เป็นตัวกรองเท่านั้น ไม่ใช่สัญญาณซื้อ';
