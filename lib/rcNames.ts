// ชื่อภาษาคนของรูปแบบ RS-7 / สถานะ / ช่วงตลาด — ไฟล์เดียว ใช้ร่วมกับ Report Card และ Knowledge Base (รอบหน้า)

export const PATTERN_NAME: Record<number, string> = {
  1: 'นำก่อนตลาดทำ low',
  2: 'เบรกพร้อม FTD',
  3: 'ฐานหลังตลาดขึ้น',
  4: 'แข็งสวนตลาด',
  5: 'กลับ high เร็ว',
  6: 'นำแล้วพัก',
  7: 'ล้มแล้วตั้งใหม่',
};

export const PATTERN_EN: Record<number, string> = {
  1: 'Predictive', 2: 'Coincident', 3: 'Confirming', 4: 'Sore thumbs', 5: 'Fast rebound', 6: 'Lead and rest', 7: 'Failure reset',
};

export const TRIGGER_NAME: Record<string, string> = {
  BREAKOUT: 'เบรกจุดซื้อ',
  PIVOT_RECLAIM: 'กลับขึ้นเหนือจุดซื้อเดิม',
  BASE_BREAKOUT: 'เบรกฐานใหม่',
};

export const PHASE_NAME: Record<string, string> = {
  A: 'ตลาดปรับฐาน',
  B: 'หลัง low ถึง FTD',
  C: 'ขาขึ้นยืนยัน',
  neutral: 'ไม่อยู่ช่วงไหน',
};

export const patternName = (p: number): string => PATTERN_NAME[p] ?? `รูปแบบ ${p}`;
export const patternEn = (p: number): string => PATTERN_EN[p] ?? '';
export const triggerName = (s: string): string => TRIGGER_NAME[s] ?? s;
export const phaseName = (ph: string | null | undefined): string => (ph ? PHASE_NAME[ph] ?? ph : '—');
/** ป้ายสั้น: A / B / C / neutral → "A" … "ไม่อยู่ช่วงไหน" */
export const phaseTag = (ph: string | null | undefined): string => (ph === 'neutral' ? 'ไม่อยู่ช่วงไหน' : ph ?? '—');

/** Knowledge Base จริงของแอปอยู่ที่ /knowledge (แท็บ RS จะมาในรอบถัดไป) */
export const KNOWLEDGE_HREF = '/knowledge';
